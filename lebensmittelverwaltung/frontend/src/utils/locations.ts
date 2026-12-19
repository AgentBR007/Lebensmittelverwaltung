import type { CSSProperties } from 'react'

// Farbe je Lagerort – frei wählbar aus einer festen, gut lesbaren Palette
export interface LocationStyle {
  color: string
  soft: string
  ink: string
}

export const LOCATION_COLORS: Record<string, LocationStyle & { label: string }> = {
  petrol: { label: 'Petrol', color: '#2F8F83', soft: '#E1F0ED', ink: '#16524B' },
  blau: { label: 'Blau', color: '#3D6FB6', soft: '#E3EBF6', ink: '#1F3F70' },
  ocker: { label: 'Ocker', color: '#C08A2E', soft: '#F6EDDC', ink: '#6E4C12' },
  gruen: { label: 'Grün', color: '#4E7D3A', soft: '#E5EEDF', ink: '#2C4A1F' },
  beere: { label: 'Beere', color: '#A3405F', soft: '#F5E3E9', ink: '#5E1F33' },
  violett: { label: 'Violett', color: '#6E5AA8', soft: '#ECE8F5', ink: '#3A2D66' },
  rost: { label: 'Rost', color: '#A65A2E', soft: '#F4E6DD', ink: '#5C2E12' },
  grau: { label: 'Grau', color: '#5B6B70', soft: '#E8ECEC', ink: '#1C2B30' },
}

export function locationStyle(color: string | undefined): LocationStyle {
  return (color && LOCATION_COLORS[color]) || LOCATION_COLORS.grau
}

/** CSS-Variablen für ein Element, das in der Lagerort-Farbe erscheinen soll */
export function tintVars(color: string | undefined): CSSProperties {
  const s = locationStyle(color)
  return { '--tint': s.color, '--tint-soft': s.soft, '--tint-ink': s.ink } as CSSProperties
}
