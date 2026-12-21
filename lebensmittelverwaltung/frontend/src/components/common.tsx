import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

import type { Batch, LocationSummary, Unit } from '../api/types'
import { useLive } from '../hooks/useLiveData'
import { expiryLabel, expiryLevel, formatQuantity, parseQuantity } from '../utils/format'
import { tintVars } from '../utils/locations'
import { isMeasured } from '../utils/packages'
import { ConsumeSheet } from './ConsumeSheet'
import { BackIcon, LOCATION_ICONS, MinusIcon, PlusIcon, ScanIcon } from './Icons'

/** Große Scan-Taste, unten in Daumenreichweite */
export function ScanButton({ locationId, mode }: { locationId?: number; mode?: 'in' | 'out' }) {
  const navigate = useNavigate()
  const params = new URLSearchParams()
  if (locationId) params.set('ort', String(locationId))
  if (mode === 'out') params.set('modus', 'aus')
  return (
    <div className="scan-dock">
      <button className="scan-button" onClick={() => navigate(`/scan?${params}`)}>
        <span className="scan-button__icon">
          <ScanIcon size={26} />
          <span className="scan-button__laser" />
        </span>
        Scannen
      </button>
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  locationKey,
  back = true,
  action,
  onBack,
}: {
  title: string
  subtitle?: string
  locationKey?: string
  back?: boolean
  action?: ReactNode
  onBack?: () => void
}) {
  const navigate = useNavigate()
  return (
    <header className={`page-header ${locationKey ? 'page-header--tinted' : ''}`} style={tintVars(locationKey)}>
      {back && (
        <button
          className="icon-button"
          aria-label="Zurück"
          onClick={() => (onBack ? onBack() : window.history.length > 1 ? navigate(-1) : navigate('/'))}
        >
          <BackIcon />
        </button>
      )}
      <div className="page-header__text">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}

export function ConnectionBanner() {
  const { online } = useLive()
  if (online) return null
  return <div className="connection-banner">Keine Verbindung zum Server. Änderungen sind gerade nicht möglich.</div>
}

export function ProductImage({ src, name, size = 56 }: { src: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div className="product-image product-image--empty" style={{ width: size, height: size }} aria-hidden="true">
        {name.trim().charAt(0).toUpperCase() || '?'}
      </div>
    )
  }
  return (
    <img
      className="product-image"
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  )
}

export function ExpiryBadge({ date }: { date: string | null }) {
  if (!date) return null
  const level = expiryLevel(date)
  return <span className={`expiry expiry--${level}`}>{expiryLabel(date)}</span>
}

export function QuantityStepper({
  value,
  onChange,
  unit,
  label,
}: {
  value: string
  onChange: (v: string) => void
  unit: Unit
  /** Anzeige statt der Einheit, z. B. "Flaschen" – dann wird in ganzen Schritten gezählt */
  label?: string
}) {
  const step = label ? 1 : unit === 'g' || unit === 'ml' ? 100 : 1
  const current = parseQuantity(value) ?? 0
  const set = (n: number) => onChange(formatQuantity(Math.max(0, Math.round(n * 1000) / 1000)))
  return (
    <div className="stepper">
      <button type="button" className="stepper__btn" aria-label="Weniger" onClick={() => set(current - step)} disabled={current <= step}>
        <MinusIcon />
      </button>
      <label className="stepper__field">
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
          aria-label="Menge"
        />
        <span>{label ?? unit}</span>
      </label>
      <button type="button" className="stepper__btn" aria-label="Mehr" onClick={() => set(current + step)}>
        <PlusIcon />
      </button>
    </div>
  )
}

export function LocationPicker({
  locations,
  value,
  onChange,
}: {
  locations: LocationSummary[]
  value: number | null
  onChange: (id: number) => void
}) {
  return (
    <div className="location-picker" role="radiogroup" aria-label="Lagerort">
      {locations.map((loc) => {
        const Icon = LOCATION_ICONS[loc.icon] ?? LOCATION_ICONS.pantry
        const selected = value === loc.id
        return (
          <button
            key={loc.id}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`location-chip ${selected ? 'is-selected' : ''}`}
            style={tintVars(loc.color)}
            onClick={() => onChange(loc.id)}
          >
            <Icon size={22} />
            <span>{loc.name}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Chargenliste mit Ausbuchen-Tasten (−1 / alles) */
export function BatchList({
  batches,
  unit,
  locations,
  busy,
  onConsume,
  packageAmount,
  productName,
}: {
  batches: Batch[]
  unit: string
  locations: LocationSummary[]
  busy: boolean
  onConsume: (batch: Batch, quantity: number) => void
  packageAmount?: number | null
  productName?: string
}) {
  const [sheetFor, setSheetFor] = useState<Batch | null>(null)
  if (batches.length === 0) return <p className="muted">Nichts mehr im Bestand.</p>
  const measured = isMeasured(unit)
  return (
    <>
    {sheetFor && (
      <ConsumeSheet
        title={productName ?? 'Ausbuchen'}
        unit={unit}
        packageAmount={packageAmount}
        available={sheetFor.quantity}
        firstBatch={sheetFor.quantity}
        onClose={() => setSheetFor(null)}
        onPick={(q) => {
          const b = sheetFor
          setSheetFor(null)
          onConsume(b, q)
        }}
      />
    )}
    <ul className="batch-list">
      {batches.map((b) => {
        const loc = locations.find((l) => l.id === b.location_id)
        const one = Math.min(1, b.quantity)
        return (
          <li key={b.id} className="batch" style={tintVars(loc?.color)}>
            <div className="batch__info">
              <strong>{formatQuantity(b.quantity, unit)}</strong>
              <span className="batch__meta">
                <span className="batch__loc">{loc?.name ?? 'Unbekannt'}</span>
                {b.best_before ? <ExpiryBadge date={b.best_before} /> : <span className="muted">ohne MHD</span>}
              </span>
            </div>
            <div className="batch__actions">
              {measured ? (
                <button className="pill-button" disabled={busy} onClick={() => setSheetFor(b)}>
                  Ausbuchen
                </button>
              ) : (
              <button className="pill-button" disabled={busy} onClick={() => onConsume(b, one)} aria-label={`${formatQuantity(one, unit)} ausbuchen`}>
                −{formatQuantity(one)}
              </button>
              )}
              {!measured && b.quantity > 1 && (
                <button className="pill-button pill-button--quiet" disabled={busy} onClick={() => onConsume(b, b.quantity)}>
                  Alle
                </button>
              )}
            </div>
          </li>
        )
      })}
    </ul>
    </>
  )
}
