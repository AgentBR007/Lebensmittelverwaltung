import { useState, type FormEvent } from 'react'

import { api, ApiError } from '../api/client'
import type { LocationSummary, ProductWithStock, Unit } from '../api/types'
import { addDays, addMonths, formatDate, formatQuantity, parseQuantity, toIsoDate } from '../utils/format'
import { tintVars } from '../utils/locations'
import { LocationPicker, QuantityStepper } from './common'
import { LOCATION_ICONS } from './Icons'

export interface MovedInfo {
  product: ProductWithStock
  fromId: number
  toId: number
  quantity: number
}

interface Props {
  product: ProductWithStock
  locations: LocationSummary[]
  defaultFromId?: number | null
  onMoved: (info: MovedInfo) => void
}

/** Ältestes MHD im Lagerort; '' = dort hat keine Charge ein MHD */
function oldestMhd(product: ProductWithStock, locationId: number | null): string {
  if (!locationId) return ''
  return (
    product.batches
      .filter((b) => b.location_id === locationId && b.best_before)
      .map((b) => b.best_before as string)
      .sort()[0] ?? ''
  )
}

/** Umlagern: von → nach, Menge und MHD (mit dem bisherigen vorausgefüllt, aber änderbar). */
export function MoveForm({ product, locations, defaultFromId, onMoved }: Props) {
  const stockAt = (locId: number) =>
    product.batches.filter((b) => b.location_id === locId).reduce((sum, b) => sum + b.quantity, 0)
  const sources = locations.filter((l) => stockAt(l.id) > 0)

  const initialFrom = sources.find((l) => l.id === defaultFromId)?.id ?? (sources.length === 1 ? sources[0].id : null)
  const [fromId, setFromId] = useState<number | null>(initialFrom)
  const [toId, setToId] = useState<number | null>(null)
  const [qty, setQty] = useState('1')
  const [mhd, setMhd] = useState(oldestMhd(product, initialFrom)) // '' = ohne MHD
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const available = fromId ? stockAt(fromId) : 0
  const fromLoc = locations.find((l) => l.id === fromId)
  const toLoc = locations.find((l) => l.id === toId)
  const previous = oldestMhd(product, fromId)
  const FromIcon = fromLoc ? (LOCATION_ICONS[fromLoc.icon] ?? LOCATION_ICONS.pantry) : null

  const today = new Date()
  const quick: Array<[string, string]> = [
    ['3 Tage', toIsoDate(addDays(today, 3))],
    ['1 Woche', toIsoDate(addDays(today, 7))],
    ['1 Monat', toIsoDate(addMonths(today, 1))],
    ['6 Monate', toIsoDate(addMonths(today, 6))],
  ]

  const pickFrom = (id: number) => {
    setFromId(id)
    setMhd(oldestMhd(product, id))
    if (id === toId) setToId(null)
    const have = stockAt(id)
    if ((parseQuantity(qty) ?? 0) > have) setQty(formatQuantity(have))
  }

  let hint: string | null = null
  if (fromLoc?.icon === 'freezer' && toLoc && toLoc.icon !== 'freezer') hint = 'Aufgetaute Ware ist meist nur noch kurz haltbar – MHD prüfen.'
  else if (toLoc?.icon === 'freezer' && fromLoc?.icon !== 'freezer') hint = 'Eingefroren hält die Ware deutlich länger – MHD prüfen.'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const quantity = parseQuantity(qty)
    if (!fromId) return setError('Bitte wählen, woher die Ware kommt.')
    if (!toId) return setError('Bitte wählen, wohin die Ware kommt.')
    if (quantity === null) return setError('Bitte eine gültige Menge eingeben, z. B. 1 oder 1,5.')
    if (quantity > available + 1e-9) return setError(`Im ${fromLoc?.name} sind nur ${formatQuantity(available, product.unit)}.`)
    setBusy(true)
    try {
      await api.moveStock({ product_id: product.id, from_location_id: fromId, to_location_id: toId, quantity, best_before: mhd || null })
      onMoved({ product, fromId, toId, quantity })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Umlagern fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="book-form move-form" onSubmit={submit} noValidate>
      <section className="move-route">
        <h2 className="move-route__label">Von</h2>
        {sources.length > 1 ? (
          <LocationPicker locations={sources} value={fromId} onChange={pickFrom} />
        ) : (
          fromLoc &&
          FromIcon && (
            <div className="move-source" style={tintVars(fromLoc.color)}>
              <FromIcon size={22} />
              <span className="move-source__name">{fromLoc.name}</span>
              <span className="move-source__qty">{formatQuantity(available, product.unit)}</span>
            </div>
          )
        )}

        <div className="move-route__arrow" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 4v15M6.5 13.5 12 19l5.5-5.5" />
          </svg>
        </div>

        <h2 className="move-route__label">Nach</h2>
        <LocationPicker locations={locations.filter((l) => l.id !== fromId)} value={toId} onChange={setToId} />
      </section>

      <section className="form-section">
        <h2>
          Menge {fromLoc && <span className="optional">von {formatQuantity(available, product.unit)}</span>}
        </h2>
        <QuantityStepper value={qty} onChange={setQty} unit={product.unit as Unit} />
      </section>

      <section className="form-section">
        <h2>Mindestens haltbar bis</h2>
        {hint && <p className="note note--info">{hint}</p>}
        <div className="mhd-row">
          <label className={`date-field ${mhd ? 'has-value' : ''}`}>
            <span aria-hidden="true">{mhd ? formatDate(mhd) : 'ohne MHD'}</span>
            <input
              type="date"
              value={mhd}
              min={toIsoDate(addDays(today, -365))}
              onChange={(e) => setMhd(e.target.value)}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker?.()
                } catch {
                  /* nicht unterstützt – Browser öffnet selbst */
                }
              }}
              aria-label="Mindesthaltbarkeitsdatum"
            />
          </label>
          {mhd !== previous && (
            <button type="button" className="text-button" onClick={() => setMhd(previous)}>
              Wie bisher
            </button>
          )}
        </div>
        <div className="quick-dates quick-dates--wrap">
          {quick.map(([label, iso]) => (
            <button key={label} type="button" className={`unit-chip ${mhd === iso ? 'is-selected' : ''}`} onClick={() => setMhd(iso)}>
              {label}
            </button>
          ))}
          <button type="button" className={`unit-chip ${mhd === '' ? 'is-selected' : ''}`} onClick={() => setMhd('')}>
            Ohne MHD
          </button>
        </div>
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="sticky-action">
        <button className="primary-button" type="submit" disabled={busy || !fromId || !toId}>
          {busy ? 'Wird umgelagert …' : toLoc ? `In ${toLoc.name} umlagern` : 'Ziel wählen'}
        </button>
      </div>
    </form>
  )
}
