import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LocationSummary, ProductWithStock } from '../api/types'
import { MoveForm } from '../components/MoveForm'

const loc = (id: number, key: string, name: string, icon = 'fridge'): LocationSummary => ({
  id, key, name, icon, color: 'petrol', sort_order: id, product_count: 0, batch_count: 0, expiring_soon: 0, expired: 0,
})
const locations = [loc(1, 'kuehlschrank', 'Kühlschrank'), loc(2, 'gefrierschrank', 'Gefrierschrank', 'freezer'), loc(3, 'vorratsschrank', 'Vorratsschrank')]
const product: ProductWithStock = {
  id: 7, barcode: null, name: 'Milch', brand: null, image_url: null, package_size: null, unit: 'l', min_stock: null, sorte: null,
  source: 'manual', created_at: '2026-12-19T00:00:00', total_quantity: 2, below_min_stock: false,
  next_best_before: '2027-06-01',
  batches: [{ id: 1, product_id: 7, location_id: 3, quantity: 2, best_before: '2027-06-01', created_at: '2026-12-19T00:00:00' }],
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Umlagern', () => {
  it('übernimmt das bisherige MHD vorausgefüllt und sendet es mit', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(product), { status: 200 }))
    const onMoved = vi.fn()
    render(<MoveForm product={product} locations={locations} onMoved={onMoved} />)

    // Einziger Quell-Ort steht schon fest, MHD ist vorausgefüllt
    expect(screen.getByText('Vorratsschrank')).toBeInTheDocument()
    expect(screen.getByLabelText('Mindesthaltbarkeitsdatum')).toHaveValue('2027-06-01')

    // Ohne Ziel ist der Button gesperrt
    expect(screen.getByRole('button', { name: 'Ziel wählen' })).toBeDisabled()
    fireEvent.click(screen.getByRole('radio', { name: /Kühlschrank/ }))
    fireEvent.click(screen.getByRole('button', { name: 'In Kühlschrank umlagern' }))

    await waitFor(() => expect(onMoved).toHaveBeenCalled())
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]!.body))
    expect(body).toEqual({ product_id: 7, from_location_id: 3, to_location_id: 1, quantity: 1, best_before: '2027-06-01' })
  })

  it('erlaubt „Ohne MHD“ und weist beim Auftauen auf das MHD hin', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(product), { status: 200 }))
    const frozen = { ...product, batches: [{ ...product.batches[0], location_id: 2 }] }
    render(<MoveForm product={frozen} locations={locations} onMoved={vi.fn()} />)
    fireEvent.click(screen.getByRole('radio', { name: /Kühlschrank/ }))
    expect(screen.getByText(/Aufgetaute Ware/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ohne MHD' }))
    expect(screen.getByRole('button', { name: 'Wie bisher' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'In Kühlschrank umlagern' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]!.body)).best_before).toBeNull()
  })
})
