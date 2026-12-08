export interface BlueRate { value: number; updatedAt: number }

/** Dólar blue desde dolarapi.com (usamos el precio de venta). */
export async function fetchBlue(signal?: AbortSignal): Promise<BlueRate> {
  const r = await fetch('https://dolarapi.com/v1/dolares/blue', { signal })
  if (!r.ok) throw new Error(`dolarapi ${r.status}`)
  const j = await r.json()
  const value = Number(j.venta)
  if (!Number.isFinite(value) || value <= 0) throw new Error('respuesta inválida')
  return { value, updatedAt: Date.now() }
}
