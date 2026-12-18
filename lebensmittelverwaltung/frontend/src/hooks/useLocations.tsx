import { createContext, useContext, type ReactNode } from 'react'

import { api } from '../api/client'
import type { LocationSummary } from '../api/types'
import { useApiData } from './useLiveData'

interface LocationsState {
  locations: LocationSummary[]
  loading: boolean
  error: string | null
}

const LocationsContext = createContext<LocationsState>({ locations: [], loading: true, error: null })

export function LocationsProvider({ children }: { children: ReactNode }) {
  const { data, loading, error } = useApiData(api.locations, [])
  return (
    <LocationsContext.Provider value={{ locations: data ?? [], loading, error }}>{children}</LocationsContext.Provider>
  )
}

export function useLocations() {
  return useContext(LocationsContext)
}
