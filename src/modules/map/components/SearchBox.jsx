import { useEffect, useRef, useState } from 'react';
import { Search, X, MapPin } from 'lucide-react';
import { fromLonLat, transformExtent } from 'ol/proj';
import { useT } from '../../../i18n/I18nProvider';
import { useAnchor } from '../../../ui/useAnchor';
import { geocode } from '../model/geocoder';
import { mapHandle } from '../mapHandle';
import { useMapStore } from '../mapStore';

/**
 * Address search: sent to Nominatim only when the user presses Enter (usage policy: no autocomplete).
 * phone: a full-width pill floating over the map.
 */
export function SearchBox({ phone = false }) {
  const { t, language } = useT();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const root = useRef(null);
  const abort = useRef(null);
  const formRef = useRef(null);
  const pos = useAnchor(formRef, !!(results || busy), { align: 'end', onClose: () => setResults(null) });

  useEffect(() => {
    if (!results) return undefined;
    const down = (e) => !root.current?.contains(e.target) && setResults(null);
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [results]);

  const run = async () => {
    if (!q.trim()) return;
    abort.current?.abort();
    abort.current = new AbortController();
    setBusy(true);
    setError(false);
    try {
      setResults(await geocode(q, { lang: language, limit: 6, signal: abort.current.signal }));
    } catch (e) {
      if (e.name !== 'AbortError') {
        setError(true);
        setResults([]);
      }
    } finally {
      setBusy(false);
    }
  };

  const go = (r) => {
    const view = mapHandle.map?.getView();
    if (!view) return;
    if (r.bbox) view.fit(transformExtent(r.bbox, 'EPSG:4326', 'EPSG:3857'), { maxZoom: 17, duration: 400, padding: [40, 40, 40, 40] });
    else view.animate({ center: fromLonLat([r.lon, r.lat]), zoom: 16, duration: 400 });
    setResults(null);
  };

  const addPoint = (r) => {
    const st = useMapStore.getState();
    st.add([{ type: 'Feature', properties: { title: r.name.split(',').slice(0, 2).join(',') }, geometry: { type: 'Point', coordinates: [Number(r.lon.toFixed(7)), Number(r.lat.toFixed(7))] } }]);
    go(r);
  };

  return (
    <div ref={root} className={phone ? 'relative' : 'relative me-1'}>
      <form
        ref={formRef}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
        className={phone ? 'flex h-12 items-center rounded-full bg-white pe-1 shadow-[0_2px_10px_rgb(0_0_0/0.25)] dark:bg-neutral-900' : 'flex h-8 items-center rounded-md border border-neutral-300 dark:border-neutral-700'}
      >
        <Search size={phone ? 19 : 15} className={phone ? 'ms-4 muted' : 'ms-2 muted'} aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setResults(null)}
          placeholder={t('map.search.placeholder')}
          aria-label={t('map.search.label')}
          title={t('map.search.hint')}
          enterKeyHint="search"
          className={phone ? 'h-full min-w-0 flex-1 bg-transparent px-3 text-base outline-hidden' : 'h-full w-44 bg-transparent px-2 text-sm outline-hidden lg:w-56'}
        />
        {q && (
          <button type="button" className={phone ? 'icon-btn h-10 w-10' : 'icon-btn me-0.5 h-6 w-6'} aria-label={t('map.search.clear')} onClick={() => (setQ(''), setResults(null))}>
            <X size={phone ? 18 : 13} />
          </button>
        )}
      </form>
      {(results || busy) && (
        <div className={phone ? 'surface z-50 w-[calc(100vw-1.5rem)] py-1 shadow-xl' : 'surface z-50 w-80 py-1 shadow-xl'} role="listbox" style={pos || { position: 'fixed', visibility: 'hidden' }}>
          {busy && <p className="px-3 py-2 text-sm muted">{t('map.search.searching')}</p>}
          {!busy && error && <p className="px-3 py-2 text-sm text-red-600">{t('map.search.error')}</p>}
          {!busy && !error && results?.length === 0 && <p className="px-3 py-2 text-sm muted">{t('map.search.none')}</p>}
          {!busy &&
            results?.map((r, i) => (
              <div key={i} className="group flex items-start gap-1 px-1">
                <button type="button" role="option" aria-selected="false" className="flex-1 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800" onClick={() => go(r)}>
                  {r.name}
                </button>
                <button type="button" className="icon-btn mt-1 h-7 w-7 shrink-0" title={t('map.search.add-point')} aria-label={t('map.search.add-point')} onClick={() => addPoint(r)}>
                  <MapPin size={14} />
                </button>
              </div>
            ))}
          {!busy && <p className="border-t border-neutral-200 px-3 pt-1.5 text-[11px] muted dark:border-neutral-800">{t('map.search.credit')}</p>}
        </div>
      )}
    </div>
  );
}
