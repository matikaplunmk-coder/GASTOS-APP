import { useRef, useState } from 'react'
import { uid, useApp } from '../store'
import { rateNote } from '../App'
import { fmtARS, parseAmount } from '../lib/format'
import { expensesToCSV, parseCSV } from '../lib/csv'
import { norm, suggestCategory } from '../lib/categorize'
import { todayISO } from '../lib/dates'
import { inYear, yearsOf } from '../lib/archive'
import { backupName, makeBackup, parseBackup, restoreInto, type Backup } from '../lib/backup'
import { Modal, useToast } from '../components/ui'
import type { Expense, Recurring } from '../types'

function download(name: string, text: string, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export default function SettingsView({ goCats }: { goCats: () => void }) {
  const { state, dispatch, refreshRate, rateLoading, vault, catById, sync } = useApp()
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [manual, setManual] = useState('')
  const [pwModal, setPwModal] = useState(false)
  const [accPw, setAccPw] = useState(false)
  const bfile = useRef<HTMLInputElement>(null)
  const [archive, setArchive] = useState(false)
  const [rec, setRec] = useState<Recurring | null>(null)
  const [pending, setPending] = useState<Backup | null>(null)
  const [lastBackup, setLastBackup] = useState(() => localStorage.getItem('gastos.lastBackup'))
  const daysSince = lastBackup ? Math.floor((Date.now() - new Date(lastBackup).getTime()) / 864e5) : null

  const downloadBackup = () => {
    download(backupName(), JSON.stringify(makeBackup(state, vault.envelope), null, 2), 'application/json')
    const now = new Date().toISOString(); localStorage.setItem('gastos.lastBackup', now); setLastBackup(now)
    toast.show('Copia descargada. Guardala en tu Drive o mail.')
  }
  const readBackup = async (f: File) => {
    try { setPending(parseBackup(await f.text())) } catch (e) { toast.show(e instanceof Error ? e.message : 'No se pudo leer el archivo') }
  }

  const importCSV = async (f: File) => {
    const rows = parseCSV(await f.text())
    const [head, ...body] = rows
    const idx = (k: string) => head.findIndex((h) => norm(h).startsWith(k))
    const [iF, iM, iD, iC, iQ] = [idx('fecha'), idx('monto'), idx('desc'), idx('cat'), idx('quien')]
    if (iF < 0 || iM < 0) return toast.show('El CSV necesita columnas “fecha” y “monto”')
    const out: Expense[] = []
    for (const r of body) {
      const date = r[iF]?.trim(); const amount = parseAmount(r[iM] ?? '')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(amount > 0)) continue
      const description = (iD >= 0 ? r[iD] : '')?.trim() || 'Gasto importado'
      const byName = iC >= 0 ? state.categories.find((c) => norm(c.name) === norm(r[iC] ?? '')) : undefined
      const categoryId = byName?.id ?? suggestCategory(description, state.categories, state.learned) ?? state.categories[state.categories.length - 1].id
      const who = iQ >= 0 && norm(r[iQ] ?? '') === norm(state.names.b) ? 'b' : 'a'
      out.push({ id: uid(), amount, description, categoryId, date, who, createdAt: Date.now() })
    }
    out.forEach((e) => dispatch({ t: 'addExpense', e }))
    toast.show(`${out.length} gastos importados`)
  }

  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <h1>Ajustes</h1>

      {sync.status !== 'disabled' && (
        <section className="card stack"><h2>☁️ Cuenta y sincronización</h2>
          {sync.status === 'ready' ? <>
            <div className="row between wrap"><div><div>{sync.email}</div><div className="small muted">{sync.activity === 'syncing' ? 'Sincronizando…' : sync.activity === 'error' ? '⚠️ No se pudo sincronizar (se reintenta solo)' : '✓ Sincronizado'}</div></div>
              <div className="row wrap"><button className="btn" onClick={() => setAccPw(true)}>Cambiar contraseña</button><button className="btn" onClick={() => void sync.signOut()}>Cerrar sesión</button></div></div>
            <div className="card" style={{ background: 'var(--surface-2)', boxShadow: 'none' }}>
              <div className="small muted">Código para invitar a tu pareja</div>
              <div className="row between"><b className="num" style={{ fontSize: '1.3rem', letterSpacing: '.08em' }}>{sync.inviteCode}</b>
                <button className="btn sm" onClick={() => { void navigator.clipboard?.writeText(sync.inviteCode ?? ''); toast.show('Código copiado') }}>Copiar</button></div>
              <div className="small muted" style={{ marginTop: 4 }}>Lo usa una sola vez, al crear su cuenta. Cuando entren los dos, ya no sirve.</div>
            </div>
          </> : <>
            <div className="small muted">Estás usando la app solo en este dispositivo. Iniciá sesión para sincronizar con tu pareja y con tus otros dispositivos.</div>
            <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => { localStorage.removeItem('gastos.skipAuth'); location.reload() }}>Iniciar sesión</button>
          </>}
        </section>
      )}

      <section className="card stack"><h2>Nosotros</h2>
        <div className="grid g2">
          {(['a', 'b'] as const).map((p) => <label key={p} className="field"><span>Persona {p === 'a' ? '1' : '2'}</span>
            <input className="input" value={state.names[p]} onChange={(e) => dispatch({ t: 'setNames', names: { ...state.names, [p]: e.target.value } })} /></label>)}
        </div>
        <div><div className="small muted" style={{ marginBottom: 6 }}>Este dispositivo es de…</div>
          <div className="seg">{(['a', 'b'] as const).map((p) => <button key={p} className={state.me === p ? 'on' : ''} onClick={() => dispatch({ t: 'setMe', me: p })}>{state.names[p]}</button>)}</div></div>
      </section>

      <section className="card stack"><h2>Tema</h2>
        <div className="seg" role="group" aria-label="Tema">
          {([['system', 'Automático'], ['light', '☀️ Claro'], ['dark', '🌙 Oscuro']] as const).map(([v, l]) => <button key={v} className={state.theme === v ? 'on' : ''} onClick={() => dispatch({ t: 'setTheme', theme: v })}>{l}</button>)}
        </div></section>

      <section className="card stack"><h2>Dólar blue</h2>
        <div className="row between wrap"><div><b className="num" style={{ fontSize: '1.4rem' }}>{fmtARS(state.rate.value)}</b><div className="small muted">{rateNote(state.rate)}</div></div>
          <button className="btn" onClick={refreshRate} disabled={rateLoading}>{rateLoading ? 'Actualizando…' : '↻ Actualizar ahora'}</button></div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); const v = parseAmount(manual); if (v > 0) { dispatch({ t: 'setRate', rate: { value: v, updatedAt: Date.now(), source: 'manual' } }); setManual('') } }}>
          <input className="input num" inputMode="decimal" placeholder="Poner un valor a mano (si no hay internet)" value={manual} onChange={(e) => setManual(e.target.value.replace(/[^\d.,]/g, ''))} /><button className="btn">Fijar</button></form>
        <div className="small muted">Se actualiza solo cada 15 minutos (fuente: dolarapi.com, precio de venta).</div></section>

      <section className="card stack"><h2>Gastos fijos</h2>
        {state.recurring.length === 0 ? <div className="small muted">Al cargar un gasto, tildá “Repetir todos los meses” (ej. alquiler) y aparece acá.</div> :
          <ul className="list">{state.recurring.map((r) => (
            <li key={r.id} role="button" tabIndex={0} style={{ cursor: 'pointer' }} aria-label={`Editar gasto fijo ${r.description}`}
              onClick={() => setRec(r)} onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && (k.preventDefault(), setRec(r))}>
              <div className="grow"><div>{catById(r.categoryId)?.icon} {r.description}</div><div className="small muted">día {r.dayOfMonth} de cada mes · {state.names[r.who]}</div></div>
              <b className="num">{fmtARS(r.amount)}</b><span className="muted" aria-hidden>✎</span></li>))}</ul>}
        <button className="btn" onClick={goCats} style={{ alignSelf: 'flex-start' }}>🏷️ Editar categorías</button></section>

      <section className="card stack"><h2>🛟 Copia de seguridad completa</h2>
        <div className="small muted">Un solo archivo con gastos, sueldos, categorías y gastos fijos. Los ahorros e inversiones van dentro, <b>cifrados</b>: sirven solo con tu clave.</div>
        <div className={'small ' + (daysSince === null || daysSince > 30 ? 'bad' : 'muted')}>
          {daysSince === null ? 'Todavía no hiciste ninguna copia en este dispositivo.' : daysSince === 0 ? 'Última copia: hoy.' : `Última copia: hace ${daysSince} día${daysSince === 1 ? '' : 's'}${daysSince > 30 ? ' — te conviene hacer una nueva.' : '.'}`}
        </div>
        <div className="row wrap">
          <button className="btn primary" onClick={downloadBackup}>⬇ Descargar copia completa</button>
          <button className="btn" onClick={() => bfile.current?.click()}>⬆ Restaurar desde una copia</button>
          <input ref={bfile} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void readBackup(f); e.target.value = '' }} />
        </div>
        <div className="small muted">El archivo muestra tus gastos y sueldos sin cifrar. Guardalo en un lugar privado.</div>
        <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
        <div className="small muted"><b>Archivar un año:</b> descarga ese año y después lo borra de la app para liberar espacio. Sirve cuando pasan varios años.</div>
        <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={!state.expenses.length} onClick={() => setArchive(true)}>🗄 Archivar un año…</button></section>

      <section className="card stack"><h2>Datos</h2>
        <div className="row wrap">
          <button className="btn" onClick={() => download(`gastos-${todayISO()}.csv`, expensesToCSV(state.expenses, state.categories, state.names))}>⬇ Exportar gastos (CSV)</button>
          <button className="btn" onClick={() => file.current?.click()}>⬆ Importar gastos (CSV)</button>
          <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCSV(f); e.target.value = '' }} />
        </div>
        <div className="small muted">Formato: <code>fecha,monto,descripcion,categoria,quien</code> (fecha AAAA-MM-DD). Funciona en Excel y Google Sheets.</div></section>

      <section className="card stack"><h2>🔒 Bóveda cifrada</h2>
        {vault.status === 'none' ? <div className="small muted">Todavía no creaste la bóveda. Se crea desde la pestaña “Ahorros”.</div> : (
          <div className="row wrap">
            {vault.status === 'unlocked' && <><button className="btn" onClick={() => setPwModal(true)}>Cambiar clave maestra</button><button className="btn" onClick={vault.lock}>Bloquear ahora</button></>}
            <button className="btn danger" onClick={() => { if (confirm(sync.status === 'ready' ? 'Esto BORRA ahorros e inversiones de TODOS los dispositivos, el tuyo y el de tu pareja, y no se puede deshacer. ¿Seguro?' : 'Esto BORRA ahorros e inversiones de este dispositivo y no se puede deshacer. ¿Seguro?')) vault.reset() }}>Borrar bóveda</button>
          </div>)}
        <div className="small muted">Se bloquea sola a los 5 minutos sin actividad.</div></section>

      <div className="small muted" style={{ textAlign: 'center' }}>
        Versión {__BUILD__} · sincronización: {sync.status === 'disabled' ? <b className="bad">NO configurada (faltan las claves de Supabase en esta versión)</b> : <b className="good">configurada</b>}
      </div>

      {rec && <RecurringModal rec={rec} onClose={() => setRec(null)} onDone={(m) => { setRec(null); toast.show(m) }} />}
      {archive && <ArchiveModal onBackup={downloadBackup} onClose={() => setArchive(false)} onDone={(m) => { setArchive(false); toast.show(m) }} />}
      {pending && (
        <Modal title="¿Restaurar esta copia?" onClose={() => setPending(null)}>
          <div className="stack">
            <p style={{ margin: 0 }}>Copia del <b>{pending.exportedAt ? new Date(pending.exportedAt).toLocaleString('es-AR') : 'fecha desconocida'}</b>:</p>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>{pending.data.expenses.length} gastos · {pending.data.incomes.length} sueldos cargados</li>
              <li>{pending.data.categories.length} categorías · {pending.data.recurring.length} gastos fijos</li>
              <li>Ahorros e inversiones: {pending.vault ? 'incluidos (cifrados)' : 'no incluidos'}</li>
            </ul>
            <p className="bad" style={{ margin: 0 }}><b>Esto reemplaza lo que hay ahora{sync.status === 'ready' ? ', en todos los dispositivos de la pareja' : ''}.</b> Lo que cargaste después de esa copia se pierde. Si dudás, descargá primero una copia de lo actual.</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setPending(null)}>Cancelar</button>
              <button className="btn primary" onClick={() => {
                dispatch({ t: 'replaceAll', state: restoreInto(state, pending) })
                if (pending.vault) vault.restore(pending.vault)
                setPending(null); toast.show('Copia restaurada')
              }}>Restaurar</button>
            </div>
          </div>
        </Modal>
      )}
      {accPw && <AccountPwModal onClose={() => setAccPw(false)} onDone={() => { setAccPw(false); toast.show('Contraseña actualizada') }} />}
      {pwModal && <PwModal onClose={() => setPwModal(false)} onDone={() => { setPwModal(false); toast.show('Clave actualizada') }} />}
      {toast.node}
    </div>
  )
}

function PwModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { vault } = useApp()
  const [a, setA] = useState(''); const [b, setB] = useState('')
  return (
    <Modal title="Cambiar clave maestra" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); await vault.changePassword(a); onDone() }}>
        <label className="field"><span>Nueva clave (mín. 8)</span><input className="input" type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /></label>
        <label className="field"><span>Repetir</span><input className="input" type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /></label>
        <div className="small muted">La clave de respaldo sigue siendo la misma.</div>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={a.length < 8 || a !== b}>Cambiar</button></div>
      </form>
    </Modal>
  )
}

function AccountPwModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { sync } = useApp()
  const [a, setA] = useState(''); const [show, setShow] = useState(false)
  return (
    <Modal title="Cambiar contraseña de la cuenta" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); await sync.setNewPassword(a); onDone() }}>
        <label className="field"><span>Contraseña nueva (mínimo 6)</span>
          <div className="row"><input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={a} onChange={(e) => setA(e.target.value)} />
            <button type="button" className="btn sm" onClick={() => setShow(!show)}>{show ? 'Ocultar' : 'Mostrar'}</button></div></label>
        <div className="small muted">Es la contraseña para entrar a la cuenta. No cambia la clave de la bóveda de ahorros.</div>
        {sync.error && <div className="small bad" role="alert">{sync.error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={a.length < 6 || sync.busy}>Cambiar</button></div>
      </form>
    </Modal>
  )
}

function ArchiveModal({ onBackup, onClose, onDone }: { onBackup: () => void; onClose: () => void; onDone: (m: string) => void }) {
  const { state, dispatch } = useApp()
  const years = yearsOf(state.expenses)
  const [year, setYear] = useState(years.find((y) => y < String(new Date().getFullYear())) ?? years[0])
  const [saved, setSaved] = useState(false)
  const [typed, setTyped] = useState('')
  const rows = inYear(state.expenses, year)
  const total = rows.reduce((a, e) => a + e.amount, 0)
  const current = year === String(new Date().getFullYear())
  const pick = (y: string) => { setYear(y); setSaved(false); setTyped('') }
  return (
    <Modal title="Archivar un año" onClose={onClose}>
      <div className="stack">
        <label className="field"><span>Año a archivar</span>
          <select className="input" value={year} onChange={(e) => pick(e.target.value)}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
        <div className="card" style={{ boxShadow: 'none', background: 'var(--surface-2)' }}><b>{rows.length} gastos</b> por <b className="num">{fmtARS(total)}</b></div>
        {current && <div className="small bad">⚠️ Es el año en curso: se borrarían también los gastos que cargaste hasta hoy.</div>}

        <div><div className="small" style={{ marginBottom: 6 }}><b>1.</b> Descargá y guardá el archivo (es obligatorio):</div>
          <div className="row wrap">
            <button className="btn" onClick={() => { onBackup(); setSaved(true) }}>⬇ Copia completa</button>
            <button className="btn" onClick={() => { download(`gastos-${year}.csv`, expensesToCSV(rows, state.categories, state.names)); setSaved(true) }}>⬇ Gastos {year} (CSV)</button>
          </div>
          {saved && <div className="small good" style={{ marginTop: 6 }}>✓ Descargado. Revisá que esté en tu carpeta de descargas.</div>}</div>

        <label className="field"><span><b>2.</b> Escribí <b>{year}</b> para confirmar</span>
          <input className="input" inputMode="numeric" value={typed} disabled={!saved} onChange={(e) => setTyped(e.target.value)} placeholder={saved ? year : 'Primero descargá el archivo'} /></label>
        <div className="small muted">Se borran de este dispositivo y de la nube (también del celu de tu pareja). Los sueldos, categorías y ahorros no se tocan. Para recuperar el año, usá “Restaurar desde una copia”, que reemplaza lo actual.</div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn primary" disabled={!saved || typed.trim() !== year || !rows.length} onClick={() => { dispatch({ t: 'archiveYear', year }); onDone(`Año ${year} archivado: ${rows.length} gastos borrados`) }}>Archivar y borrar</button>
        </div>
      </div>
    </Modal>
  )
}

function RecurringModal({ rec, onClose, onDone }: { rec: Recurring; onClose: () => void; onDone: (m: string) => void }) {
  const { state, dispatch } = useApp()
  const month = todayISO().slice(0, 7)
  const thisMonth = state.expenses.find((e) => e.recurringId === rec.id && e.date.startsWith(month))
  const [amount, setAmount] = useState(String(rec.amount))
  const [desc, setDesc] = useState(rec.description)
  const [cat, setCat] = useState(rec.categoryId)
  const [day, setDay] = useState(String(rec.dayOfMonth))
  const [who, setWho] = useState(rec.who)
  const [apply, setApply] = useState(true)
  const [removing, setRemoving] = useState(false)
  const [mode, setMode] = useState<'stop' | 'month' | 'all'>('stop')
  const generated = state.expenses.filter((e) => e.recurringId === rec.id)
  const value = parseAmount(amount); const d = Number(day)
  const valid = Number.isFinite(value) && value > 0 && Number.isInteger(d) && d >= 1 && d <= 31 && state.categories.some((c) => c.id === cat)
  if (removing) {
    const opts: { id: 'stop' | 'month' | 'all'; label: string; hint: string; show: boolean }[] = [
      { id: 'stop', label: 'Solo dejar de repetirlo', hint: 'Lo ya cargado se conserva, y desde el mes que viene no se genera más.', show: true },
      { id: 'month', label: 'Dejar de repetirlo y borrar el de este mes', hint: `Borra ${fmtARS(thisMonth?.amount ?? 0)} de este mes. Los meses anteriores quedan.`, show: !!thisMonth },
      { id: 'all', label: `Dejar de repetirlo y borrar los ${generated.length} gastos que generó`, hint: 'Borra todos los meses cargados desde este gasto fijo.', show: generated.length > 1 },
    ]
    return (
      <Modal title={`Quitar “${rec.description}”`} onClose={() => setRemoving(false)}>
        <div className="stack" role="radiogroup" aria-label="Qué hacer">
          {opts.filter((o) => o.show).map((o) => (
            <label key={o.id} className="card row" style={{ boxShadow: 'none', alignItems: 'flex-start', borderColor: mode === o.id ? 'var(--primary)' : undefined, cursor: 'pointer' }}>
              <input type="radio" name="mode" checked={mode === o.id} onChange={() => setMode(o.id)} style={{ marginTop: 4, accentColor: 'var(--primary)' }} />
              <span><b>{o.label}</b><br /><span className="small muted">{o.hint}</span></span>
            </label>
          ))}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => setRemoving(false)}>Volver</button>
            <button className="btn primary" onClick={() => {
              dispatch({ t: 'setRecurring', recurring: state.recurring.filter((x) => x.id !== rec.id) })
              const del = mode === 'all' ? generated : mode === 'month' && thisMonth ? [thisMonth] : []
              del.forEach((e) => dispatch({ t: 'deleteExpense', id: e.id }))
              onDone(del.length ? `Gasto fijo quitado y ${del.length} gasto${del.length === 1 ? '' : 's'} borrado${del.length === 1 ? '' : 's'}` : 'Gasto fijo quitado')
            }}>Quitar</button>
          </div>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title="Editar gasto fijo" onClose={onClose}>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault(); if (!valid) return
        const next = { ...rec, amount: value, description: desc.trim() || rec.description, categoryId: cat, dayOfMonth: d, who }
        dispatch({ t: 'setRecurring', recurring: state.recurring.map((x) => (x.id === rec.id ? next : x)) })
        if (apply && thisMonth) dispatch({ t: 'updateExpense', e: { ...thisMonth, amount: next.amount, description: next.description, categoryId: next.categoryId, who: next.who } })
        onDone('Gasto fijo actualizado')
      }}>
        <label className="field"><span>Monto mensual</span><input className="input num" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} /></label>
        <label className="field"><span>Descripción</span><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
        <div><div className="small muted" style={{ marginBottom: 6 }}>Categoría</div>
          <div className="chips" role="radiogroup" aria-label="Categoría">{state.categories.map((c) => <button type="button" key={c.id} role="radio" aria-checked={cat === c.id} className={'chip' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}><span aria-hidden>{c.icon}</span>{c.name}</button>)}</div></div>
        <div className="row wrap">
          <label className="field" style={{ width: 120 }}><span>Día del mes</span><input className="input num" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label>
          <div className="seg" role="group" aria-label="Quién paga" style={{ alignSelf: 'flex-end' }}>{(['a', 'b'] as const).map((p) => <button type="button" key={p} className={who === p ? 'on' : ''} onClick={() => setWho(p)}>{state.names[p]}</button>)}</div>
        </div>
        {thisMonth
          ? <label className="row"><input type="checkbox" checked={apply} onChange={(e) => setApply(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--primary)' }} /><span>Aplicar también al gasto de este mes ({fmtARS(thisMonth.amount)})</span></label>
          : <div className="small muted">Este mes todavía no se generó. El cambio se usa desde la próxima vez.</div>}
        <div className="small muted">Los meses anteriores no se modifican. Para corregir uno puntual, tocalo en la pestaña Gastos.</div>
        <div className="row between wrap">
          <button type="button" className="btn danger" onClick={() => setRemoving(true)}>🗑 Quitar</button>
          <div className="row"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!valid}>Guardar</button></div>
        </div>
      </form>
    </Modal>
  )
}
