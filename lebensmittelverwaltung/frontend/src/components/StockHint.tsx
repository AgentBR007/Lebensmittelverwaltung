import type { LocationSummary, ProductWithStock } from '../api/types'
import { formatQuantity } from '../utils/format'
import { describePackages } from '../utils/packages'

/** Beim Einbuchen: Wie viel liegt am gewählten Lagerort schon, und wie viel woanders? */
export function StockHint({
  product,
  locations,
  locationId,
}: {
  product: ProductWithStock
  locations: LocationSummary[]
  locationId: number | null
}) {
  const perLocation = new Map<number, number>()
  for (const b of product.batches ?? []) {
    perLocation.set(b.location_id, (perLocation.get(b.location_id) ?? 0) + b.quantity)
  }
  const amount = (q: number) => describePackages(q, product.unit, product.package_amount) ?? formatQuantity(q, product.unit)

  const here = locationId === null ? 0 : (perLocation.get(locationId) ?? 0)
  const hereName = locations.find((l) => l.id === locationId)?.name ?? 'Hier'
  const elsewhere = locations
    .filter((l) => l.id !== locationId && perLocation.has(l.id))
    .map((l) => `${l.name} ${amount(perLocation.get(l.id) ?? 0)}`)

  return (
    <div className={`stock-hint ${here > 0 ? 'is-present' : ''}`} role="status">
      <p>
        {here > 0 ? (
          <>
            {hereName}: schon <strong>{amount(here)}</strong> da
          </>
        ) : (
          `${hereName}: noch nichts davon da`
        )}
      </p>
      {elsewhere.length > 0 && <p className="stock-hint__other">Woanders: {elsewhere.join(' · ')}</p>}
    </div>
  )
}
