import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import { api, ApiError } from '../api/client'
import { UNITS, type ProductWithStock, type Unit } from '../api/types'
import { useLive } from '../hooks/useLiveData'
import { useToast } from '../hooks/useToast'

/** Name, Marke, Packungsgröße und Einheit eines Produkts korrigieren oder das Produkt löschen */
export function ProductEditor({ product }: { product: ProductWithStock }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(product.name)
  const [brand, setBrand] = useState(product.brand ?? '')
  const [size, setSize] = useState(product.package_size ?? '')
  const [unit, setUnit] = useState<Unit>(product.unit)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { refresh } = useLive()
  const toast = useToast()
  const navigate = useNavigate()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Bitte einen Produktnamen eingeben.')
    setBusy(true)
    setError(null)
    try {
      await api.updateProduct(product.id, {
        name: name.trim(),
        brand: brand.trim() || null,
        package_size: size.trim() || null,
        unit,
      })
      toast('Produkt geändert')
      setEditing(false)
      refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Speichern fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await api.deleteProduct(product.id)
      toast(`${product.name} gelöscht`)
      refresh()
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Löschen fehlgeschlagen.')
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <button type="button" className="pill-button pill-button--quiet product-edit-button" onClick={() => setEditing(true)}>
        Produkt bearbeiten
      </button>
    )
  }

  return (
    <form className="min-stock-form" onSubmit={submit} noValidate>
      <span className="min-stock-form__title">Produkt bearbeiten</span>
      <div className="field-group">
        <label className="field">
          <span>Produktname</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </label>
        <label className="field">
          <span>Marke (optional)</span>
          <input value={brand} onChange={(e) => setBrand(e.target.value)} autoComplete="off" />
        </label>
        <label className="field">
          <span>Packungsgröße (optional)</span>
          <input value={size} onChange={(e) => setSize(e.target.value)} placeholder="z. B. 100 ml" autoComplete="off" />
        </label>
      </div>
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
      {unit !== product.unit && product.total_quantity > 0 && (
        <p className="muted min-stock-form__hint">
          Die Zahl im Bestand bleibt gleich ({product.total_quantity} {product.unit} werden zu {product.total_quantity}{' '}
          {unit}). Passt sie nicht, buche den Bestand aus und neu ein.
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="min-stock-form__actions">
        <button className="primary-button primary-button--compact" type="submit" disabled={busy}>
          Speichern
        </button>
        <button type="button" className="text-button" disabled={busy} onClick={() => setEditing(false)}>
          Abbrechen
        </button>
        {product.total_quantity === 0 &&
          (confirmDelete ? (
            <button type="button" className="text-button text-button--danger" disabled={busy} onClick={remove}>
              Wirklich löschen
            </button>
          ) : (
            <button type="button" className="text-button text-button--danger" disabled={busy} onClick={() => setConfirmDelete(true)}>
              Produkt löschen
            </button>
          ))}
      </div>
    </form>
  )
}
