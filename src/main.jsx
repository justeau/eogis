import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { I18nProvider, loadLanguage } from './i18n/I18nProvider';
import { detectLanguage } from './i18n/languages';
import App from './App';
import './index.css';

// Start downloading the editor of the page being opened right away, in parallel with the
// translations and the first render (same specifiers as the lazy imports: same chunks).
const EARLY = {
  '/doc': () => import('./modules/doc/DocEditor'),
  '/sheet': () => import('./modules/sheet/SheetEditor'),
  '/slides': () => import('./modules/slides/SlidesEditor'),
  '/map': () => Promise.all([import('./modules/map/MapEditor'), import('ol-mapbox-style')]),
};
EARLY[window.location.pathname]?.().catch(() => {});
loadLanguage(detectLanguage()).catch(() => {});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <App />
      </I18nProvider>
    </BrowserRouter>
  </React.StrictMode>
);
