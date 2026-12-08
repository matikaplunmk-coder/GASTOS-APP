import type { Category, Expense, PersonId } from '../types'

const esc = (s: string | number) => {
  const t = String(s)
  // evita inyección de fórmulas al abrir en Excel
  const safe = /^[=+\-@]/.test(t) && Number.isNaN(Number(t)) ? "'" + t : t
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function expensesToCSV(xs: Expense[], cats: Category[], names: Record<PersonId, string>): string {
  const head = 'fecha,monto,descripcion,categoria,quien'
  const rows = [...xs].sort((a, b) => a.date.localeCompare(b.date)).map((e) =>
    [e.date, e.amount, e.description, cats.find((c) => c.id === e.categoryId)?.name ?? '', names[e.who]].map(esc).join(','))
  return '﻿' + [head, ...rows].join('\n')
}

export function parseCSV(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cur = ''; let q = false
  const t = text.replace(/^﻿/, '')
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (q) { if (ch === '"') { if (t[i + 1] === '"') (cur += '"', i++); else q = false } else cur += ch }
    else if (ch === '"') q = true
    else if (ch === ',' || ch === ';') (row.push(cur), (cur = ''))
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((c) => c !== '')) out.push(row); row = [] }
    else cur += ch
  }
  row.push(cur); if (row.some((c) => c !== '')) out.push(row)
  return out
}
