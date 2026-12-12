import { Link } from 'react-router';
import { Heart, Moon, Sun } from 'lucide-react';
import { useT } from '../i18n/I18nProvider';
import { LANGUAGES } from '../i18n/languages';
import { useTheme } from '../theme/useTheme';
import { useShare } from './useShare';

/**
 * Top bar. `children` is rendered between the logo and the global controls (used by editors).
 * On phones, editors move the language and theme into the File menu, to leave room for the file name.
 */
export function Header({ children }) {
  const { t, language, setLanguage } = useT();
  const { isDark, toggleTheme } = useTheme();
  const { shareSite } = useShare();
  const inEditor = !!children;

  return (
    <header className="no-print flex h-14 shrink-0 items-center gap-3 border-b border-neutral-200 px-3 dark:border-neutral-800 sm:px-4">
      <Link to="/" className="flex shrink-0 items-center gap-2 rounded-lg pe-1 font-semibold" aria-label={`EoGIS, ${t('header.home')}`}>
        <img src="/icons/eogis-64.png" alt="" width="28" height="28" />
        <span className="hidden sm:inline">EoGIS</span>
      </Link>
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
      {!children && (
        <button type="button" className="btn-ghost shrink-0 px-2.5 py-1.5 text-sm" onClick={shareSite} title={t('share.title')}>
          <Heart size={16} className="text-brand-dark dark:text-brand" aria-hidden />
          <span className="hidden sm:inline">{t('share.button')}</span>
          <span className="sr-only sm:hidden">{t('share.title')}</span>
        </button>
      )}
      <label className={inEditor ? 'sr-only max-md:hidden' : 'sr-only'} htmlFor="lang">
        {t('header.language')}
      </label>
      <select
        id="lang"
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        className={`rounded-lg border-0 bg-transparent py-1 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800${inEditor ? ' max-md:hidden' : ''}`}
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} className="bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
            {l.code.toUpperCase()}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={inEditor ? 'icon-btn max-md:hidden' : 'icon-btn'}
        onClick={toggleTheme}
        aria-label={isDark ? t('header.theme-light') : t('header.theme-dark')}
        title={isDark ? t('header.theme-light') : t('header.theme-dark')}
      >
        {isDark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </header>
  );
}
