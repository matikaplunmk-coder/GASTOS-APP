import type { Expense } from '../types'

export const yearsOf = (xs: Expense[]) => [...new Set(xs.map((e) => e.date.slice(0, 4)))].sort().reverse()
export const inYear = (xs: Expense[], year: string) => xs.filter((e) => e.date.startsWith(year + '-'))
export const withoutYear = (xs: Expense[], year: string) => xs.filter((e) => !e.date.startsWith(year + '-'))
