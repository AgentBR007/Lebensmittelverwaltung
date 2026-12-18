import { useNavigate, useSearchParams } from 'react-router-dom'

import { BookInForm } from '../components/BookInForm'
import { PageHeader } from '../components/common'
import { useLive } from '../hooks/useLiveData'
import { useLocations } from '../hooks/useLocations'
import { useToast } from '../hooks/useToast'
import { formatQuantity } from '../utils/format'

/** Produkt ohne Barcode erfassen (z. B. Eier vom Hof, Brot vom Bäcker) */
export function NewProductPage() {
  const { locations } = useLocations()
  const [params] = useSearchParams()
  const ort = params.get('ort') ? Number(params.get('ort')) : null
  const navigate = useNavigate()
  const toast = useToast()
  const { refresh } = useLive()

  return (
    <main className="page page--form">
      <PageHeader title="Ohne Barcode erfassen" />
      {locations.length > 0 && (
        <BookInForm
          product={null}
          locations={locations}
          defaultLocationId={ort}
          onBooked={({ product, locationId, quantity }) => {
            toast(`${formatQuantity(quantity, product.unit)} ${product.name} eingebucht`)
            refresh()
            navigate(`/lagerort/${locationId}`, { replace: true })
          }}
        />
      )}
    </main>
  )
}
