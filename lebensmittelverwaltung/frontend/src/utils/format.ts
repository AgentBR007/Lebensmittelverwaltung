// Deutsche Formate für Mengen und Datumsangaben

const qtyFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 })
const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
const longDateFormat = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

export function formatQuantity(quantity: number, unit?: string): string {
  const q = qtyFormat.format(quantity)
  return unit ? `${q} ${unit}` : q
}

/** "1,5" oder "1.5" → 1.5; ungültig → null */
export function parseQuantity(input: string): number | null {
  const cleaned = input.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,3})?$/.test(cleaned)) return null
  const n = Number(cleaned)
  return n > 0 ? n : null
}

/** ISO-Datum (yyyy-mm-dd) als lokales Datum ohne Zeitzonenverschiebung */
export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  d.setDate(d.getDate() + days)
  return d
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  d.setMonth(d.getMonth() + months)
  return d
}

export function formatDate(iso: string): string {
  return dateFormat.format(parseIsoDate(iso))
}

export function formatToday(today = new Date()): string {
  return longDateFormat.format(today)
}

export function daysUntil(iso: string, today = new Date()): number {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((parseIsoDate(iso).getTime() - t.getTime()) / 86_400_000)
}

export type ExpiryLevel = 'expired' | 'soon' | 'ok'

// Wie in Home Assistant eingestellt (Add-on-Option mhd_warntage), Standard 3
let warningDays = 3
export function setWarningDays(days: number) {
  if (Number.isFinite(days) && days >= 0) warningDays = days
}

export function expiryLevel(iso: string, today = new Date()): ExpiryLevel {
  const days = daysUntil(iso, today)
  if (days < 0) return 'expired'
  if (days <= warningDays) return 'soon'
  return 'ok'
}

/** Kurzer, gut lesbarer MHD-Text */
export function expiryLabel(iso: string, today = new Date()): string {
  const days = daysUntil(iso, today)
  if (days < -1) return `seit ${-days} Tagen abgelaufen`
  if (days === -1) return 'seit gestern abgelaufen'
  if (days === 0) return 'MHD heute'
  if (days === 1) return 'MHD morgen'
  if (days <= 6) return `MHD in ${days} Tagen`
  return `MHD ${formatDate(iso)}`
}

export function productCount(n: number): string {
  if (n === 0) return 'leer'
  return n === 1 ? '1 Produkt' : `${n} Produkte`
}

/** Kleinschreibung ohne Umlaut-Akzente: "Käse" → "kase" (wie im Backend) */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
}

/** Alle eingegebenen Wörter müssen im Text vorkommen, Reihenfolge egal */
export function matchesQuery(query: string, ...fields: Array<string | null | undefined>): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const haystack = fold(fields.filter(Boolean).join(' '))
  return words.every((w) => haystack.includes(w))
}
