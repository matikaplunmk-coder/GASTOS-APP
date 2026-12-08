import { useMemo, useRef, useState } from 'react'
import { uid, useApp } from '../store'
import { suggestCategory } from '../lib/categorize'
import { fmtARS, parseAmount } from '../lib/format'
import { dayLabel, todayISO } from '../lib/dates'
import { CatDot, useToast } from '../components/ui'
import ExpenseModal from '../components/ExpenseModal'
import type { Expense } from '../types'

export default function AddView() {
  const { state, dispatch, catById } = useApp()
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [catId, setCatId] = useState<string | null>(null) // elección manual
  const [date, setDate] = useState(todayISO())
  const [who, setWho] = useState(state.me)
  const [repeat, setRepeat] = useState(false)
  const toast = useToast()
  const [editing, setEditing] = useState<Expense | null>(null)
  const amountRef = useRef<HTMLInputElement>(null)

  const suggested = useMemo(() => suggestCategory(desc, state.categories, state.learned), [desc, state.categories, state.learned])
  const chosen = catId ?? suggested
  const value = parseAmount(amount)
  const valid = Number.isFinite(value) && value > 0 && !!chosen

  const save = () => {
    if (!valid || !chosen) return
    const id = uid()
    const e: Expense = { id, amount: value, description: desc.trim() || catById(chosen)?.name || 'Gasto', categoryId: chosen, date, who, createdAt: Date.now() }
    dispatch({ t: 'addExpense', e })
    // aprende solo si el usuario corrigió o eligió algo distinto de lo sugerido
    if (desc.trim() && chosen !== suggested) dispatch({ t: 'learn', text: desc, categoryId: chosen })
    if (repeat) {
      const rid = uid()
      const day = Number(date.slice(8))
      dispatch({ t: 'setRecurring', recurring: [...state.recurring, { id: rid, amount: value, description: e.description, categoryId: chosen, dayOfMonth: day, who, lastGenerated: date.slice(0, 7) }] })
    }
    toast.show(`Guardado: ${fmtARS(value)}`, 'Deshacer', () => dispatch({ t: 'deleteExpense', id }))
    setAmount(''); setDesc(''); setCatId(null); setRepeat(false); setDate(todayISO())
    amountRef.current?.focus()
  }

  const today = state.expenses.filter((e) => e.date === todayISO())
  const totalToday = today.reduce((a, e) => a + e.amount, 0)

  return (
    <div className="stack" style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="page-head"><h1>Cargar gasto</h1>
        <div className="seg" role="group" aria-label="Quién gastó">
          {(['a', 'b'] as const).map((p) => (
            <button key={p} className={who === p ? 'on' : ''} onClick={() => setWho(p)}>{state.names[p]}</button>
          ))}
        </div>
      </div>

      <form className="card stack" onSubmit={(e) => { e.preventDefault(); save() }}>
        <div className="amount-wrap">
          <span className="cur">$</span>
          <input ref={amountRef} className="amount-input num" inputMode="decimal" autoFocus placeholder="0" aria-label="Monto en pesos"
            value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} />
        </div>

        <label className="field"><span>¿Qué es? (opcional)</span>
          <input className="input" value={desc} onChange={(e) => { setDesc(e.target.value); setCatId(null) }} placeholder="Ej: alquiler, alfajor, super…" autoComplete="off" />
        </label>

        <div>
          <div className="small muted" style={{ marginBottom: 6 }}>Categoría</div>
          <div className="chips" role="radiogroup" aria-label="Categoría">
            {state.categories.map((c) => (
              <button type="button" key={c.id} role="radio" aria-checked={chosen === c.id}
                className={'chip' + (chosen === c.id ? ' on' : '') + (!catId && suggested === c.id ? ' sug' : '')} onClick={() => setCatId(c.id)}>
                <span aria-hidden>{c.icon}</span>{c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="row wrap">
          <label className="field grow"><span>Fecha</span>
            <input className="input" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} />
          </label>
          <label className="row" style={{ alignSelf: 'flex-end', minHeight: 46 }}>
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--primary)' }} />
            <span>Repetir todos los meses</span>
          </label>
        </div>

        <button className="btn primary" type="submit" disabled={!valid} style={{ minHeight: 52, fontSize: '1.05rem' }}>
          {valid ? `Guardar ${fmtARS(value)}` : 'Ingresá monto y categoría'}
        </button>
      </form>

      <section className="card">
        <div className="row between"><h2>{dayLabel(todayISO())}</h2><b className="num">{fmtARS(totalToday)}</b></div>
        {today.length === 0 ? <div className="empty">Todavía no cargaste gastos hoy.</div> : (
          <ul className="list">
            {today.map((e) => {
              const c = catById(e.categoryId)
              return (
                <li key={e.id}>
                  <CatDot color={c?.color ?? '#a8a29e'} icon={c?.icon ?? '❔'} />
                  <div className="grow" role="button" tabIndex={0} style={{ cursor: 'pointer' }} aria-label={`Editar ${e.description}`} onClick={() => setEditing(e)} onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && (k.preventDefault(), setEditing(e))}><div className="ellipsis">{e.description}</div><div className="small muted">{c?.name} · {state.names[e.who]}</div></div>
                  <b className="num">{fmtARS(e.amount)}</b>
                  <button className="btn ghost sm" aria-label={`Borrar ${e.description}`} onClick={() => {
                    dispatch({ t: 'deleteExpense', id: e.id })
                    toast.show('Gasto borrado', 'Deshacer', () => dispatch({ t: 'addExpense', e }))
                  }}>✕</button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {editing && <ExpenseModal expense={editing} onClose={() => setEditing(null)} onDeleted={(x) => toast.show('Gasto eliminado', 'Deshacer', () => dispatch({ t: 'addExpense', e: x }))} />}
      {toast.node}
    </div>
  )
}
