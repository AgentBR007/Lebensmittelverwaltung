import { useState, type FormEvent } from 'react'

import { api, ApiError } from '../api/client'
import type { LocationSummary, ProductWithStock } from '../api/types'
import { addDays, addMonths, formatDate, formatQuantity, parseQuantity, toIsoDate } from '../utils/format'
import { LocationPicker, QuantityStepper } from './common'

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

/** Umlagern: von → nach, Menge und – immer – das neue MHD (Haltbarkeit ändert sich mit dem Ort). */
export function MoveForm({ product, locations, defaultFromId, onMoved }: Props) {
  const stockAt = (locId: number) =>
    product.batches.filter((b) => b.location_id === locId).reduce((sum, b) => sum + b.quantity, 0)
  const sources = locations.filter((l) => stockAt(l.id) > 0)

  const [fromId, setFromId] = useState<number | null>(
    sources.find((l) => l.id === defaultFromId)?.id ?? (sources.length === 1 ? sources[0].id : null),
  )
  const [toId, setToId] = useState<number | null>(null)
  const available = fromId ? stockAt(fromId) : 0
  const [qty, setQty] = useState('1')
  // Das MHD muss bewusst gewählt werden: Datum, „wie bisher“ oder „ohne MHD“
  const [mhd, setMhd] = useState('')
  const [noMhd, setNoMhd] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fromLoc = locations.find((l) => l.id === fromId)
  const toLoc = locations.find((l) => l.id === toId)
  const oldest = fromId
    ? product.batches
        .filter((b) => b.location_id === fromId && b.best_before)
        .map((b) => b.best_before as string)
        .sort()[0]
    : undefined
  const mhdChosen = noMhd || mhd !== ''

  const today = new Date()
  const quick: Array<[string, Date]> = [
    ['3 Tage', addDays(today, 3)],
    ['1 Woche', addDays(today, 7)],
    ['1 Monat', addMonths(today, 1)],
    ['6 Monate', addMonths(today, 6)],
  ]

  const pickFrom = (id: number) => {
    setFromId(id)
    if (id === toId) setToId(null)
    const have = stockAt(id)
    if ((parseQuantity(qty) ?? 0) > have) setQty(formatQuantity(have))
  }
  const pickDate = (iso: string) => {
    setMhd(iso)
    setNoMhd(false)
  }

  let hint: string | null = null
  if (fromLoc?.key === 'gefrierschrank') hint = 'Aus dem Gefrierschrank: aufgetaute Ware ist meist nur kurz haltbar.'
  else if (toLoc?.key === 'gefrierschrank') hint = 'Im Gefrierschrank ist die Ware deutlich länger haltbar.'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const quantity = parseQuantity(qty)
    if (!fromId) return setError('Bitte wählen, woher die Ware kommt.')
    if (!toId) return setError('Bitte einen neuen Lagerort wählen.')
    if (quantity === null) return setError('Bitte eine gültige Menge eingeben, z. B. 1 oder 1,5.')
    if (quantity > available + 1e-9) return setError(`Im ${fromLoc?.name} sind nur ${formatQuantity(available, product.unit)}.`)
    if (!mhdChosen) return setError('Bitte das MHD angeben – oder „Ohne MHD“ wählen.')
    setBusy(true)
    try {
      await api.moveStock({
        product_id: product.id,
        from_location_id: fromId,
        to_location_id: toId,
        quantity,
        best_before: noMhd ? null : mhd,
      })
      onMoved({ product, fromId, toId, quantity })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Umlagern fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="book-form" onSubmit={submit} noValidate>
      <section className="form-section">
        <h2>Woher?</h2>
        {sources.length === 1 ? (
          <p className="move-from">
            {sources[0].name} <span className="muted">· {formatQuantity(stockAt(sources[0].id), product.unit)}</span>
          </p>
        ) : (
          <LocationPicker locations={sources} value={fromId} onChange={pickFrom} />
        )}
      </section>

      <section className="form-section">
        <h2>Wohin?</h2>
        <LocationPicker locations={locations.filter((l) => l.id !== fromId)} value={toId} onChange={setToId} />
      </section>

      <section className="form-section">
        <h2>Wie viel?</h2>
        <QuantityStepper value={qty} onChange={setQty} unit={product.unit as never} />
      </section>

      <section className="form-section">
        <h2>Neues MHD</h2>
        {hint && <p className="note note--info">{hint}</p>}
        <div className="mhd-row">
          <label className={`date-field ${mhd ? 'has-value' : ''}`}>
            <span aria-hidden="true">{mhd ? formatDate(mhd) : 'TT.MM.JJJJ'}</span>
            <input
              type="date"
              value={mhd}
              min={toIsoDate(addDays(today, -365))}
              onChange={(e) => pickDate(e.target.value)}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker?.()
                } catch {
                  /* nicht unterstützt – Browser öffnet selbst */
                }
              }}
              aria-label="Neues Mindesthaltbarkeitsdatum"
            />
          </label>
        </div>
        <div className="quick-dates">
          {oldest && (
            <button type="button" className={`unit-chip ${mhd === oldest ? 'is-selected' : ''}`} onClick={() => pickDate(oldest)}>
              Wie bisher ({formatDate(oldest)})
            </button>
          )}
          {quick.map(([label, date]) => {
            const iso = toIsoDate(date)
            return (
              <button key={label} type="button" className={`unit-chip ${mhd === iso ? 'is-selected' : ''}`} onClick={() => pickDate(iso)}>
                {label}
              </button>
            )
          })}
          <button
            type="button"
            className={`unit-chip ${noMhd ? 'is-selected' : ''}`}
            onClick={() => {
              setNoMhd(true)
              setMhd('')
            }}
          >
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
        <button className="primary-button" type="submit" disabled={busy || !fromId || !toId || !mhdChosen}>
          {busy ? 'Wird umgelagert …' : toLoc ? `In ${toLoc.name} umlagern` : 'Umlagern'}
        </button>
      </div>
    </form>
  )
}
