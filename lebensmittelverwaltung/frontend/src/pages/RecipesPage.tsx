import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { api } from '../api/client'
import type { RecipeSummary } from '../api/types'
import { PlusIcon } from '../components/Icons'
import { PageHeader } from '../components/common'
import { useApiData } from '../hooks/useLiveData'
import { useRememberedText } from '../hooks/usePageMemory'
import { missingText } from '../utils/recipes'

const GROUPS: Array<[string, (r: RecipeSummary) => boolean]> = [
  ['Kannst du jetzt mixen', (r) => r.missing.length === 0],
  ['Es fehlt eine Zutat', (r) => r.missing.length === 1],
  ['Es fehlen zwei Zutaten', (r) => r.missing.length === 2],
  ['Weitere Rezepte', (r) => r.missing.length > 2],
]

export function RecipesPage() {
  const [text, setText] = useRememberedText()
  const [query, setQuery] = useState(text)
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(text), 200)
    return () => window.clearTimeout(t)
  }, [text])
  const { data, error, loading } = useApiData(() => api.recipes(query), [query])
  const { data: sorten } = useApiData(api.sorten, [])
  const noSorten = sorten && !sorten.some((s) => s.products > 0)

  return (
    <main className="page">
      <PageHeader title="Rezepte" />

      <input
        className="search-input"
        type="search"
        autoComplete="off"
        placeholder="Rezept oder Zutat suchen"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Rezept suchen"
      />

      {noSorten && (
        <p className="note note--info">
          Trage bei deinen Getränken die <strong>Sorte</strong> ein (Produkt antippen → Sorte, z. B. „Gin“). Dann zeigt
          die App hier, was du mixen kannst.
        </p>
      )}

      {error && <p className="form-error">{error}</p>}
      {loading && !data && <div className="list-skeleton" />}
      {data && data.length === 0 && (
        <div className="empty">
          <p>{query ? 'Kein Rezept gefunden.' : 'Noch keine Rezepte.'}</p>
        </div>
      )}

      {data &&
        GROUPS.map(([title, test]) => {
          const items = data.filter(test)
          if (items.length === 0) return null
          return (
            <section key={title} className="recipe-group">
              <h2 className="section-title">
                {title} <span className="recipe-group__count">{items.length}</span>
              </h2>
              <ul className="recipe-list">
                {items.map((r) => (
                  <li key={r.id}>
                    <Link to={`/rezept/${r.id}`} className={`recipe-row ${r.missing.length === 0 ? 'is-ready' : ''}`}>
                      <span className="recipe-row__name">
                        {r.name}
                        {r.alcohol_free && <span className="tag">alkoholfrei</span>}
                      </span>
                      <span className="recipe-row__status">{missingText(r.missing)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}

      <div className="sticky-action">
        <Link to="/rezept/neu" className="secondary-button add-location">
          <PlusIcon size={20} />
          Neues Rezept
        </Link>
      </div>
    </main>
  )
}
