import type { Category, Expense } from '../types'

export const sum = (xs: Expense[]) => xs.reduce((a, e) => a + e.amount, 0)
export const inRange = (xs: Expense[], from: string, to: string) => xs.filter((e) => e.date >= from && e.date <= to)

export function byCategory(xs: Expense[], cats: Category[]) {
  const m = new Map<string, number>()
  for (const e of xs) m.set(e.categoryId, (m.get(e.categoryId) ?? 0) + e.amount)
  const total = sum(xs) || 1
  return [...m.entries()]
    .map(([id, value]) => {
      const c = cats.find((c) => c.id === id)
      return { id, name: c?.name ?? 'Sin categoría', color: c?.color ?? '#a8a29e', icon: c?.icon ?? '❔', value, pct: value / total }
    })
    .sort((a, b) => b.value - a.value)
}
