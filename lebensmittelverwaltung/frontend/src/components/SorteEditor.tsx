import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { api, ApiError } from '../api/client'
import type { ProductWithStock } from '../api/types'
import { useApiData, useLive } from '../hooks/useLiveData'
import { useToast } from '../hooks/useToast'
import { guessSorte, SorteInput } from './SorteInput'

/** Sorte eines Produkts ("Weißer Rum") – verbindet es mit den Rezepten */
export function SorteEditor({ product }: { product: ProductWithStock }) {
  const { data: sorten } = useApiData(api.sorten, [])
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(product.sorte ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { refresh } = useLive()
  const toast = useToast()
  const guess = !product.sorte && sorten ? guessSorte(`${product.name} ${product.brand ?? ''}`, sorten) : null

  async function save(next: string | null) {
    setBusy(true)
    setError(null)
    try {
      await api.updateProduct(product.id, { sorte: next })
      toast(next ? `Sorte: ${next}` : 'Sorte entfernt')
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
    void save(value.trim() || null)
  }

  if (!editing) {
    return (
      <div className="sorte-row">
        <button
          type="button"
          className="min-stock"
          onClick={() => {
            setValue(product.sorte ?? guess ?? '')
            setEditing(true)
          }}
        >
          <span className="min-stock__label">Sorte</span>
          <span className={`min-stock__value ${product.sorte ? '' : 'is-empty'}`}>{product.sorte ?? 'keine'}</span>
        </button>
        {guess && (
          <button type="button" className="sorte-guess" disabled={busy} onClick={() => save(guess)}>
            Vorschlag: <strong>{guess}</strong> übernehmen
          </button>
        )}
      </div>
    )
  }

  return (
    <form className="min-stock-form" onSubmit={submit}>
      <span className="min-stock-form__title">Sorte</span>
      <SorteInput value={value} onChange={setValue} sorten={sorten ?? []} autoFocus />
      <p className="muted min-stock-form__hint">
        Ein allgemeiner Begriff wie „Gin“, „Weißer Rum“ oder „Limette“. Damit erkennt die App, welche{' '}
        <Link to="/rezepte">Rezepte</Link> du mixen kannst.
      </p>
      {error && <p className="form-error">{error}</p>}
      <div className="min-stock-form__actions">
        <button className="primary-button primary-button--compact" type="submit" disabled={busy}>
          Speichern
        </button>
        {product.sorte && (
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
