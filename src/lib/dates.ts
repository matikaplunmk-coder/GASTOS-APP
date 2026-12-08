export const pad = (n: number) => String(n).padStart(2, '0')
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => toISO(new Date())
export const monthOf = (iso: string) => iso.slice(0, 7)
export const parseISO = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (iso: string, n: number) => {
  const d = parseISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}
/** lunes de la semana de la fecha */
export const weekStart = (iso: string) => {
  const d = parseISO(iso)
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow)
  return toISO(d)
}
export const addMonths = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
export const daysInMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const monthLabel = (ym: string, short = false) => {
  const [y, m] = ym.split('-').map(Number)
  const name = MESES[m - 1]
  return short ? name.slice(0, 3) : `${name} ${y}`
}
export const dayLabel = (iso: string) => {
  const t = todayISO()
  if (iso === t) return 'Hoy'
  if (iso === addDays(t, -1)) return 'Ayer'
  const d = parseISO(iso)
  return d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })
}

export type Period = 'day' | 'week' | 'month' | 'year'
/** rango [from, to] inclusivo para el período que contiene `ref` */
export function rangeFor(period: Period, ref: string): { from: string; to: string } {
  if (period === 'day') return { from: ref, to: ref }
  if (period === 'week') {
    const f = weekStart(ref)
    return { from: f, to: addDays(f, 6) }
  }
  if (period === 'month') {
    const ym = monthOf(ref)
    return { from: `${ym}-01`, to: `${ym}-${pad(daysInMonth(ym))}` }
  }
  const y = ref.slice(0, 4)
  return { from: `${y}-01-01`, to: `${y}-12-31` }
}
export function shiftRef(period: Period, ref: string, dir: -1 | 1): string {
  if (period === 'day') return addDays(ref, dir)
  if (period === 'week') return addDays(ref, 7 * dir)
  if (period === 'month') return `${addMonths(monthOf(ref), dir)}-01`
  return `${Number(ref.slice(0, 4)) + dir}-01-01`
}
export function periodLabel(period: Period, ref: string): string {
  const { from, to } = rangeFor(period, ref)
  if (period === 'day') return dayLabel(ref)
  if (period === 'month') return monthLabel(monthOf(ref))
  if (period === 'year') return ref.slice(0, 4)
  const f = parseISO(from), t = parseISO(to)
  const o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  return `${f.toLocaleDateString('es-AR', o)} – ${t.toLocaleDateString('es-AR', o)}`
}
