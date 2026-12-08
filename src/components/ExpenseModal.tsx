import { useState } from 'react'
import { useApp } from '../store'
import { Modal } from './ui'
import { fmtARS, parseAmount } from '../lib/format'
import { todayISO } from '../lib/dates'
import type { Expense } from '../types'

export default function ExpenseModal({ expense, onClose, onDeleted }: { expense: Expense; onClose: () => void; onDeleted: (e: Expense) => void }) {
  const { state, dispatch } = useApp()
  const [amount, setAmount] = useState(String(expense.amount).replace('.', ','))
  const [desc, setDesc] = useState(expense.description)
  const [cat, setCat] = useState(expense.categoryId)
  const [date, setDate] = useState(expense.date)
  const [who, setWho] = useState(expense.who)
  const value = parseAmount(amount)
  const valid = Number.isFinite(value) && value > 0 && !!date && state.categories.some((c) => c.id === cat)
  const missingCat = !state.categories.some((c) => c.id === expense.categoryId)

  return (
    <Modal title="Editar gasto" onClose={onClose}>
      <form className="stack" onSubmit={(ev) => {
        ev.preventDefault(); if (!valid) return
        dispatch({ t: 'updateExpense', e: { ...expense, amount: value, description: desc.trim() || expense.description, categoryId: cat, date, who } })
        if (cat !== expense.categoryId && desc.trim()) dispatch({ t: 'learn', text: desc, categoryId: cat })
        onClose()
      }}>
        <label className="field"><span>Monto</span><input className="input num" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} /></label>
        <label className="field"><span>Descripción</span><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
        <div>
          <div className="small muted" style={{ marginBottom: 6 }}>Categoría{missingCat && ' (la anterior se borró: elegí una)'}</div>
          <div className="chips" role="radiogroup" aria-label="Categoría">
            {state.categories.map((c) => (
              <button type="button" key={c.id} role="radio" aria-checked={cat === c.id} className={'chip' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}><span aria-hidden>{c.icon}</span>{c.name}</button>
            ))}
          </div>
        </div>
        <div className="row wrap">
          <label className="field grow"><span>Fecha</span><input className="input" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>
          <div className="seg" role="group" aria-label="Quién gastó" style={{ alignSelf: 'flex-end' }}>
            {(['a', 'b'] as const).map((p) => <button type="button" key={p} className={who === p ? 'on' : ''} onClick={() => setWho(p)}>{state.names[p]}</button>)}
          </div>
        </div>
        {expense.recurringId && <div className="small muted">Este gasto vino de un gasto fijo. Editarlo no cambia los próximos meses; eso se hace en Ajustes.</div>}
        <div className="row between wrap">
          <button type="button" className="btn danger" onClick={() => { dispatch({ t: 'deleteExpense', id: expense.id }); onDeleted(expense); onClose() }}>🗑 Eliminar {fmtARS(expense.amount)}</button>
          <div className="row"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!valid}>Guardar</button></div>
        </div>
      </form>
    </Modal>
  )
}
