import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { api, ApiError } from '../api/client'
import { PageHeader } from '../components/common'
import { useApiData, useLive } from '../hooks/useLiveData'
import { useToast } from '../hooks/useToast'
import { formatQuantity } from '../utils/format'
import { formatAmount } from '../utils/recipes'

export function RecipeDetailPage() {
  const id = Number(useParams().id)
  const { data: r, error, loading } = useApiData(() => api.recipe(id), [id])
  const navigate = useNavigate()
  const toast = useToast()
  const { refresh } = useLive()
  const [confirm, setConfirm] = useState(false)

  if (loading && !r) {
    return (
      <main className="page">
        <PageHeader title="Rezept" />
        <div className="lookup-skeleton" />
      </main>
    )
  }
  if (error || !r) {
    return (
      <main className="page">
        <PageHeader title="Rezept" />
        <p className="form-error">{error ?? 'Rezept nicht gefunden'}</p>
      </main>
    )
  }

  async function remove() {
    if (!r) return
    try {
      await api.deleteRecipe(r.id)
      toast(`${r.name} gelöscht`)
      refresh()
      navigate('/rezepte', { replace: true })
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Löschen fehlgeschlagen', 'error')
    }
  }

  const meta = [r.glass, r.alcohol_free ? 'alkoholfrei' : null, r.source === 'eigen' ? 'eigenes Rezept' : null]
    .filter(Boolean)
    .join(' · ')

  return (
    <main className="page page--form">
      <PageHeader title={r.name} subtitle={meta || undefined} />

      <p className={`recipe-status ${r.missing.length === 0 ? 'is-ready' : ''}`}>
        {r.missing.length === 0 ? 'Alles da – los geht’s.' : `Es fehlt: ${r.missing.join(', ')}`}
      </p>

      <h3 className="section-title">Zutaten</h3>
      <ul className="ingredient-list">
        {r.ingredients.map((ing, i) => (
          <li key={i} className={`ingredient ${ing.available ? 'is-available' : 'is-missing'} ${ing.optional ? 'is-optional' : ''}`}>
            <span className="ingredient__mark" aria-label={ing.available ? 'vorhanden' : 'fehlt'}>
              {ing.available ? '✓' : ing.optional ? '–' : '✕'}
            </span>
            <span className="ingredient__body">
              <span className="ingredient__line">
                {formatAmount(ing.amount, ing.unit) && <span className="ingredient__amount">{formatAmount(ing.amount, ing.unit)}</span>}
                <strong>{ing.sorte}</strong>
                {ing.optional && <span className="tag">optional</span>}
              </span>
              {ing.note && <span className="ingredient__note">{ing.note}</span>}
              {ing.always_available && <span className="ingredient__note">gilt als immer vorhanden</span>}
              {ing.products.map((p) => (
                <Link key={p.id} to={`/produkt/${p.id}`} className="ingredient__product">
                  {p.name} · {formatQuantity(p.quantity, p.unit)} · {p.locations.join(', ')}
                </Link>
              ))}
            </span>
          </li>
        ))}
      </ul>

      {r.instructions && (
        <>
          <h3 className="section-title">Zubereitung</h3>
          <p className="recipe-instructions">{r.instructions}</p>
        </>
      )}

      <div className="sticky-action">
        <Link to={`/rezept/${r.id}/bearbeiten`} className="secondary-button add-location">
          Bearbeiten
        </Link>
      </div>

      {confirm ? (
        <div className="location-editor__danger">
          <p>{r.name} wirklich löschen?</p>
          <button className="danger-button" type="button" onClick={remove}>
            Löschen
          </button>
          <button className="text-button" type="button" onClick={() => setConfirm(false)}>
            Behalten
          </button>
        </div>
      ) : (
        <button className="text-button text-button--danger" type="button" onClick={() => setConfirm(true)}>
          Rezept löschen
        </button>
      )}
    </main>
  )
}
