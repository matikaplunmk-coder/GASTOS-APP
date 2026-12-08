import type { Category, Expense, Income, PublicState, Recurring } from '../types'

export type Kind = 'expense' | 'category' | 'recurring' | 'income' | 'settings'
export interface Rec { kind: Kind; id: string; data: any; deleted: boolean } // eslint-disable-line @typescript-eslint/no-explicit-any
export const keyOf = (kind: Kind, id: string) => `${kind}:${id}`

/** JSON con claves ordenadas: jsonb de Postgres no conserva el orden de las claves. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']'
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return '{' + Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}'
  }
  return JSON.stringify(v) ?? 'null'
}

/** Estado compartido -> un registro por entidad. (tema, "soy yo" y dólar son de cada dispositivo) */
export function toRecords(s: PublicState): Map<string, Rec> {
  const m = new Map<string, Rec>()
  const put = (kind: Kind, id: string, data: unknown) => m.set(keyOf(kind, id), { kind, id, data, deleted: false })
  s.expenses.forEach((e) => put('expense', e.id, e))
  s.categories.forEach((c, i) => put('category', c.id, { ...c, order: i }))
  s.recurring.forEach((r) => put('recurring', r.id, r))
  s.incomes.forEach((i) => put('income', i.id, i))
  put('settings', 'names', s.names)
  put('settings', 'learned', s.learned)
  return m
}

export interface Change { kind: Kind; id: string }

/** Aplica registros remotos al estado. */
export function applyRecords(s: PublicState, upserts: Rec[], deletes: Change[]): PublicState {
  const expenses = new Map<string, Expense>(s.expenses.map((e) => [e.id, e]))
  const recurring = new Map<string, Recurring>(s.recurring.map((r) => [r.id, r]))
  const incomes = new Map<string, Income>(s.incomes.map((i) => [i.id, i]))
  const cats = new Map<string, { c: Category; o: number }>(s.categories.map((c, i) => [c.id, { c, o: i }]))
  let names = s.names
  let learned = s.learned

  for (const r of upserts) {
    if (r.kind === 'expense') expenses.set(r.id, r.data as Expense)
    else if (r.kind === 'recurring') recurring.set(r.id, r.data as Recurring)
    else if (r.kind === 'income') incomes.set(r.id, r.data as Income)
    else if (r.kind === 'category') {
      const { order, ...c } = r.data as Category & { order?: number }
      cats.set(r.id, { c, o: order ?? 1e6 })
    } else if (r.kind === 'settings') {
      if (r.id === 'names') names = r.data
      if (r.id === 'learned') learned = r.data
    }
  }
  for (const d of deletes) {
    if (d.kind === 'expense') expenses.delete(d.id)
    else if (d.kind === 'recurring') recurring.delete(d.id)
    else if (d.kind === 'income') incomes.delete(d.id)
    else if (d.kind === 'category') cats.delete(d.id)
  }
  return {
    ...s,
    names,
    learned,
    expenses: [...expenses.values()].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    recurring: [...recurring.values()],
    incomes: [...incomes.values()],
    categories: [...cats.values()].sort((a, b) => a.o - b.o).map((x) => x.c),
  }
}

/** Qué hay que subir: lo nuevo/cambiado, y lápidas para lo que se borró. */
export function diff(pushed: Map<string, string>, cur: Map<string, Rec>) {
  const upserts: Rec[] = []
  for (const [k, r] of cur) if (pushed.get(k) !== stable(r.data)) upserts.push(r)
  const tombstones: Change[] = []
  for (const k of pushed.keys()) {
    if (!cur.has(k)) {
      const i = k.indexOf(':')
      tombstones.push({ kind: k.slice(0, i) as Kind, id: k.slice(i + 1) })
    }
  }
  return { upserts, tombstones }
}

/** Filas remotas -> qué aplicar localmente (solo lo que difiere de lo ya sincronizado). */
export function plan(rows: Rec[], pushed: Map<string, string>, local: Map<string, Rec>) {
  const upserts: Rec[] = []
  const deletes: Change[] = []
  for (const r of rows) {
    const k = keyOf(r.kind, r.id)
    if (r.deleted) { if (local.has(k)) deletes.push({ kind: r.kind, id: r.id }) }
    else if (pushed.get(k) !== stable(r.data) && (!local.has(k) || stable(local.get(k)!.data) !== stable(r.data))) upserts.push(r)
  }
  return { upserts, deletes }
}
