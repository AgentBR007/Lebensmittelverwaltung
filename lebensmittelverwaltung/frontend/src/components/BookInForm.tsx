import { useState, type FormEvent } from 'react'

import { api, ApiError } from '../api/client'
import { useApiData } from '../hooks/useLiveData'
import { UNITS, type LocationSummary, type ProductSuggestion, type ProductWithStock, type Unit } from '../api/types'
import { addDays, addMonths, formatDate, parseQuantity, toIsoDate } from '../utils/format'
import { LocationPicker, QuantityStepper } from './common'
import { guessSorte, SorteInput } from './SorteInput'

export interface BookedInfo {
  product: ProductWithStock
  locationId: number
  quantity: number
}

interface Props {
  product: ProductWithStock | null
  suggestion?: ProductSuggestion | null
  barcode?: string | null
  locations: LocationSummary[]
  defaultLocationId?: number | null
  onBooked: (info: BookedInfo) => void
}

const LAST_LOCATION_KEY = 'lmv.lastLocation'

function rememberedLocation(): number | null {
  try {
    const v = Number(localStorage.getItem(LAST_LOCATION_KEY))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch {
    return null
  }
}

/** Einbuchen: Lagerort, Menge, optional MHD – bei unbekannten Produkten zusätzlich Name/Marke. */
export function BookInForm({ product, suggestion, barcode, locations, defaultLocationId, onBooked }: Props) {
  const isNew = product === null
  const initialLocation =
    defaultLocationId ?? rememberedLocation() ?? (locations[0] ? locations[0].id : null)
  const [locationId, setLocationId] = useState<number | null>(
    locations.some((l) => l.id === initialLocation) ? initialLocation : (locations[0]?.id ?? null),
  )
  const [unit, setUnit] = useState<Unit>(product?.unit ?? 'Stk')
  const [qty, setQty] = useState('1')
  const [mhd, setMhd] = useState('')
  const [name, setName] = useState(suggestion?.name ?? '')
  const [brand, setBrand] = useState(suggestion?.brand ?? '')
  const [sorte, setSorte] = useState(product?.sorte ?? '')
  const [sorteTouched, setSorteTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { data: sorten } = useApiData(api.sorten, [])

  // Vorschlag aus dem Produktnamen, solange noch nichts eingetragen ist
  const guess = !sorte.trim() && sorten ? guessSorte(`${name} ${brand}`, sorten) : null

  const today = new Date()
  const quick: Array<[string, Date]> = [
    ['3 Tage', addDays(today, 3)],
    ['1 Woche', addDays(today, 7)],
    ['1 Monat', addMonths(today, 1)],
    ['6 Monate', addMonths(today, 6)],
  ]

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const quantity = parseQuantity(qty)
    if (quantity === null) return setError('Bitte eine gültige Menge eingeben, z. B. 1 oder 1,5.')
    if (!locationId) return setError('Bitte einen Lagerort wählen.')
    if (isNew && !name.trim()) return setError('Bitte einen Produktnamen eingeben.')

    setBusy(true)
    try {
      let target = product
      if (!target) {
        target = await api.createProduct({
          name: name.trim(),
          brand: brand.trim() || null,
          barcode: barcode ?? null,
          image_url: suggestion?.image_url ?? null,
          package_size: suggestion?.package_size ?? null,
          unit,
          sorte: sorte.trim() || null,
          source: suggestion ? 'off' : 'manual',
        })
      } else if (sorteTouched && (sorte.trim() || null) !== (target.sorte ?? null)) {
        target = await api.updateProduct(target.id, { sorte: sorte.trim() || null })
      }
      await api.bookIn({ product_id: target.id, location_id: locationId, quantity, best_before: mhd || null })
      try {
        localStorage.setItem(LAST_LOCATION_KEY, String(locationId))
      } catch {
        /* privater Modus – egal */
      }
      onBooked({ product: target, locationId, quantity })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Einbuchen fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="book-form" onSubmit={submit} noValidate>
      {isNew && (
        <div className="field-group">
          <label className="field">
            <span>Produktname</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Vollmilch 1,5 %" autoComplete="off" required />
          </label>
          <label className="field">
            <span>Marke (optional)</span>
            <input value={brand} onChange={(e) => setBrand(e.target.value)} autoComplete="off" />
          </label>
        </div>
      )}

      <section className="form-section">
        <h2>Wohin?</h2>
        <LocationPicker locations={locations} value={locationId} onChange={setLocationId} />
      </section>

      <section className="form-section">
        <h2>Wie viel?</h2>
        <QuantityStepper value={qty} onChange={setQty} unit={unit} />
        {isNew && (
          <div className="unit-row" role="radiogroup" aria-label="Einheit">
            {UNITS.map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={unit === u}
                className={`unit-chip ${unit === u ? 'is-selected' : ''}`}
                onClick={() => setUnit(u)}
              >
                {u}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="form-section">
        <h2>
          Sorte <span className="optional">optional</span>
        </h2>
        <SorteInput
          value={sorte}
          onChange={(v) => {
            setSorte(v)
            setSorteTouched(true)
          }}
          sorten={sorten ?? []}
        />
        {guess && (
          <button
            type="button"
            className="sorte-guess"
            onClick={() => {
              setSorte(guess)
              setSorteTouched(true)
            }}
          >
            Vorschlag: <strong>{guess}</strong> übernehmen
          </button>
        )}
        <p className="muted min-stock-form__hint">Damit erkennt die App, welche Rezepte du mixen kannst, z. B. „Gin“ oder „Weißer Rum“.</p>
      </section>

      <section className="form-section">
        <h2>
          Mindestens haltbar bis <span className="optional">optional</span>
        </h2>
        <div className="mhd-row">
          {/* Anzeige immer im deutschen Format; darüber liegt das unsichtbare
              native Datumsfeld, das beim Antippen den System-Picker öffnet */}
          <label className={`date-field ${mhd ? 'has-value' : ''}`}>
            <span aria-hidden="true">{mhd ? formatDate(mhd) : 'TT.MM.JJJJ'}</span>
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
          {mhd && (
            <button type="button" className="text-button" onClick={() => setMhd('')}>
              Entfernen
            </button>
          )}
        </div>
        <div className="quick-dates">
          {quick.map(([label, date]) => {
            const iso = toIsoDate(date)
            return (
              <button
                key={label}
                type="button"
                className={`unit-chip ${mhd === iso ? 'is-selected' : ''}`}
                onClick={() => setMhd(iso)}
              >
                {label}
              </button>
            )
          })}
        </div>
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="sticky-action">
        <button className="primary-button" type="submit" disabled={busy}>
          {busy ? 'Wird eingebucht …' : 'Einbuchen'}
        </button>
      </div>
    </form>
  )
}
