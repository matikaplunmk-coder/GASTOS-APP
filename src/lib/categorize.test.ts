import { describe, expect, it } from 'vitest'
import { learn, suggestCategory } from './categorize'
import { defaultCategories as cats } from './defaults'

describe('categorize', () => {
  it('reconoce por palabras clave', () => {
    expect(suggestCategory('Alquiler diciembre', cats, {})).toBe('vivienda')
    expect(suggestCategory('Expensas', cats, {})).toBe('vivienda')
    expect(suggestCategory('Alfajor', cats, {})).toBe('snacks')
    expect(suggestCategory('Coca chica', cats, {})).toBe('snacks')
    expect(suggestCategory('Cafe con Sol', cats, {})).toBe('afuera')
  })
  it('devuelve null si no sabe', () => {
    expect(suggestCategory('xyz', cats, {})).toBeNull()
  })
  it('aprende de correcciones', () => {
    const l = learn({}, 'Panadería Lola', 'afuera')
    expect(suggestCategory('panaderia', cats, l)).toBe('afuera')
  })
  it('ignora categorías borradas', () => {
    const l = learn({}, 'tele', 'borrada')
    expect(suggestCategory('tele', cats, l)).toBeNull()
  })
})
