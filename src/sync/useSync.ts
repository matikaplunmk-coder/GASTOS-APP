import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { PersonId, PublicState } from '../types'
import type { VaultEnvelope } from '../lib/crypto'
import { diff, keyOf, plan, stable, toRecords, type Kind, type Rec } from './engine'

export type SyncStatus = 'disabled' | 'loading' | 'signedout' | 'nohousehold' | 'ready'
export interface SyncApi {
  status: SyncStatus
  skipped: boolean
  email?: string
  inviteCode?: string
  person?: PersonId
  busy: boolean
  error?: string
  activity: 'idle' | 'syncing' | 'error'
  recovering: boolean
  notice?: string
  sendReset: (email: string) => Promise<void>
  setNewPassword: (password: string) => Promise<void>
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  createHousehold: () => Promise<void>
  joinHousehold: (code: string) => Promise<void>
  skip: () => void
  pushVault: (env: VaultEnvelope) => void
  deleteVault: () => void
}

interface Deps {
  state: PublicState
  dispatch: (a: { t: 'applyRemote'; upserts: Rec[]; deletes: { kind: Kind; id: string }[] } | { t: 'setMe'; me: PersonId }) => void
  envelope: VaultEnvelope | null
  adoptEnvelope: (env: VaultEnvelope) => void
}

const SKIP = 'gastos.skipAuth'
const msg = (e: unknown) => {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  if (/invalid login/i.test(m)) return 'Email o contraseña incorrectos.'
  if (/already registered|already been registered/i.test(m)) return 'Ese email ya tiene cuenta: usá “Ingresar”.'
  if (/password/i.test(m) && /6|short|least/i.test(m)) return 'La contraseña es muy corta (mínimo 6 caracteres).'
  if (/rate limit|too many|seconds/i.test(m)) return 'Demasiados intentos. Esperá un minuto y probá de nuevo.'
  if (/same password|different from the old/i.test(m)) return 'La contraseña nueva tiene que ser distinta de la anterior.'
  if (/signups? not allowed|disabled/i.test(m)) return 'Los registros nuevos están desactivados.'
  if (/fetch|network/i.test(m)) return 'Sin conexión. Probá de nuevo.'
  return m
}

export function useSync({ state, dispatch, envelope, adoptEnvelope }: Deps): SyncApi {
  const sb = supabase
  const [session, setSession] = useState<Session | null>(null)
  const [loaded, setLoaded] = useState(!sb)
  const [hh, setHh] = useState<{ id: string; person: PersonId; code: string } | null | undefined>(undefined)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [recovering, setRecovering] = useState(false)
  const [activity, setActivity] = useState<'idle' | 'syncing' | 'error'>('idle')
  const [skipped, setSkipped] = useState(() => localStorage.getItem(SKIP) === '1')

  const stateRef = useRef(state); stateRef.current = state
  const envRef = useRef(envelope); envRef.current = envelope
  const pushed = useRef(new Map<string, string>())
  const pushing = useRef<Promise<void>>(Promise.resolve())

  // sesión
  useEffect(() => {
    if (!sb) return
    void sb.auth.getSession().then(({ data }) => { setSession(data.session); setLoaded(true) })
    const { data } = sb.auth.onAuthStateChange((ev, s) => { setSession(s); if (ev === 'PASSWORD_RECOVERY') setRecovering(true) })
    return () => data.subscription.unsubscribe()
  }, [sb])

  // hogar del usuario
  const loadHousehold = useCallback(async () => {
    if (!sb || !session) return setHh(undefined)
    const { data, error: e } = await sb.from('members').select('household_id, person, households(invite_code)').maybeSingle()
    if (e) { setError(msg(e)); return setHh(null) }
    if (!data) return setHh(null)
    const h = data.households as unknown as { invite_code: string } | { invite_code: string }[] | null
    const code = Array.isArray(h) ? h[0]?.invite_code : h?.invite_code
    setHh({ id: data.household_id as string, person: data.person as PersonId, code: code ?? '' })
  }, [sb, session])
  useEffect(() => { setReady(false); pushed.current = new Map(); void loadHousehold() }, [loadHousehold])

  // subir cambios (con cola para no pisarse)
  const flush = useCallback(() => {
    if (!sb || !hh) return Promise.resolve()
    pushing.current = pushing.current.then(async () => {
      const d = diff(pushed.current, toRecords(stateRef.current))
      const rows = [
        ...d.upserts.map((r) => ({ household_id: hh.id, kind: r.kind, id: r.id, data: r.data, deleted: false })),
        ...d.tombstones.map((t) => ({ household_id: hh.id, kind: t.kind, id: t.id, data: {}, deleted: true })),
      ]
      if (!rows.length) return
      setActivity('syncing')
      for (let i = 0; i < rows.length; i += 400) {
        const { error: e } = await sb.from('records').upsert(rows.slice(i, i + 400), { onConflict: 'household_id,kind,id' })
        if (e) { setActivity('error'); return }
      }
      d.upserts.forEach((r) => pushed.current.set(keyOf(r.kind, r.id), stable(r.data)))
      d.tombstones.forEach((t) => pushed.current.delete(keyOf(t.kind, t.id)))
      setActivity('idle')
    }).catch(() => setActivity('error'))
    return pushing.current
  }, [sb, hh])

  // traer cambios del otro dispositivo
  const pull = useCallback(async () => {
    if (!sb || !hh) return
    await flush()
    const rows: Rec[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error: e } = await sb.from('records').select('kind, id, data, deleted').eq('household_id', hh.id).order('kind').order('id').range(from, from + 999)
      if (e) { setActivity('error'); return }
      rows.push(...(data as Rec[]))
      if (data.length < 1000) break
    }
    const p = plan(rows, pushed.current, toRecords(stateRef.current))
    for (const r of rows) { const k = keyOf(r.kind, r.id); r.deleted ? pushed.current.delete(k) : pushed.current.set(k, stable(r.data)) }
    if (p.upserts.length || p.deletes.length) dispatch({ t: 'applyRemote', upserts: p.upserts, deletes: p.deletes })
  }, [sb, hh, flush, dispatch])

  const pullVault = useCallback(async () => {
    if (!sb || !hh) return
    const { data } = await sb.from('vaults').select('envelope').eq('household_id', hh.id).maybeSingle()
    const remote = data?.envelope as VaultEnvelope | undefined
    const local = envRef.current
    if (remote && (!local || stable(local) !== stable(remote))) {
      if (local) localStorage.setItem('gastos.vault.backup', JSON.stringify(local)) // por las dudas
      adoptEnvelope(remote)
    } else if (!remote && local) {
      await sb.from('vaults').upsert({ household_id: hh.id, envelope: local })
    }
  }, [sb, hh, adoptEnvelope])

  // arranque: traer todo, marcar listo y escuchar en vivo
  useEffect(() => {
    if (!sb || !hh) return
    let alive = true
    void (async () => {
      setActivity('syncing')
      await pull(); await pullVault()
      if (!alive) return
      dispatch({ t: 'setMe', me: hh.person })
      setReady(true); setActivity('idle')
    })()
    const ch = sb.channel('hh-' + hh.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: `household_id=eq.${hh.id}` }, (p) => {
        const r = p.new as Partial<Rec> | undefined
        if (!r?.kind || !r.id) return
        const k = keyOf(r.kind, r.id)
        if (r.deleted) { pushed.current.delete(k); dispatch({ t: 'applyRemote', upserts: [], deletes: [{ kind: r.kind, id: r.id }] }) }
        else if (pushed.current.get(k) !== stable(r.data)) { pushed.current.set(k, stable(r.data)); dispatch({ t: 'applyRemote', upserts: [r as Rec], deletes: [] }) }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vaults', filter: `household_id=eq.${hh.id}` }, (p) => {
        const env = (p.new as { envelope?: VaultEnvelope }).envelope
        if (env && (!envRef.current || stable(env) !== stable(envRef.current))) adoptEnvelope(env)
      })
      .subscribe((st) => { if (st === 'SUBSCRIBED') void pull() }) // al reconectar, ponerse al día
    const onVisible = () => { if (document.visibilityState === 'visible') { void pull(); void pullVault() } }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    return () => { alive = false; document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', onVisible); void sb.removeChannel(ch) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb, hh])

  // cada cambio local -> subir (con una pequeña espera para agrupar)
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => void flush(), 400)
    return () => clearTimeout(t)
  }, [state, ready, flush])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(undefined); setNotice(undefined)
    try { await fn() } catch (e) { setError(msg(e)) } finally { setBusy(false) }
  }

  return useMemo<SyncApi>(() => ({
    status: !sb ? 'disabled' : !loaded ? 'loading' : !session ? 'signedout' : hh === undefined ? 'loading' : hh === null ? 'nohousehold' : 'ready',
    skipped, email: session?.user.email, inviteCode: hh?.code, person: hh?.person, busy, error, activity, recovering, notice,
    sendReset: (email) => run(async () => {
      const { error: e } = await sb!.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: window.location.origin })
      if (e) throw e
      setNotice('Listo. Si ese email tiene cuenta, te mandamos un enlace para elegir una contraseña nueva. Revisá también spam.')
    }),
    setNewPassword: (password) => run(async () => {
      const { error: e } = await sb!.auth.updateUser({ password }); if (e) throw e
      setRecovering(false)
      history.replaceState(null, '', window.location.pathname)
    }),
    signIn: (email, password) => run(async () => { const { error: e } = await sb!.auth.signInWithPassword({ email: email.trim().toLowerCase(), password }); if (e) throw e }),
    signUp: (email, password) => run(async () => {
      const { data, error: e } = await sb!.auth.signUp({ email: email.trim().toLowerCase(), password }); if (e) throw e
      if (!data.session) throw new Error('Tu proyecto de Supabase todavía pide confirmar el email. Desactivá “Confirm email” o revisá tu correo.')
    }),
    signOut: () => run(async () => { await sb!.auth.signOut(); setHh(undefined); setReady(false); pushed.current = new Map() }),
    createHousehold: () => run(async () => { const { error: e } = await sb!.rpc('create_household'); if (e) throw e; await loadHousehold() }),
    joinHousehold: (code) => run(async () => { const { error: e } = await sb!.rpc('join_household', { code }); if (e) throw e; await loadHousehold() }),
    skip: () => { localStorage.setItem(SKIP, '1'); setSkipped(true) },
    pushVault: (env) => { if (sb && hh) void sb.from('vaults').upsert({ household_id: hh.id, envelope: env }).then(({ error: e }) => e && setActivity('error')) },
    deleteVault: () => { if (sb && hh) void sb.from('vaults').delete().eq('household_id', hh.id) },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [sb, loaded, session, hh, skipped, busy, error, activity, recovering, notice, loadHousehold])
}
