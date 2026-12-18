import type { CSSProperties } from 'react'

// Farbe und Symbol je Lagerort – die Farbe folgt der Temperatur des Ortes
export interface LocationStyle {
  color: string
  soft: string
  ink: string
}

const STYLES: Record<string, LocationStyle> = {
  kuehlschrank: { color: '#2F8F83', soft: '#E1F0ED', ink: '#16524B' },
  gefrierschrank: { color: '#3D6FB6', soft: '#E3EBF6', ink: '#1F3F70' },
  vorratsschrank: { color: '#C08A2E', soft: '#F6EDDC', ink: '#6E4C12' },
  getraenkekuehlschrank: { color: '#4E7D3A', soft: '#E5EEDF', ink: '#2C4A1F' },
}

const FALLBACK: LocationStyle = { color: '#5B6B70', soft: '#E8ECEC', ink: '#1C2B30' }

export function locationStyle(key: string | undefined): LocationStyle {
  return (key && STYLES[key]) || FALLBACK
}

/** CSS-Variablen für ein Element, das in der Lagerort-Farbe erscheinen soll */
export function tintVars(key: string | undefined): CSSProperties {
  const s = locationStyle(key)
  return { '--tint': s.color, '--tint-soft': s.soft, '--tint-ink': s.ink } as CSSProperties
}
