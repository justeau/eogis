import { Link } from 'react-router';
import { useEffect } from 'react';
import { useT } from '../i18n/I18nProvider';
import { Header } from '../shell/Header';
import { Footer } from '../shell/Footer';
import { HOST, SOURCE_URL } from '../config/site';

function Page({ title, children }) {
  useEffect(() => {
    document.title = `${title} · EoGIS`;
  }, [title]);
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="content" className="prose-page mx-auto w-full max-w-2xl flex-1 px-4 pt-10">
        <h1>{title}</h1>
        {children}
      </main>
      <Footer />
    </div>
  );
}

/**
 * Every third-party request the app can make must be listed in THIRD_PARTY_REQUESTS
 * and allowed in the CSP (vite.config.js).
 * Entry shape: { service, domain, when: i18n key }
 */
const THIRD_PARTY_REQUESTS = [
  { service: 'OpenFreeMap', domain: 'tiles.openfreemap.org', when: 'privacy.when.openfreemap' },
  { service: 'OpenStreetMap', domain: 'tile.openstreetmap.org', when: 'privacy.when.osm' },
  { service: 'IGN Géoplateforme', domain: 'data.geopf.fr', when: 'privacy.when.ign' },
  { service: 'EOX (Sentinel-2 cloudless)', domain: 'tiles.maps.eox.at', when: 'privacy.when.eox' },
  { service: 'NASA GIBS', domain: 'gibs.earthdata.nasa.gov', when: 'privacy.when.gibs' },
  { service: 'Nominatim (OpenStreetMap)', domain: 'nominatim.openstreetmap.org', when: 'privacy.when.nominatim' },
  { service: 'Wikimedia Commons', domain: 'commons.wikimedia.org, thumb.wikimedia.org, upload.wikimedia.org', when: 'privacy.when.commons' },
];

export function PrivacyPage() {
  const { t } = useT();
  return (
    <Page title={t('privacy.title')}>
      <p className="text-lg">{t('privacy.intro')}</p>
      <h2>{t('privacy.where.title')}</h2>
      <p>{t('privacy.where.text')}</p>
      <h2>{t('privacy.requests.title')}</h2>
      <p>{t('privacy.requests.text')}</p>
      {THIRD_PARTY_REQUESTS.length === 0 ? (
        <p className="muted">{t('privacy.requests.none-yet')}</p>
      ) : (
        <ul className="list-disc ps-6">
          {THIRD_PARTY_REQUESTS.map((r) => (
            <li key={r.domain}>
              <strong>{r.service}</strong> ({r.domain}) : {t(r.when)}
            </li>
          ))}
        </ul>
      )}
      <h2>{t('privacy.share.title')}</h2>
      <p>{t('privacy.share.text')}</p>
      <h2>{t('privacy.prefs.title')}</h2>
      <p>{t('privacy.prefs.text')}</p>
      <h2>{t('privacy.server.title')}</h2>
      <p>{t('privacy.server.text', { host: HOST.name || t('privacy.server.host') })}</p>
    </Page>
  );
}

export function AboutPage() {
  const { t } = useT();
  return (
    <Page title={t('about.title')}>
      <p>{t('about.text')}</p>
      <h2>{t('about.principles.title')}</h2>
      <ul className="list-disc space-y-1 ps-6">
        <li>{t('about.principle.no-account')}</li>
        <li>{t('about.principle.no-tracking')}</li>
        <li>{t('about.principle.open-formats')}</li>
        <li>{t('about.principle.your-storage')}</li>
      </ul>
      <h2>{t('about.license.title')}</h2>
      <p>
        {t('about.license.text')}{' '}
        <a href={SOURCE_URL} className="underline">
          {t('about.license.source')}
        </a>
      </p>
      <h2>{t('about.data.title')}</h2>
      <p>{t('about.data.text')}</p>
      <h2>{t('about.media.title')}</h2>
      <p>{t('about.media.text')}</p>
      <h2>{t('about.legal.title')}</h2>
      <p>{t('about.legal.publisher', { email: 'support@eogis.com' })}</p>
      {HOST.name && <p>{t('about.legal.host', { host: [HOST.name, HOST.details].filter(Boolean).join(', ') })}</p>}
    </Page>
  );
}

export function NotFoundPage() {
  const { t } = useT();
  return (
    <Page title={t('notfound.title')}>
      <p className="mb-6">{t('notfound.text')}</p>
      <Link to="/" className="btn-primary">
        {t('editor.back-home')}
      </Link>
    </Page>
  );
}
