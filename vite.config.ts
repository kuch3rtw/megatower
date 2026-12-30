import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  base: './',
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/tests/**'] }
  },
  build: {
    // Ship the opening pose with the title stylesheet even on a cold start.
    assetsInlineLimit: file => file.endsWith('/renMealStart.webp') ? true : undefined,
    rollupOptions: {
      input: ['index.html', 'home.html', 'shift.html', 'workshop.html', 'sorting.html']
    }
  },
  plugins: [VitePWA({
    // Keep lazy mission chunks available to open tabs until their session ends.
    registerType: 'prompt',
    manifest: {
      id: './',
      start_url: './',
      scope: './',
      name: 'MEGATOWER 2099',
      short_name: 'MEGATOWER',
      lang: 'ru',
      theme_color: '#101622',
      background_color: '#191f35',
      display: 'standalone',
      icons: [
        { src: 'icons/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'icons/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: 'icons/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    },
    workbox: {
      clientsClaim: true,
      skipWaiting: false,
      globPatterns: ['**/*.{html,js,css,png,webp,bin,svg,woff2}'],
      ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^(from|descent|vent|fps|service)$/],
      navigateFallback: 'index.html',
      navigateFallbackDenylist: [/\/(home|shift|workshop|sorting)\.html(?:\?|$)/],
      maximumFileSizeToCacheInBytes: 3 * 1024 * 1024
    }
  })]
});
