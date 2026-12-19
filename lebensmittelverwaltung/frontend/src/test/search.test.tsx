import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { LiveDataProvider } from '../hooks/useLiveData'
import { LocationsProvider } from '../hooks/useLocations'
import { ToastProvider } from '../hooks/useToast'
import { SearchPage } from '../pages/SearchPage'
import { fold, matchesQuery } from '../utils/format'

const base = { barcode: null, brand: null, image_url: null, package_size: null, source: 'manual', created_at: '2026-12-19T00:00:00', next_best_before: null }

afterEach(() => vi.restoreAllMocks())

describe('Suche', () => {
  it('ignoriert Umlaute und Groß-/Kleinschreibung', () => {
    expect(fold('Bergkäse Straße')).toBe('bergkase strasse')
    expect(matchesQuery('KASE berg', 'Bergkäse am Stück')).toBe(true)
    expect(matchesQuery('milch', 'Butter', 'Weihenstephan')).toBe(false)
    expect(matchesQuery('', 'egal')).toBe(true)
  })

  it('findet Produkt mit Mindestbestand ohne Bestand und kann ihn entfernen', async () => {
    const product = { ...base, id: 3, name: 'Milch', unit: 'l', min_stock: 2, total_quantity: 0, below_min_stock: true, batches: [] }
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 })
      if (url.includes('/api/revision')) return json({ revision: 1 })
      if (url.includes('/api/locations')) return json([])
      if (url.includes('/api/products/3')) return json({ ...product, min_stock: null, below_min_stock: false })
      if (url.includes('/api/products')) return json([product])
      throw new Error(`unerwartet: ${url} ${init?.method}`)
    })

    render(
      <LiveDataProvider>
        <LocationsProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={['/suche?filter=min_stock']}>
              <SearchPage />
            </MemoryRouter>
          </ToastProvider>
        </LocationsProvider>
      </LiveDataProvider>,
    )

    expect(await screen.findByText('Milch')).toBeInTheDocument()
    expect(screen.getByText('nicht im Bestand')).toBeInTheDocument()
    expect(screen.getByText('Mindestbestand 2 l')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('with_min_stock=true'))).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Entfernen' }))
    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(([, i]) => i?.method === 'PATCH')
      expect(patch).toBeTruthy()
      expect(JSON.parse(String(patch![1]!.body))).toEqual({ min_stock: 0 })
    })
  })
})
