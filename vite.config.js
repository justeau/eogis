import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { routePreload } from './vite/routePreload';
import { mediaLibrary } from './vite/mediaLibrary';
import { shareMeta } from './vite/shareMeta';
import { DEFAULT_LANGUAGE, LANGUAGES, STORAGE_KEY } from './src/i18n/languages';

/**
 * Content-Security-Policy, injected only in production builds
 * (Vite dev server relies on inline scripts/styles for HMR).
 * Every external origin must be listed here AND on /privacy (src/pages/StaticPages.jsx).
 * Map sources: free, without account or key,, no Esri / CARTO.
 */
const MAP_IMG = 'https://tiles.openfreemap.org https://tile.openstreetmap.org https://data.geopf.fr https://tiles.maps.eox.at https://gibs.earthdata.nasa.gov';
const MAP_CONNECT = `${MAP_IMG} https://nominatim.openstreetmap.org`;
// Photos tab of the media panel (Wikimedia Commons), only when the user searches.
const PHOTO_IMG = 'https://thumb.wikimedia.org https://upload.wikimedia.org';
const PHOTO_CONNECT = `https://commons.wikimedia.org ${PHOTO_IMG}`;

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  // Documents carry their own formatting (colours, fonts, alignment) as style attributes. No <style> elements, no scripts.
  "style-src-attr 'unsafe-inline'",
  `img-src 'self' data: blob: ${MAP_IMG} ${PHOTO_IMG}`,
  "font-src 'self'",
  `connect-src 'self' ${MAP_CONNECT} ${PHOTO_CONNECT}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const cspPlugin = {
  name: 'eogis-csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
};

export default defineConfig({
  // Fonts stay files: the CSP allows fonts from this site only (no data: URLs).
  build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
  plugins: [
    react(),
    tailwindcss(),
    cspPlugin,
    mediaLibrary(),
    shareMeta(),
    routePreload({ languages: LANGUAGES.map((l) => l.code), defaultLanguage: DEFAULT_LANGUAGE, storageKey: STORAGE_KEY }),
    VitePWA({
      // 'prompt': a new version never replaces the code under a user mid-edit;
      // src/shell/UpdatePrompt.jsx offers a reload instead.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'icons/*.png', 'theme-init.js'],
      manifest: {
        name: 'EoGIS',
        short_name: 'EoGIS',
        description: 'Texte, tableur, présentation et carte. Sans compte, sans tracking.',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#5a9a1f',
        icons: [
          { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
        // Self-removing service workers (deploy/DEPLOYMENT.md).
        // Document fonts (≈ 2 MB in all) are cached when first used, not installed up front.
        globIgnores: ['service-worker.js', 'eogis/service-worker.js', 'share.json', 'share/**', 'boundaries/**', 'assets/*.woff2', 'assets/*.woff', 'assets/media-*/**'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/assets\/.+\.woff2?$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'eogis-fonts', expiration: { maxEntries: 400 } },
          },
          {
            // Media library (icons, emojis, shapes; several MB in all): kept once opened.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/media-'),
            handler: 'CacheFirst',
            options: { cacheName: 'eogis-media', expiration: { maxEntries: 200 } },
          },
          {
            // Map template previews (≈ 1 MB in all): kept once seen, not installed up front.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/templates/maps/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'eogis-template-previews', expiration: { maxEntries: 120 } },
          },
        ],
      },
    }),
  ],
  server: { port: 5173 },
  test: { environment: 'node', exclude: ['e2e/**', 'node_modules/**'] },
});
