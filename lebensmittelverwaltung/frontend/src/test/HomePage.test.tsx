import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { LiveDataProvider } from '../hooks/useLiveData'
import { LocationsProvider } from '../hooks/useLocations'
import { HomePage } from '../pages/HomePage'

const LOCATIONS = [
  { id: 1, key: 'kuehlschrank', name: 'Kühlschrank', icon: 'fridge', sort_order: 1, product_count: 3, batch_count: 4, expiring_soon: 1, expired: 0 },
  { id: 2, key: 'gefrierschrank', name: 'Gefrierschrank', icon: 'freezer', sort_order: 2, product_count: 0, batch_count: 0, expiring_soon: 0, expired: 0 },
  { id: 3, key: 'vorratsschrank', name: 'Vorratsschrank', icon: 'pantry', sort_order: 3, product_count: 1, batch_count: 1, expiring_soon: 0, expired: 1 },
  { id: 4, key: 'getraenkekuehlschrank', name: 'Getränkekühlschrank', icon: 'drinks', sort_order: 4, product_count: 12, batch_count: 12, expiring_soon: 0, expired: 0 },
]

afterEach(() => vi.restoreAllMocks())

describe('Startseite', () => {
  it('zeigt vier Lagerorte und die Scan-Taste', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      const body = url.includes('/api/revision')
        ? { revision: 1 }
        : url.includes('/api/recipes')
          ? [{ id: 1, name: 'Gin Tonic', missing: [] }, { id: 2, name: 'Mojito', missing: ['Minze'] }]
          : LOCATIONS
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    })

    render(
      <LiveDataProvider>
        <LocationsProvider>
          <MemoryRouter>
            <HomePage />
          </MemoryRouter>
        </LocationsProvider>
      </LiveDataProvider>,
    )

    expect(await screen.findByText('Kühlschrank')).toBeInTheDocument()
    expect(screen.getByText('Gefrierschrank')).toBeInTheDocument()
    expect(screen.getByText('Vorratsschrank')).toBeInTheDocument()
    expect(screen.getByText('Getränkekühlschrank')).toBeInTheDocument()
    expect(screen.getByText('3 Produkte')).toBeInTheDocument()
    expect(screen.getByText('leer')).toBeInTheDocument()
    expect(screen.getByText('1 abgelaufen')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Scannen/ })).toBeInTheDocument()
    expect(await screen.findByText('1 jetzt möglich')).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Lagerorte' })).getAllByRole('link')).toHaveLength(4)
  })
})
