import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { uid, useApp } from '../store'
import { addMonths, monthLabel, monthOf, todayISO } from '../lib/dates'
import { fmtARS, fmtCompact, fmtPct, fmtUSD, parseAmount } from '../lib/format'
import { sum } from '../lib/stats'
import { Modal, useToast } from '../components/ui'
import type { Income, PersonId } from '../types'

export const monthBalance = (s: ReturnType<typeof useApp>['state'], ym: string) => {
  const income = s.incomes.filter((i) => i.month === ym).reduce((a, i) => a + i.amount, 0)
  const spent = sum(s.expenses.filter((e) => e.date.startsWith(ym)))
  return { income, spent, saving: income - spent }
}

const monthName = (ym: string) => monthLabel(ym).split(' ')[0]

export default function BalanceView() {
  const { state, dispatch } = useApp()
  const [ym, setYm] = useState(monthOf(todayISO()))
  const [editing, setEditing] = useState<{ income?: Income; who?: PersonId; amount?: number; note?: string } | null>(null)
  const toast = useToast()

  const entries = state.incomes.filter((i) => i.month === ym).sort((a, b) => a.who.localeCompare(b.who))
  const lastKnown = (who: PersonId) => [...state.incomes].filter((i) => i.who === who && i.month < ym).sort((a, b) => b.month.localeCompare(a.month))[0]
  const b = monthBalance(state, ym)
  const usd = state.rate.value
  const rate = b.income > 0 ? b.saving / b.income : null
  const prevName = monthName(addMonths(ym, -1))

  const hist = Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(ym, i - 5)
    const x = monthBalance(state, m)
    return { label: monthLabel(m, true), Ingresos: x.income, Gastos: x.spent, Ahorro: Math.max(0, x.saving) }
  })

  return (
    <div className="stack">
      <div className="page-head"><h1>Balance</h1>
        <div className="row">
          <button className="btn sm" onClick={() => setYm(addMonths(ym, -1))} aria-label="Mes anterior">‹</button>
          <b style={{ textTransform: 'capitalize', minWidth: 130, textAlign: 'center' }}>{monthLabel(ym)}</b>
          <button className="btn sm" disabled={ym >= monthOf(todayISO())} onClick={() => setYm(addMonths(ym, 1))} aria-label="Mes siguiente">›</button>
        </div>
      </div>

      <div className="card hero kpi">
        <div className="label muted">Ahorro del mes</div>
        <div className="value num">{fmtARS(b.saving)}</div>
        <div className="sub">≈ {fmtUSD(b.saving / usd)} al blue de {fmtARS(usd)}{rate !== null && <> · ahorran el <b>{fmtPct(rate)}</b> de lo que cobraron</>}</div>
      </div>

      <div className="grid g2">
        <section className="card stack">
          <div className="row between"><h2>Ingresos cobrados en {monthName(ym)}</h2></div>
          <p className="small muted" style={{ margin: 0 }}>Cargá la plata en el mes en que <b>la cobrás</b>. Por ejemplo, el sueldo de {prevName} que cobraste en {monthName(ym)}, y aclará a qué corresponde.</p>

          {entries.length === 0 ? <div className="empty" style={{ padding: 12 }}>Todavía no cargaste ingresos de este mes.</div> : (
            <ul className="list">
              {entries.map((i) => (
                <li key={i.id} role="button" tabIndex={0} style={{ cursor: 'pointer' }} aria-label={`Editar ${i.note || 'sueldo'} de ${state.names[i.who]}`}
                  onClick={() => setEditing({ income: i })} onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && (k.preventDefault(), setEditing({ income: i }))}>
                  <div className="grow"><div className="ellipsis">{i.note || 'Sueldo'}</div><div className="small muted">{state.names[i.who]}</div></div>
                  <b className="num">{fmtARS(i.amount)}</b><span className="muted" aria-hidden>✎</span>
                </li>
              ))}
            </ul>
          )}

          <div className="chips">
            {(['a', 'b'] as const).filter((p) => !entries.some((i) => i.who === p) && lastKnown(p)).map((p) => {
              const last = lastKnown(p)!
              return <button key={p} className="chip" onClick={() => setEditing({ who: p, amount: last.amount, note: `Sueldo de ${prevName}` })}>↻ Repetir sueldo de {state.names[p]} ({fmtARS(last.amount)})</button>
            })}
          </div>
          <button className="btn primary" onClick={() => setEditing({ note: `Sueldo de ${prevName}` })}>+ Agregar ingreso</button>

          <div className="row between"><span className="muted">Ingreso total</span><b className="num">{fmtARS(b.income)}</b></div>
          <div className="row between"><span className="muted">En dólares</span><b className="num">{fmtUSD(b.income / usd)}</b></div>
        </section>

        <section className="card stack">
          <h2>Cuentas del mes</h2>
          <div className="row between"><span>Ingresos</span><b className="num good">+ {fmtARS(b.income)}</b></div>
          <div className="row between"><span>Gastos</span><b className="num bad">− {fmtARS(b.spent)}</b></div>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <div className="row between"><b>Queda para ahorrar</b><b className="num">{fmtARS(b.saving)}</b></div>
          {b.saving < 0 && <div className="badge" style={{ background: 'var(--bad)', color: '#fff' }}>Gastaron más de lo que cobraron</div>}
          {b.income === 0 && <div className="small muted">Cargá los ingresos para calcular el ahorro.</div>}
        </section>
      </div>

      <section className="card">
        <h2>Últimos 6 meses</h2>
        <div style={{ height: 240, marginTop: 8 }}>
          <ResponsiveContainer>
            <BarChart data={hist} margin={{ left: -10, right: 4 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted)" />
              <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} fontSize={12} width={48} stroke="var(--muted)" />
              <Tooltip formatter={(v) => fmtARS(Number(v))} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }} cursor={{ fill: 'var(--surface-2)' }} />
              <Legend />
              <Bar dataKey="Ingresos" fill="#a8a29e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Gastos" fill="#ea580c" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Ahorro" fill="#16a34a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {editing && <IncomeModal ym={ym} init={editing} onClose={() => setEditing(null)}
        onDeleted={(x) => toast.show('Ingreso eliminado', 'Deshacer', () => dispatch({ t: 'saveIncome', income: x }))} />}
      {toast.node}
    </div>
  )
}

function IncomeModal({ ym, init, onClose, onDeleted }: { ym: string; init: { income?: Income; who?: PersonId; amount?: number; note?: string }; onClose: () => void; onDeleted: (i: Income) => void }) {
  const { state, dispatch } = useApp()
  const cur = init.income
  const [who, setWho] = useState<PersonId>(cur?.who ?? init.who ?? state.me)
  const [amount, setAmount] = useState(cur ? String(cur.amount) : init.amount ? String(init.amount) : '')
  const [note, setNote] = useState(cur?.note ?? init.note ?? '')
  const value = parseAmount(amount)
  const valid = Number.isFinite(value) && value > 0
  const prevName = monthName(addMonths(ym, -1))
  const suggestions = [`Sueldo de ${prevName}`, `Sueldo de ${monthName(ym)}`, 'Aguinaldo', 'Extra']

  return (
    <Modal title={cur ? 'Editar ingreso' : 'Agregar ingreso'} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!valid) return
        dispatch({ t: 'saveIncome', income: { id: cur?.id ?? uid(), month: ym, who, amount: value, note: note.trim() || undefined } }); onClose() }}>
        <div className="seg" role="group" aria-label="De quién" style={{ alignSelf: 'flex-start' }}>
          {(['a', 'b'] as const).map((p) => <button type="button" key={p} className={who === p ? 'on' : ''} onClick={() => setWho(p)}>{state.names[p]}</button>)}
        </div>
        <label className="field"><span>Monto cobrado (neto, en pesos)</span>
          <input className="input num" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="$ 0" /></label>
        <label className="field"><span>¿A qué corresponde?</span>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: Sueldo de noviembre" /></label>
        <div className="chips">{suggestions.map((s) => <button type="button" key={s} className={'chip' + (note === s ? ' on' : '')} onClick={() => setNote(s)}>{s}</button>)}</div>
        <div className="small muted">Cuenta como ingreso de <b style={{ textTransform: 'capitalize' }}>{monthLabel(ym)}</b>, el mes en que lo cobraste.</div>
        <div className="row between wrap">
          {cur ? <button type="button" className="btn danger" onClick={() => { dispatch({ t: 'deleteIncome', id: cur.id }); onDeleted(cur); onClose() }}>🗑 Eliminar</button> : <span />}
          <div className="row"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!valid}>Guardar</button></div>
        </div>
      </form>
    </Modal>
  )
}
