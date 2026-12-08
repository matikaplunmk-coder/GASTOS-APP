import type { Category, PublicState } from '../types'

export const defaultCategories: Category[] = [
  { id: 'vivienda', name: 'Vivienda', color: '#f97316', icon: '🏠', keywords: ['alquiler', 'expensas', 'luz', 'gas', 'agua', 'abl', 'internet', 'wifi', 'cable', 'seguro hogar'] },
  { id: 'super', name: 'Supermercado', color: '#16a34a', icon: '🛒', keywords: ['super', 'supermercado', 'coto', 'carrefour', 'dia', 'jumbo', 'disco', 'verduleria', 'carniceria', 'almacen', 'limpieza', 'lavandina', 'detergente'] },
  { id: 'afuera', name: 'Comida afuera', color: '#dc2626', icon: '🍽️', keywords: ['restaurante', 'resto', 'cena', 'almuerzo', 'delivery', 'pedidosya', 'rappi', 'pizza', 'sushi', 'hamburguesa', 'cafe', 'bar', 'birra', 'cerveza'] },
  { id: 'snacks', name: 'Kiosco y snacks', color: '#eab308', icon: '🍫', keywords: ['alfajor', 'coca', 'gaseosa', 'golosina', 'chocolate', 'kiosco', 'snack', 'papas', 'chicle', 'helado', 'agua mineral'] },
  { id: 'transporte', name: 'Transporte', color: '#2563eb', icon: '🚌', keywords: ['sube', 'colectivo', 'subte', 'tren', 'nafta', 'uber', 'cabify', 'taxi', 'peaje', 'estacionamiento', 'bondi'] },
  { id: 'salud', name: 'Salud', color: '#0d9488', icon: '💊', keywords: ['farmacia', 'medico', 'obra social', 'prepaga', 'dentista', 'remedio', 'psicologo', 'analisis'] },
  { id: 'ocio', name: 'Ocio', color: '#9333ea', icon: '🎬', keywords: ['cine', 'salida', 'boliche', 'teatro', 'recital', 'juego', 'libro', 'viaje', 'paseo'] },
  { id: 'ropa', name: 'Ropa', color: '#db2777', icon: '👕', keywords: ['ropa', 'zapatillas', 'remera', 'pantalon', 'campera', 'zapatos'] },
  { id: 'suscripciones', name: 'Suscripciones', color: '#475569', icon: '📺', keywords: ['netflix', 'spotify', 'disney', 'hbo', 'youtube', 'icloud', 'suscripcion', 'celular', 'claro', 'personal', 'movistar'] },
  { id: 'otros', name: 'Otros', color: '#a8a29e', icon: '📦', keywords: [] },
]

export const defaultState = (): PublicState => ({
  version: 1,
  names: { a: 'Yo', b: 'Mi novia' },
  me: 'a',
  theme: 'system',
  categories: defaultCategories,
  expenses: [],
  recurring: [],
  incomes: [],
  learned: {},
  rate: { value: 1200, updatedAt: 0, source: 'default' },
})

export const palette = ['#f97316', '#ea580c', '#fb923c', '#f59e0b', '#16a34a', '#0d9488', '#2563eb', '#9333ea', '#db2777', '#dc2626', '#475569', '#a8a29e']
