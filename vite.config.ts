import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  base: './',
  plugins: [VitePWA({
    registerType: 'autoUpdate',
    manifest: {
      name: 'MEGATOWER 2099',
      short_name: 'MEGATOWER',
      theme_color: '#101622',
      display: 'standalone',
      icons: []
    },
    workbox: { maximumFileSizeToCacheInBytes: 3 * 1024 * 1024 }
  })]
});
