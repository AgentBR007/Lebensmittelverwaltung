import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { api, ApiError } from '../api/client'
import type { LocationSummary } from '../api/types'
import { ArrowDownIcon, ArrowUpIcon, LOCATION_ICONS, LOCATION_ICON_LABELS, PlusIcon } from '../components/Icons'
import { PageHeader } from '../components/common'
import { useLive } from '../hooks/useLiveData'
import { useLocations } from '../hooks/useLocations'
import { useToast } from '../hooks/useToast'
import { productCount } from '../utils/format'
import { LOCATION_COLORS, tintVars } from '../utils/locations'

interface Draft {
  name: string
  icon: string
  color: string
}

/** Formular für einen neuen oder bestehenden Lagerort */
function LocationEditor({
  location,
  onDone,
}: {
  location: LocationSummary | null
  onDone: () => void
}) {
  const { refresh } = useLive()
  const toast = useToast()
  const [draft, setDraft] = useState<Draft>(
    location ? { name: location.name, icon: location.icon, color: location.color } : { name: '', icon: 'box', color: 'beere' },
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const Icon = LOCATION_ICONS[draft.icon] ?? LOCATION_ICONS.box
  const isEmpty = location ? location.product_count === 0 : true

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const name = draft.name.trim()
    if (!name) return setError('Bitte einen Namen eingeben.')
    setBusy(true)
    try {
      if (location) {
        await api.updateLocation(location.id, { ...draft, name })
        toast(`${name} gespeichert`)
      } else {
        await api.createLocation({ ...draft, name })
        toast(`${name} angelegt`)
      }
      refresh()
      onDone()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Speichern fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!location) return
    setBusy(true)
    try {
      await api.deleteLocation(location.id)
      toast(`${location.name} gelöscht`)
      refresh()
      onDone()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Löschen fehlgeschlagen.')
      setConfirmDelete(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="location-editor" onSubmit={save} noValidate style={tintVars(draft.color)}>
      <div className="location-editor__preview">
        <span className="location-editor__badge">
          <Icon size={28} />
        </span>
        <input
          autoFocus={!location}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="Name, z. B. Bar"
          maxLength={60}
          aria-label="Name des Lagerorts"
        />
      </div>

      <h3 className="location-editor__label">Symbol</h3>
      <div className="icon-grid" role="radiogroup" aria-label="Symbol">
        {Object.entries(LOCATION_ICONS).map(([key, I]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={draft.icon === key}
            aria-label={LOCATION_ICON_LABELS[key]}
            className={`icon-choice ${draft.icon === key ? 'is-selected' : ''}`}
            onClick={() => setDraft({ ...draft, icon: key })}
          >
            <I size={24} />
          </button>
        ))}
      </div>

      <h3 className="location-editor__label">Farbe</h3>
      <div className="color-grid" role="radiogroup" aria-label="Farbe">
        {Object.entries(LOCATION_COLORS).map(([key, c]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={draft.color === key}
            aria-label={c.label}
            className={`color-choice ${draft.color === key ? 'is-selected' : ''}`}
            style={{ background: c.color }}
            onClick={() => setDraft({ ...draft, color: key })}
          />
        ))}
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="location-editor__actions">
        <button className="primary-button" type="submit" disabled={busy}>
          {location ? 'Speichern' : 'Lagerort anlegen'}
        </button>
        <button className="text-button" type="button" onClick={onDone}>
          Abbrechen
        </button>
      </div>

      {location &&
        (isEmpty ? (
          confirmDelete ? (
            <div className="location-editor__danger">
              <p>{location.name} wirklich löschen?</p>
              <button className="danger-button" type="button" disabled={busy} onClick={remove}>
                Löschen
              </button>
              <button className="text-button" type="button" onClick={() => setConfirmDelete(false)}>
                Behalten
              </button>
            </div>
          ) : (
            <button className="text-button text-button--danger" type="button" onClick={() => setConfirmDelete(true)}>
              Lagerort löschen
            </button>
          )
        ) : (
          <p className="muted location-editor__note">
            Zum Löschen muss der Lagerort leer sein. Hier liegt noch {productCount(location.product_count)}.{' '}
            <Link to={`/lagerort/${location.id}`}>Ansehen</Link>
          </p>
        ))}
    </form>
  )
}

export function LocationsPage() {
  const { locations, error } = useLocations()
  const { refresh } = useLive()
  const toast = useToast()
  const [editing, setEditing] = useState<number | 'neu' | null>(null)
  const [busy, setBusy] = useState(false)

  async function move(index: number, delta: number) {
    const ids = locations.map((l) => l.id)
    const target = index + delta
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    setBusy(true)
    try {
      await api.reorderLocations(ids)
      refresh()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Sortieren fehlgeschlagen', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page page--form">
      <PageHeader title="Lagerorte" />
      {error && <p className="form-error">{error}</p>}

      <ul className="location-list">
        {locations.map((loc, i) =>
          editing === loc.id ? (
            <li key={loc.id}>
              <LocationEditor location={loc} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={loc.id} className="location-item" style={tintVars(loc.color)}>
              <button className="location-item__main" onClick={() => setEditing(loc.id)} aria-label={`${loc.name} bearbeiten`}>
                <span className="location-item__badge">
                  {(() => {
                    const I = LOCATION_ICONS[loc.icon] ?? LOCATION_ICONS.box
                    return <I size={24} />
                  })()}
                </span>
                <span className="location-item__text">
                  <span className="location-item__name">{loc.name}</span>
                  <span className="location-item__count">{productCount(loc.product_count)}</span>
                </span>
              </button>
              <span className="location-item__order">
                <button aria-label={`${loc.name} nach oben`} disabled={busy || i === 0} onClick={() => move(i, -1)}>
                  <ArrowUpIcon size={20} />
                </button>
                <button
                  aria-label={`${loc.name} nach unten`}
                  disabled={busy || i === locations.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDownIcon size={20} />
                </button>
              </span>
            </li>
          ),
        )}
      </ul>

      {editing === 'neu' ? (
        <LocationEditor location={null} onDone={() => setEditing(null)} />
      ) : (
        <button className="secondary-button add-location" onClick={() => setEditing('neu')}>
          <PlusIcon size={20} />
          Neuer Lagerort
        </button>
      )}
      <p className="muted location-hint">Antippen zum Umbenennen, Symbol oder Farbe ändern.</p>
    </main>
  )
}
