import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { api, ApiError } from '../api/client'
import type { Batch, LookupResult, ProductWithStock } from '../api/types'
import { BookInForm, type BookedInfo } from '../components/BookInForm'
import { MoveForm, type MovedInfo } from '../components/MoveForm'
import { BatchList, PageHeader, ProductImage } from '../components/common'
import { useApiData, useLive } from '../hooks/useLiveData'
import { useLocations } from '../hooks/useLocations'
import { useToast } from '../hooks/useToast'
import { formatQuantity } from '../utils/format'
import { isMeasured } from '../utils/packages'
import { ConsumeSheet } from '../components/ConsumeSheet'

function statusNote(r: LookupResult): { text: string; tone: 'info' | 'warn' } | null {
  switch (r.status) {
    case 'not_found':
      return { text: 'Nicht in Open Food Facts gefunden. Gib den Namen einmal selbst ein.', tone: 'info' }
    case 'unavailable':
      return { text: r.message ?? 'Open Food Facts ist gerade nicht erreichbar. Bitte manuell erfassen.', tone: 'warn' }
    case 'found':
      return r.message ? { text: r.message, tone: 'warn' } : null
    default:
      return null
  }
}

export function BarcodePage() {
  const code = useParams().code ?? ''
  const [params] = useSearchParams()
  const ort = params.get('ort') ? Number(params.get('ort')) : null
  const navigate = useNavigate()
  const toast = useToast()
  const { refresh } = useLive()
  const { locations } = useLocations()
  const { data, error, loading } = useApiData(() => api.lookup(code), [code])
  const startMode = params.get('modus')
  const [mode, setMode] = useState<'in' | 'out' | 'move'>(startMode === 'aus' ? 'out' : startMode === 'umlagern' ? 'move' : 'in')
  const [busy, setBusy] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)

  const backToScanner = (m: 'in' | 'out' | 'move', locationId?: number | null) => {
    const next = new URLSearchParams()
    if (locationId) next.set('ort', String(locationId))
    if (m === 'out') next.set('modus', 'aus')
    if (m === 'move') next.set('modus', 'umlagern')
    navigate(`/scan?${next}`, { replace: true })
  }

  const onBooked = ({ product, locationId, quantity }: BookedInfo) => {
    const loc = locations.find((l) => l.id === locationId)
    toast(loc ? `${formatQuantity(quantity, product.unit)} ${product.name} im ${loc.name} eingebucht` : 'Eingebucht')
    refresh()
    backToScanner('in', locationId)
  }

  const onMoved = ({ product, fromId, toId, quantity }: MovedInfo) => {
    const name = (i: number) => locations.find((l) => l.id === i)?.name ?? '?'
    toast(`${formatQuantity(quantity, product.unit)} ${product.name}: ${name(fromId)} → ${name(toId)}`)
    refresh()
    backToScanner('move', ort)
  }

  async function consumeFifo(product: ProductWithStock, chosen?: number) {
    if (chosen === undefined && isMeasured(product.unit)) return setSheetOpen(true)
    setSheetOpen(false)
    setBusy(true)
    try {
      const amount = chosen ?? Math.min(1, product.total_quantity)
      await api.consumeProduct(product.id, amount)
      toast(`${formatQuantity(amount, product.unit)} ${product.name} ausgebucht`)
      refresh()
      backToScanner('out', ort)
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Ausbuchen fehlgeschlagen', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function consumeBatch(product: ProductWithStock, batch: Batch, quantity: number) {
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

  if (loading && !data) {
    return (
      <main className="page">
        <PageHeader title="Produkt wird gesucht" subtitle={code} />
        <div className="lookup-skeleton" aria-busy="true" />
      </main>
    )
  }

  if (error || !data) {
    return (
      <main className="page">
        <PageHeader title="Suche fehlgeschlagen" subtitle={code} />
        <p className="form-error">{error}</p>
        <button className="primary-button" onClick={() => backToScanner(mode, ort)}>
          Erneut scannen
        </button>
      </main>
    )
  }

  if (data.status === 'invalid') {
    return (
      <main className="page">
        <PageHeader title="Ungültiger Barcode" subtitle={code} />
        <p className="muted">Der Code wurde nicht richtig erkannt.</p>
        <button className="primary-button" onClick={() => backToScanner(mode, ort)}>
          Erneut scannen
        </button>
      </main>
    )
  }

  const product = data.product
  const title = product?.name ?? data.suggestion?.name ?? 'Neues Produkt'
  const brand = product?.brand ?? data.suggestion?.brand
  const image = product?.image_url ?? data.suggestion?.image_url ?? null
  const size = product?.package_size ?? data.suggestion?.package_size
  const note = statusNote(data)
  const inStock = product && product.total_quantity > 0

  return (
    <main className="page page--form">
      <PageHeader title={mode === 'in' ? 'Einbuchen' : mode === 'out' ? 'Ausbuchen' : 'Umlagern'} />

      <section className="product-hero">
        <ProductImage src={image} name={title} size={88} />
        <div>
          <h2 className="product-hero__name">{title}</h2>
          <p className="product-hero__meta">{[brand, size].filter(Boolean).join(', ') || data.barcode}</p>
          {inStock && (
            <p className="product-hero__stock">Im Bestand: {formatQuantity(product.total_quantity, product.unit)}</p>
          )}
        </div>
      </section>

      {note && <p className={`note note--${note.tone}`}>{note.text}</p>}

      {inStock && (
        <div className="segmented" role="tablist">
          <button role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'is-selected' : ''} onClick={() => setMode('in')}>
            Einbuchen
          </button>
          <button role="tab" aria-selected={mode === 'out'} className={mode === 'out' ? 'is-selected' : ''} onClick={() => setMode('out')}>
            Ausbuchen
          </button>
          <button role="tab" aria-selected={mode === 'move'} className={mode === 'move' ? 'is-selected' : ''} onClick={() => setMode('move')}>
            Umlagern
          </button>
        </div>
      )}

      {mode === 'move' && !inStock && (
        <div className="empty">
          <p>Dieses Produkt ist nicht im Bestand, es gibt nichts umzulagern.</p>
          <button className="text-button" onClick={() => setMode('in')}>
            Stattdessen einbuchen
          </button>
        </div>
      )}

      {mode === 'move' && inStock && product && locations.length > 0 && (
        <MoveForm key={product.id} product={product} locations={locations} defaultFromId={ort} onMoved={onMoved} />
      )}

      {mode === 'out' && !inStock && (
        <div className="empty">
          <p>Dieses Produkt ist nicht im Bestand.</p>
          <button className="text-button" onClick={() => setMode('in')}>
            Stattdessen einbuchen
          </button>
        </div>
      )}

      {mode === 'out' && inStock && product && (
        <section className="consume">
          <button className="primary-button primary-button--out" disabled={busy} onClick={() => consumeFifo(product)}>
            {isMeasured(product.unit) ? 'Ausbuchen …' : `${formatQuantity(Math.min(1, product.total_quantity), product.unit)} ausbuchen`}
          </button>
          {sheetOpen && (
            <ConsumeSheet
              title={product.name}
              unit={product.unit}
              packageAmount={product.package_amount}
              available={product.total_quantity}
              firstBatch={product.batches[0]?.quantity ?? product.total_quantity}
              onClose={() => setSheetOpen(false)}
              onPick={(q) => consumeFifo(product, q)}
            />
          )}
          <p className="muted consume__hint">Nimmt zuerst die Charge mit dem ältesten MHD.</p>
          <h3 className="section-title">Chargen</h3>
          <BatchList
            batches={product.batches}
            unit={product.unit}
            locations={locations}
            busy={busy}
            onConsume={(b, q) => consumeBatch(product, b, q)}
            packageAmount={product.package_amount}
            productName={product.name}
          />
        </section>
      )}

      {mode === 'in' && locations.length > 0 && (
        <BookInForm
          key={product?.id ?? 'neu'}
          product={product}
          suggestion={data.suggestion}
          barcode={data.barcode}
          locations={locations}
          defaultLocationId={ort}
          onBooked={onBooked}
        />
      )}
    </main>
  )
}
