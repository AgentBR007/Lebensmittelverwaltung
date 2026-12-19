import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { SorteInfo } from '../api/types'
import { guessSorte, matchSorten, SorteInput } from '../components/SorteInput'
import { formatAmount, missingText } from '../utils/recipes'

const sorten: SorteInfo[] = [
  { name: 'Weißer Rum', products: 1, in_stock: true, recipes: 6 },
  { name: 'Brauner Rum', products: 0, in_stock: false, recipes: 2 },
  { name: 'Gin', products: 0, in_stock: false, recipes: 4 },
  { name: 'Ginger Beer', products: 0, in_stock: false, recipes: 2 },
  { name: 'Rumtopf', products: 0, in_stock: false, recipes: 0 },
]

afterEach(cleanup)

describe('Sorten-Vorschläge', () => {
  it('schlägt passende Sorten vor, Wortanfang und Bestand zuerst', () => {
    expect(matchSorten('rum', sorten).map((s) => s.name)).toEqual(['Weißer Rum', 'Brauner Rum', 'Rumtopf'])
    expect(matchSorten('weiss', sorten).map((s) => s.name)).toEqual(['Weißer Rum'])
    expect(matchSorten('gin', sorten).map((s) => s.name)).toEqual(['Ginger Beer']) // exakte Eingabe wird nicht doppelt gezeigt
    expect(matchSorten('', sorten)).toEqual([])
  })

  it('erkennt die Sorte im Produktnamen (ganzes Wort, längste gewinnt)', () => {
    expect(guessSorte("Gordon's London Dry Gin", sorten)).toBe('Gin')
    expect(guessSorte('Fever-Tree Ginger Beer', sorten)).toBe('Ginger Beer')
    expect(guessSorte('Bacardi Carta Blanca', sorten)).toBeNull()
    expect(guessSorte('Ginseng Tee', sorten)).toBeNull()
  })

  it('übernimmt einen Vorschlag per Antippen', () => {
    let value = 'ru'
    const { rerender } = render(<SorteInput value={value} onChange={(v) => (value = v)} sorten={sorten} />)
    const input = screen.getByRole('combobox')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'rum' } })
    rerender(<SorteInput value={value} onChange={(v) => (value = v)} sorten={sorten} />)
    expect(screen.getByText('im Bestand')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Brauner Rum/ }))
    expect(value).toBe('Brauner Rum')
  })

  it('formatiert Mengen und fehlende Zutaten', () => {
    expect(formatAmount(1.5, 'cl')).toBe('1,5 cl')
    expect(formatAmount(null, null)).toBe('')
    expect(missingText([])).toBe('Alles da')
    expect(missingText(['Gin', 'Tonic Water'])).toBe('Fehlt: Gin, Tonic Water')
  })
})
