/** Languages available in the UI. Add an entry + a locales/<code>.json file to add one. */
export const LANGUAGES = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
];

export const DEFAULT_LANGUAGE = 'en';
export const STORAGE_KEY = 'eogis.lang';

export function detectLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch {}
  const nav = (typeof navigator !== 'undefined' && navigator.languages) || [];
  for (const tag of nav) {
    const code = tag.slice(0, 2).toLowerCase();
    if (LANGUAGES.some((l) => l.code === code)) return code;
  }
  return DEFAULT_LANGUAGE;
}

/** Replace {param} and {{param}} placeholders. */
export function interpolate(text, params) {
  if (!params) return text;
  return text.replace(/\{\{?(\w+)\}?\}/g, (m, k) => (k in params ? String(params[k]) : m));
}
