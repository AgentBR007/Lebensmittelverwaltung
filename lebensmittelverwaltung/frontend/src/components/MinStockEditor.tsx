import { useState, type FormEvent } from 'react'

import { api, ApiError } from '../api/client'
import type { ProductWithStock } from '../api/types'
import { useLive } from '../hooks/useLiveData'
import { useToast } from '../hooks/useToast'
import { formatQuantity, parseQuantity } from '../utils/format'
import { isMeasured, packageWord } from '../utils/packages'

/** Mindestbestand anzeigen und ändern. Unterschreitet der Bestand den Wert,
 *  erscheint das Produkt im Home-Assistant-Sensor "Vorrat unter Mindestbestand". */
export function MinStockEditor({ product }: { product: ProductWithStock }) {
  const [editing, setEditing] = useState(false)
  const pkg = isMeasured(product.unit) ? product.package_amount : null
  // Bei Flaschen-Produkten wird der Mindestbestand in Flaschen eingegeben
  const toInput = (v: number | null) => (v ? formatQuantity(pkg ? Math.round((v / pkg) * 100) / 100 : v) : '')
  const [value, setValue] = useState(toInput(product.min_stock))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { refresh } = useLive()
  const toast = useToast()

  function minLabel(v: number): string {
    if (!pkg) return formatQuantity(v, product.unit)
    const n = Math.round((v / pkg) * 100) / 100
    return `${formatQuantity(n)} ${packageWord(product.unit, n)} (${formatQuantity(v, product.unit)})`
  }

  async function save(next: number | null) {
    setBusy(true)
    setError(null)
    try {
      await api.updateProduct(product.id, { min_stock: next })
      toast(next ? `Mindestbestand: ${minLabel(next)}` : 'Mindestbestand entfernt')
      setEditing(false)
      refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Speichern fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!value.trim()) return void save(null)
    const n = parseQuantity(value)
    if (n === null) return setError('Bitte eine Zahl eingeben, z. B. 2 oder 0,5.')
    void save(pkg ? Math.round(n * pkg * 10000) / 10000 : n)
  }

  if (!editing) {
    return (
      <button
        type="button"
        className={`min-stock ${product.below_min_stock ? 'is-below' : ''}`}
        onClick={() => {
          setValue(toInput(product.min_stock))
          setEditing(true)
        }}
      >
        <span className="min-stock__label">Mindestbestand</span>
        <span className="min-stock__value">
          {product.min_stock ? minLabel(product.min_stock) : 'keiner'}
        </span>
        {product.below_min_stock && <span className="min-stock__flag">Nachkaufen</span>}
      </button>
    )
  }

  return (
    <form className="min-stock-form" onSubmit={submit}>
      <label className="min-stock-form__field">
        <span>Mindestbestand</span>
        <span className="min-stock-form__input">
          <input
            autoFocus
            inputMode="decimal"
            value={value}
            placeholder="keiner"
            onChange={(e) => setValue(e.target.value)}
            aria-label="Mindestbestand"
          />
          <span>{pkg ? packageWord(product.unit, 2) : product.unit}</span>
        </span>
      </label>
      <p className="muted min-stock-form__hint">
        Fällt der Bestand darunter, meldet die App das Produkt an Home Assistant. Gezählt werden alle Lagerorte
        zusammen.
      </p>
      {error && <p className="form-error">{error}</p>}
      <div className="min-stock-form__actions">
        <button className="primary-button primary-button--compact" type="submit" disabled={busy}>
          Speichern
        </button>
        {product.min_stock && (
          <button type="button" className="text-button" disabled={busy} onClick={() => save(null)}>
            Entfernen
          </button>
        )}
        <button type="button" className="text-button" disabled={busy} onClick={() => setEditing(false)}>
          Abbrechen
        </button>
      </div>
    </form>
  )
}
