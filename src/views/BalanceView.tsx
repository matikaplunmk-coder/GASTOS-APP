import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useApp } from '../store'
import { addMonths, monthLabel, monthOf, todayISO } from '../lib/dates'
import { fmtARS, fmtCompact, fmtPct, fmtUSD, parseAmount } from '../lib/format'
import { sum } from '../lib/stats'
import type { PersonId } from '../types'

export const monthBalance = (s: ReturnType<typeof useApp>['state'], ym: string) => {
  const income = s.incomes.filter((i) => i.month === ym).reduce((a, i) => a + i.amount, 0)
  const spent = sum(s.expenses.filter((e) => e.date.startsWith(ym)))
  return { income, spent, saving: income - spent }
}

export default function BalanceView() {
  const { state, dispatch } = useApp()
  const [ym, setYm] = useState(monthOf(todayISO()))
  const incomeOf = (who: PersonId) => state.incomes.find((i) => i.month === ym && i.who === who)?.amount ?? 0
  const lastKnown = (who: PersonId) => [...state.incomes].filter((i) => i.who === who && i.month < ym).sort((a, b) => b.month.localeCompare(a.month))[0]?.amount

  const b = monthBalance(state, ym)
  const usd = state.rate.value
  const rate = b.income > 0 ? b.saving / b.income : null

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
        <div className="sub">≈ {fmtUSD(b.saving / usd)} al blue de {fmtARS(usd)}{rate !== null && <> · ahorran el <b>{fmtPct(rate)}</b> de lo que ganan</>}</div>
      </div>

      <div className="grid g2">
        <section className="card stack">
          <h2>Sueldos netos</h2>
          {(['a', 'b'] as const).map((p) => (
            <IncomeField key={p + ym} name={state.names[p]} value={incomeOf(p)} suggestion={lastKnown(p)} onSave={(amount) => dispatch({ t: 'setIncome', month: ym, who: p, amount })} />
          ))}
          <div className="row between"><span className="muted">Ingreso total</span><b className="num">{fmtARS(b.income)}</b></div>
          <div className="row between"><span className="muted">En dólares</span><b className="num">{fmtUSD(b.income / usd)}</b></div>
        </section>

        <section className="card stack">
          <h2>Cuentas del mes</h2>
          <div className="row between"><span>Ingresos</span><b className="num good">+ {fmtARS(b.income)}</b></div>
          <div className="row between"><span>Gastos</span><b className="num bad">− {fmtARS(b.spent)}</b></div>
          <hr style={{ border: 0, borderTop: '1px solid var(--border)', width: '100%' }} />
          <div className="row between"><b>Queda para ahorrar</b><b className="num">{fmtARS(b.saving)}</b></div>
          {b.saving < 0 && <div className="badge" style={{ background: 'var(--bad)', color: '#fff' }}>Gastaron más de lo que ingresó</div>}
          {b.income === 0 && <div className="small muted">Cargá los sueldos para calcular el ahorro.</div>}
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
    </div>
  )
}

function IncomeField({ name, value, suggestion, onSave }: { name: string; value: number; suggestion?: number; onSave: (n: number) => void }) {
  const show = (n: number) => (n ? n.toLocaleString('es-AR') : '')
  const [txt, setTxt] = useState(show(value))
  useEffect(() => { setTxt(show(value)) }, [value])
  const commit = () => { const n = parseAmount(txt); if (Number.isFinite(n) && n !== value) onSave(Math.max(0, n)); else if (!txt) onSave(0) }
  return (
    <label className="field"><span>{name}</span>
      <div className="row">
        <input className="input num" inputMode="decimal" placeholder="$ 0" value={txt} onChange={(e) => setTxt(e.target.value.replace(/[^\d.,]/g, ''))} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        {!value && suggestion ? <button type="button" className="btn sm" onClick={() => onSave(suggestion)} title="Copiar el sueldo del último mes cargado">Usar {fmtARS(suggestion)}</button> : null}
      </div>
    </label>
  )
}
