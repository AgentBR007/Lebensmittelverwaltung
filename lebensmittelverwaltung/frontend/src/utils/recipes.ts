import { formatQuantity } from './format'

export const RECIPE_UNITS = ['cl', 'ml', 'l', 'g', 'Stk', 'TL', 'EL', 'Spritzer', 'Scheibe', 'Stück', 'Blatt', 'Zweig', 'Prise', 'Würfel', 'Zeste', 'Handvoll']

/** "4 cl", "½ Stk" → hier schlicht "0,5 Stk"; ohne Menge leer */
export function formatAmount(amount: number | null, unit: string | null): string {
  if (amount === null || amount === undefined) return unit ?? ''
  return [formatQuantity(amount), unit].filter(Boolean).join(' ')
}

export function missingText(missing: string[]): string {
  if (missing.length === 0) return 'Alles da'
  return `Fehlt: ${missing.join(', ')}`
}
