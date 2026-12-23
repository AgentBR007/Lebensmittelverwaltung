import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'

import { ConnectionBanner } from './components/common'
import { LiveDataProvider } from './hooks/useLiveData'
import { LocationsProvider } from './hooks/useLocations'
import { ScrollMemory } from './hooks/usePageMemory'
import { ToastProvider } from './hooks/useToast'
import { BarcodePage } from './pages/BarcodePage'
import { HomePage } from './pages/HomePage'
import { LocationPage } from './pages/LocationPage'
import { NewProductPage } from './pages/NewProductPage'
import { ProductPage } from './pages/ProductPage'
import { ScannerPage } from './pages/ScannerPage'
import { SearchPage } from './pages/SearchPage'
import { LocationsPage } from './pages/LocationsPage'
import { RecipeDetailPage } from './pages/RecipeDetailPage'
import { RecipeEditPage } from './pages/RecipeEditPage'
import { RecipesPage } from './pages/RecipesPage'
import { SetupPage } from './pages/SetupPage'

// Jeder Scan bekommt eine frische Seite (kein Zustand vom vorherigen Barcode)
function BarcodeRoute() {
  return <BarcodePage key={useLocation().key} />
}

// HashRouter: URLs wie /#/lagerort/1 – funktioniert ohne Server-Konfiguration
// und hinter dem Home-Assistant-Ingress-Pfad.
export function App() {
  return (
    <LiveDataProvider>
      <LocationsProvider>
        <ToastProvider>
          <HashRouter>
            <ScrollMemory />
            <ConnectionBanner />
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/lagerort/:id" element={<LocationPage />} />
              <Route path="/scan" element={<ScannerPage />} />
              <Route path="/barcode/:code" element={<BarcodeRoute />} />
              <Route path="/produkt/:id" element={<ProductPage />} />
              <Route path="/neu" element={<NewProductPage />} />
              <Route path="/rezepte" element={<RecipesPage />} />
              <Route path="/rezept/neu" element={<RecipeEditPage />} />
              <Route path="/rezept/:id" element={<RecipeDetailPage />} />
              <Route path="/rezept/:id/bearbeiten" element={<RecipeEditPage />} />
              <Route path="/lagerorte" element={<LocationsPage />} />
              <Route path="/suche" element={<SearchPage />} />
              <Route path="/einrichtung" element={<SetupPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </HashRouter>
        </ToastProvider>
      </LocationsProvider>
    </LiveDataProvider>
  )
}
