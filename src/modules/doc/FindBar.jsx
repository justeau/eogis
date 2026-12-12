import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useEditorState } from '@tiptap/react';
import { useT } from '../../i18n/I18nProvider';

/** Find (Ctrl+F) and replace (Ctrl+H) bar shown above the page. */
export function FindBar({ editor, withReplace, onClose }) {
  const { t } = useT();
  const [term, setTerm] = useState(() => {
    const { from, to } = editor.state.selection;
    const sel = editor.state.doc.textBetween(from, to, ' ');
    return sel.length < 80 ? sel : '';
  });
  const [replacement, setReplacement] = useState('');
  const [showReplace, setShowReplace] = useState(withReplace);
  const input = useRef(null);
  // First Enter shows the first match, the following ones move to the next.
  const started = useRef(false);

  const { count, index } = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      count: e.storage.searchReplace.results.length,
      index: e.storage.searchReplace.index,
    }),
  });

  useEffect(() => setShowReplace((v) => v || withReplace), [withReplace]);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [withReplace]);
  useEffect(() => {
    started.current = false;
    editor.commands.setSearchTerm(term);
  }, [term, editor]);
  // Clear highlights when the bar closes.
  useEffect(() => () => editor.commands.setSearchTerm(''), [editor]);

  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.target.name === 'replace') editor.commands.replaceCurrent(replacement);
      else if (e.shiftKey) editor.commands.findPrevious();
      else if (count && !started.current) {
        started.current = true;
        editor.commands.revealCurrentMatch();
      } else editor.commands.findNext();
    }
  };

  const field =
    'h-8 w-48 rounded-md border border-neutral-300 bg-transparent px-2 text-sm dark:border-neutral-700 sm:w-56';

  return (
    <div className="no-print flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-sm dark:border-neutral-800 dark:bg-neutral-900" onKeyDown={onKey}>
      <input
        ref={input}
        name="find"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        placeholder={t('doc.find.placeholder')}
        aria-label={t('doc.find.placeholder')}
        className={field}
      />
      <span className="w-20 text-xs muted" aria-live="polite">
        {term ? (count ? t('doc.find.count', { current: index + 1, total: count }) : t('doc.find.none')) : ''}
      </span>
      <button type="button" className="icon-btn h-8 w-8" onClick={() => editor.commands.findPrevious()} disabled={!count} aria-label={t('doc.find.previous')} title={t('doc.find.previous')}>
        <ChevronUp size={16} />
      </button>
      <button type="button" className="icon-btn h-8 w-8" onClick={() => editor.commands.findNext()} disabled={!count} aria-label={t('doc.find.next')} title={t('doc.find.next')}>
        <ChevronDown size={16} />
      </button>
      {showReplace ? (
        <>
          <input
            name="replace"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            placeholder={t('doc.find.replace-placeholder')}
            aria-label={t('doc.find.replace-placeholder')}
            className={field}
          />
          <button type="button" className="btn-ghost h-8 py-0" disabled={!count} onClick={() => editor.commands.replaceCurrent(replacement)}>
            {t('doc.find.replace')}
          </button>
          <button type="button" className="btn-ghost h-8 py-0" disabled={!count} onClick={() => editor.commands.replaceAll(replacement)}>
            {t('doc.find.replace-all')}
          </button>
        </>
      ) : (
        <button type="button" className="btn-ghost h-8 py-0" onClick={() => setShowReplace(true)}>
          {t('doc.find.replace')}…
        </button>
      )}
      <button type="button" className="icon-btn ms-auto h-8 w-8" onClick={onClose} aria-label={t('doc.find.close')} title={t('doc.find.close')}>
        <X size={16} />
      </button>
    </div>
  );
}
