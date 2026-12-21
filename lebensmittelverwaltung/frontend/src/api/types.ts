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
  package_amount: number | null
  min_stock: number | null
  sorte: string | null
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
  package_amount?: number | null
  sorte?: string | null
  source: 'off' | 'manual'
}

export interface ConsumeResult {
  consumed: number
  remaining_total: number
  batches: Batch[]
}

export interface SorteInfo {
  name: string
  products: number
  in_stock: boolean
  recipes: number
}

export interface RecipeSummary {
  id: number
  name: string
  kind: string
  glass: string | null
  alcohol_free: boolean
  source: 'standard' | 'eigen'
  missing: string[]
  ingredient_count: number
}

export interface MatchingProduct {
  id: number
  name: string
  quantity: number
  unit: string
  locations: string[]
}

export interface RecipeIngredient {
  sorte: string
  amount: number | null
  unit: string | null
  note: string | null
  optional: boolean
  available: boolean
  always_available: boolean
  products: MatchingProduct[]
}

export interface RecipeDetail extends RecipeSummary {
  instructions: string | null
  ingredients: RecipeIngredient[]
}

export interface RecipeInput {
  name: string
  glass: string | null
  instructions: string | null
  alcohol_free: boolean
  ingredients: Array<{ sorte: string; amount: number | null; unit: string | null; note: string | null; optional: boolean }>
}
