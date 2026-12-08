import { useState } from 'react'
import { uid, useApp } from '../store'
import { Modal, CatDot, useToast } from '../components/ui'
import { palette } from '../lib/defaults'
import { fmtARS } from '../lib/format'
import type { Category } from '../types'

const ICONS = ['🏠', '🛒', '🍽️', '🍫', '🚌', '💊', '🎬', '👕', '📺', '📦', '🧼', '🥦', '🐶', '🎁', '✈️', '📚', '💻', '🏋️', '🍺', '💈', '🎓', '🔧', '👶', '☕']

export default function CategoriesView() {
  const { state, dispatch } = useApp()
  const [edit, setEdit] = useState<Category | 'new' | null>(null)
  const [del, setDel] = useState<Category | null>(null)
  const toast = useToast()
  const count = (id: string) => state.expenses.filter((e) => e.categoryId === id)
  const move = (i: number, d: -1 | 1) => {
    const a = [...state.categories]; const j = i + d
    if (j < 0 || j >= a.length) return
    ;[a[i], a[j]] = [a[j], a[i]]
    dispatch({ t: 'setCategories', categories: a })
  }

  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <div className="page-head"><h1>Categorías</h1><button className="btn primary" onClick={() => setEdit('new')}>+ Nueva</button></div>
      <p className="muted" style={{ margin: 0 }}>Son totalmente editables: renombrá, separá (ej. “Comida” y “Limpieza”), cambiá colores o borrá las que no uses. Las <b>palabras clave</b> hacen que los gastos se acomoden solos.</p>
      <div className="card">
        <ul className="list">
          {state.categories.map((c, i) => (
            <li key={c.id}>
              <div className="col" style={{ display: 'flex', flexDirection: 'column' }}>
                <button className="btn ghost sm" style={{ minHeight: 22, padding: '0 8px' }} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Subir ${c.name}`}>▲</button>
                <button className="btn ghost sm" style={{ minHeight: 22, padding: '0 8px' }} disabled={i === state.categories.length - 1} onClick={() => move(i, 1)} aria-label={`Bajar ${c.name}`}>▼</button>
              </div>
              <CatDot color={c.color} icon={c.icon} />
              <div className="grow"><div className="ellipsis"><b>{c.name}</b></div><div className="small muted ellipsis">{count(c.id).length} gastos · {c.keywords.length ? c.keywords.slice(0, 5).join(', ') + (c.keywords.length > 5 ? '…' : '') : 'sin palabras clave'}</div></div>
              <button className="btn sm" onClick={() => setEdit(c)}>Editar</button>
              <button className="btn sm danger" onClick={() => state.categories.length > 1 && setDel(c)} disabled={state.categories.length <= 1} aria-label={`Borrar ${c.name}`}>🗑</button>
            </li>
          ))}
        </ul>
      </div>
      {edit && <EditModal initial={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {del && <DeleteModal cat={del} total={fmtARS(count(del.id).reduce((a, e) => a + e.amount, 0))} n={count(del.id).length} onClose={() => setDel(null)} onDone={(m) => { setDel(null); toast.show(m) }} />}
      {toast.node}
    </div>
  )
}

function EditModal({ initial, onClose }: { initial: Category | null; onClose: () => void }) {
  const { state, dispatch } = useApp()
  const [name, setName] = useState(initial?.name ?? '')
  const [icon, setIcon] = useState(initial?.icon ?? '🏷️')
  const [color, setColor] = useState(initial?.color ?? palette[state.categories.length % palette.length])
  const [kw, setKw] = useState(initial?.keywords.join(', ') ?? '')
  const save = () => {
    const c: Category = { id: initial?.id ?? uid(), name: name.trim(), icon, color, keywords: kw.split(',').map((k) => k.trim()).filter(Boolean) }
    dispatch({ t: 'setCategories', categories: initial ? state.categories.map((x) => (x.id === c.id ? c : x)) : [...state.categories, c] })
    onClose()
  }
  return (
    <Modal title={initial ? 'Editar categoría' : 'Nueva categoría'} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save() }}>
        <label className="field"><span>Nombre</span><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div><div className="small muted" style={{ marginBottom: 6 }}>Ícono</div>
          <div className="chips">{ICONS.map((i) => <button type="button" key={i} className={'chip' + (icon === i ? ' on' : '')} style={{ minHeight: 40, padding: '4px 10px' }} onClick={() => setIcon(i)} aria-label={`Ícono ${i}`}>{i}</button>)}</div></div>
        <div><div className="small muted" style={{ marginBottom: 6 }}>Color</div>
          <div className="chips">{palette.map((c) => <button type="button" key={c} aria-label={`Color ${c}`} onClick={() => setColor(c)} style={{ width: 34, height: 34, borderRadius: 999, background: c, border: color === c ? '3px solid var(--text)' : '3px solid transparent' }} />)}</div></div>
        <label className="field"><span>Palabras clave (separadas por coma)</span><textarea className="input" rows={3} value={kw} onChange={(e) => setKw(e.target.value)} placeholder="Ej: limpieza, lavandina, detergente" /></label>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!name.trim()}>Guardar</button></div>
      </form>
    </Modal>
  )
}

function DeleteModal({ cat, n, total, onClose, onDone }: { cat: Category; n: number; total: string; onClose: () => void; onDone: (m: string) => void }) {
  const { state, dispatch } = useApp()
  const others = state.categories.filter((c) => c.id !== cat.id)
  const [to, setTo] = useState(others[0].id)
  return (
    <Modal title={`Borrar “${cat.name}”`} onClose={onClose}>
      <div className="stack">
        {n > 0 ? <>
          <p style={{ margin: 0 }}>Tiene <b>{n} gasto{n === 1 ? '' : 's'}</b> ({total}). Elegí a qué categoría pasarlos para no perder nada:</p>
          <select className="input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Pasar gastos a">{others.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</select>
        </> : <p style={{ margin: 0 }}>No tiene gastos asociados.</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn primary" onClick={() => { dispatch({ t: 'deleteCategory', id: cat.id, moveTo: to }); onDone(`Categoría borrada${n ? ` · ${n} gastos movidos` : ''}`) }}>Borrar</button></div>
      </div>
    </Modal>
  )
}
