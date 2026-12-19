import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { api, ApiError } from '../api/client'
import type { ProductWithStock } from '../api/types'
import { PageHeader, ProductImage } from '../components/common'
import { useApiData, useLive } from '../hooks/useLiveData'
import { useLocations } from '../hooks/useLocations'
import { useToast } from '../hooks/useToast'
import { formatQuantity } from '../utils/format'

type Filter = 'in_stock' | 'all' | 'min_stock'

const FILTERS: Array<[Filter, string]> = [
  ['in_stock', 'Im Bestand'],
  ['all', 'Alle Produkte'],
  ['min_stock', 'Mit Mindestbestand'],
]

/** Wo liegt das Produkt? "Kühlschrank 2 Stk · Vorratsschrank 1 Stk" */
function placeSummary(p: ProductWithStock, names: Map<number, string>): string {
  const perLocation = new Map<number, number>()
  for (const b of p.batches) perLocation.set(b.location_id, (perLocation.get(b.location_id) ?? 0) + b.quantity)
  return [...perLocation.entries()]
    .map(([id, q]) => `${names.get(id) ?? '?'} ${formatQuantity(q, p.unit)}`)
    .join(' · ')
}

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const filter = (params.get('filter') as Filter) || 'in_stock'
  const [text, setText] = useState(params.get('q') ?? '')
  const [query, setQuery] = useState(text)
  const { locations } = useLocations()
  const { refresh } = useLive()
  const toast = useToast()
  const [busyId, setBusyId] = useState<number | null>(null)

  // Erst 250 ms nach der letzten Eingabe suchen
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(text), 250)
    return () => window.clearTimeout(t)
  }, [text])

  const { data, error, loading } = useApiData(() => api.searchProducts(query, filter), [query, filter])
  const names = new Map(locations.map((l) => [l.id, l.name]))

  const setFilter = (f: Filter) => {
    const next = new URLSearchParams(params)
    if (f === 'in_stock') next.delete('filter')
    else next.set('filter', f)
    setParams(next, { replace: true })
  }

  async function removeMin(p: ProductWithStock) {
    setBusyId(p.id)
    try {
      await api.updateProduct(p.id, { min_stock: 0 })
      toast(`Mindestbestand für ${p.name} entfernt`)
      refresh()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Entfernen fehlgeschlagen', 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <main className="page">
      <PageHeader title="Suche" />

      <input
        className="search-input"
        type="search"
        enterKeyHint="search"
        autoFocus={filter !== 'min_stock'}
        autoComplete="off"
        placeholder="Name, Marke oder Barcode"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Produkt suchen"
      />

      <div className="filter-row" role="radiogroup" aria-label="Filter">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            role="radio"
            aria-checked={filter === key}
            className={`unit-chip ${filter === key ? 'is-selected' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p className="form-error">{error}</p>}
      {loading && !data && <div className="list-skeleton" />}

      {data && data.length === 0 && (
        <div className="empty">
          <p>{query.trim() ? 'Nichts gefunden.' : filter === 'min_stock' ? 'Kein Produkt hat einen Mindestbestand.' : 'Noch keine Produkte.'}</p>
          {query.trim() && filter === 'in_stock' && (
            <button className="text-button" onClick={() => setFilter('all')}>
              Auch Produkte ohne Bestand suchen
            </button>
          )}
        </div>
      )}

      {data && data.length > 0 && (
        <ul className="product-list">
          {data.map((p) => (
            <li key={p.id} className="product-row product-row--search">
              <Link to={`/produkt/${p.id}`} className="product-row__main">
                <ProductImage src={p.image_url} name={p.name} />
                <span className="product-row__text">
                  <span className="product-row__name">{p.name}</span>
                  <span className="product-row__sub">
                    {p.brand && <span>{p.brand}</span>}
                    {p.below_min_stock && <span className="restock">Nachkaufen</span>}
                  </span>
                  <span className="product-row__places">
                    {p.total_quantity > 0 ? placeSummary(p, names) : 'nicht im Bestand'}
                  </span>
                  {p.min_stock ? (
                    <span className="product-row__min">Mindestbestand {formatQuantity(p.min_stock, p.unit)}</span>
                  ) : null}
                </span>
                {p.total_quantity > 0 && <span className="product-row__qty">{formatQuantity(p.total_quantity, p.unit)}</span>}
              </Link>
              {filter === 'min_stock' && (
                <button className="pill-button pill-button--quiet" disabled={busyId === p.id} onClick={() => removeMin(p)}>
                  Entfernen
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
