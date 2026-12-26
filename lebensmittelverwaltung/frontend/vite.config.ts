import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// "npm run dev"        → http://localhost:5173 (Kamera nur am Rechner selbst)
// "npm run dev:https"  → https://<rechner-ip>:5173 (Kamera auf dem Handy im WLAN)
export default defineConfig(({ mode }) => ({
  // Relative Pfade: funktioniert später auch hinter Home-Assistant-Ingress
  base: './',
  plugins: [
    react(),
    mode === 'https' ? basicSsl() : null,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Lebensmittelverwaltung',
        short_name: 'Vorrat',
        description: 'Lebensmittel-Bestand im Haushalt',
        lang: 'de-DE',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F5F7F6',
        theme_color: '#1C2B30',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Menü beim langen Druck auf das App-Symbol (Android). iOS ignoriert das.
        shortcuts: [
          {
            name: 'Ausbuchen',
            url: './#/scan?modus=aus',
            icons: [{ src: 'shortcut-aus.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Einbuchen',
            url: './#/scan',
            icons: [{ src: 'shortcut-ein.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Umlagern',
            url: './#/scan?modus=umlagern',
            icons: [{ src: 'shortcut-umlagern.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: [
          {
            // Produktbilder von Open Food Facts lokal im Browser zwischenspeichern
            urlPattern: /^https:\/\/images\.openfoodfacts\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'off-images',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
}))
