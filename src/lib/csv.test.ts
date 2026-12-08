import { describe, expect, it } from 'vitest'
import { expensesToCSV, parseCSV } from './csv'

describe('csv', () => {
  it('ida y vuelta con comas y comillas', () => {
    const csv = expensesToCSV([{ id: '1', amount: 1500, description: 'Pan, "casero"', categoryId: 'c', date: '2026-12-01', who: 'a', createdAt: 0 }], [{ id: 'c', name: 'Comida', color: '', icon: '', keywords: [] }], { a: 'Yo', b: 'Ella' })
    const rows = parseCSV(csv)
    expect(rows[1]).toEqual(['2026-12-01', '1500', 'Pan, "casero"', 'Comida', 'Yo'])
  })
  it('neutraliza fórmulas', () => {
    const csv = expensesToCSV([{ id: '1', amount: 1, description: '=HYPERLINK("x")', categoryId: 'c', date: '2026-12-01', who: 'a', createdAt: 0 }], [], { a: 'Yo', b: 'Ella' })
    expect(csv).toContain("'=HYPERLINK")
  })
})
