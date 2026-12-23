import { useState, type FormEvent } from 'react'

import { api, ApiError } from '../api/client'
import { useApiData } from '../hooks/useLiveData'
import { UNITS, type LocationSummary, type ProductSuggestion, type ProductWithStock, type Unit } from '../api/types'
import { addDays, addMonths, formatQuantity, parseQuantity, toIsoDate } from '../utils/format'
import { isMeasured, packageWord, parsePackageAmount } from '../utils/packages'
import { LocationPicker, QuantityStepper } from './common'
import { MhdInput } from './MhdInput'
import { guessSorte, SorteInput } from './SorteInput'
import { StockHint } from './StockHint'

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
  const [mhdInvalid, setMhdInvalid] = useState(false)
  const [name, setName] = useState(suggestion?.name ?? '')
  const [brand, setBrand] = useState(suggestion?.brand ?? '')
  const [sorte, setSorte] = useState(product?.sorte ?? '')
  const [sorteTouched, setSorteTouched] = useState(false)
  // Flaschen-/Packungsinhalt: bei neuen Produkten aus der Packungsgröße vorschlagen
  const [pkgText, setPkgText] = useState(() => {
    const n = parsePackageAmount(suggestion?.package_size, product?.unit ?? 'Stk')
    return n ? formatQuantity(n) : ''
  })
  const [pkgTouched, setPkgTouched] = useState(false)
  const [byPackage, setByPackage] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { data: sorten } = useApiData(api.sorten, [])

  // Vorschlag aus dem Produktnamen, solange noch nichts eingetragen ist
  const guess = !sorte.trim() && sorten ? guessSorte(`${name} ${brand}`, sorten) : null

  const measured = isMeasured(unit)
  const storedPkg = product?.package_amount ?? null
  const askPkg = measured && !storedPkg // Feld „Inhalt pro Flasche“ zeigen
  const typedPkg = askPkg ? parseQuantity(pkgText) : null
  const pkg = measured ? (storedPkg ?? (typedPkg && typedPkg > 0 ? typedPkg : null)) : null
  const countPackages = byPackage && pkg !== null
  const word = packageWord(unit)

  function chooseUnit(u: Unit) {
    setUnit(u)
    if (!pkgTouched) {
      const n = parsePackageAmount(suggestion?.package_size, u)
      setPkgText(n ? formatQuantity(n) : '')
    }
    setQty('1')
  }

  function chooseByPackage(next: boolean) {
    const n = parseQuantity(qty) ?? 1
    if (pkg && next !== byPackage) setQty(formatQuantity(next ? Math.max(1, Math.round(n / pkg)) : n * pkg))
    setByPackage(next)
  }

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
    const entered = parseQuantity(qty)
    const quantity = entered !== null && countPackages && pkg ? Math.round(entered * pkg * 10000) / 10000 : entered
    if (askPkg && pkgText.trim() && !(typedPkg && typedPkg > 0))
      return setError(`Bitte den Inhalt pro ${word} als Zahl eingeben, z. B. 700.`)
    if (quantity === null) return setError('Bitte eine gültige Menge eingeben, z. B. 1 oder 1,5.')
    if (!locationId) return setError('Bitte einen Lagerort wählen.')
    if (isNew && !name.trim()) return setError('Bitte einen Produktnamen eingeben.')
    if (mhdInvalid) return setError('Bitte das MHD als TT.MM.JJJJ eingeben oder das Feld leeren.')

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
          package_amount: measured ? typedPkg : null,
          sorte: sorte.trim() || null,
          source: suggestion ? 'off' : 'manual',
        })
      } else {
        const changes: { sorte?: string | null; package_amount?: number } = {}
        if (sorteTouched && (sorte.trim() || null) !== (target.sorte ?? null)) changes.sorte = sorte.trim() || null
        if (askPkg && typedPkg && typedPkg > 0) changes.package_amount = typedPkg
        if (Object.keys(changes).length > 0) target = await api.updateProduct(target.id, changes)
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
        {product && <StockHint product={product} locations={locations} locationId={locationId} />}
      </section>

      <section className="form-section">
        <h2>Wie viel?</h2>
        {pkg !== null && (
          <div className="segmented package-mode" role="radiogroup" aria-label="Menge angeben in">
            <button type="button" role="radio" aria-checked={countPackages} className={countPackages ? 'is-selected' : ''} onClick={() => chooseByPackage(true)}>
              {packageWord(unit, 2)}
            </button>
            <button type="button" role="radio" aria-checked={!countPackages} className={!countPackages ? 'is-selected' : ''} onClick={() => chooseByPackage(false)}>
              {unit}
            </button>
          </div>
        )}
        <QuantityStepper
          value={qty}
          onChange={setQty}
          unit={unit}
          label={countPackages ? packageWord(unit, parseQuantity(qty) === 1 ? 1 : 2) : undefined}
        />
        {countPackages && pkg && parseQuantity(qty) !== null && (
          <p className="muted package-hint">
            = {formatQuantity((parseQuantity(qty) ?? 0) * pkg, unit)} ({formatQuantity(pkg, unit)} pro {word})
          </p>
        )}
        {isNew && (
          <div className="unit-row" role="radiogroup" aria-label="Einheit">
            {UNITS.map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={unit === u}
                className={`unit-chip ${unit === u ? 'is-selected' : ''}`}
                onClick={() => chooseUnit(u)}
              >
                {u}
              </button>
            ))}
          </div>
        )}
        {askPkg && (
          <label className="field package-field">
            <span>
              Inhalt pro {word} <span className="optional">optional</span>
            </span>
            <span className="min-stock-form__input">
              <input
                inputMode="decimal"
                placeholder={unit === 'ml' ? 'z. B. 700' : unit === 'l' ? 'z. B. 0,7' : unit === 'g' ? 'z. B. 500' : 'z. B. 1'}
                value={pkgText}
                onChange={(e) => {
                  setPkgText(e.target.value)
                  setPkgTouched(true)
                }}
                aria-label={`Inhalt pro ${word}`}
              />
              <span>{unit}</span>
            </span>
          </label>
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
        <MhdInput value={mhd} onChange={setMhd} onInvalidChange={setMhdInvalid} />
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
