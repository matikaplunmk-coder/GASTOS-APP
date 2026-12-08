export type PersonId = 'a' | 'b'

export interface Category {
  id: string
  name: string
  color: string
  icon: string
  keywords: string[]
}

export interface Expense {
  id: string
  amount: number // ARS
  description: string
  categoryId: string
  date: string // YYYY-MM-DD
  who: PersonId
  recurringId?: string
  createdAt: number
}

export interface Recurring {
  id: string
  amount: number
  description: string
  categoryId: string
  dayOfMonth: number
  who: PersonId
  lastGenerated?: string // YYYY-MM
}

export interface Income {
  id: string
  month: string // YYYY-MM
  who: PersonId
  amount: number
  /** a qué corresponde, ej. "Sueldo de noviembre" o "Aguinaldo" */
  note?: string
}

export interface PublicState {
  version: 1
  names: Record<PersonId, string>
  me: PersonId
  theme: 'system' | 'light' | 'dark'
  categories: Category[]
  expenses: Expense[]
  recurring: Recurring[]
  incomes: Income[]
  /** palabra -> categoryId -> veces que se eligió (aprendizaje) */
  learned: Record<string, Record<string, number>>
  rate: { value: number; updatedAt: number; source: 'online' | 'manual' | 'default' }
}

/** Contenido cifrado: ahorros e inversiones */
export interface Investment {
  id: string
  name: string
  color: string
}
export interface Contribution {
  id: string
  month: string // YYYY-MM
  investmentId: string // 'savings' = ahorro líquido
  amount: number // ARS
  usdRate: number // dólar blue al momento
  note?: string
}
export interface Valuation {
  investmentId: string
  value: number // ARS, valor actual
  date: string
}
export interface VaultData {
  investments: Investment[]
  contributions: Contribution[]
  valuations: Valuation[]
}
