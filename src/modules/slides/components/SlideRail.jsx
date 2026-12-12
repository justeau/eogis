import { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { toast } from '../../../ui/toastStore';
import { sizeOf } from '../model/deck';
import { useSlidesStore } from '../slidesStore';
import { SlideView } from './SlideView';

const THUMB_W = 180;

/** Slide list: click to edit, drag (or Alt+↑/↓) to reorder, Delete to remove. */
export function SlideRail({ onAdd }) {
  const { t } = useT();
  const deck = useSlidesStore((s) => s.deck);
  const current = useSlidesStore((s) => s.current);
  const { go, move, remove, duplicate, undo } = useSlidesStore.getState();
  const [drag, setDrag] = useState(null); // { from, over }
  const listRef = useRef(null);
  const scale = THUMB_W / sizeOf(deck).w;

  const focusItem = (i) => requestAnimationFrame(() => listRef.current?.querySelectorAll('[data-slide]')[i]?.focus());

  const onKeyDown = (e, i) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const to = i + (e.key === 'ArrowDown' ? 1 : -1);
      if (e.altKey) move(i, to);
      else go(to);
      focusItem(Math.max(0, Math.min(to, deck.slides.length - 1)));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (remove(i)) toast(t('slides.deleted'), { action: { label: t('slides.undo-delete'), onClick: () => undo() }, duration: 8000 });
      focusItem(Math.min(i, deck.slides.length - 2));
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      e.stopPropagation();
      duplicate(i);
    }
  };

  return (
    <nav className="no-print flex w-56 shrink-0 flex-col border-e border-neutral-200 dark:border-neutral-800" aria-label={t('slides.list')}>
      <ol ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {deck.slides.map((s, i) => (
          <li
            key={s.id}
            className={`flex gap-1.5 ${drag && drag.over === i && drag.from !== i ? (drag.from < i ? 'drop-after' : 'drop-before') : ''}`}
            onDragOver={(e) => {
              if (!drag) return;
              e.preventDefault();
              if (drag.over !== i) setDrag({ ...drag, over: i });
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (drag) move(drag.from, i);
              setDrag(null);
            }}
          >
            <span className="w-4 shrink-0 pt-1 text-right text-xs muted">{i + 1}</span>
            {/* The picture of the slide sits under a transparent button named "Slide n". */}
            <div className="relative" dir="ltr">
              <div aria-hidden="true" className="pointer-events-none overflow-hidden rounded-md">
                <SlideView deck={deck} slide={s} index={i} scale={scale} />
              </div>
              <button
                type="button"
                data-slide=""
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', String(i));
                  setDrag({ from: i, over: i });
                }}
                onDragEnd={() => setDrag(null)}
                onClick={() => go(i)}
                onKeyDown={(e) => onKeyDown(e, i)}
                aria-current={i === current ? 'true' : undefined}
                aria-label={t('slides.slide-n', { n: i + 1 })}
                title={s.notes ? t('slides.has-notes') : undefined}
                className={`slide-thumb absolute inset-0 rounded-md ring-offset-2 ring-offset-white dark:ring-offset-neutral-950 ${i === current ? 'ring-2 ring-mod-slides' : 'ring-1 ring-neutral-200 hover:ring-neutral-400 dark:ring-neutral-700'}`}
              />
              {s.transition && <span className="slide-tr-badge" aria-hidden="true">✦</span>}
            </div>
          </li>
        ))}
      </ol>
      <div className="border-t border-neutral-200 p-2 dark:border-neutral-800">
        <button type="button" className="btn-ghost w-full justify-center" onClick={() => onAdd('content')}>
          <Plus size={16} aria-hidden />
          {t('slides.add')}
        </button>
      </div>
    </nav>
  );
}
