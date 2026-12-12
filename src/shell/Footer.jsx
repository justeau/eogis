import { Link } from 'react-router';
import { useT } from '../i18n/I18nProvider';
import { SOURCE_URL } from '../config/site';
import { useShare } from './useShare';

export function Footer() {
  const { t } = useT();
  const { shareSite } = useShare();
  return (
    <footer className="no-print mt-16 border-t border-neutral-200 py-6 text-sm dark:border-neutral-800">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 muted">
        <span>© EoGIS</span>
        <Link to="/privacy" className="hover:underline">
          {t('footer.privacy')}
        </Link>
        <Link to="/about" className="hover:underline">
          {t('footer.about')}
        </Link>
        <a href={SOURCE_URL} className="hover:underline">
          {t('footer.source')}
        </a>
        <button type="button" className="hover:underline" onClick={shareSite}>
          {t('share.title')}
        </button>
      </div>
    </footer>
  );
}
