import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { LiveDataProvider } from '../hooks/useLiveData'
import { LocationsProvider } from '../hooks/useLocations'
import { ToastProvider } from '../hooks/useToast'
import { LocationsPage } from '../pages/LocationsPage'

const locs = [
  { id: 1, key: 'kuehlschrank', name: 'Kühlschrank', icon: 'fridge', color: 'petrol', sort_order: 1, product_count: 3, batch_count: 3, expiring_soon: 0, expired: 0 },
  { id: 2, key: 'ort-5', name: 'Keller', icon: 'cellar', color: 'grau', sort_order: 2, product_count: 0, batch_count: 0, expiring_soon: 0, expired: 0 },
]

function setup() {
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    const json = (b: unknown, status = 200) => new Response(b === undefined ? null : JSON.stringify(b), { status })
    if (url.includes('/api/revision')) return json({ revision: 1 })
    if (url.endsWith('/api/locations') && !init?.method) return json(locs)
    if (init?.method === 'DELETE' || init?.method === 'PUT') return new Response(null, { status: 204 })
    return json({ ...locs[0], id: 9, name: 'Bar' }, 201)
  })
  render(
    <LiveDataProvider>
      <LocationsProvider>
        <ToastProvider>
          <MemoryRouter>
            <LocationsPage />
          </MemoryRouter>
        </ToastProvider>
      </LocationsProvider>
    </LiveDataProvider>,
  )
  return fetchMock
}

const bodyOf = (fetchMock: ReturnType<typeof setup>, method: string) => {
  const call = fetchMock.mock.calls.find(([, i]) => (i?.method ?? 'GET') === method)
  return call ? { url: String(call[0]), body: call[1]?.body ? JSON.parse(String(call[1].body)) : null } : null
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Lagerorte verwalten', () => {
  it('legt einen neuen Lagerort mit Symbol und Farbe an', async () => {
    const fetchMock = setup()
    await screen.findByText('Keller')
    fireEvent.click(screen.getByRole('button', { name: /Neuer Lagerort/ }))
    fireEvent.change(screen.getByLabelText('Name des Lagerorts'), { target: { value: 'Bar' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Bar' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Beere' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lagerort anlegen' }))
    await waitFor(() => expect(bodyOf(fetchMock, 'POST')).not.toBeNull())
    expect(bodyOf(fetchMock, 'POST')!.body).toEqual({ name: 'Bar', icon: 'bar', color: 'beere' })
  })

  it('löscht nur leere Lagerorte nach Rückfrage', async () => {
    const fetchMock = setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Kühlschrank bearbeiten' }))
    expect(screen.queryByRole('button', { name: 'Lagerort löschen' })).toBeNull()
    expect(screen.getByText(/muss der Lagerort leer sein/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))

    fireEvent.click(screen.getByRole('button', { name: 'Keller bearbeiten' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lagerort löschen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }))
    await waitFor(() => expect(bodyOf(fetchMock, 'DELETE')?.url).toContain('/api/locations/2'))
  })

  it('sortiert per Pfeil', async () => {
    const fetchMock = setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Keller nach oben' }))
    await waitFor(() => expect(bodyOf(fetchMock, 'PUT')?.body).toEqual({ ids: [2, 1] }))
  })
})
