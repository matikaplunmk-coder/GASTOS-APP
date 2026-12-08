const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
const usd = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const usd2 = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
export const fmtARS = (n: number) => ars.format(Math.round(n))
export const fmtUSD = (n: number, decimals = false) => (decimals ? usd2 : usd).format(n)
export const fmtCompact = (n: number) =>
  new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
export const fmtPct = (n: number) => `${(n * 100).toFixed(0)}%`
/** Convierte "12.500,50" o "12500.5" a número */
export function parseAmount(s: string): number {
  const t = s.trim().replace(/\s/g, '')
  if (!t) return NaN
  if (t.includes(',')) return Number(t.replace(/\./g, '').replace(',', '.'))
  // solo puntos: si parece separador de miles (1.250 / 12.500.000) lo tratamos como miles
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''))
  return Number(t)
}
