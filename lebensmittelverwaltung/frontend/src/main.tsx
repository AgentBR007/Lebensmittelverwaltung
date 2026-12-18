import '@fontsource-variable/bricolage-grotesque/standard.css'
import '@fontsource/atkinson-hyperlegible-next/400.css'
import '@fontsource/atkinson-hyperlegible-next/700.css'
import './styles/app.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'

import { api } from './api/client'
import { App } from './App'
import { setWarningDays } from './utils/format'

registerSW({ immediate: true })

api
  .info()
  .then((i) => setWarningDays(i.expiry_warning_days))
  .catch(() => undefined)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
