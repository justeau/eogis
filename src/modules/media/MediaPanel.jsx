import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Search, Loader2 } from 'lucide-react';
import { useT } from '../../i18n/I18nProvider';
import { useMediaStore } from './mediaStore';
import './media.css';
import PhotosTab from './PhotosTab';
import { MEDIA_SETS, warmMedia, buildSvg, loadChunk, loadSet, rememberMedia, recentMedia, searchItems, svgDataUrl, thumbDataUrl } from './library';

const PAGE = 120;
const SIZES = [64, 128, 256];
const COLORS = ['#1f2937', '#ffffff', '#c00000', '#e36c09', '#f2b800', '#00a651', '#5a9a1f', '#0070c0', '#1f3864', '#7030a0'];
const PREFS_KEY = 'eogis.media-prefs';

/** Phone-sized screen: the panel covers the document, so it closes once an item is chosen. */
const covering = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 639px)').matches;
/** Touch screen without a mouse: no drag and drop from the panel. */
const touchOnly = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none)').matches;

function readPrefs() {
  try {
    return { set: 'icons', color: '#1f2937', size: 128, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    return { set: 'icons', color: '#1f2937', size: 128 };
  }
}

/**
 * Side panel to pick an icon, emoji, colour icon or shape. Not modal: the document stays
 * visible, and items can be dragged onto it. Click (or Enter) inserts the item.
 */
export default function MediaPanel() {
  const { t, language } = useT();
  const request = useMediaStore((s) => s.request);
  const close = useMediaStore((s) => s.close);
  const allowed = request.sets ? MEDIA_SETS.filter((s) => request.sets.includes(s.id)) : MEDIA_SETS;
  const [prefs, setPrefs] = useState(() => {
    const p = readPrefs();
    return allowed.some((s) => s.id === p.set) ? p : { ...p, set: allowed[0].id };
  });
  const [sets, setSets] = useState({});
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState(null);
  const [limit, setLimit] = useState(PAGE);
  const [bodies, setBodies] = useState({}); // `${set}/${chunk}` → { name: body }
  const searchRef = useRef(null);
  const set = sets[prefs.set];
  const fr = language === 'fr';
  const remote = MEDIA_SETS.find((s) => s.id === prefs.set)?.remote;

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  // Index of the current tab (and of the recent items' sets).
  useEffect(() => {
    let off = false;
    setError(false);
    const local = (id) => !MEDIA_SETS.find((s) => s.id === id)?.remote;
    const ids = new Set([prefs.set, ...recentMedia().map((r) => r.split('/')[0]).filter((id) => allowed.some((s) => s.id === id))].filter(local));
    Promise.all([...ids].map((id) => loadSet(id).then((s) => [id, s])))
      .then((list) => !off && setSets((old) => ({ ...old, ...Object.fromEntries(list) })))
      .catch((e) => {
        console.error(e);
        if (!off) setError(true);
      });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.set]);

  useEffect(() => {
    searchRef.current?.focus();
  }, [prefs.set]);

  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [close]);

  useEffect(() => {
    setLimit(PAGE);
  }, [query, cat, prefs.set]);

  const results = useMemo(() => (set ? searchItems(set.items, query, cat) : []), [set, query, cat]);
  const recent = useMemo(() => {
    if (query || cat != null) return [];
    return recentMedia()
      .map((r) => {
        const [sid, name] = r.split('/');
        return sets[sid]?.items.find((i) => i.name === name);
      })
      .filter((i) => i && i.set === prefs.set);
  }, [sets, query, cat, prefs.set]);
  const shown = useMemo(() => results.slice(0, limit), [results, limit]);

  // Download the chunks of the items on screen.
  useEffect(() => {
    const need = new Set([...shown, ...recent].map((i) => `${i.set}/${i.chunk}`).filter((k) => !bodies[k]));
    need.forEach((k) => {
      const [sid, n] = k.split('/');
      // Cached promise: asking twice downloads once.
      loadChunk(sid, Number(n))
        .then((b) => setBodies((old) => (old[k] ? old : { ...old, [k]: b })))
        .catch((e) => console.error(e));
    });
  }, [shown, recent, bodies]);

  const bodyOf = (i) => bodies[`${i.set}/${i.chunk}`]?.[i.name];
  const label = (i) => (fr ? i.fr : i.en);

  const media = (i) => {
    const s = sets[i.set];
    const body = bodyOf(i);
    if (!s || !body) return null;
    const svg = buildSvg(s, i, body, { color: prefs.color, size: prefs.size });
    const k = prefs.size / Math.max(s.w, s.h);
    // template: same SVG with currentColor kept (the Map colours it with the marker colour).
    const template = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.w} ${s.h}">${body}</svg>`;
    return { item: i, svg, template, src: svgDataUrl(svg), width: Math.round(s.w * k), height: Math.round(s.h * k), label: label(i), color: s.mono ? prefs.color : null };
  };

  const pick = (i) => {
    const m = media(i);
    if (!m) return;
    rememberMedia(i);
    warmMedia(m.src);
    request.onPick(m);
    if (covering()) close();
  };

  const onDragStart = (e, i) => {
    const m = media(i);
    if (!m) return e.preventDefault();
    rememberMedia(i);
    warmMedia(m.src);
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('application/x-eogis-media', JSON.stringify({ src: m.src, template: m.template, width: m.width, height: m.height, label: m.label, color: m.color, id: `${i.set}/${i.name}` }));
    e.dataTransfer.setData('text/html', `<img src="${m.src}" alt="${m.label.replace(/"/g, '&quot;')}" width="${m.width}">`);
  };

  const thumbColor = set?.mono ? prefs.color : null;
  const tile = (i) => {
    const body = bodyOf(i);
    const s = sets[i.set];
    return (
      <button
        key={`${i.set}/${i.name}`}
        type="button"
        className="media-tile"
        title={label(i)}
        aria-label={label(i)}
        draggable={!!body}
        onDragStart={(e) => onDragStart(e, i)}
        onClick={() => pick(i)}
      >
        {body ? <img src={thumbDataUrl(s, body, s.mono ? thumbColor : null)} alt="" draggable={false} /> : <span className="media-tile-wait" />}
      </button>
    );
  };

  return (
    <aside className="media-panel surface" role="dialog" aria-modal="false" aria-label={t('media.title')}>
      <header className="flex items-center gap-2 border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
        <h2 className="flex-1 text-sm font-semibold">{request.title || t('media.title')}</h2>
        <button type="button" className="icon-btn h-8 w-8" aria-label={t('media.close')} title={t('media.close')} onClick={close}>
          <X size={16} />
        </button>
      </header>

      {allowed.length > 1 && (
        <div className="flex gap-1 px-3 pt-2" role="tablist" aria-label={t('media.title')}>
          {allowed.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={prefs.set === s.id}
              className={`media-tab ${prefs.set === s.id ? 'is-active' : ''}`}
              onClick={() => {
                setCat(null);
                setPrefs((p) => ({ ...p, set: s.id }));
              }}
            >
              {t(`media.set.${s.id}`)}
            </button>
          ))}
        </div>
      )}

      {remote ? (
        <PhotosTab
          onPick={(m) => {
            request.onPick(m);
            if (covering()) close();
          }}
          canCaption={request.caption}
        />
      ) : (
          <>
          <div className="space-y-2 px-3 py-2">
            <label className="relative block">
              <span className="sr-only">{t('media.search')}</span>
              <Search size={14} className="muted pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('media.search-placeholder')}
                className="w-full rounded-lg border border-neutral-300 bg-transparent py-1.5 ps-8 pe-2 text-sm dark:border-neutral-700"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {set && set.cats.length > 1 && (
                <select
                  aria-label={t('media.category')}
                  value={cat ?? ''}
                  onChange={(e) => setCat(e.target.value === '' ? null : Number(e.target.value))}
                  className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-700"
                >
                  <option value="">{t('media.all-categories')}</option>
                  {set.cats.map((c, n) => (
                    <option key={c.id} value={n}>
                      {fr ? c.fr : c.en}
                    </option>
                  ))}
                </select>
              )}
              {request.sizes && (
                <div className="flex gap-0.5" role="radiogroup" aria-label={t('media.size')}>
                  {SIZES.map((s, n) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={prefs.size === s}
                      className={`media-chip ${prefs.size === s ? 'is-active' : ''}`}
                      title={t('media.size-px', { size: s })}
                      onClick={() => setPrefs((p) => ({ ...p, size: s }))}
                    >
                      {['S', 'M', 'L'][n]}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {set?.mono && (
              <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label={t('media.color')}>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={prefs.color === c}
                    aria-label={c}
                    title={c}
                    className={`media-swatch ${prefs.color === c ? 'is-active' : ''}`}
                    style={{ background: c }}
                    onClick={() => setPrefs((p) => ({ ...p, color: c }))}
                  />
                ))}
                <label className="media-swatch media-swatch-custom" title={t('media.custom-color')}>
                  <span className="sr-only">{t('media.custom-color')}</span>
                  <input type="color" value={prefs.color} onChange={(e) => setPrefs((p) => ({ ...p, color: e.target.value }))} />
                </label>
              </div>
            )}
          </div>

          <div className="media-results flex-1 overflow-y-auto px-3 pb-3">
            {error && <p className="muted py-6 text-center text-sm">{t('media.load-error')}</p>}
            {!error && !set && (
              <p className="muted flex items-center justify-center gap-2 py-6 text-sm">
                <Loader2 size={16} className="animate-spin" /> {t('media.loading')}
              </p>
            )}
            {set && recent.length > 0 && (
              <>
                <h3 className="muted mb-1 mt-1 text-xs font-medium">{t('media.recent')}</h3>
                <div className="media-grid mb-3">{recent.map(tile)}</div>
              </>
        )}
        {set && (
          <>
            <h3 className="muted mb-1 mt-1 text-xs font-medium" aria-live="polite">
              {t('media.count', { count: results.length })}
            </h3>
            <div className="media-grid">{shown.map(tile)}</div>
            {results.length > shown.length && (
              <button type="button" className="btn-ghost mt-2 w-full text-sm" onClick={() => setLimit((l) => l + PAGE)}>
                {t('media.more')}
              </button>
            )}
            {results.length === 0 && <p className="muted py-6 text-center text-sm">{t('media.none')}</p>}
          </>
        )}
      </div>
      <p className="muted border-t border-neutral-200 px-3 py-1.5 text-[11px] dark:border-neutral-800">{t(touchOnly() ? 'media.hint-touch' : request.target === 'map' ? 'media.hint-map' : 'media.hint')}</p>
      </>
      )}
    </aside>
  );
}
