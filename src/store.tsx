import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import type { Category, Expense, Income, PersonId, PublicState, Recurring, VaultData } from './types'
import { defaultState } from './lib/defaults'
import { learn } from './lib/categorize'
import { fetchBlue } from './lib/dolar'
import { addMonths, daysInMonth, monthOf, pad, todayISO } from './lib/dates'
import { createVault, saveVault, unlockVault, changePassword, openWithDek, type Unlocked, type VaultEnvelope } from './lib/crypto'
import { withoutYear } from './lib/archive'
import { applyRecords, type Kind, type Rec } from './sync/engine'
import { useSync, type SyncApi } from './sync/useSync'

const LS_STATE = 'gastos.state.v1'
const LS_VAULT = 'gastos.vault.v1'
export const uid = () => crypto.randomUUID()

type Action =
  | { t: 'addExpense'; e: Expense }
  | { t: 'updateExpense'; e: Expense }
  | { t: 'deleteExpense'; id: string }
  | { t: 'archiveYear'; year: string }
  | { t: 'learn'; text: string; categoryId: string }
  | { t: 'setCategories'; categories: Category[] }
  | { t: 'deleteCategory'; id: string; moveTo: string }
  | { t: 'reassign'; from: string; to: string }
  | { t: 'saveIncome'; income: Income }
  | { t: 'deleteIncome'; id: string }
  | { t: 'setNames'; names: Record<PersonId, string> }
  | { t: 'setMe'; me: PersonId }
  | { t: 'setTheme'; theme: PublicState['theme'] }
  | { t: 'setRate'; rate: PublicState['rate'] }
  | { t: 'setRecurring'; recurring: Recurring[] }
  | { t: 'replaceAll'; state: PublicState }
  | { t: 'materialize' }
  | { t: 'applyRemote'; upserts: Rec[]; deletes: { kind: Kind; id: string }[] }

function reducer(s: PublicState, a: Action): PublicState {
  switch (a.t) {
    case 'addExpense': return { ...s, expenses: [a.e, ...s.expenses] }
    case 'updateExpense': return { ...s, expenses: s.expenses.map((e) => (e.id === a.e.id ? a.e : e)) }
    case 'deleteExpense': return { ...s, expenses: s.expenses.filter((e) => e.id !== a.id) }
    case 'archiveYear': return { ...s, expenses: withoutYear(s.expenses, a.year) }
    case 'learn': return { ...s, learned: learn(s.learned, a.text, a.categoryId) }
    case 'setCategories': return { ...s, categories: a.categories }
    case 'deleteCategory': {
      const exp = s.expenses.map((e) => (e.categoryId === a.id ? { ...e, categoryId: a.moveTo } : e))
      const rec = s.recurring.map((r) => (r.categoryId === a.id ? { ...r, categoryId: a.moveTo } : r))
      const learned: PublicState['learned'] = {}
      for (const [w, m] of Object.entries(s.learned)) {
        const { [a.id]: _gone, ...rest } = m
        if (Object.keys(rest).length) learned[w] = rest
      }
      return { ...s, categories: s.categories.filter((c) => c.id !== a.id), expenses: exp, recurring: rec, learned }
    }
    case 'reassign':
      return { ...s, expenses: s.expenses.map((e) => (e.categoryId === a.from ? { ...e, categoryId: a.to } : e)) }
    case 'saveIncome':
      return { ...s, incomes: s.incomes.some((x) => x.id === a.income.id) ? s.incomes.map((x) => (x.id === a.income.id ? a.income : x)) : [...s.incomes, a.income] }
    case 'deleteIncome': return { ...s, incomes: s.incomes.filter((x) => x.id !== a.id) }
    case 'setNames': return { ...s, names: a.names }
    case 'setMe': return { ...s, me: a.me }
    case 'setTheme': return { ...s, theme: a.theme }
    case 'setRate': return { ...s, rate: a.rate }
    case 'setRecurring': return { ...s, recurring: a.recurring }
    case 'replaceAll': return a.state
    case 'materialize': return materializeRecurring(s)
    case 'applyRemote': return applyRecords(s, a.upserts, a.deletes)
  }
}

function load(): PublicState {
  try {
    const raw = localStorage.getItem(LS_STATE)
    if (raw) return { ...defaultState(), ...JSON.parse(raw) }
  } catch { /* estado corrupto: arrancamos limpio */ }
  return defaultState()
}

/** Genera los gastos fijos del mes en curso (y meses perdidos) si todavía no existen. */
export function materializeRecurring(s: PublicState, today = todayISO()): PublicState {
  const cur = monthOf(today)
  let expenses = s.expenses
  const recurring = s.recurring.map((r) => {
    let last = r.lastGenerated ?? addMonths(cur, -1)
    const add: Expense[] = []
    while (last < cur) {
      const m = addMonths(last, 1)
      const day = Math.min(r.dayOfMonth, daysInMonth(m))
      const date = `${m}-${pad(day)}`
      if (date <= today) add.push({ id: uid(), amount: r.amount, description: r.description, categoryId: r.categoryId, date, who: r.who, recurringId: r.id, createdAt: Date.now() })
      else break
      last = m
    }
    if (add.length) expenses = [...add, ...expenses]
    return add.length ? { ...r, lastGenerated: last } : r
  })
  return expenses === s.expenses ? s : { ...s, expenses, recurring }
}

export type VaultStatus = 'none' | 'locked' | 'unlocked'

interface Ctx {
  state: PublicState
  dispatch: (a: Action) => void
  catById: (id: string) => Category | undefined
  refreshRate: () => Promise<void>
  rateLoading: boolean
  sync: SyncApi
  vault: {
    status: VaultStatus
    data: VaultData | null
    envelope: VaultEnvelope | null
    restore: (env: VaultEnvelope) => void
    create: (password: string) => Promise<string>
    unlock: (secret: string) => Promise<void>
    lock: () => void
    update: (fn: (d: VaultData) => VaultData) => Promise<void>
    changePassword: (pw: string) => Promise<void>
    reset: () => void
  }
}
const C = createContext<Ctx>(null as never)
export const useApp = () => useContext(C)

const emptyVault = (): VaultData => ({
  investments: [
    { id: 'sp500', name: 'S&P 500', color: '#f97316' },
    { id: 'plazo', name: 'Plazo fijo', color: '#2563eb' },
  ],
  contributions: [],
  valuations: [],
})

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => materializeRecurring(load()))
  const [rateLoading, setRateLoading] = useState(false)

  useEffect(() => { localStorage.setItem(LS_STATE, JSON.stringify(state)) }, [state])

  // si la app quedó abierta y cambió el mes, generar los gastos fijos nuevos
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') dispatch({ t: 'materialize' }) }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  const refreshRate = useCallback(async () => {
    setRateLoading(true)
    try {
      const r = await fetchBlue()
      dispatch({ t: 'setRate', rate: { ...r, source: 'online' } })
    } catch { /* sin conexión: seguimos con el último valor */ }
    finally { setRateLoading(false) }
  }, [])

  useEffect(() => {
    const stale = Date.now() - state.rate.updatedAt > 10 * 60_000
    if (stale) void refreshRate()
    const id = setInterval(() => void refreshRate(), 15 * 60_000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // tema
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = state.theme === 'dark' || (state.theme === 'system' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0c0a09' : '#f97316')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [state.theme])

  // bóveda cifrada
  const [envelope, setEnvelope] = useState<VaultEnvelope | null>(() => {
    try { const r = localStorage.getItem(LS_VAULT); return r ? (JSON.parse(r) as VaultEnvelope) : null } catch { return null }
  })
  const unlocked = useRef<Unlocked | null>(null)
  const [data, setData] = useState<VaultData | null>(null)
  const status: VaultStatus = !envelope ? 'none' : data ? 'unlocked' : 'locked'

  const syncRef = useRef<SyncApi | null>(null)
  const persist = (env: VaultEnvelope) => { localStorage.setItem(LS_VAULT, JSON.stringify(env)); setEnvelope(env); syncRef.current?.pushVault(env) }
  // el otro dispositivo guardó cambios en la bóveda: re-leerlos con la clave que ya tenemos
  const adoptEnvelope = useCallback(async (env: VaultEnvelope) => {
    localStorage.setItem(LS_VAULT, JSON.stringify(env)); setEnvelope(env)
    if (unlocked.current) {
      try { const d = await openWithDek(env, unlocked.current.dekRaw); unlocked.current = { ...unlocked.current, data: d }; setData(d) }
      catch { unlocked.current = null; setData(null) } // distinta clave de datos: hay que desbloquear de nuevo
    }
  }, [])
  const sync = useSync({ state, dispatch, envelope, adoptEnvelope })
  syncRef.current = sync


  const vault = useMemo<Ctx['vault']>(() => ({
    status, data, envelope,
    restore: (env) => { localStorage.setItem('gastos.vault.beforeRestore', localStorage.getItem(LS_VAULT) ?? ''); unlocked.current = null; setData(null); persist(env) },
    create: async (password) => {
      const { envelope: env, recoveryKey, unlocked: u } = await createVault(password, emptyVault())
      unlocked.current = u; persist(env); setData(u.data)
      return recoveryKey
    },
    unlock: async (secret) => {
      if (!envelope) throw new Error('no vault')
      const u = await unlockVault(envelope, secret)
      unlocked.current = u; setData(u.data)
    },
    lock: () => { unlocked.current = null; setData(null) },
    update: async (fn) => {
      if (!unlocked.current || !envelope) return
      unlocked.current = { ...unlocked.current, data: fn(unlocked.current.data) }
      persist(await saveVault(envelope, unlocked.current))
      setData(unlocked.current.data)
    },
    changePassword: async (pw) => {
      if (!unlocked.current || !envelope) return
      persist(await changePassword(envelope, unlocked.current, pw))
    },
    reset: () => { sync.deleteVault(); localStorage.removeItem(LS_VAULT); unlocked.current = null; setEnvelope(null); setData(null) },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [status, data, envelope, sync])

  // autobloqueo a los 5 min sin actividad
  useEffect(() => {
    if (status !== 'unlocked') return
    let t = setTimeout(vault.lock, 5 * 60_000)
    const reset = () => { clearTimeout(t); t = setTimeout(vault.lock, 5 * 60_000) }
    const ev = ['pointerdown', 'keydown']
    ev.forEach((e) => window.addEventListener(e, reset))
    return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, reset)) }
  }, [status, vault.lock])

  const catById = useCallback((id: string) => state.categories.find((c) => c.id === id), [state.categories])
  const value = useMemo(() => ({ state, dispatch, catById, refreshRate, rateLoading, vault, sync }), [state, catById, refreshRate, rateLoading, vault, sync])
  return <C.Provider value={value}>{children}</C.Provider>
}

export type { Income }
