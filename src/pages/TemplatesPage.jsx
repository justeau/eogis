import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Loader2, Search, Share2, X } from 'lucide-react';
import { useT } from '../i18n/I18nProvider';
import { MODULES, MODULE_ORDER } from '../core/modules';
import { newId } from '../core/id';
import { Header } from '../shell/Header';
import { Footer } from '../shell/Footer';
import { useFileActions } from '../shell/useFileActions';
import { useShare } from '../shell/useShare';
import { CATEGORIES, TEMPLATE_LANGS, buildFile, fileName, loadCatalog, templateLang } from '../templates/index';
import { PREVIEW_RATIO, TemplatePreview } from '../templates/Preview';
import { isLocal } from '../templates/build/map';

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** “New from template”: every template by module and category, with search and preview. */
export default function TemplatesPage() {
  const { t, language } = useT();
  const [params, setParams] = useSearchParams();
  const [all, setAll] = useState(null);
  const [query, setQuery] = useState('');
  const [lang, setLang] = useState(() => (TEMPLATE_LANGS.includes(params.get('lang')) ? params.get('lang') : templateLang(language)));
  const [selected, setSelected] = useState(null);
  const module = MODULES[params.get('module')] ? params.get('module') : 'all';
  const cat = params.get('cat') || 'all';

  useEffect(() => {
    document.title = `${t('tpl.title')} · EoGIS`;
  }, [t]);
  useEffect(() => {
    loadCatalog().then((list) => {
      setAll(list);
      // A shared link (/templates?t=slides/pitch-deck) opens that template's preview.
      const shared = list.find((x) => x.id === params.get('t'));
      if (shared) setSelected(shared);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setFilter = (m, c = 'all') => {
    const next = new URLSearchParams();
    if (m !== 'all') next.set('module', m);
    if (c !== 'all') next.set('cat', c);
    setParams(next, { replace: true });
  };

  const searched = useMemo(() => {
    if (!all) return [];
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (!words.length) return all;
    return all.filter((x) => {
      const hay = fold([x.title.fr, x.title.en, x.desc.fr, x.desc.en, t(`tpl.cat.${x.cat}`)].join(' '));
      return words.every((w) => hay.includes(w));
    });
  }, [all, query, t]);
  const inModule = module === 'all' ? searched : searched.filter((x) => x.module === module);
  const shown = cat === 'all' ? inModule : inModule.filter((x) => x.cat === cat);
  const count = (m) => (m === 'all' ? searched.length : searched.filter((x) => x.module === m).length);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="content" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8">
        <h1 className="mb-1 text-2xl font-semibold">{t('tpl.title')}</h1>
        <p className="mb-6 muted">{t('tpl.intro', { count: all?.length ?? 300 })}</p>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label className="relative min-w-60 flex-1">
            <span className="sr-only">{t('tpl.search')}</span>
            <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 muted" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('tpl.search-placeholder')} className="input w-full ps-9" />
          </label>
          <label className="flex items-center gap-2 text-sm">
            {t('tpl.language')}
            <select value={lang} onChange={(e) => setLang(e.target.value)} className="input py-1.5">
              {TEMPLATE_LANGS.map((l) => (
                <option key={l} value={l}>
                  {t(`tpl.lang.${l}`)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div role="tablist" aria-label={t('tpl.modules')} className="mb-3 flex flex-wrap gap-1 border-b border-neutral-200 dark:border-neutral-800">
          {['all', ...MODULE_ORDER].map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={module === m}
              onClick={() => setFilter(m)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm ${module === m ? 'border-brand font-semibold' : 'border-transparent muted hover:text-inherit'}`}
            >
              {m === 'all' ? t('tpl.all') : t(`module.${m}`)} <span className="text-xs muted">{count(m)}</span>
            </button>
          ))}
        </div>

        {module !== 'all' && (
          <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label={t('tpl.categories')}>
            {['all', ...CATEGORIES[module]].map((c) => {
              const n = c === 'all' ? inModule.length : inModule.filter((x) => x.cat === c).length;
              return (
                <button key={c} type="button" aria-pressed={cat === c} onClick={() => setFilter(module, c)} className={`rounded-full border px-3 py-1 text-sm ${cat === c ? 'border-brand bg-brand-soft text-brand-dark dark:bg-brand/20 dark:text-brand' : 'border-neutral-300 dark:border-neutral-700'}`}>
                  {c === 'all' ? t('tpl.all-categories') : t(`tpl.cat.${c}`)} <span className="text-xs opacity-70">{n}</span>
                </button>
              );
            })}
          </div>
        )}

        {!all ? (
          // Keep the footer below the fold while the catalog loads: no layout shift when the grid arrives.
          <p className="flex min-h-dvh items-start gap-2 muted">
            <Loader2 size={16} className="mt-1 animate-spin" aria-hidden /> {t('tpl.loading')}
          </p>
        ) : shown.length === 0 ? (
          <p className="surface p-6 text-sm muted">{t('tpl.none')}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 pb-10 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((x) => (
              <li key={x.id}>
                <Card tpl={x} lang={lang} onOpen={() => setSelected(x)} />
              </li>
            ))}
          </ul>
        )}
      </main>
      <Footer />
      <PreviewDialog tpl={selected} lang={lang} setLang={setLang} onClose={() => setSelected(null)} />
    </div>
  );
}

/** A template card; the preview is drawn once the card scrolls into view. */
function Card({ tpl, lang, onOpen }) {
  const { t } = useT();
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const m = MODULES[tpl.module];
  const Icon = m.icon;
  return (
    <button ref={ref} type="button" onClick={onOpen} className="surface group flex w-full flex-col overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-md" data-template={tpl.id}>
      <div className={`flex aspect-[4/3] w-full justify-center overflow-hidden bg-neutral-100 px-3 dark:bg-neutral-800 ${tpl.module === 'doc' ? 'items-start pt-3' : 'items-center'}`}>
        <div className={`w-full shrink-0 shadow-sm ${tpl.module === 'doc' ? 'max-w-[72%]' : ''}`}>
          {visible ? <TemplatePreview tpl={tpl} lang={lang} /> : <div className="w-full bg-white dark:bg-neutral-700" style={{ aspectRatio: `1 / ${PREVIEW_RATIO[tpl.module]}` }} />}
        </div>
      </div>
      <span className="flex items-start gap-2 p-3">
        <Icon size={16} className={`mt-0.5 shrink-0 ${m.color}`} aria-label={t(`module.${tpl.module}`)} />
        <span className="min-w-0">
          <span className="block text-sm font-medium leading-snug">{tpl.title[lang]}</span>
          <span className="block text-xs muted">{t(`tpl.cat.${tpl.cat}`)}</span>
        </span>
      </span>
    </button>
  );
}

function PreviewDialog({ tpl, lang, setLang, onClose }) {
  const { t } = useT();
  const { show, reportError } = useFileActions();
  const { shareTemplate } = useShare();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [place, setPlace] = useState(null);
  useEffect(() => {
    const dlg = ref.current;
    if (tpl && !dlg.open) dlg.showModal();
    else if (!tpl && dlg.open) dlg.close();
    setPlace(null);
  }, [tpl]);

  const use = async () => {
    setBusy(true);
    try {
      const content = await buildFile(tpl, lang, place ? { center: [place.lon, place.lat] } : {});
      const now = Date.now();
      onClose();
      await show({ id: newId(), module: tpl.module, name: fileName(tpl.title[lang], tpl.module), content, ref: null, dirty: true, createdAt: now, updatedAt: now, savedAt: null, autoName: false });
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="tpl-preview-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="surface m-auto w-[min(64rem,94vw)] max-w-none p-0 text-inherit shadow-xl backdrop:bg-black/50"
    >
      {tpl && (
        <div className="flex max-h-[90vh] flex-col md:flex-row">
          <div className="flex flex-1 items-start justify-center overflow-auto bg-neutral-100 p-4 dark:bg-neutral-800">
            <div className={`w-full shadow ${tpl.module === 'doc' ? 'max-w-md' : ''}`}>
              <TemplatePreview tpl={tpl} lang={lang} />
            </div>
          </div>
          <div className="flex w-full flex-col gap-3 p-5 md:w-80">
            <div className="flex items-start justify-between gap-2">
              <h2 id="tpl-preview-title" className="text-lg font-semibold leading-snug">
                {tpl.title[lang]}
              </h2>
              <button type="button" className="icon-btn h-8 w-8 shrink-0" onClick={onClose} aria-label={t('tpl.close')} title={t('tpl.close')}>
                <X size={16} />
              </button>
            </div>
            <p className="text-sm muted">
              {t(`module.${tpl.module}`)} · {t(`tpl.cat.${tpl.cat}`)}
            </p>
            <p className="text-sm">{tpl.desc[lang]}</p>
            <label className="flex items-center gap-2 text-sm">
              {t('tpl.language')}
              <select value={lang} onChange={(e) => setLang(e.target.value)} className="input py-1.5">
                {TEMPLATE_LANGS.map((l) => (
                  <option key={l} value={l}>
                    {t(`tpl.lang.${l}`)}
                  </option>
                ))}
              </select>
            </label>
            {tpl.module === 'map' ? (
              <>
                <p className="text-xs muted">{t(tpl.map.data ? 'tpl.map-areas-hint' : 'tpl.map-hint')}</p>
                {isLocal(tpl.map) && <PlacePicker place={place} setPlace={setPlace} />}
              </>
            ) : (
              <p className="text-xs muted">{t('tpl.placeholders')}</p>
            )}
            <div className="mt-auto flex gap-2 pt-2">
              <button type="button" className="btn-primary flex-1 justify-center" onClick={use} disabled={busy} autoFocus>
                {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
                {t('tpl.use')}
              </button>
              <button type="button" className="btn-outline px-2.5" onClick={() => shareTemplate(tpl, lang)} aria-label={t('share.template-title')} title={t('share.template-title')}>
                <Share2 size={16} aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

/**
 * "Where?" for local-scale map templates: a place search (Nominatim, only when the user
 * presses Search), the chosen result centres the new map. Without a choice, the template's
 * example place is used.
 */
function PlacePicker({ place, setPlace }) {
  const { t, language } = useT();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [state, setState] = useState('idle');
  const search = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setState('busy');
    try {
      const { geocode } = await import('../modules/map/model/geocoder');
      const found = await geocode(query, { lang: language, limit: 5 });
      setResults(found);
      setPlace(found[0] || null);
      setState(found.length ? 'idle' : 'none');
    } catch {
      setResults(null);
      setState('error');
    }
  };
  return (
    <form onSubmit={search} className="flex flex-col gap-2 rounded-md border border-neutral-200 p-3 dark:border-neutral-700">
      <label htmlFor="tpl-place" className="text-sm font-medium">
        {t('tpl.place')}
      </label>
      <div className="flex gap-2">
        <input id="tpl-place" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('tpl.place-placeholder')} className="input min-w-0 flex-1 py-1.5" />
        <button type="submit" className="btn-outline px-2.5 py-1.5" disabled={state === 'busy'} aria-label={t('tpl.place-search')} title={t('tpl.place-search')}>
          {state === 'busy' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Search size={16} aria-hidden />}
        </button>
      </div>
      {results?.length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">{t('tpl.place-results')}</legend>
          {results.map((r, i) => (
            <label key={i} className="flex items-start gap-2 text-xs">
              <input type="radio" name="tpl-place-result" className="mt-0.5" checked={place === r} onChange={() => setPlace(r)} />
              <span className="line-clamp-2">{r.name}</span>
            </label>
          ))}
        </fieldset>
      )}
      <p className="text-xs muted" role="status">
        {state === 'none' ? t('tpl.place-none') : state === 'error' ? t('tpl.place-error') : place ? '' : t('tpl.place-default')}
      </p>
      <p className="text-[11px] muted">{t('map.search.credit')}</p>
    </form>
  );
}
