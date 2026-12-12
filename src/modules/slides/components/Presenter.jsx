import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { sizeOf } from '../model/deck';
import { useSlidesStore } from '../slidesStore';
import { SlideView, useFitScale } from './SlideView';

/** Keyboard navigation shared by the full-screen view and the speaker window. */
export function navKey(e) {
  const st = useSlidesStore.getState();
  const p = st.presenting;
  if (!p) return false;
  const n = st.deck.slides.length;
  const k = e.key;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(k)) st.presentGo(p.index + 1);
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(k)) st.presentGo(p.index - 1);
  else if (k === 'Home') st.presentGo(0);
  else if (k === 'End') st.presentGo(n - 1);
  else if (k === 'Escape') st.stopPresenting();
  else return false;
  e.preventDefault();
  return true;
}

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The slide shown while presenting, entering with its transition (fade, push, wipe, cover).
 * Going back plays the transition the other way; reduced motion: no animation.
 */
function Stage({ deck, index, from }) {
  const ref = useRef(null);
  const { w, h } = sizeOf(deck);
  const scale = useFitScale(ref, w, h);
  const slide = deck.slides[index];
  const prev = from != null ? deck.slides[from] : null;
  const tr = from != null && from < index ? slide.transition : from != null && from > index ? deck.slides[from].transition : null;
  const animate = tr && !reduceMotion();
  const dir = from != null && from > index ? 'back' : 'forward';
  return (
    <div ref={ref} className="flex h-full w-full items-center justify-center">
      {scale > 0 && (
        <div className="relative overflow-hidden" style={{ width: w * scale, height: h * scale, '--tr-duration': `${tr?.duration || 0.6}s` }}>
          {animate && prev && (
            <div key={`out-${from}-${index}`} className={`tr-layer tr-out tr-${tr.type} tr-${dir}`}>
              <SlideView deck={deck} slide={prev} index={from} scale={scale} />
            </div>
          )}
          <div key={`in-${index}`} className={`tr-layer ${animate ? `tr-in tr-${tr.type} tr-${dir}` : ''}`}>
            <SlideView deck={deck} slide={slide} index={index} scale={scale} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Full-screen presentation of the deck. */
export function Presenter() {
  const { t } = useT();
  const deck = useSlidesStore((s) => s.deck);
  const presenting = useSlidesStore((s) => s.presenting);
  const ref = useRef(null);
  const index = presenting?.index ?? 0;

  useEffect(() => {
    const el = ref.current;
    if (el?.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
    const onFs = () => {
      if (!document.fullscreenElement) useSlidesStore.getState().stopPresenting();
    };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', navKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', navKey);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  return createPortal(
    <div
      ref={ref}
      className="presenter fixed inset-0 z-[100] bg-black"
      dir="ltr"
      role="dialog"
      aria-modal="true"
      aria-label={t('slides.presenting', { n: index + 1, total: deck.slides.length })}
      onClick={(e) => {
        if (e.target.closest('a, button')) return;
        useSlidesStore.getState().presentGo(index + (e.clientX < window.innerWidth / 4 ? -1 : 1));
      }}
    >
      <Stage deck={deck} index={index} from={presenting?.from} />
      <button
        type="button"
        className="presenter-close absolute end-3 top-3 rounded-full bg-white/10 p-2 text-white/70 hover:bg-white/20 hover:text-white"
        aria-label={t('slides.stop')}
        onClick={() => useSlidesStore.getState().stopPresenting()}
      >
        <X size={18} />
      </button>
      <div className="sr-only" aria-live="polite">
        {t('slides.slide-n', { n: index + 1 })}
      </div>
    </div>,
    document.body
  );
}
