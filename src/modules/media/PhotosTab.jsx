import { useEffect, useRef, useState } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { useT } from '../../i18n/I18nProvider';
import { allowPhotos, photoCredit, photoMedia, photosAllowed, searchPhotos } from './photos';

const CAPTION_KEY = 'eogis.photos-caption';
const readCaption = () => {
  try {
    return localStorage.getItem(CAPTION_KEY) !== '0';
  } catch {
    return true;
  }
};

/**
 * "Photos" tab of the media panel: Wikimedia Commons, searched on Enter only, once the user
 * has allowed it. Click downloads a copy and inserts it with its credit.
 */
export default function PhotosTab({ onPick, canCaption = true }) {
  const { t, language } = useT();
  const [allowed, setAllowed] = useState(photosAllowed);
  const [query, setQuery] = useState('');
  const [res, setRes] = useState({ q: '', photos: [], next: null, busy: false, error: false });
  const [inserting, setInserting] = useState(null);
  const [failed, setFailed] = useState(null);
  const [caption, setCaption] = useState(readCaption);
  const abort = useRef(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    try {
      localStorage.setItem(CAPTION_KEY, caption ? '1' : '0');
    } catch {
      // ignore
    }
  }, [caption]);

  const run = async (q, more = false) => {
    if (!q.trim()) return;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setRes((r) => ({ ...(more ? r : { photos: [], next: null }), q, busy: true, error: false }));
    try {
      const { photos, next } = await searchPhotos(q, { offset: more ? res.next : 0, signal: ctrl.signal, lang: language });
      setRes((r) => ({ q, photos: more ? [...r.photos, ...photos.filter((p) => !r.photos.some((o) => o.id === p.id))] : photos, next, busy: false, error: false }));
    } catch (e) {
      if (e.name === 'AbortError') return;
      console.error(e);
      setRes((r) => ({ ...r, busy: false, error: true }));
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (allowed) run(query);
  };

  const allow = () => {
    allowPhotos();
    setAllowed(true);
    run(query);
  };

  const pick = async (p) => {
    if (inserting) return;
    setInserting(p.id);
    setFailed(null);
    try {
      const m = await photoMedia(p);
      onPick({ ...m, caption: canCaption && caption });
    } catch (e) {
      console.error(e);
      setFailed(p.id);
    } finally {
      setInserting(null);
    }
  };

  return (
    <>
      <div className="space-y-2 px-3 py-2">
        <form role="search" className="flex gap-1" onSubmit={submit}>
          <label className="relative block min-w-0 flex-1">
            <span className="sr-only">{t('media.photos.search')}</span>
            <Search size={14} className="muted pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('media.photos.placeholder')}
              className="w-full rounded-lg border border-neutral-300 bg-transparent py-1.5 ps-8 pe-2 text-sm dark:border-neutral-700"
            />
          </label>
          <button type="submit" className="btn-ghost px-2 text-sm" disabled={!allowed || !query.trim()}>
            {t('media.photos.go')}
          </button>
        </form>
        {canCaption && (
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={caption} onChange={(e) => setCaption(e.target.checked)} />
            {t('media.photos.caption')}
          </label>
        )}
      </div>

      <div className="media-results flex-1 overflow-y-auto px-3 pb-3">
        {!allowed && (
          <div className="media-consent rounded-lg border border-neutral-300 p-3 text-sm dark:border-neutral-700">
            <p className="mb-2">{t('media.photos.consent')}</p>
            <button type="button" className="btn-primary text-sm" onClick={allow}>
              {t('media.photos.allow')}
            </button>
          </div>
        )}
        {allowed && !res.q && <p className="muted py-4 text-sm">{t('media.photos.intro')}</p>}
        {res.error && <p className="muted py-4 text-center text-sm">{t('media.photos.error')}</p>}
        {res.q && !res.error && (
          <h3 className="muted mb-1 mt-1 text-xs font-medium" aria-live="polite">
            {res.busy && !res.photos.length ? t('media.photos.searching') : t('media.photos.count', { count: res.photos.length })}
          </h3>
        )}
        {res.photos.length > 0 && (
          <div className="media-photos">
            {res.photos.map((p) => {
              const credit = photoCredit(p);
              return (
                <button key={p.id} type="button" className="media-photo" title={credit} aria-label={credit} aria-busy={inserting === p.id} disabled={!!inserting} onClick={() => pick(p)}>
                  <img src={p.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} />
                  {inserting === p.id && (
                    <span className="media-photo-busy">
                      <Loader2 size={18} className="animate-spin" />
                      <span className="sr-only">{t('media.photos.inserting')}</span>
                    </span>
                  )}
                  {failed === p.id && <span className="media-photo-error">{t('media.photos.insert-error')}</span>}
                </button>
              );
            })}
          </div>
        )}
        {res.busy && (
          <p className="muted flex items-center justify-center gap-2 py-4 text-sm">
            <Loader2 size={16} className="animate-spin" /> {t('media.photos.searching')}
          </p>
        )}
        {!res.busy && res.next != null && res.photos.length > 0 && (
          <button type="button" className="btn-ghost mt-2 w-full text-sm" onClick={() => run(res.q, true)}>
            {t('media.more')}
          </button>
        )}
        {!res.busy && !res.error && res.q && res.photos.length === 0 && <p className="muted py-6 text-center text-sm">{t('media.photos.none')}</p>}
      </div>
      <p className="muted border-t border-neutral-200 px-3 py-1.5 text-[11px] dark:border-neutral-800">{t('media.photos.hint')}</p>
    </>
  );
}
