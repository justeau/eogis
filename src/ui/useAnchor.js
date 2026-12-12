import { useLayoutEffect, useState } from 'react';
import { isPhone } from './useIsPhone';

/**
 * Position (fixed) of a popup under its anchor, so that toolbars with
 * horizontal scrolling never clip it. Closes on scroll/resize via onClose.
 * On phones, an anchor in the lower half of the screen (the toolbar sits at the bottom there)
 * opens its popup upwards, scrolling if it is taller than the room above.
 */
export function useAnchor(anchorRef, open, { align = 'start', gap = 4, onClose } = {}) {
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return undefined;
    }
    const place = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (!r) return;
      const v = isPhone() && r.top > window.innerHeight / 2 ? { bottom: window.innerHeight - r.top + gap, maxHeight: r.top - gap - 8, overflowY: 'auto' } : { top: r.bottom + gap };
      setPos(
        align === 'end'
          ? { position: 'fixed', ...v, right: Math.max(8, window.innerWidth - r.right) }
          : { position: 'fixed', ...v, left: Math.max(8, Math.min(r.left, window.innerWidth - 240)) }
      );
    };
    place();
    const close = () => onClose?.();
    // A scroll that brings the button into view just before it opens (keyboard focus, a
    // half-hidden button in a scrolling toolbar) moves it: place again instead of closing.
    const opened = performance.now();
    const onScroll = () => (performance.now() - opened < 300 ? place() : close());
    window.addEventListener('resize', close);
    const scrollers = [];
    for (let el = anchorRef.current?.parentElement; el; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight) {
        el.addEventListener('scroll', onScroll, { passive: true });
        scrollers.push(el);
      }
    }
    return () => {
      window.removeEventListener('resize', close);
      scrollers.forEach((el) => el.removeEventListener('scroll', onScroll));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, align]);
  return pos;
}
