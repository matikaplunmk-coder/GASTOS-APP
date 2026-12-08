import type { PublicState } from '../types'
import type { VaultEnvelope } from './crypto'

/** Copia de seguridad completa. Los ahorros e inversiones van dentro YA CIFRADOS. */
export interface Backup {
  app: 'nuestros-gastos'
  version: 1
  exportedAt: string
  data: Pick<PublicState, 'names' | 'categories' | 'expenses' | 'recurring' | 'incomes' | 'learned'>
  vault: VaultEnvelope | null
}

export function makeBackup(s: PublicState, vault: VaultEnvelope | null, now = new Date()): Backup {
  return {
    app: 'nuestros-gastos',
    version: 1,
    exportedAt: now.toISOString(),
    data: { names: s.names, categories: s.categories, expenses: s.expenses, recurring: s.recurring, incomes: s.incomes, learned: s.learned },
    vault,
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown) => typeof v === 'string'
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const who = (v: unknown) => v === 'a' || v === 'b'
const day = (v: unknown) => str(v) && /^\d{4}-\d{2}-\d{2}$/.test(v as string)
const month = (v: unknown) => str(v) && /^\d{4}-\d{2}$/.test(v as string)

function all<T>(name: string, xs: unknown, ok: (x: Record<string, unknown>) => boolean): T[] {
  if (!Array.isArray(xs)) throw new Error(`El archivo no tiene la lista de ${name}.`)
  xs.forEach((x, i) => { if (!isObj(x) || !ok(x)) throw new Error(`El archivo está dañado: ${name}, elemento ${i + 1}.`) })
  return xs as T[]
}

export function parseBackup(text: string): Backup {
  let j: unknown
  try { j = JSON.parse(text) } catch { throw new Error('Ese archivo no es una copia de seguridad válida.') }
  if (!isObj(j) || j.app !== 'nuestros-gastos') throw new Error('Ese archivo no es una copia de seguridad de esta app.')
  if (j.version !== 1) throw new Error('La copia es de una versión que esta app no entiende.')
  const d = j.data
  if (!isObj(d)) throw new Error('El archivo no tiene datos.')
  if (!isObj(d.names) || !str(d.names.a) || !str(d.names.b)) throw new Error('El archivo no tiene los nombres.')
  if (!isObj(d.learned)) throw new Error('El archivo está dañado: aprendizaje.')
  const categories = all<PublicState['categories'][number]>('categorías', d.categories, (c) => str(c.id) && str(c.name) && str(c.color) && str(c.icon) && Array.isArray(c.keywords) && c.keywords.every(str))
  if (!categories.length) throw new Error('La copia no tiene categorías.')
  const expenses = all<PublicState['expenses'][number]>('gastos', d.expenses, (e) => str(e.id) && num(e.amount) && str(e.description) && str(e.categoryId) && day(e.date) && who(e.who) && num(e.createdAt))
  const recurring = all<PublicState['recurring'][number]>('gastos fijos', d.recurring, (r) => str(r.id) && num(r.amount) && str(r.description) && str(r.categoryId) && num(r.dayOfMonth) && who(r.who))
  const incomes = all<PublicState['incomes'][number]>('sueldos', d.incomes, (i) => str(i.id) && month(i.month) && who(i.who) && num(i.amount) && (i.note === undefined || str(i.note)))
  const v = j.vault
  if (v !== null && !(isObj(v) && v.v === 1 && isObj(v.pw) && isObj(v.rec) && str(v.iv) && str(v.ct))) throw new Error('El archivo está dañado: bóveda de ahorros.')
  return {
    app: 'nuestros-gastos', version: 1, exportedAt: str(j.exportedAt) ? (j.exportedAt as string) : '',
    data: { names: d.names as unknown as PublicState['names'], categories, expenses, recurring, incomes, learned: d.learned as PublicState['learned'] },
    vault: v as VaultEnvelope | null,
  }
}

/** Reemplaza los datos compartidos; tema, "soy yo" y dólar de este dispositivo no se tocan. */
export const restoreInto = (s: PublicState, b: Backup): PublicState => ({ ...s, ...b.data })

export const backupName = (d = new Date()) => `nuestros-gastos-copia-${d.toISOString().slice(0, 10)}.json`
