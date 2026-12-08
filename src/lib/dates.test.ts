import { describe, expect, it } from 'vitest'
import { addMonths, rangeFor, weekStart } from './dates'

describe('dates', () => {
  it('semana arranca el lunes', () => {
    expect(weekStart('2026-12-08')).toBe('2026-12-07') // martes
    expect(weekStart('2026-12-06')).toBe('2026-11-30') // domingo
  })
  it('rangos', () => {
    expect(rangeFor('month', '2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(rangeFor('week', '2026-12-08')).toEqual({ from: '2026-12-07', to: '2026-12-13' })
    expect(rangeFor('year', '2026-12-08')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
  it('suma meses cruzando año', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
  })
})
