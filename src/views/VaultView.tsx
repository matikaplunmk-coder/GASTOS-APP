import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useApp, uid } from '../store'
import { addMonths, monthLabel, monthOf, todayISO } from '../lib/dates'
import { fmtARS, fmtCompact, fmtUSD, parseAmount } from '../lib/format'
import { Modal, ChartTip, useToast } from '../components/ui'
import { monthBalance } from './BalanceView'
import { palette } from '../lib/defaults'
import type { Investment } from '../types'

const SAVINGS: Investment = { id: 'savings', name: 'Ahorro (efectivo / cuenta)', color: '#a8a29e' }

export default function VaultView() {
  const { vault } = useApp()
  // la clave de respaldo vive acá: al crear la bóveda el estado pasa a "desbloqueada" y Setup se desmonta
  const [rec, setRec] = useState<string | null>(null)
  if (rec) return <Recovery code={rec} onDone={() => setRec(null)} />
  if (vault.status === 'none') return <Setup onCreated={setRec} />
  if (vault.status === 'locked') return <Locked />
  return <Open />
}

function Recovery({ code: rec, onDone }: { code: string; onDone: () => void }) {
  return (
    <div className="card lock" style={{ maxWidth: 520, margin: '0 auto' }}>
      <div className="big">🔑</div><h1>Guardá tu clave de respaldo</h1>
      <p className="muted">Si olvidan la clave maestra, esta es la <b>única</b> forma de recuperar sus ahorros. Nadie más puede ayudarlos: los datos están cifrados. Anótenla en un lugar seguro, fuera de este celu.</p>
      <div className="card num" style={{ fontSize: '1.3rem', letterSpacing: '.08em', fontWeight: 700, background: 'var(--soft)' }}>{rec}</div>
      <div className="row wrap" style={{ justifyContent: 'center', marginTop: 14 }}>
        <button className="btn" onClick={() => navigator.clipboard?.writeText(rec)}>Copiar</button>
        <button className="btn primary" onClick={onDone}>Ya la guardé</button>
      </div>
    </div>
  )
}

function Setup({ onCreated }: { onCreated: (code: string) => void }) {
  const { vault } = useApp()
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = pw.length >= 8 && pw === pw2
  return (
    <form className="card stack" style={{ maxWidth: 480, margin: '0 auto' }} onSubmit={async (e) => { e.preventDefault(); setBusy(true); onCreated(await vault.create(pw)); setBusy(false) }}>
      <div className="lock"><div className="big">🔒</div><h1>Ahorros e inversiones</h1>
        <p className="muted">Esta sección se cifra en el dispositivo con una clave maestra (AES‑256). Sin la clave, nadie puede leerla, ni siquiera el servidor.</p></div>
      <label className="field"><span>Clave maestra (mínimo 8 caracteres)</span><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      <label className="field"><span>Repetir clave</span><input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
      {pw2 && pw !== pw2 && <div className="small bad">Las claves no coinciden.</div>}
      <button className="btn primary" disabled={!ok || busy}>{busy ? 'Cifrando…' : 'Crear bóveda cifrada'}</button>
    </form>
  )
}

function Locked() {
  const { vault } = useApp()
  const [s, setS] = useState(''); const [err, setErr] = useState(false); const [busy, setBusy] = useState(false)
  return (
    <form className="card stack" style={{ maxWidth: 420, margin: '0 auto' }} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr(false)
      try { await vault.unlock(s) } catch { setErr(true) }
      setBusy(false)
    }}>
      <div className="lock"><div className="big">🔒</div><h1>Bóveda bloqueada</h1><p className="muted">Ingresá la clave maestra (o la clave de respaldo).</p></div>
      <input className="input" type="password" autoFocus autoComplete="current-password" value={s} onChange={(e) => setS(e.target.value)} aria-label="Clave maestra" />
      {err && <div className="small bad" role="alert">Clave incorrecta.</div>}
      <button className="btn primary" disabled={!s || busy}>{busy ? 'Desbloqueando…' : 'Desbloquear'}</button>
    </form>
  )
}

function Open() {
  const { state, vault } = useApp()
  const data = vault.data!
  const toast = useToast()
  const [ym, setYm] = useState(monthOf(todayISO()))
  const [modal, setModal] = useState<'alloc' | 'value' | 'inv' | null>(null)
  const usd = state.rate.value
  const all = useMemo(() => [SAVINGS, ...data.investments], [data.investments])
  const invById = (id: string) => all.find((i) => i.id === id)

  const contributed = (id: string) => data.contributions.filter((c) => c.investmentId === id).reduce((a, c) => a + c.amount, 0)
  const currentValue = (id: string) => {
    const v = data.valuations.filter((v) => v.investmentId === id).sort((a, b) => b.date.localeCompare(a.date))[0]
    return v ? v.value : contributed(id)
  }
  const rows = all.map((i) => ({ ...i, put: contributed(i.id), now: currentValue(i.id) })).filter((r) => r.put > 0 || r.now > 0 || r.id !== 'savings')
  const totalPut = rows.reduce((a, r) => a + r.put, 0)
  const totalNow = rows.reduce((a, r) => a + r.now, 0)
  const invested = rows.filter((r) => r.id !== 'savings').reduce((a, r) => a + r.now, 0)
  const gain = totalNow - totalPut

  const month = monthBalance(state, ym)
  const allocated = data.contributions.filter((c) => c.month === ym).reduce((a, c) => a + c.amount, 0)
  const pending = Math.max(0, month.saving - allocated)

  // acumulado por mes (aportes)
  const evol = useMemo(() => {
    const months = [...new Set(data.contributions.map((c) => c.month))].sort()
    if (!months.length) return []
    const first = months[0]; const last = monthOf(todayISO()) > months[months.length - 1] ? monthOf(todayISO()) : months[months.length - 1]
    const out: { label: string; Ahorro: number; Invertido: number }[] = []
    let ah = 0, inv = 0
    for (let m = first; m <= last; m = addMonths(m, 1)) {
      for (const c of data.contributions.filter((c) => c.month === m)) c.investmentId === 'savings' ? (ah += c.amount) : (inv += c.amount)
      out.push({ label: monthLabel(m, true), Ahorro: ah, Invertido: inv })
    }
    return out
  }, [data.contributions])

  return (
    <div className="stack">
      <div className="page-head"><h1>Ahorros e inversiones</h1>
        <div className="row"><span className="badge">🔒 cifrado</span><button className="btn sm" onClick={vault.lock}>Bloquear</button></div></div>

      <div className="grid g3">
        <div className="card hero kpi"><div className="label muted">Patrimonio total</div><div className="value num">{fmtARS(totalNow)}</div><div className="sub">≈ {fmtUSD(totalNow / usd)}</div></div>
        <div className="card kpi"><div className="label">Aportado</div><div className="value num">{fmtARS(totalPut)}</div><div className="sub">{fmtUSD(totalPut / usd)}</div></div>
        <div className="card kpi"><div className="label">Resultado</div><div className={'value num ' + (gain >= 0 ? 'good' : 'bad')}>{gain >= 0 ? '+' : ''}{fmtARS(gain)}</div><div className="sub">Invertido hoy: {fmtARS(invested)}</div></div>
      </div>

      <section className="card stack">
        <div className="row between wrap"><h2>Repartir el ahorro del mes</h2>
          <div className="row"><button className="btn sm" onClick={() => setYm(addMonths(ym, -1))} aria-label="Mes anterior">‹</button><b style={{ textTransform: 'capitalize' }}>{monthLabel(ym)}</b>
            <button className="btn sm" disabled={ym >= monthOf(todayISO())} onClick={() => setYm(addMonths(ym, 1))} aria-label="Mes siguiente">›</button></div></div>
        <div className="grid g3">
          <div><div className="small muted">Ahorro calculado</div><b className="num">{fmtARS(month.saving)}</b></div>
          <div><div className="small muted">Ya repartido</div><b className="num">{fmtARS(allocated)}</b></div>
          <div><div className="small muted">Sin asignar</div><b className="num">{fmtARS(pending)}</b></div>
        </div>
        <div className="row wrap">
          <button className="btn primary" onClick={() => setModal('alloc')}>+ Asignar dinero</button>
          <button className="btn" onClick={() => setModal('value')}>Actualizar valores</button>
          <button className="btn" onClick={() => setModal('inv')}>Mis inversiones</button>
        </div>
        {month.income === 0 && <div className="small muted">Tip: cargá los sueldos en “Balance” para calcular el ahorro automáticamente.</div>}
      </section>

      <div className="grid g-main">
        <section className="card"><h2>Acumulado</h2>
          {evol.length < 1 ? <div className="empty">Cuando asignes dinero, vas a ver la evolución acá.</div> : (
            <div style={{ height: 240, marginTop: 8 }}><ResponsiveContainer><AreaChart data={evol} margin={{ left: -10 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted)" />
              <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} fontSize={12} width={48} stroke="var(--muted)" />
              <Tooltip formatter={(v) => fmtARS(Number(v))} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }} />
              <Area type="monotone" dataKey="Ahorro" stackId="1" stroke="#a8a29e" fill="#a8a29e" fillOpacity={0.45} />
              <Area type="monotone" dataKey="Invertido" stackId="1" stroke="#f97316" fill="#f97316" fillOpacity={0.6} />
            </AreaChart></ResponsiveContainer></div>)}
        </section>
        <section className="card"><h2>Distribución actual</h2>
          {totalNow <= 0 ? <div className="empty">Sin datos.</div> : (
            <div style={{ height: 240 }}><ResponsiveContainer><PieChart>
              <Pie data={rows.filter((r) => r.now > 0)} dataKey="now" nameKey="name" innerRadius="58%" outerRadius="90%" paddingAngle={2} stroke="none">
                {rows.filter((r) => r.now > 0).map((r) => <Cell key={r.id} fill={r.color} />)}
              </Pie><Tooltip content={<ChartTip fmt={fmtARS} />} /></PieChart></ResponsiveContainer></div>)}
        </section>
      </div>

      <section className="card"><h2>Detalle por instrumento</h2>
        <div style={{ overflowX: 'auto' }}><table className="t"><thead><tr><th>Instrumento</th><th className="right">Aportado</th><th className="right">Valor hoy</th><th className="right">Resultado</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td><span style={{ color: r.color }}>●</span> {r.name}</td><td className="right num">{fmtARS(r.put)}</td><td className="right num">{fmtARS(r.now)}</td>
            <td className={'right num ' + (r.now - r.put >= 0 ? 'good' : 'bad')}>{r.now - r.put >= 0 ? '+' : ''}{fmtARS(r.now - r.put)}</td></tr>)}</tbody></table></div>
      </section>

      <section className="card"><h2>Movimientos</h2>
        {data.contributions.length === 0 ? <div className="empty">Sin movimientos todavía.</div> : (
          <ul className="list">{[...data.contributions].sort((a, b) => b.month.localeCompare(a.month)).map((c) => (
            <li key={c.id}><div className="grow"><div>{invById(c.investmentId)?.name ?? 'Eliminada'}</div><div className="small muted" style={{ textTransform: 'capitalize' }}>{monthLabel(c.month)}{c.note ? ` · ${c.note}` : ''} · dólar {fmtARS(c.usdRate)}</div></div>
              <div className="right"><b className="num">{fmtARS(c.amount)}</b><div className="small muted num">{fmtUSD(c.amount / c.usdRate)}</div></div>
              <button className="btn ghost sm" aria-label="Borrar movimiento" onClick={() => { const old = c; void vault.update((d) => ({ ...d, contributions: d.contributions.filter((x) => x.id !== c.id) })); toast.show('Movimiento borrado', 'Deshacer', () => void vault.update((d) => ({ ...d, contributions: [...d.contributions, old] }))) }}>✕</button></li>))}</ul>)}
      </section>

      {modal === 'alloc' && <AllocModal ym={ym} pending={pending} all={all} onClose={() => setModal(null)} />}
      {modal === 'value' && <ValueModal rows={rows} onClose={() => setModal(null)} />}
      {modal === 'inv' && <InvModal onClose={() => setModal(null)} />}
      {toast.node}
    </div>
  )
}

function AllocModal({ ym, pending, all, onClose }: { ym: string; pending: number; all: Investment[]; onClose: () => void }) {
  const { vault, state } = useApp()
  const [inv, setInv] = useState(all[1]?.id ?? 'savings')
  const [amt, setAmt] = useState(pending ? String(Math.round(pending / 2)) : '')
  const [note, setNote] = useState('')
  const n = parseAmount(amt)
  return (
    <Modal title="Asignar dinero" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); await vault.update((d) => ({ ...d, contributions: [...d.contributions, { id: uid(), month: ym, investmentId: inv, amount: n, usdRate: state.rate.value, note: note.trim() || undefined }] })); onClose() }}>
        <p className="small muted" style={{ margin: 0 }}>Sin asignar este mes: <b>{fmtARS(pending)}</b>. Ej.: la mitad al S&P 500 y la otra mitad queda como ahorro.</p>
        <label className="field"><span>Destino</span><select className="input" value={inv} onChange={(e) => setInv(e.target.value)}>{all.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="field"><span>Monto en pesos</span><input className="input num" inputMode="decimal" autoFocus value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.,]/g, ''))} /></label>
        <div className="row wrap">{[0.25, 0.5, 1].map((p) => <button type="button" key={p} className="btn sm" onClick={() => setAmt(String(Math.round(pending * p)))}>{p * 100}% de lo pendiente</button>)}</div>
        <label className="field"><span>Nota (opcional)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="small muted">≈ {fmtUSD((Number.isFinite(n) ? n : 0) / state.rate.value, true)} al blue</div>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!(n > 0)}>Guardar</button></div>
      </form>
    </Modal>
  )
}

function ValueModal({ rows, onClose }: { rows: { id: string; name: string; now: number }[]; onClose: () => void }) {
  const { vault } = useApp()
  const list = rows.filter((r) => r.id !== 'savings')
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(list.map((r) => [r.id, String(Math.round(r.now))])))
  return (
    <Modal title="Valor actual de cada inversión" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault()
        await vault.update((d) => ({ ...d, valuations: [...d.valuations.filter((v) => !(v.date === todayISO() && vals[v.investmentId] !== undefined)), ...list.map((r) => ({ investmentId: r.id, value: parseAmount(vals[r.id]), date: todayISO() })).filter((v) => Number.isFinite(v.value))] }))
        onClose()
      }}>
        <p className="small muted" style={{ margin: 0 }}>Poné cuánto vale hoy cada una (en pesos). Lo ves en tu broker o banco.</p>
        {list.length === 0 && <div className="empty">Todavía no hay inversiones.</div>}
        {list.map((r) => <label key={r.id} className="field"><span>{r.name}</span><input className="input num" inputMode="decimal" value={vals[r.id] ?? ''} onChange={(e) => setVals({ ...vals, [r.id]: e.target.value.replace(/[^\d.,]/g, '') })} /></label>)}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary">Guardar</button></div>
      </form>
    </Modal>
  )
}

function InvModal({ onClose }: { onClose: () => void }) {
  const { vault } = useApp()
  const [name, setName] = useState('')
  const invs = vault.data!.investments
  return (
    <Modal title="Mis inversiones" onClose={onClose}>
      <ul className="list">{invs.map((i) => <li key={i.id}><span style={{ color: i.color }}>●</span><span className="grow">{i.name}</span>
        <button className="btn ghost sm danger" onClick={() => { if (confirm(`¿Quitar “${i.name}” de la lista? Los movimientos ya cargados se conservan.`)) void vault.update((d) => ({ ...d, investments: d.investments.filter((x) => x.id !== i.id) })) }}>Quitar</button></li>)}</ul>
      <form className="row" style={{ marginTop: 12 }} onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; await vault.update((d) => ({ ...d, investments: [...d.investments, { id: uid(), name: name.trim(), color: palette[(d.investments.length + 2) % palette.length] }] })); setName('') }}>
        <input className="input" placeholder="Nueva inversión (ej: Bitcoin, CEDEARs)" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn primary">Agregar</button>
      </form>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><button className="btn" onClick={onClose}>Cerrar</button></div>
    </Modal>
  )
}
