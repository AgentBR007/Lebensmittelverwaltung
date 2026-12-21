// Flaschen/Packungen bei Produkten, die in ml, l, g oder kg geführt werden
import { formatQuantity } from './format'

export const MEASURED_UNITS = ['ml', 'l', 'g', 'kg']

export const isMeasured = (unit: string) => MEASURED_UNITS.includes(unit)

/** "Flasche"/"Flaschen" bei Flüssigem, sonst "Packung"/"Packungen" */
export function packageWord(unit: string, count = 1): string {
  const liquid = unit === 'ml' || unit === 'l'
  if (count === 1) return liquid ? 'Flasche' : 'Packung'
  return liquid ? 'Flaschen' : 'Packungen'
}

const round = (n: number) => Math.round(n * 10000) / 10000

/** Was ist in der angebrochenen Flasche noch drin? Liegt nur Volles da, zählt eine ganze Flasche. */
export function openRest(quantity: number, packageAmount: number | null | undefined): number | null {
  if (!packageAmount || packageAmount <= 0 || quantity <= 0) return null
  const rest = round(quantity % packageAmount)
  const amount = rest < 1e-6 || packageAmount - rest < 1e-6 ? packageAmount : rest
  return Math.min(amount, quantity)
}

/** "2 Flaschen" / "1 Flasche + 1 angebrochene (660 ml)" / "1 angebrochene Flasche (300 ml)" */
export function describePackages(quantity: number, unit: string, packageAmount: number | null | undefined): string | null {
  if (!packageAmount || packageAmount <= 0 || quantity <= 0 || !isMeasured(unit)) return null
  let full = Math.floor((quantity + 1e-6) / packageAmount)
  let rest = round(quantity - full * packageAmount)
  if (rest < 1e-6) rest = 0
  if (rest === 0) return `${formatQuantity(full)} ${packageWord(unit, full)}`
  if (full === 0) return `1 angebrochene ${packageWord(unit)} (${formatQuantity(rest, unit)})`
  return `${formatQuantity(full)} ${packageWord(unit, full)} + 1 angebrochene (${formatQuantity(rest, unit)})`
}

/** Übliche Portionen zum schnellen Ausbuchen */
export function pourOptions(unit: string): Array<[string, number]> {
  switch (unit) {
    case 'ml':
      return [['2 cl', 20], ['4 cl', 40], ['10 cl', 100]]
    case 'l':
      return [['2 cl', 0.02], ['4 cl', 0.04], ['10 cl', 0.1]]
    case 'g':
      return [['50 g', 50], ['100 g', 100], ['250 g', 250]]
    case 'kg':
      return [['100 g', 0.1], ['250 g', 0.25], ['500 g', 0.5]]
    default:
      return []
  }
}

const FACTORS: Record<string, [string, number]> = {
  ml: ['ml', 1], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000], ltr: ['ml', 1000], liter: ['ml', 1000],
  g: ['g', 1], gr: ['g', 1], kg: ['g', 1000],
}
const BASE: Record<string, [string, number]> = { ml: ['ml', 1], l: ['ml', 1000], g: ['g', 1], kg: ['g', 1000] }

/** Inhalt aus der Packungsgröße lesen ("0,7 l" → 700 bei Einheit ml). Mehrfachpackungen nicht. */
export function parsePackageAmount(text: string | null | undefined, unit: string): number | null {
  if (!text || !BASE[unit]) return null
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)\.?\s*$/.exec(text.replace(/\u00a0/g, ' '))
  if (!m) return null
  const number = Number(m[1].replace(',', '.'))
  const found = FACTORS[m[2].toLowerCase()]
  if (!found || !(number > 0)) return null
  const [base, factor] = found
  const [targetBase, targetFactor] = BASE[unit]
  if (base !== targetBase) return null
  return round((number * factor) / targetFactor)
}

/** Kurzform für Listen: "≈ 1,9 Fl." bzw. "≈ 2 Pkg." */
export function describeShort(quantity: number, unit: string, packageAmount: number): string {
  const n = Math.round((quantity / packageAmount) * 10) / 10
  const liquid = unit === 'ml' || unit === 'l'
  return `≈ ${formatQuantity(n)} ${liquid ? 'Fl.' : 'Pkg.'}`
}
