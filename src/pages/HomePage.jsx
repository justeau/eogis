import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, LayoutTemplate, Trash2 } from 'lucide-react';
import { useT } from '../i18n/I18nProvider';
import { MODULES, MODULE_ORDER } from '../core/modules';
import { clearLibrary, deleteRecord, listRecords } from '../storage/library';
import { Header } from '../shell/Header';
import { Footer } from '../shell/Footer';
import { useFileActions } from '../shell/useFileActions';
import { relativeTime } from '../ui/relativeTime';

export function HomePage() {
  const { t } = useT();
  const { openFile, newDocument, newFromTemplate, openRecent } = useFileActions();
  const [recents, setRecents] = useState([]);

  const refresh = useCallback(() => listRecords().then(setRecents), []);

  useEffect(() => {
    document.title = 'EoGIS';
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);

  // Ctrl+O on the home page too.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        openFile();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openFile]);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="content" className="mx-auto w-full max-w-5xl flex-1 px-4 pt-10">
        <p className="mb-10 text-lg muted">{t('app.tagline')}</p>

        <section aria-labelledby="new-title">
          <h2 id="new-title" className="mb-3 text-sm font-semibold uppercase tracking-wide muted">
            {t('home.new')}
          </h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {MODULE_ORDER.map((id) => {
              const m = MODULES[id];
              const Icon = m.icon;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => newDocument(id)}
                  className="surface group flex flex-col items-start gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <span className={`flex h-10 w-10 items-center justify-center rounded-lg text-white ${m.bg}`}>
                    <Icon size={22} aria-hidden />
                  </span>
                  <span>
                    <span className="block font-medium">{t(`module.${id}`)}</span>
                    <span className="block text-sm muted">{t(`module.${id}.hint`)}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-outline" onClick={openFile}>
              <FolderOpen size={16} aria-hidden />
              {t('home.open')}
            </button>
            <button type="button" className="btn-outline" onClick={() => newFromTemplate()}>
              <LayoutTemplate size={16} aria-hidden />
              {t('home.templates')}
            </button>
            <span className="ms-2 hidden text-sm muted sm:inline">{t('home.drop-hint')}</span>
          </div>
        </section>

        <section aria-labelledby="recent-title" className="mt-12">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="recent-title" className="text-sm font-semibold uppercase tracking-wide muted">
              {t('home.recent')}
            </h2>
            {recents.length > 0 && (
              <button
                type="button"
                className="text-sm muted hover:text-red-600"
                onClick={async () => {
                  if (window.confirm(t('home.recent-clear-confirm'))) {
                    await clearLibrary();
                    refresh();
                  }
                }}
              >
                {t('home.recent-clear')}
              </button>
            )}
          </div>
          {recents.length === 0 ? (
            <p className="surface p-6 text-sm muted">{t('home.recent-empty')}</p>
          ) : (
            <ul className="surface divide-y divide-neutral-200 dark:divide-neutral-800">
              {recents.map((r) => (
                <RecentItem
                  key={r.id}
                  record={r}
                  onOpen={() => openRecent(r)}
                  onRemove={async () => {
                    await deleteRecord(r.id);
                    refresh();
                  }}
                />
              ))}
            </ul>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}

function RecentItem({ record, onOpen, onRemove }) {
  const { t, language } = useT();
  const m = MODULES[record.module];
  const Icon = m.icon;
  const badge = record.dirty
    ? { label: t('home.recent-unsaved'), cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' }
    : record.ref?.provider === 'localFs'
      ? { label: t('home.recent-on-disk'), cls: 'bg-brand-soft text-brand-dark dark:bg-brand/20 dark:text-brand' }
      : { label: t('home.recent-copy'), cls: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300' };

  return (
    <li className="group flex items-center gap-3 px-4 py-2.5">
      <Icon size={18} className={`shrink-0 ${m.color}`} aria-label={t(`module.${record.module}`)} />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline">
        {record.name}
      </button>
      <span className={`hidden rounded-sm px-1.5 py-0.5 text-xs sm:inline ${badge.cls}`}>{badge.label}</span>
      <span className="w-28 shrink-0 text-right text-xs muted">
        {relativeTime(record.updatedAt, language) ?? t('time.just-now')}
      </span>
      <button
        type="button"
        onClick={onRemove}
        className="icon-btn h-8 w-8 opacity-0 focus:opacity-100 group-hover:opacity-100"
        aria-label={t('home.recent-remove')}
        title={t('home.recent-remove')}
      >
        <Trash2 size={15} />
      </button>
    </li>
  );
}
