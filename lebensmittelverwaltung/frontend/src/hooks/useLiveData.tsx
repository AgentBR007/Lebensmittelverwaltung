import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

import { api } from '../api/client'

/**
 * Geräte-Sync: Fragt alle paar Sekunden die Änderungs-Revision des Backends ab.
 * Ändert sie sich (z. B. weil auf einem anderen Handy gebucht wurde), laden
 * alle Seiten, die useApiData verwenden, ihre Daten neu.
 */

const POLL_MS = 4000

interface LiveState {
  revision: number
  online: boolean
  refresh: () => void
}

const LiveContext = createContext<LiveState>({ revision: 0, online: true, refresh: () => {} })

export function LiveDataProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0)
  const [online, setOnline] = useState(true)
  const [localTick, setLocalTick] = useState(0)

  const poll = useCallback(async () => {
    try {
      const { revision: r } = await api.revision()
      setOnline(true)
      setRevision((prev) => (prev === r ? prev : r))
    } catch {
      setOnline(false)
    }
  }, [])

  useEffect(() => {
    void poll()
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void poll()
    }, POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && void poll()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    window.addEventListener('online', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      window.removeEventListener('online', onVisible)
    }
  }, [poll])

  // Nach eigenen Änderungen sofort neu laden, ohne auf das nächste Polling zu warten
  const refresh = useCallback(() => {
    setLocalTick((t) => t + 1)
    void poll()
  }, [poll])

  return (
    <LiveContext.Provider value={{ revision: revision * 100000 + localTick, online, refresh }}>
      {children}
    </LiveContext.Provider>
  )
}

export function useLive() {
  return useContext(LiveContext)
}

interface ApiData<T> {
  data: T | undefined
  error: string | null
  loading: boolean
  reload: () => void
}

/** Lädt Daten und lädt sie automatisch neu, sobald sich der Bestand irgendwo ändert. */
export function useApiData<T>(fetcher: () => Promise<T>, deps: unknown[]): ApiData<T> {
  const { revision } = useLive()
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  useEffect(() => {
    let cancelled = false
    fetcherRef
      .current()
      .then((d) => {
        if (!cancelled) {
          setData(d)
          setError(null)
        }
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, tick, ...deps])

  return { data, error, loading, reload: () => setTick((t) => t + 1) }
}
