import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ProductWithStock } from '../api/types'
import { MinStockEditor } from '../components/MinStockEditor'

const PRODUCT: ProductWithStock = {
  id: 7, barcode: null, name: 'Milch', brand: null, image_url: null, package_size: null, unit: 'l',
  min_stock: null, sorte: null, package_amount: null, source: 'manual', created_at: '2026-12-19T00:00:00', total_quantity: 1,
  below_min_stock: false, next_best_before: null, batches: [],
}

afterEach(() => vi.restoreAllMocks())

describe('Mindestbestand', () => {
  it('zeigt "keiner" und speichert einen Wert mit Komma', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ...PRODUCT, min_stock: 1.5 }), { status: 200 }),
    )
    render(<MinStockEditor product={PRODUCT} />)
    expect(screen.getByText('keiner')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Mindestbestand/ }))
    fireEvent.change(screen.getByLabelText('Mindestbestand'), { target: { value: '1,5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/api/products/7')
    expect(init?.method).toBe('PATCH')
    expect(JSON.parse(String(init?.body))).toEqual({ min_stock: 1.5 })
  })

  it('markiert Produkte unter Mindestbestand', () => {
    render(<MinStockEditor product={{ ...PRODUCT, min_stock: 2, below_min_stock: true }} />)
    expect(screen.getByText('Nachkaufen')).toBeInTheDocument()
    expect(screen.getByText('2 l')).toBeInTheDocument()
  })
})
