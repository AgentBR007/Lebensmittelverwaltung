import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { api, ApiError } from '../api/client'
import type { Batch } from '../api/types'
import { BookInForm } from '../components/BookInForm'
import { BatchList, PageHeader, ProductImage } from '../components/common'
import { MinStockEditor } from '../components/MinStockEditor'
import { MoveForm } from '../components/MoveForm'
import { useApiData, useLive } from '../hooks/useLiveData'
import { useLocations } from '../hooks/useLocations'
import { useToast } from '../hooks/useToast'
import { formatQuantity } from '../utils/format'

export function ProductPage() {
  const id = Number(useParams().id)
  const { data: product, error, loading } = useApiData(() => api.product(id), [id])
  const { locations } = useLocations()
  const { refresh } = useLive()
  const toast = useToast()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [params, setParams] = useSearchParams()
  const fromParam = params.get('umlagern')
  const [moving, setMoving] = useState(fromParam !== null)

  if (loading && !product) {
    return (
      <main className="page">
        <PageHeader title="Produkt" />
        <div className="lookup-skeleton" />
      </main>
    )
  }
  if (error || !product) {
    return (
      <main className="page">
        <PageHeader title="Produkt" />
        <p className="form-error">{error ?? 'Produkt nicht gefunden'}</p>
      </main>
    )
  }

  async function consume(batch: Batch, quantity: number) {
    if (!product) return
    setBusy(true)
    try {
      await api.consumeBatch(batch.id, quantity)
      toast(`${formatQuantity(quantity, product.unit)} ${product.name} ausgebucht`)
      refresh()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Ausbuchen fehlgeschlagen', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page page--form">
      <PageHeader title={product.name} subtitle={product.brand ?? undefined} />

      <section className="product-hero">
        <ProductImage src={product.image_url} name={product.name} size={88} />
        <div>
          <p className="product-hero__total">{formatQuantity(product.total_quantity, product.unit)}</p>
          <p className="product-hero__meta">
            {[product.package_size, product.barcode].filter(Boolean).join(', ') || 'ohne Barcode'}
          </p>
        </div>
      </section>

      <MinStockEditor key={`${product.id}-${product.min_stock}`} product={product} />

      <h3 className="section-title">Chargen</h3>
      <BatchList batches={product.batches} unit={product.unit} locations={locations} busy={busy} onConsume={consume} />

      {moving ? (
        <>
          <h3 className="section-title">Umlagern</h3>
          <MoveForm
            product={product}
            locations={locations}
            defaultFromId={fromParam ? Number(fromParam) : null}
            onMoved={({ quantity, fromId, toId }) => {
              const name = (i: number) => locations.find((l) => l.id === i)?.name ?? '?'
              toast(`${formatQuantity(quantity, product.unit)} ${product.name}: ${name(fromId)} → ${name(toId)}`)
              setMoving(false)
              setParams({}, { replace: true })
              refresh()
            }}
          />
          <button className="text-button" onClick={() => setMoving(false)}>
            Abbrechen
          </button>
        </>
      ) : adding ? (
        <>
          <h3 className="section-title">Mehr einbuchen</h3>
          <BookInForm
            product={product}
            locations={locations}
            defaultLocationId={product.batches[0]?.location_id}
            onBooked={({ quantity, locationId }) => {
              const loc = locations.find((l) => l.id === locationId)
              toast(loc ? `${formatQuantity(quantity, product.unit)} im ${loc.name} eingebucht` : 'Eingebucht')
              setAdding(false)
              refresh()
            }}
          />
        </>
      ) : (
        <div className="sticky-action">
          {product.total_quantity > 0 && (
            <button className="secondary-button" onClick={() => setMoving(true)}>
              Umlagern
            </button>
          )}
          <button className="secondary-button" onClick={() => setAdding(true)}>
            Mehr einbuchen
          </button>
          {product.total_quantity === 0 && (
            <button className="text-button" onClick={() => navigate('/')}>
              Zur Übersicht
            </button>
          )}
        </div>
      )}
    </main>
  )
}
