import { useMemo } from 'react';
import { Info } from 'lucide-react';
import { useT } from '../../i18n/I18nProvider';
import { useDocumentStore } from '../../core/documentStore';
import { MODULES } from '../../core/modules';

/**
 * Plain-text editor. Used for .txt files, and by modules whose real editor has not
 * landed yet (Spreadsheet → M2, Map → M3, Presentation → M4), with a banner saying so.
 */
export default function PlainTextEditor({ provisional = false }) {
  const { t } = useT();
  const doc = useDocumentStore((s) => s.doc);
  const setContent = useDocumentStore((s) => s.setContent);
  const mod = MODULES[doc.module];
  const mono = doc.module !== 'doc';

  const stats = useMemo(() => {
    const text = doc.content || '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return { words, chars: text.length };
  }, [doc.content]);

  return (
    <div className="flex h-full flex-col">
      {provisional && (
        <div className="no-print flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          <Info size={16} aria-hidden className="shrink-0" />
          {t('editor.provisional', { module: t(`module.${doc.module}`), milestone: mod.milestone })}
        </div>
      )}
      <textarea
        autoFocus
        spellCheck={!mono}
        value={doc.content}
        placeholder={t('editor.placeholder')}
        onChange={(e) => setContent(e.target.value)}
        aria-label={doc.name}
        className={`min-h-0 w-full flex-1 resize-none bg-transparent p-6 outline-hidden focus-visible:ring-0 ${
          mono ? 'font-mono text-sm' : 'mx-auto max-w-3xl text-base leading-relaxed'
        }`}
      />
      <div className="no-print flex h-7 shrink-0 items-center justify-end gap-4 border-t border-neutral-200 px-4 text-xs muted dark:border-neutral-800">
        <span>{t('editor.words', { count: stats.words })}</span>
        <span>{t('editor.chars', { count: stats.chars })}</span>
      </div>
    </div>
  );
}
