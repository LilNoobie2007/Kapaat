/**
 * Build, PWA and test configuration for Kapaat.
 * Depends on Vite, the React and Tailwind plugins, vite-plugin-pwa and Vitest.
 */
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

/**
 * Single Vite configuration shared by the dev server, production build and tests.
 *
 * @returns The resolved Vite configuration object.
 * @remarks Google Fonts are runtime-cached so typography survives offline launches
 * after the first online visit. `push-sw.js` handles background Web Push events.
 */
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon.svg', 'push-sw.js'],
      manifest: {
        id: '/',
        name: 'Kapaat · Your Private Atelier',
        short_name: 'Kapaat',
        description: 'Your Private Atelier',
        lang: 'en-IN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F6F3EE',
        theme_color: '#F6F3EE',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        importScripts: ['/push-sw.js'],
        // The ONNX runtime .wasm is ~27 MB: precaching it would make every phone download it on
        // first install, even if the member never opens the Studio. It is cached on first use below.
        globIgnores: ['**/*.wasm'],
        runtimeCaching: [
          {
            // Cached the first time the studio loads, then available offline.
            urlPattern: /\.wasm$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'kapaat-wasm',
              expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'kapaat-fonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              // Status 0 covers opaque cross-origin stylesheet responses.
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  // The ML worker uses dynamic imports (the WASM WebP fallback), which need ES-module workers.
  worker: { format: 'es' },
  // @jsquash resolves its .wasm file relative to itself, so it must not be pre-bundled.
  optimizeDeps: { exclude: ['@jsquash/webp'] },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});