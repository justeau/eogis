import { memo, useLayoutEffect, useRef, useState } from 'react';
import { backgroundOf, masterOf, sizeOf, themeOf } from '../model/deck';
import { fontCss } from '../../doc/rich/fonts';
import { Objects, fillCss } from './objects';

/** Scale factor to fit a slide of w×h px in an element (ResizeObserver). */
export function useFitScale(ref, w, h, { contain = true } = {}) {
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => {
      const { width, height } = el.getBoundingClientRect();
      setScale(contain && height ? Math.min(width / w, height / h) : width / w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, contain, w, h]);
  return scale;
}

/** Page number box (as written on the master in the file). */
function PageNumber({ deck, index }) {
  const { w, h } = sizeOf(deck);
  const theme = themeOf(deck);
  return (
    <div className="so slide-number" style={{ left: w - 200, top: h - 60, width: 160, height: 40, color: theme.colors.muted, fontFamily: fontCss(theme.fonts.body) }}>
      {index + 1}
    </div>
  );
}

/** Background, master objects, then the slide's objects, in a w×h frame. */
export function SlideContent({ deck, slide, index, placeholders, hide, masterOnly = false, children }) {
  const { w, h } = sizeOf(deck);
  const master = masterOf(deck, slide);
  return (
    <div className="slide" style={{ width: w, height: h, background: fillCss(backgroundOf(deck, masterOnly ? { master: slide.master } : slide)) }}>
      {master && <Objects objects={master.objects} deck={deck} placeholders={masterOnly ? placeholders : null} hide={masterOnly ? hide : null} />}
      {deck.numbers && <PageNumber deck={deck} index={index} />}
      {!masterOnly && <Objects objects={slide.objects} deck={deck} placeholders={placeholders} hide={hide} />}
      {children}
    </div>
  );
}

/** A rendered (read-only) slide at a given scale. */
export const SlideView = memo(function SlideView({ deck, slide, index, scale, className = '' }) {
  const { w, h } = sizeOf(deck);
  return (
    <div className={`slide-scaler ${className}`} style={{ width: w * scale, height: h * scale }}>
      <div className="slide-scale" style={{ transform: `scale(${scale})` }}>
        <SlideContent deck={deck} slide={slide} index={index} />
      </div>
    </div>
  );
});

/** Slide that fills its parent (presenting, speaker window). */
export function FitSlide(props) {
  const ref = useRef(null);
  const { w, h } = sizeOf(props.deck);
  const scale = useFitScale(ref, w, h);
  return (
    <div ref={ref} className="flex h-full w-full items-center justify-center">
      {scale > 0 && <SlideView {...props} scale={scale} />}
    </div>
  );
}
