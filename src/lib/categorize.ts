import type { Category, PublicState } from '../types'

export const norm = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim()

const tokens = (s: string) => norm(s).split(' ').filter((t) => t.length > 1)

/**
 * Sugiere categoría. Primero lo aprendido de correcciones del usuario,
 * después las palabras clave de cada categoría. Devuelve null si no hay pista.
 */
export function suggestCategory(
  text: string,
  categories: Category[],
  learned: PublicState['learned'],
): string | null {
  const toks = tokens(text)
  if (!toks.length) return null
  const ids = new Set(categories.map((c) => c.id))
  const score: Record<string, number> = {}

  for (const t of toks) {
    const l = learned[t]
    if (l) for (const [cid, n] of Object.entries(l)) if (ids.has(cid)) score[cid] = (score[cid] ?? 0) + 3 * n
  }
  const phrase = ' ' + norm(text) + ' '
  for (const c of categories) {
    for (const k of c.keywords) {
      const nk = norm(k)
      if (!nk) continue
      if (phrase.includes(' ' + nk + ' ')) score[c.id] = (score[c.id] ?? 0) + (nk.includes(' ') ? 2 : 1)
    }
  }
  let best: string | null = null
  let bestScore = 0
  for (const [cid, s] of Object.entries(score)) if (s > bestScore) (best = cid), (bestScore = s)
  return best
}

export function learn(learned: PublicState['learned'], text: string, categoryId: string): PublicState['learned'] {
  const next = { ...learned }
  for (const t of tokens(text)) {
    const cur = { ...(next[t] ?? {}) }
    cur[categoryId] = (cur[categoryId] ?? 0) + 1
    next[t] = cur
  }
  return next
}
