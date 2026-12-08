import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useApp } from '../store'
import { addDays, dayLabel, monthLabel, parseISO, periodLabel, rangeFor, shiftRef, todayISO, type Period } from '../lib/dates'
import { byCategory, inRange, sum } from '../lib/stats'
import { fmtARS, fmtCompact, fmtPct, fmtUSD } from '../lib/format'
import { CatDot, ChartTip, useToast } from '../components/ui'
import ExpenseModal from '../components/ExpenseModal'
import type { Expense } from '../types'

const LABELS: Record<Period, string> = { day: 'Día', week: 'Semana', month: 'Mes', year: 'Año' }

export default function DashView() {
  const { state, dispatch, catById } = useApp()
  const toast = useToast()
  const [editing, setEditing] = useState<Expense | null>(null)
  const [period, setPeriod] = useState<Period>('month')
  const [ref, setRef] = useState(todayISO())
  const [filterCat, setFilterCat] = useState<string | null>(null)

  const { from, to } = rangeFor(period, ref)
  const prev = rangeFor(period, shiftRef(period, ref, -1))
  const all = useMemo(() => inRange(state.expenses, from, to), [state.expenses, from, to])
  const items = filterCat ? all.filter((e) => e.categoryId === filterCat) : all
  const total = sum(all)
  const prevTotal = sum(inRange(state.expenses, prev.from, prev.to))
  const delta = prevTotal ? (total - prevTotal) / prevTotal : null
  const cats = useMemo(() => byCategory(all, state.categories), [all, state.categories])

  // serie para el gráfico de barras
  const series = useMemo(() => {
    if (period === 'year') {
      const y = ref.slice(0, 4)
      return Array.from({ length: 12 }, (_, i) => {
        const m = `${y}-${String(i + 1).padStart(2, '0')}`
        return { label: monthLabel(m, true), value: sum(state.expenses.filter((e) => e.date.startsWith(m))) }
      })
    }
    const out: { label: string; value: number }[] = []
    let d = from
    while (d <= to) {
      const dt = parseISO(d)
      out.push({ label: period === 'week' ? dt.toLocaleDateString('es-AR', { weekday: 'short' }) : String(dt.getDate()), value: sum(state.expenses.filter((e) => e.date === d)) })
      d = addDays(d, 1)
    }
    return out
  }, [period, ref, from, to, state.expenses])

  const days = period === 'day' ? 1 : Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 864e5) + 1
  const elapsed = Math.max(1, Math.min(days, Math.round((parseISO(todayISO()).getTime() - parseISO(from).getTime()) / 864e5) + 1))
  const perDay = total / elapsed
  const top = cats[0]
  const bottom = cats.length > 1 ? cats[cats.length - 1] : null
  const atToday = to >= todayISO()

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Gastos</h1>
        <div className="seg" role="tablist" aria-label="Período">
          {(Object.keys(LABELS) as Period[]).map((p) => (
            <button key={p} role="tab" aria-selected={period === p} className={period === p ? 'on' : ''} onClick={() => { setPeriod(p); setFilterCat(null) }}>{LABELS[p]}</button>
          ))}
        </div>
      </div>

      <div className="row between">
        <button className="btn sm" onClick={() => setRef(shiftRef(period, ref, -1))} aria-label="Período anterior">‹</button>
        <button className="btn ghost" onClick={() => setRef(todayISO())} style={{ fontWeight: 700, textTransform: 'capitalize' }}>{periodLabel(period, ref)}</button>
        <button className="btn sm" disabled={atToday} onClick={() => setRef(shiftRef(period, ref, 1))} aria-label="Período siguiente">›</button>
      </div>

      <div className="grid g3">
        <div className="card kpi hero">
          <div className="label muted">Total gastado</div>
          <div className="value num">{fmtARS(total)}</div>
          <div className="sub">≈ {fmtUSD(total / state.rate.value)} al blue{delta !== null && <> · <b>{delta >= 0 ? '▲' : '▼'} {fmtPct(Math.abs(delta))}</b> vs. anterior</>}</div>
        </div>
        <div className="card kpi">
          <div className="label">Promedio por día</div>
          <div className="value num">{fmtARS(perDay)}</div>
          <div className="sub">{all.length} gasto{all.length === 1 ? '' : 's'}</div>
        </div>
        <div className="card kpi">
          <div className="label">Donde más / menos gastan</div>
          <div className="small" style={{ marginTop: 6 }}>
            {top ? <><div>{top.icon} <b>{top.name}</b> · {fmtPct(top.pct)}</div>{bottom && <div className="muted">{bottom.icon} {bottom.name} · {fmtPct(bottom.pct)}</div>}</> : <span className="muted">Sin datos todavía</span>}
          </div>
        </div>
      </div>

      {all.length === 0 ? (
        <div className="card empty"><div style={{ fontSize: '2rem' }}>🧾</div>No hay gastos en este período.<br />Cargalos desde la pestaña “Cargar”.</div>
      ) : (
        <>
          <div className="grid g2">
            <section className="card" aria-label="Gasto por categoría">
              <h2>Por categoría</h2>
              <div style={{ height: 240 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={cats} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="90%" paddingAngle={2} stroke="none" onClick={(_, i) => setFilterCat(filterCat === cats[i].id ? null : cats[i].id)}>
                      {cats.map((c) => <Cell key={c.id} fill={c.color} opacity={!filterCat || filterCat === c.id ? 1 : 0.3} />)}
                    </Pie>
                    <Tooltip content={<ChartTip fmt={fmtARS} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="card" aria-label="Ranking de categorías">
              <h2>Ranking: de más a menos</h2>
              <ul className="list">
                {cats.map((c) => (
                  <li key={c.id} onClick={() => setFilterCat(filterCat === c.id ? null : c.id)} style={{ cursor: 'pointer', opacity: !filterCat || filterCat === c.id ? 1 : 0.45 }}>
                    <CatDot color={c.color} icon={c.icon} />
                    <div className="grow">
                      <div className="row between"><span className="ellipsis">{c.name}</span><b className="num">{fmtARS(c.value)}</b></div>
                      <div className="bar" style={{ marginTop: 6 }}><i style={{ width: `${c.pct * 100}%`, background: c.color }} /></div>
                    </div>
                    <span className="small muted num" style={{ width: 38, textAlign: 'right' }}>{fmtPct(c.pct)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {period !== 'day' && (
            <section className="card" aria-label="Evolución">
              <h2>{period === 'year' ? 'Gasto por mes' : 'Gasto por día'}</h2>
              <div style={{ height: 220, marginTop: 8 }}>
                <ResponsiveContainer>
                  <BarChart data={series} margin={{ left: -10, right: 4, top: 8 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} interval="preserveStartEnd" stroke="var(--muted)" />
                    <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} fontSize={12} width={48} stroke="var(--muted)" />
                    <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTip fmt={fmtARS} />} />
                    <Bar dataKey="value" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="card">
            <div className="row between"><h2>Detalle {filterCat && <span className="badge">{catById(filterCat)?.name}</span>}</h2>
              {filterCat && <button className="btn sm ghost" onClick={() => setFilterCat(null)}>Quitar filtro</button>}</div>
            <ul className="list">
              {[...items].sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt)).slice(0, 200).map((e) => {
                const c = catById(e.categoryId)
                return (
                  <li key={e.id} role="button" tabIndex={0} aria-label={`Editar ${e.description}, ${fmtARS(e.amount)}`} style={{ cursor: 'pointer' }}
                    onClick={() => setEditing(e)} onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && (k.preventDefault(), setEditing(e))}>
                    <CatDot color={c?.color ?? '#a8a29e'} icon={c?.icon ?? '❔'} />
                    <div className="grow"><div className="ellipsis">{e.description}</div><div className="small muted">{dayLabel(e.date)} · {c?.name ?? 'Sin categoría'} · {state.names[e.who]}{e.recurringId ? ' · fijo' : ''}</div></div>
                    <b className="num">{fmtARS(e.amount)}</b><span className="muted" aria-hidden>✎</span>
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}
      {editing && <ExpenseModal expense={editing} onClose={() => setEditing(null)} onDeleted={(x) => toast.show('Gasto eliminado', 'Deshacer', () => dispatch({ t: 'addExpense', e: x }))} />}
      {toast.node}
    </div>
  )
}
