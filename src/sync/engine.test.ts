import { describe, expect, it } from 'vitest'
import { applyRecords, diff, plan, stable, toRecords, keyOf, type Rec } from './engine'
import { defaultState } from '../lib/defaults'
import type { Expense, PublicState } from '../types'

const exp = (id: string, amount = 100): Expense => ({ id, amount, description: id, categoryId: 'super', date: '2026-12-01', who: 'a', createdAt: 1 })
const withExp = (s: PublicState, ...e: Expense[]): PublicState => ({ ...s, expenses: [...e, ...s.expenses] })

/** "servidor" en memoria */
class Fake {
  rows = new Map<string, Rec>()
  push(upserts: Rec[], tombstones: { kind: Rec['kind']; id: string }[]) {
    // simula jsonb: reordena claves al guardar
    for (const r of upserts) this.rows.set(keyOf(r.kind, r.id), { ...r, data: JSON.parse(stable(r.data)) })
    for (const t of tombstones) this.rows.set(keyOf(t.kind, t.id), { ...t, data: {}, deleted: true })
  }
}
/** un dispositivo */
class Dev {
  pushed = new Map<string, string>()
  constructor(public s: PublicState, public srv: Fake) {}
  flush() {
    const d = diff(this.pushed, toRecords(this.s))
    this.srv.push(d.upserts, d.tombstones)
    d.upserts.forEach((r) => this.pushed.set(keyOf(r.kind, r.id), stable(r.data)))
    d.tombstones.forEach((t) => this.pushed.delete(keyOf(t.kind, t.id)))
  }
  pull() {
    const rows = [...this.srv.rows.values()]
    const p = plan(rows, this.pushed, toRecords(this.s))
    this.s = applyRecords(this.s, p.upserts, p.deletes)
    rows.forEach((r) => (r.deleted ? this.pushed.delete(keyOf(r.kind, r.id)) : this.pushed.set(keyOf(r.kind, r.id), stable(r.data))))
  }
}

describe('sync', () => {
  it('un gasto del celu aparece en la compu', () => {
    const srv = new Fake(); const phone = new Dev(defaultState(), srv); const pc = new Dev(defaultState(), srv)
    phone.pull(); phone.flush(); pc.pull(); pc.flush()
    phone.s = withExp(phone.s, exp('x1', 1500)); phone.flush()
    pc.pull()
    expect(pc.s.expenses.map((e) => e.id)).toEqual(['x1'])
  })
  it('no hay ecos: tras sincronizar no queda nada por subir', () => {
    const srv = new Fake(); const a = new Dev(withExp(defaultState(), exp('1')), srv)
    a.flush(); a.pull()
    expect(diff(a.pushed, toRecords(a.s)).upserts).toEqual([])
    expect(diff(a.pushed, toRecords(a.s)).tombstones).toEqual([])
  })
  it('gastos cargados a la vez en los dos se juntan', () => {
    const srv = new Fake(); const a = new Dev(defaultState(), srv); const b = new Dev(defaultState(), srv)
    a.s = withExp(a.s, exp('a1')); b.s = withExp(b.s, exp('b1'))
    a.flush(); b.flush(); a.pull(); b.pull()
    expect(a.s.expenses.map((e) => e.id).sort()).toEqual(['a1', 'b1'])
    expect(b.s.expenses.map((e) => e.id).sort()).toEqual(['a1', 'b1'])
  })
  it('borrar propaga con lápida', () => {
    const srv = new Fake(); const a = new Dev(withExp(defaultState(), exp('1')), srv); const b = new Dev(defaultState(), srv)
    a.flush(); b.pull(); expect(b.s.expenses).toHaveLength(1)
    a.s = { ...a.s, expenses: [] }; a.flush(); b.pull()
    expect(b.s.expenses).toHaveLength(0)
  })
  it('categorías: borrar, renombrar y orden se sincronizan', () => {
    const srv = new Fake(); const a = new Dev(defaultState(), srv); const b = new Dev(defaultState(), srv)
    a.flush(); b.pull()
    a.s = { ...a.s, categories: a.s.categories.filter((c) => c.id !== 'ropa').map((c) => (c.id === 'super' ? { ...c, name: 'Comida' } : c)).reverse() }
    a.flush(); b.pull()
    expect(b.s.categories.map((c) => c.id)).toEqual(a.s.categories.map((c) => c.id))
    expect(b.s.categories.find((c) => c.id === 'super')?.name).toBe('Comida')
    expect(b.s.categories.some((c) => c.id === 'ropa')).toBe(false)
    b.flush(); a.pull() // converge sin pelearse
    expect(diff(a.pushed, toRecords(a.s)).upserts).toEqual([])
  })
  it('lo cargado sin cuenta se sube al iniciar sesión', () => {
    const srv = new Fake(); const a = new Dev(withExp(defaultState(), exp('offline')), srv)
    a.pull(); a.flush()
    expect(srv.rows.has('expense:offline')).toBe(true)
  })
  it('tema, dólar y "soy yo" no se comparten', () => {
    const settings = [...toRecords(defaultState()).keys()].filter((k) => k.startsWith('settings:')).sort()
    expect(settings).toEqual(['settings:learned', 'settings:names'])
  })
})
