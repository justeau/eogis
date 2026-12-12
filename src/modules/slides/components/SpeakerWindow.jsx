import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { useSlidesStore } from '../slidesStore';
import { navKey } from './Presenter';
import { FitSlide } from './SlideView';

const pad = (n) => String(n).padStart(2, '0');
const clock = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
};

/**
 * Opens the speaker view in a second window (same origin, rendered by this React tree
 * through a portal: no message passing, the two views share the store).
 * @returns the window, or null if the browser blocked it
 */
export function openSpeakerWindow(title) {
  const win = window.open('', 'eogis-speaker', 'popup,width=1100,height=700');
  if (!win) return null;
  const d = win.document;
  d.title = title;
  d.documentElement.lang = document.documentElement.lang;
  d.documentElement.dir = document.documentElement.dir;
  d.documentElement.className = `${document.documentElement.className} speaker-root`;
  d.head.querySelectorAll('link, style').forEach((n) => n.remove());
  document.querySelectorAll('link[rel="stylesheet"], style').forEach((n) => d.head.appendChild(n.cloneNode(true)));
  d.body.replaceChildren();
  return win;
}

export function SpeakerView({ win, onClose }) {
  const { t } = useT();
  const deck = useSlidesStore((s) => s.deck);
  const presenting = useSlidesStore((s) => s.presenting);
  const current = useSlidesStore((s) => s.current);
  const [start, setStart] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const index = presenting ? presenting.index : current;
  const slide = deck.slides[index];
  const next = deck.slides[index + 1];

  useEffect(() => {
    const id = win.setInterval(() => setNow(Date.now()), 1000);
    const onKey = (e) => {
      if (!navKey(e) && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        // Not presenting yet: move the editor's current slide.
        e.preventDefault();
        const st = useSlidesStore.getState();
        st.go(st.current + (e.key === 'ArrowRight' ? 1 : -1));
      }
    };
    win.addEventListener('keydown', onKey);
    win.addEventListener('pagehide', onClose);
    return () => {
      win.clearInterval(id);
      win.removeEventListener('keydown', onKey);
      win.removeEventListener('pagehide', onClose);
    };
  }, [win, onClose]);

  // Start the timer when the presentation starts.
  useEffect(() => {
    if (presenting) setStart(Date.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!presenting]);

  const go = (d) => {
    const st = useSlidesStore.getState();
    if (st.presenting) st.presentGo(st.presenting.index + d);
    else st.go(st.current + d);
  };

  return createPortal(
    <div className="speaker grid h-dvh gap-4 bg-neutral-950 p-4 text-neutral-100">
      <section className="speaker-current flex min-h-0 flex-col gap-2" aria-label={t('slides.speaker-current')}>
        <FitSlide deck={deck} slide={slide} index={index} total={deck.slides.length} />
      </section>
      <section className="speaker-side flex min-h-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-2xl font-semibold tabular-nums" aria-label={t('slides.elapsed')}>
            {clock(now - start)}
          </span>
          <button type="button" className="rounded-sm p-1 text-neutral-400 hover:bg-neutral-800" title={t('slides.timer-reset')} aria-label={t('slides.timer-reset')} onClick={() => setStart(Date.now())}>
            <RotateCcw size={16} />
          </button>
          <span className="flex-1" />
          <span className="tabular-nums text-neutral-400">{new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="rounded-md bg-neutral-800 p-2 hover:bg-neutral-700" aria-label={t('slides.previous')} onClick={() => go(-1)}>
            <ChevronLeft size={18} />
          </button>
          <span className="flex-1 text-center tabular-nums">{t('slides.position', { n: index + 1, total: deck.slides.length })}</span>
          <button type="button" className="rounded-md bg-neutral-800 p-2 hover:bg-neutral-700" aria-label={t('slides.next')} onClick={() => go(1)}>
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="aspect-video w-full shrink-0">
          {next ? <FitSlide deck={deck} slide={next} index={index + 1} total={deck.slides.length} /> : <p className="grid h-full place-items-center rounded-sm border border-neutral-800 text-sm text-neutral-500">{t('slides.end')}</p>}
        </div>
        <h2 className="text-xs font-medium uppercase tracking-wide text-neutral-400">{t('slides.notes')}</h2>
        <div className="speaker-notes min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap text-lg leading-relaxed">{slide.notes || <span className="text-neutral-500">{t('slides.no-notes')}</span>}</div>
        {!presenting && (
          <button type="button" className="btn-primary justify-center bg-mod-slides-ink hover:bg-mod-slides-ink/90" onClick={() => useSlidesStore.getState().present()}>
            {t('slides.present')}
          </button>
        )}
      </section>
    </div>,
    win.document.body
  );
}
