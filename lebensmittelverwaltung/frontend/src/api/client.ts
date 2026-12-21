import type {
  Batch,
  ConsumeResult,
  LocationSummary,
  LookupResult,
  ProductCreate,
  ProductWithStock,
  RecipeDetail,
  RecipeInput,
  RecipeSummary,
  SorteInfo,
  Unit,
} from './types'

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

// Relativ zur Seite auflösen → funktioniert unter "/" und hinter HA-Ingress
function apiUrl(path: string): string {
  return new URL(`api/${path}`, document.baseURI).toString()
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 10000): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    })
  } catch {
    throw new ApiError('Server nicht erreichbar. Bist du im Heimnetz?', 0)
  } finally {
    clearTimeout(timer)
  }
  if (res.status === 204) return undefined as T
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    /* leerer oder ungültiger Body */
  }
  if (!res.ok) {
    const detail = (body as { detail?: unknown } | null)?.detail
    throw new ApiError(typeof detail === 'string' ? detail : `Fehler ${res.status}`, res.status)
  }
  return body as T
}

const json = (data: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(data) })

export const api = {
  info: () =>
    request<{
      version: string
      https_port: number | null
      certificate_available: boolean
      expiry_warning_days: number
      home_assistant: boolean
    }>('info'),
  revision: () => request<{ revision: number }>('revision', {}, 5000),
  locations: () => request<LocationSummary[]>('locations'),
  locationStock: (id: number) => request<ProductWithStock[]>(`locations/${id}/stock`),
  // Lookup darf länger dauern (Open Food Facts)
  lookup: (barcode: string) => request<LookupResult>(`products/lookup/${encodeURIComponent(barcode)}`, {}, 15000),
  searchProducts: (q: string, filter: 'in_stock' | 'all' | 'min_stock') => {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (filter === 'in_stock') params.set('in_stock', 'true')
    if (filter === 'min_stock') params.set('with_min_stock', 'true')
    return request<ProductWithStock[]>(`products?${params}`)
  },
  product: (id: number) => request<ProductWithStock>(`products/${id}`),
  createProduct: (data: ProductCreate) => request<ProductWithStock>('products', json(data)),
  updateProduct: (
    id: number,
    data: {
      min_stock?: number | null
      sorte?: string | null
      name?: string
      brand?: string | null
      package_size?: string | null
      unit?: Unit
      package_amount?: number | null
    },
  ) =>
    request<ProductWithStock>(`products/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteProduct: (id: number) => request<void>(`products/${id}`, { method: 'DELETE' }),
  bookIn: (data: { product_id: number; location_id: number; quantity: number; best_before: string | null }) =>
    request<Batch>('stock', json(data)),
  consumeBatch: (batchId: number, quantity: number) =>
    request<Batch | null>(`stock/${batchId}/consume`, json({ quantity })),
  moveStock: (data: {
    product_id: number
    from_location_id: number
    to_location_id: number
    quantity: number
    best_before: string | null
    keep_best_before?: boolean
  }) => request<ProductWithStock>('stock/move', json(data)),
  createLocation: (data: { name: string; icon: string; color: string }) =>
    request<LocationSummary>('locations', json(data)),
  updateLocation: (id: number, data: { name?: string; icon?: string; color?: string }) =>
    request<LocationSummary>(`locations/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteLocation: (id: number) => request<void>(`locations/${id}`, { method: 'DELETE' }),
  reorderLocations: (ids: number[]) =>
    request<void>('locations/order', { method: 'PUT', body: JSON.stringify({ ids }) }),
  sorten: () => request<SorteInfo[]>('sorten'),
  recipes: (q = '') => request<RecipeSummary[]>(`recipes${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`),
  recipe: (id: number) => request<RecipeDetail>(`recipes/${id}`),
  createRecipe: (data: RecipeInput) => request<RecipeDetail>('recipes', json(data)),
  updateRecipe: (id: number, data: RecipeInput) =>
    request<RecipeDetail>(`recipes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteRecipe: (id: number) => request<void>(`recipes/${id}`, { method: 'DELETE' }),
  deleteBatch: (batchId: number) => request<void>(`stock/${batchId}`, { method: 'DELETE' }),
  consumeProduct: (productId: number, quantity: number, locationId?: number | null) =>
    request<ConsumeResult>(`products/${productId}/consume`, json({ quantity, location_id: locationId ?? null })),
}
