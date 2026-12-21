import { useState, type FormEvent } from 'react'

import { api, ApiError } from '../api/client'
import type { LocationSummary, ProductWithStock, Unit } from '../api/types'
import { addDays, addMonths, formatDate, formatQuantity, parseQuantity, toIsoDate } from '../utils/format'
import { tintVars } from '../utils/locations'
import { LocationPicker, QuantityStepper } from './common'
import { LOCATION_ICONS } from './Icons'
import { MhdInput } from './MhdInput'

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

/** Was beim Umlagern mitwandert: älteste MHDs zuerst, jede Teilmenge mit ihrem MHD */
export function movePreview(
  product: ProductWithStock,
  locationId: number | null,
  quantity: number | null,
): Array<{ quantity: number; mhd: string | null }> {
  if (!locationId || !quantity || quantity <= 0) return []
  const out: Array<{ quantity: number; mhd: string | null }> = []
  let left = quantity
  // Die Chargen kommen vom Server schon sortiert: ältestes MHD zuerst, ohne MHD zuletzt
  for (const b of product.batches.filter((x) => x.location_id === locationId)) {
    if (left <= 1e-9) break
    const take = Math.min(b.quantity, left)
    left = Math.round((left - take) * 1000) / 1000
    const same = out.find((o) => o.mhd === (b.best_before ?? null))
    if (same) same.quantity = Math.round((same.quantity + take) * 1000) / 1000
    else out.push({ quantity: take, mhd: b.best_before ?? null })
  }
  return out
}

/** Umlagern: von → nach, Menge; MHDs bleiben wie bisher (jede Flasche ihr eigenes) oder bekommen ein neues. */
export function MoveForm({ product, locations, defaultFromId, onMoved }: Props) {
  const stockAt = (locId: number) =>
    product.batches.filter((b) => b.location_id === locId).reduce((sum, b) => sum + b.quantity, 0)
  const sources = locations.filter((l) => stockAt(l.id) > 0)

  const initialFrom = sources.find((l) => l.id === defaultFromId)?.id ?? (sources.length === 1 ? sources[0].id : null)
  const [fromId, setFromId] = useState<number | null>(initialFrom)
  const [toId, setToId] = useState<number | null>(null)
  const [qty, setQty] = useState('1')
  const [keepMhd, setKeepMhd] = useState(true)
  const [mhd, setMhd] = useState('') // nur bei „Neues MHD“; '' = ohne MHD
  const [mhdInvalid, setMhdInvalid] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const available = fromId ? stockAt(fromId) : 0
  const fromLoc = locations.find((l) => l.id === fromId)
  const toLoc = locations.find((l) => l.id === toId)
  const preview = movePreview(product, fromId, Math.min(parseQuantity(qty) ?? 0, available))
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
    if (!keepMhd && mhdInvalid) return setError('Bitte das MHD als TT.MM.JJJJ eingeben oder das Feld leeren.')
    setBusy(true)
    try {
      await api.moveStock({
        product_id: product.id,
        from_location_id: fromId,
        to_location_id: toId,
        quantity,
        best_before: keepMhd ? null : mhd || null,
        keep_best_before: keepMhd,
      })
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
        <div className="segmented" role="radiogroup" aria-label="MHD beim Umlagern">
          <button type="button" role="radio" aria-checked={keepMhd} className={keepMhd ? 'is-selected' : ''} onClick={() => setKeepMhd(true)}>
            Wie bisher
          </button>
          <button type="button" role="radio" aria-checked={!keepMhd} className={!keepMhd ? 'is-selected' : ''} onClick={() => setKeepMhd(false)}>
            Neues MHD für alle
          </button>
        </div>

        {keepMhd ? (
          preview.length > 0 && (
            <div className="move-preview">
              <p className="move-preview__title">
                {preview.length > 1 ? 'Jede Menge behält ihr eigenes MHD:' : 'Das MHD bleibt erhalten:'}
              </p>
              <ul>
                {preview.map((p) => (
                  <li key={p.mhd ?? 'ohne'}>
                    <span className="move-preview__qty">{formatQuantity(p.quantity, product.unit)}</span>
                    <span>{p.mhd ? `bis ${formatDate(p.mhd)}` : 'ohne MHD'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : (
          <>
            <MhdInput value={mhd} onChange={setMhd} onInvalidChange={setMhdInvalid} />
            <div className="quick-dates quick-dates--wrap">
              {quick.map(([label, iso]) => (
                <button key={label} type="button" className={`unit-chip ${mhd === iso ? 'is-selected' : ''}`} onClick={() => setMhd(iso)}>
                  {label}
                </button>
              ))}
            </div>
            <p className="muted move-preview__note">
              {mhd ? `Alle ${formatQuantity(Math.min(parseQuantity(qty) ?? 0, available), product.unit)} bekommen dieses MHD.` : 'Leer lassen = ohne MHD.'}
            </p>
          </>
        )}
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
