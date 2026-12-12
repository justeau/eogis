import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LANGUAGES, STORAGE_KEY, detectLanguage, interpolate } from './languages';

// Each locale is its own chunk, and only the active one is downloaded: every locale has the
// same keys as en.json (src/__tests__/i18n.test.js), so no fallback dictionary is needed.
const loaders = import.meta.glob('./locales/*.json', { import: 'default' });
const pending = {};
/** Start (or reuse) the download of a dictionary; main.jsx calls it before the first render. */
export const loadLanguage = (code) => (pending[code] ??= loaders[`./locales/${code}.json`]?.() ?? Promise.resolve({}));

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState(detectLanguage);
  const [dict, setDict] = useState(null);

  useEffect(() => {
    let cancelled = false;
    loadLanguage(language).then((d) => {
      if (!cancelled) setDict(d);
    });
    document.documentElement.lang = language;
    return () => {
      cancelled = true;
    };
  }, [language]);

  const setLanguage = useCallback((code) => {
    if (!LANGUAGES.some((l) => l.code === code)) return;
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {}
    setLanguageState(code);
  }, []);

  const t = useCallback(
    (key, params) => interpolate(dict?.[key] ?? key, params),
    [dict]
  );

  const value = useMemo(() => ({ t, language, setLanguage }), [t, language, setLanguage]);

  // Render nothing until the first dictionary is loaded (a few ms) to avoid raw keys on screen.
  if (!dict) return null;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useT must be used inside <I18nProvider>');
  return ctx;
}
