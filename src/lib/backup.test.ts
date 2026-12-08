import { describe, expect, it } from 'vitest'
import { makeBackup, parseBackup, restoreInto } from './backup'
import { defaultState } from './defaults'
import { createVault } from './crypto'
import type { PublicState } from '../types'

const base = (): PublicState => ({
  ...defaultState(),
  names: { a: 'Mati', b: 'Ari' },
  expenses: [{ id: 'e1', amount: 1500, description: 'alfajor', categoryId: 'snacks', date: '2026-12-01', who: 'a', createdAt: 5 }],
  incomes: [{ id: 'i1', month: '2026-12', who: 'a', amount: 1300000 }],
  recurring: [{ id: 'r1', amount: 450000, description: 'Alquiler', categoryId: 'vivienda', dayOfMonth: 5, who: 'a' }],
})

describe('copia de seguridad', () => {
  it('ida y vuelta conserva todo', () => {
    const s = base()
    const b = parseBackup(JSON.stringify(makeBackup(s, null)))
    const restored = restoreInto(defaultState(), b)
    expect(restored.expenses).toEqual(s.expenses)
    expect(restored.incomes).toEqual(s.incomes)
    expect(restored.recurring).toEqual(s.recurring)
    expect(restored.categories).toEqual(s.categories)
    expect(restored.names).toEqual(s.names)
  })
  it('no toca tema, dispositivo ni dólar', () => {
    const local = { ...defaultState(), theme: 'dark' as const, me: 'b' as const, rate: { value: 999, updatedAt: 1, source: 'manual' as const } }
    const r = restoreInto(local, makeBackup(base(), null))
    expect([r.theme, r.me, r.rate.value]).toEqual(['dark', 'b', 999])
  })
  it('la bóveda viaja cifrada, sin texto plano', async () => {
    const { envelope } = await createVault('clave-12345', { investments: [{ id: 'x', name: 'SECRETO-SP500', color: '#f00' }], contributions: [], valuations: [] })
    const text = JSON.stringify(makeBackup(base(), envelope))
    expect(text).not.toContain('SECRETO-SP500')
    expect(parseBackup(text).vault).toEqual(envelope)
  })
  it('rechaza archivos que no son una copia', () => {
    expect(() => parseBackup('hola')).toThrow(/no es una copia/)
    expect(() => parseBackup('{"app":"otra"}')).toThrow(/de esta app/)
    expect(() => parseBackup('{"app":"nuestros-gastos","version":2}')).toThrow(/versión/)
  })
  it('rechaza datos dañados antes de tocar nada', () => {
    const b = makeBackup(base(), null) as unknown as { data: { expenses: Record<string, unknown>[] } }
    b.data.expenses[0].amount = 'mucho'
    expect(() => parseBackup(JSON.stringify(b))).toThrow(/gastos, elemento 1/)
    const c = makeBackup(base(), null) as unknown as { data: { categories: unknown[] } }
    c.data.categories = []
    expect(() => parseBackup(JSON.stringify(c))).toThrow(/categorías/)
  })
})
