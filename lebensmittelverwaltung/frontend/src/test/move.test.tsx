import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LocationSummary, ProductWithStock } from '../api/types'
import { MoveForm } from '../components/MoveForm'

const loc = (id: number, key: string, name: string, icon = 'fridge'): LocationSummary => ({
  id, key, name, icon, color: 'petrol', sort_order: id, product_count: 0, batch_count: 0, expiring_soon: 0, expired: 0,
})
const locations = [loc(1, 'kuehlschrank', 'Kühlschrank'), loc(2, 'gefrierschrank', 'Gefrierschrank', 'freezer'), loc(3, 'vorratsschrank', 'Vorratsschrank')]
const product: ProductWithStock = {
  id: 7, barcode: null, name: 'Milch', brand: null, image_url: null, package_size: null, unit: 'l', min_stock: null, sorte: null, package_amount: null,
  source: 'manual', created_at: '2026-12-19T00:00:00', total_quantity: 2, below_min_stock: false,
  next_best_before: '2027-06-01',
  batches: [{ id: 1, product_id: 7, location_id: 3, quantity: 2, best_before: '2027-06-01', created_at: '2026-12-19T00:00:00' }],
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Umlagern', () => {
  it('behält standardmäßig jedes MHD und zeigt, was mitwandert', async () => {
    const three: ProductWithStock = {
      ...product, total_quantity: 3,
      batches: [
        { id: 1, product_id: 7, location_id: 3, quantity: 1, best_before: '2026-12-30', created_at: '2026-12-19T00:00:00' },
        { id: 2, product_id: 7, location_id: 3, quantity: 1, best_before: '2027-01-10', created_at: '2026-12-19T00:00:00' },
        { id: 3, product_id: 7, location_id: 3, quantity: 1, best_before: '2027-03-01', created_at: '2026-12-19T00:00:00' },
      ],
    }
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(three), { status: 200 }))
    const onMoved = vi.fn()
    render(<MoveForm product={three} locations={locations} onMoved={onMoved} />)

    expect(screen.getByRole('radio', { name: 'Wie bisher' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: 'Ziel wählen' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Menge'), { target: { value: '3' } })
    expect(screen.getByText(/eigenes MHD/)).toBeInTheDocument()
    expect(screen.getByText('bis 30.12.2026')).toBeInTheDocument()
    expect(screen.getByText('bis 10.01.2027')).toBeInTheDocument()
    expect(screen.getByText('bis 01.03.2027')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /Kühlschrank/ }))
    fireEvent.click(screen.getByRole('button', { name: 'In Kühlschrank umlagern' }))
    await waitFor(() => expect(onMoved).toHaveBeenCalled())
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]!.body))
    expect(body).toEqual({ product_id: 7, from_location_id: 3, to_location_id: 1, quantity: 3, best_before: null, keep_best_before: true })
  })

  it('setzt auf Wunsch ein neues MHD für alle, eingetippt ohne Punkte', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(product), { status: 200 }))
    const frozen = { ...product, batches: [{ ...product.batches[0], location_id: 2 }] }
    render(<MoveForm product={frozen} locations={locations} onMoved={vi.fn()} />)
    fireEvent.click(screen.getByRole('radio', { name: /Kühlschrank/ }))
    expect(screen.getByText(/Aufgetaute Ware/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Neues MHD für alle' }))
    const field = screen.getByLabelText('Mindesthaltbarkeitsdatum')
    expect(field).toHaveValue('') // nichts vorausgewählt
    fireEvent.change(field, { target: { value: '241226' } })
    expect(field).toHaveValue('24.12.26')
    fireEvent.click(screen.getByRole('button', { name: 'In Kühlschrank umlagern' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]!.body))
    expect(body.best_before).toBe('2026-12-24')
    expect(body.keep_best_before).toBe(false)
  })
})
