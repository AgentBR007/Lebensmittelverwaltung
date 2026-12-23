import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BookInForm } from '../components/BookInForm'
import { LiveDataProvider } from '../hooks/useLiveData'

const LOCATIONS = [
  { id: 1, name: 'Kühlschrank', icon: 'fridge', color: 'petrol' },
  { id: 2, name: 'Keller', icon: 'pantry', color: 'petrol' },
  { id: 3, name: 'Bar', icon: 'bar', color: 'petrol' },
]
const PRODUCT = {
  id: 7, name: 'Joghurt', unit: 'Stk', package_amount: null, sorte: null, total_quantity: 6,
  batches: [
    { id: 1, location_id: 1, quantity: 3, best_before: '2027-01-01' },
    { id: 2, location_id: 1, quantity: 1, best_before: null },
    { id: 3, location_id: 2, quantity: 2, best_before: null },
  ],
}

beforeEach(() => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
    new Response(JSON.stringify(String(input).includes('revision') ? { revision: 1 } : []), { status: 200 }),
  )
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const show = (product: unknown) =>
  render(
    <LiveDataProvider>
      <BookInForm product={product as never} locations={LOCATIONS as never} defaultLocationId={1} onBooked={() => {}} />
    </LiveDataProvider>,
  )

describe('Vorhandener Bestand beim Einbuchen', () => {
  it('zählt alle Chargen am gewählten Lagerort und folgt dem Wechsel', () => {
    show(PRODUCT)
    expect(screen.getByRole('status')).toHaveTextContent('Kühlschrank: schon 4 Stk da')
    expect(screen.getByRole('status')).toHaveTextContent('Woanders: Keller 2 Stk')
    fireEvent.click(screen.getByRole('radio', { name: 'Bar' }))
    expect(screen.getByRole('status')).toHaveTextContent('Bar: noch nichts davon da')
    expect(screen.getByRole('status')).toHaveTextContent('Kühlschrank 4 Stk · Keller 2 Stk')
  })

  it('zeigt Flaschen bei ml-Produkten und nichts bei neuen Produkten', () => {
    show({ ...PRODUCT, unit: 'ml', package_amount: 700, batches: [{ id: 1, location_id: 1, quantity: 1400, best_before: null }] })
    expect(screen.getByRole('status')).toHaveTextContent('schon 2 Flaschen da')
    cleanup()
    show(null)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
