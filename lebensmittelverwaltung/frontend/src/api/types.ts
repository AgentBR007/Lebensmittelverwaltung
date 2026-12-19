// Spiegel der Backend-Schemas (backend/app/schemas.py)

export type Unit = 'Stk' | 'g' | 'kg' | 'ml' | 'l' | 'Pkg'
export const UNITS: Unit[] = ['Stk', 'Pkg', 'g', 'kg', 'ml', 'l']

export interface LocationSummary {
  id: number
  key: string
  name: string
  icon: string
  color: string
  sort_order: number
  product_count: number
  batch_count: number
  expiring_soon: number
  expired: number
}

export interface Batch {
  id: number
  product_id: number
  location_id: number
  quantity: number
  best_before: string | null // ISO yyyy-mm-dd
  created_at: string
}

export interface Product {
  id: number
  barcode: string | null
  name: string
  brand: string | null
  image_url: string | null
  package_size: string | null
  unit: Unit
  min_stock: number | null
  source: 'off' | 'manual'
  created_at: string
}

export interface ProductWithStock extends Product {
  total_quantity: number
  below_min_stock: boolean
  next_best_before: string | null
  batches: Batch[]
}

export interface ProductSuggestion {
  barcode: string
  name: string | null
  brand: string | null
  image_url: string | null
  package_size: string | null
}

export type LookupStatus = 'local' | 'found' | 'not_found' | 'unavailable' | 'invalid'

export interface LookupResult {
  barcode: string
  status: LookupStatus
  product: ProductWithStock | null
  suggestion: ProductSuggestion | null
  from_cache: boolean
  message: string | null
}

export interface ProductCreate {
  name: string
  brand?: string | null
  barcode?: string | null
  image_url?: string | null
  package_size?: string | null
  unit: Unit
  source: 'off' | 'manual'
}

export interface ConsumeResult {
  consumed: number
  remaining_total: number
  batches: Batch[]
}
