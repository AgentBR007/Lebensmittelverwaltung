import { Link } from 'react-router-dom'

import { BarIcon, LOCATION_ICONS, PenIcon, SearchIcon } from '../components/Icons'
import { api } from '../api/client'
import { useApiData } from '../hooks/useLiveData'
import { ScanButton } from '../components/common'
import { useLocations } from '../hooks/useLocations'
import { formatToday, productCount } from '../utils/format'
import { tintVars } from '../utils/locations'

export function HomePage() {
  const { locations, loading, error } = useLocations()
  const { data: recipes } = useApiData(() => api.recipes(), [])
  const ready = recipes?.filter((r) => r.missing.length === 0).length ?? 0
  const attention = locations.reduce((n, l) => n + l.expired + l.expiring_soon, 0)

  return (
    <main className="page page--home">
      <header className="home-header">
        <p className="home-header__date">{formatToday()}</p>
        <h1>Vorrat</h1>
        {attention > 0 && (
          <p className="home-header__note">
            {attention === 1 ? '1 Charge ist bald fällig' : `${attention} Chargen sind bald fällig`}
          </p>
        )}
      </header>

      <Link to="/suche" className="search-bar">
        <SearchIcon size={20} />
        Produkt suchen
      </Link>

      {error && <p className="form-error">{error}</p>}

      <nav className="tiles" aria-label="Lagerorte" aria-busy={loading}>
        {loading && locations.length === 0
          ? [1, 2, 3, 4].map((i) => <div key={i} className="tile tile--skeleton" />)
          : locations.map((loc) => {
              const Icon = LOCATION_ICONS[loc.icon] ?? LOCATION_ICONS.pantry
              const due = loc.expired + loc.expiring_soon
              return (
                <Link key={loc.id} to={`/lagerort/${loc.id}`} className="tile" style={tintVars(loc.color)}>
                  <Icon size={34} className="tile__icon" />
                  <span className="tile__name">{loc.name}</span>
                  <span className="tile__count">{productCount(loc.product_count)}</span>
                  {due > 0 && (
                    <span className={`tile__due ${loc.expired > 0 ? 'is-expired' : ''}`}>
                      {loc.expired > 0 ? `${loc.expired} abgelaufen` : `${due} bald fällig`}
                    </span>
                  )}
                </Link>
              )
            })}
      </nav>

      <div className="home-links">
        <Link to="/rezepte" className="home-links__wide">
          <BarIcon size={22} />
          <span>Rezepte</span>
          {ready > 0 && <span className="home-links__badge">{ready} jetzt möglich</span>}
        </Link>
        <Link to="/lagerorte">Lagerorte</Link>
        <Link to="/suche?filter=min_stock">Mindestbestände</Link>
      </div>

      <Link to="/neu" className="manual-link">
        <PenIcon size={20} />
        Ohne Barcode erfassen
      </Link>
      {!window.isSecureContext && (
        <Link to="/einrichtung" className="setup-hint">
          Kamera auf diesem Handy einrichten
        </Link>
      )}

      <ScanButton />
    </main>
  )
}
