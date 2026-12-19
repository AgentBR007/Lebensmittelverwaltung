import { useId, useState } from 'react'

import type { SorteInfo } from '../api/types'
import { fold } from '../utils/format'

/** Passende Sorten zum eingegebenen Text: Wortanfang zuerst, dann enthalten */
export function matchSorten(text: string, sorten: SorteInfo[], limit = 6): SorteInfo[] {
  const q = fold(text.trim())
  if (!q) return []
  const hits = sorten.filter((s) => fold(s.name).includes(q) && fold(s.name) !== q)
  const starts = (s: SorteInfo) => fold(s.name).split(/\s+/).some((w) => w.startsWith(q))
  hits.sort((a, b) => Number(starts(b)) - Number(starts(a)) || Number(b.in_stock) - Number(a.in_stock) || a.name.localeCompare(b.name, 'de'))
  return hits.slice(0, limit)
}

/** Sorte, die im Produktnamen vorkommt ("Gordon's London Dry Gin" → "Gin"); die längste gewinnt */
export function guessSorte(productText: string, sorten: SorteInfo[]): string | null {
  const words = ` ${fold(productText).replace(/[^\p{L}\p{N}]+/gu, ' ')} `
  let best: string | null = null
  for (const s of sorten) {
    const key = fold(s.name)
    if (key.length >= 3 && words.includes(` ${key} `) && (!best || key.length > fold(best).length)) best = s.name
  }
  return best
}

function hint(s: SorteInfo): string {
  if (s.in_stock) return 'im Bestand'
  if (s.recipes > 0) return s.recipes === 1 ? '1 Rezept' : `${s.recipes} Rezepte`
  if (s.products > 0) return 'kein Bestand'
  return ''
}

/** Freitext mit Vorschlägen bekannter Sorten beim Tippen */
export function SorteInput({
  value,
  onChange,
  sorten,
  placeholder = 'z. B. Weißer Rum',
  autoFocus,
  label = 'Sorte',
}: {
  value: string
  onChange: (v: string) => void
  sorten: SorteInfo[]
  placeholder?: string
  autoFocus?: boolean
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const matches = open ? matchSorten(value, sorten) : []

  return (
    <div className="sorte-input">
      <input
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        autoCapitalize="words"
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-expanded={matches.length > 0}
        aria-controls={listId}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      />
      {matches.length > 0 && (
        <ul className="sorte-suggestions" id={listId} role="listbox">
          {matches.map((s) => (
            <li key={s.name} role="option" aria-selected={false}>
              <button
                type="button"
                // vor dem Blur auslösen, sonst schließt die Liste zuerst
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(s.name)
                  setOpen(false)
                }}
              >
                <span>{s.name}</span>
                <span className={`sorte-suggestions__hint ${s.in_stock ? 'is-stock' : ''}`}>{hint(s)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
