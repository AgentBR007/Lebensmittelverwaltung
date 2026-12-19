import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { api, ApiError } from '../api/client'
import { ExpiryBadge, PageHeader, ProductImage, ScanButton } from '../components/common'
import { MinusIcon, MoveIcon } from '../components/Icons'
import { useApiData, useLive } from '../hooks/useLiveData'
import { useLocations } from '../hooks/useLocations'
import { useToast } from '../hooks/useToast'
import { formatQuantity, matchesQuery, productCount } from '../utils/format'
import { tintVars } from '../utils/locations'

export function LocationPage() {
  const id = Number(useParams().id)
  const { locations } = useLocations()
  const location = locations.find((l) => l.id === id)
  const { data, loading, error } = useApiData(() => api.locationStock(id), [id])
  const { refresh } = useLive()
  const toast = useToast()
  const [busyId, setBusyId] = useState<number | null>(null)
  const [filter, setFilter] = useState('')
  const shown = data?.filter((p) => matchesQuery(filter, p.name, p.brand))

  async function takeOne(productId: number, name: string, unit: string, total: number) {
    const amount = Math.min(1, total)
    setBusyId(productId)
    try {
      await api.consumeProduct(productId, amount, id)
      toast(`${formatQuantity(amount, unit)} ${name} ausgebucht`)
      refresh()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Ausbuchen fehlgeschlagen', 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <main className="page" style={tintVars(location?.color)}>
      <PageHeader
        title={location?.name ?? 'Lagerort'}
        subtitle={data ? productCount(data.length) : undefined}
        locationKey={location?.color}
      />

      {error && <p className="form-error">{error}</p>}
      {loading && !data && <div className="list-skeleton" />}

      {data && data.length === 0 && (
        <div className="empty">
          <p>Hier ist noch nichts eingebucht.</p>
          <p className="muted">Tippe auf Scannen, um ein Produkt hinzuzufügen.</p>
        </div>
      )}

      {data && data.length > 3 && (
        <input
          className="search-input"
          type="search"
          autoComplete="off"
          placeholder={`In ${location?.name ?? 'diesem Lagerort'} suchen`}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Im Lagerort suchen"
        />
      )}

      {shown && data && data.length > 0 && shown.length === 0 && (
        <div className="empty">
          <p>Hier nichts gefunden.</p>
          <Link className="text-button" to={`/suche?q=${encodeURIComponent(filter)}&filter=all`}>
            In allen Lagerorten suchen
          </Link>
        </div>
      )}

      {shown && shown.length > 0 && (
        <ul className="product-list">
          {shown.map((p) => (
            <li key={p.id} className="product-row">
              <Link to={`/produkt/${p.id}`} className="product-row__main">
                <ProductImage src={p.image_url} name={p.name} />
                <span className="product-row__text">
                  <span className="product-row__name">{p.name}</span>
                  <span className="product-row__sub">
                    {p.below_min_stock && <span className="restock">Nachkaufen</span>}
                    {p.brand && <span>{p.brand}</span>}
                    <ExpiryBadge date={p.next_best_before} />
                  </span>
                </span>
                <span className="product-row__qty">{formatQuantity(p.total_quantity, p.unit)}</span>
              </Link>
              <Link
                className="round-button"
                aria-label={`${p.name} umlagern`}
                to={`/produkt/${p.id}?umlagern=${id}`}
              >
                <MoveIcon size={20} />
              </Link>
              <button
                className="round-button"
                aria-label={`Eins von ${p.name} ausbuchen`}
                disabled={busyId === p.id}
                onClick={() => takeOne(p.id, p.name, p.unit, p.total_quantity)}
              >
                <MinusIcon size={20} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ScanButton locationId={id} />
    </main>
  )
}
