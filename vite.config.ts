import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/** Copia os scripts do Firebase usados pelo service worker dos avisos push (sem depender de um CDN). */
const firebaseSwScripts = (): Plugin => ({
  name: 'firebase-sw-scripts',
  apply: 'build',
  generateBundle() {
    for (const f of ['firebase-app-compat.js', 'firebase-messaging-compat.js'])
      this.emitFile({ type: 'asset', fileName: `fcm/${f}`, source: readFileSync(`node_modules/firebase/${f}`, 'utf8') })
  }
})

// GitHub Pages serve a app em /<nome-do-repo>/. Ajusta com VITE_BASE se o repo tiver outro nome.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const base = env.VITE_BASE || '/couch-beacon.io/'
  return {
    base,
    build: { chunkSizeWarningLimit: 1200 },
    plugins: [
      react(),
      firebaseSwScripts(),
      VitePWA({
        registerType: 'autoUpdate',
        pwaAssets: { config: true, overrideManifestIcons: true },
        manifest: {
          name: 'Couch Beacon',
          short_name: 'Couch Beacon',
          description: 'Descobre, guarda e classifica filmes e séries.',
          lang: 'pt-PT',
          theme_color: '#140f0a',
          background_color: '#120e0a',
          display: 'standalone',
          start_url: base,
          scope: base
        },
        workbox: {
          navigateFallback: 'index.html',
          // O service worker dos avisos push e os seus scripts não entram na cache da app.
          globIgnores: ['fcm/**', 'firebase-messaging-sw.js'],
          navigateFallbackDenylist: [/\/fcm\//],
          runtimeCaching: [
            {
              // Letras do tema (Cinzel e Alegreya), para a app manter o aspeto sem rede.
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'fonts',
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] }
              }
            },
            {
              urlPattern: /^https:\/\/image\.tmdb\.org\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'tmdb-images',
                expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] }
              }
            },
            {
              urlPattern: /^https:\/\/api\.themoviedb\.org\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'tmdb-api',
                networkTimeoutSeconds: 5,
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 }
              }
            }
          ]
        }
      })
    ]
  }
})
