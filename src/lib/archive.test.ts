import { describe, expect, it } from 'vitest'
import { inYear, withoutYear, yearsOf } from './archive'
import type { Expense } from '../types'

const e = (id: string, date: string): Expense => ({ id, amount: 1, description: id, categoryId: 'c', date, who: 'a', createdAt: 0 })
const xs = [e('a', '2025-12-31'), e('b', '2026-01-01'), e('c', '2026-06-15'), e('d', '2024-02-29')]

describe('archivo por año', () => {
  it('lista los años, el más nuevo primero', () => expect(yearsOf(xs)).toEqual(['2026', '2025', '2024']))
  it('separa por año sin mezclar el límite de año nuevo', () => {
    expect(inYear(xs, '2026').map((x) => x.id)).toEqual(['b', 'c'])
    expect(withoutYear(xs, '2026').map((x) => x.id)).toEqual(['a', 'd'])
  })
})
