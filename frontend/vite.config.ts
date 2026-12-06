/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Configurazione Vite:
// - react: supporto JSX/TSX
// - tailwindcss: stili utility-first
// - VitePWA: rende l'app installabile su PC/tablet e utilizzabile offline
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'icon-192.png', 'icon-512.png', 'icon.svg', 'mascot/*.png'],
      manifest: {
        name: 'marIA — I tuoi appunti, organizzati a modo tuo',
        short_name: 'marIA',
        description: 'Schemi di studio personalizzati per studenti con DSA (Local-First).',
        lang: 'it',
        theme_color: '#fff8e5',
        background_color: '#fff8e5',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // Il worker di PDF.js e i font sono grandi: alziamo il limite della cache offline.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        // webp/png: immagini del carosello di benvenuto e mascotte marIA disponibili anche offline
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff,woff2,webp}'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
});
