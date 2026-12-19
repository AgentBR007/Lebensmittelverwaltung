import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { api, ApiError } from '../api/client'
import type { RecipeInput } from '../api/types'
import { CloseIcon, PlusIcon } from '../components/Icons'
import { PageHeader } from '../components/common'
import { SorteInput } from '../components/SorteInput'
import { useApiData, useLive } from '../hooks/useLiveData'
import { useToast } from '../hooks/useToast'
import { formatQuantity, parseQuantity } from '../utils/format'
import { RECIPE_UNITS } from '../utils/recipes'

interface Row {
  key: number
  sorte: string
  amount: string
  unit: string
  note: string
  optional: boolean
}

let nextKey = 1
const emptyRow = (): Row => ({ key: nextKey++, sorte: '', amount: '', unit: 'cl', note: '', optional: false })

export function RecipeEditPage() {
  const params = useParams()
  const id = params.id ? Number(params.id) : null
  const navigate = useNavigate()
  const toast = useToast()
  const { refresh } = useLive()
  const { data: sorten } = useApiData(api.sorten, [])

  const [name, setName] = useState('')
  const [glass, setGlass] = useState('')
  const [alcoholFree, setAlcoholFree] = useState(false)
  const [instructions, setInstructions] = useState('')
  const [rows, setRows] = useState<Row[]>([emptyRow(), emptyRow()])
  const [loaded, setLoaded] = useState(id === null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Bestehendes Rezept einmalig laden (nicht bei jedem Sync überschreiben)
  useEffect(() => {
    if (id === null) return
    api
      .recipe(id)
      .then((r) => {
        setName(r.name)
        setGlass(r.glass ?? '')
        setAlcoholFree(r.alcohol_free)
        setInstructions(r.instructions ?? '')
        setRows(
          r.ingredients.map((i) => ({
            key: nextKey++,
            sorte: i.sorte,
            amount: i.amount === null ? '' : formatQuantity(i.amount),
            unit: i.unit ?? '',
            note: i.note ?? '',
            optional: i.optional,
          })),
        )
        setLoaded(true)
      })
      .catch((e: Error) => setError(e.message))
  }, [id])

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!name.trim()) return setError('Bitte einen Namen eingeben.')
    const filled = rows.filter((r) => r.sorte.trim())
    if (filled.length === 0) return setError('Bitte mindestens eine Zutat eintragen.')
    const ingredients: RecipeInput['ingredients'] = []
    for (const r of filled) {
      let amount: number | null = null
      if (r.amount.trim()) {
        amount = parseQuantity(r.amount)
        if (amount === null) return setError(`Menge bei „${r.sorte}“ ist keine Zahl.`)
      }
      ingredients.push({ sorte: r.sorte.trim(), amount, unit: r.unit || null, note: r.note.trim() || null, optional: r.optional })
    }
    const body: RecipeInput = { name: name.trim(), glass: glass.trim() || null, instructions: instructions.trim() || null, alcohol_free: alcoholFree, ingredients }
    setBusy(true)
    try {
      const saved = id === null ? await api.createRecipe(body) : await api.updateRecipe(id, body)
      toast(`${saved.name} gespeichert`)
      refresh()
      navigate(`/rezept/${saved.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Speichern fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) {
    return (
      <main className="page">
        <PageHeader title="Rezept bearbeiten" />
        {error ? <p className="form-error">{error}</p> : <div className="lookup-skeleton" />}
      </main>
    )
  }

  return (
    <main className="page page--form">
      <PageHeader title={id === null ? 'Neues Rezept' : 'Rezept bearbeiten'} />
      <form className="book-form recipe-form" onSubmit={submit} noValidate>
        <div className="field-group">
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Haus-Spritz" autoComplete="off" />
          </label>
          <label className="field">
            <span>Glas (optional)</span>
            <input value={glass} onChange={(e) => setGlass(e.target.value)} placeholder="z. B. Weinglas" autoComplete="off" />
          </label>
          <label className="check-field">
            <input type="checkbox" checked={alcoholFree} onChange={(e) => setAlcoholFree(e.target.checked)} />
            alkoholfrei
          </label>
        </div>

        <section className="form-section">
          <h2>Zutaten</h2>
          <ul className="ingredient-editor">
            {rows.map((r, i) => (
              <li key={r.key} className="ingredient-card">
                <div className="ingredient-card__top">
                  <input
                    className="ingredient-card__amount"
                    inputMode="decimal"
                    placeholder="Menge"
                    value={r.amount}
                    onChange={(e) => update(r.key, { amount: e.target.value })}
                    aria-label={`Menge Zutat ${i + 1}`}
                  />
                  <select value={r.unit} onChange={(e) => update(r.key, { unit: e.target.value })} aria-label={`Einheit Zutat ${i + 1}`}>
                    <option value="">–</option>
                    {[...new Set([...RECIPE_UNITS, ...(r.unit ? [r.unit] : [])])].map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Zutat ${i + 1} entfernen`}
                    onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [emptyRow()]))}
                  >
                    <CloseIcon size={20} />
                  </button>
                </div>
                <SorteInput value={r.sorte} onChange={(v) => update(r.key, { sorte: v })} sorten={sorten ?? []} label={`Sorte Zutat ${i + 1}`} />
                <div className="ingredient-card__bottom">
                  <input
                    placeholder="Hinweis, z. B. frisch gepresst"
                    value={r.note}
                    onChange={(e) => update(r.key, { note: e.target.value })}
                    aria-label={`Hinweis Zutat ${i + 1}`}
                  />
                  <label className="check-field check-field--small">
                    <input type="checkbox" checked={r.optional} onChange={(e) => update(r.key, { optional: e.target.checked })} />
                    optional
                  </label>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="text-button add-ingredient" onClick={() => setRows((rs) => [...rs, emptyRow()])}>
            <PlusIcon size={18} /> Zutat hinzufügen
          </button>
        </section>

        <section className="form-section">
          <h2>Zubereitung</h2>
          <textarea
            className="recipe-textarea"
            rows={5}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Wie wird es gemacht?"
          />
        </section>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="sticky-action">
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? 'Wird gespeichert …' : 'Rezept speichern'}
          </button>
        </div>
      </form>
    </main>
  )
}
