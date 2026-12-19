import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BookInForm } from '../components/BookInForm'
import { LiveDataProvider } from '../hooks/useLiveData'

const LOCATIONS = [
  { id: 1, key: 'bar', name: 'Bar', icon: 'bar', color: 'petrol', sort_order: 1, product_count: 0, batch_count: 0, expiring_soon: 0, expired: 0 },
]
const SORTEN = [{ name: 'Weißer Rum', products: 0, recipes: 3, in_stock: false }]

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Einbuchen mit Sorte', () => {
  it('schickt die Sorte beim Anlegen eines neuen Produkts mit', async () => {
    const calls: Array<{ url: string; body: unknown }> = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes('/api/sorten')) return new Response(JSON.stringify(SORTEN), { status: 200 })
      if (url.includes('/api/revision')) return new Response(JSON.stringify({ revision: 1 }), { status: 200 })
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null })
      if (url.endsWith('/api/products')) return new Response(JSON.stringify({ id: 5, unit: 'Stk', name: 'Bacardi' }), { status: 201 })
      return new Response(JSON.stringify({}), { status: 201 })
    })
    const onBooked = vi.fn()
    render(
      <LiveDataProvider>
        <BookInForm product={null} locations={LOCATIONS as never} onBooked={onBooked} />
      </LiveDataProvider>,
    )
    fireEvent.change(screen.getByPlaceholderText('z. B. Vollmilch 1,5 %'), { target: { value: 'Bacardi Carta Blanca' } })
    fireEvent.change(screen.getByLabelText('Sorte'), { target: { value: 'Weißer Rum' } })
    fireEvent.click(screen.getByRole('button', { name: 'Einbuchen' }))
    await waitFor(() => expect(onBooked).toHaveBeenCalled())
    const create = calls.find((c) => c.url.endsWith('/api/products'))
    expect((create?.body as { sorte: string }).sorte).toBe('Weißer Rum')
  })
})
