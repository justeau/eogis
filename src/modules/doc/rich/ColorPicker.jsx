import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useAnchor } from '../../../ui/useAnchor';

// Office-like palette: a row of base colours, then lighter and darker shades.
export const BASE = ['#000000', '#404040', '#7f7f7f', '#c00000', '#e36c09', '#f2b800', '#00a651', '#0070c0', '#1f3864', '#7030a0'];
const ROWS = [
  ['#ffffff', '#f2f2f2', '#d9d9d9', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#cfe2f3', '#d9e1f2', '#e4d7f0'],
  ['#f8f8f8', '#bfbfbf', '#a6a6a6', '#ea9999', '#f9cb9c', '#ffe599', '#b6d7a8', '#9fc5e8', '#b4c6e7', '#c9b2e0'],
  BASE,
  ['#262626', '#262626', '#595959', '#990000', '#b45f06', '#bf9000', '#38761d', '#0b5394', '#13233f', '#4c1f70'],
];
export const HIGHLIGHTS = ['#fff59d', '#c5f7a1', '#a5e8f9', '#f9c6e4', '#ffd8a8', '#d9d9d9', '#ffff00', '#00ff00', '#00ffff', '#ff66cc'];

/**
 * Colour button with a palette popover.
 * value: current colour (or null), onPick(colour | null): null = automatic / none.
 */
export function ColorPicker({ icon: Icon, label, value, onPick, palette = 'text', autoLabel, customLabel }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const box = useRef(null);
  const pos = useAnchor(btn, open, { onClose: () => setOpen(false) });
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => !box.current?.contains(e.target) && !btn.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    box.current?.querySelector('button')?.focus();
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const pick = (c) => {
    setOpen(false);
    onPick(c);
  };
  const rows = palette === 'highlight' ? [HIGHLIGHTS] : ROWS;
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="icon-btn h-8 w-10 shrink-0 gap-0"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="flex flex-col items-center">
          <Icon size={15} aria-hidden />
          <span className="mt-0.5 block h-1 w-4 rounded-xs" style={{ background: value || (palette === 'highlight' ? 'transparent' : '#000'), outline: value ? 'none' : '1px solid #9aa1ab' }} />
        </span>
        <ChevronDown size={11} aria-hidden />
      </button>
      {open && (
        <div ref={box} role="dialog" aria-label={label} style={pos || { position: 'fixed', visibility: 'hidden' }} className="surface z-50 w-60 p-2 shadow-lg" onMouseDown={(e) => e.target.tagName !== 'INPUT' && e.preventDefault()}>
          {autoLabel && (
            <button type="button" className="mb-2 w-full rounded-sm px-2 py-1 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800" onClick={() => pick(null)}>
              {autoLabel}
            </button>
          )}
          <div className="grid grid-cols-10 gap-1">
            {rows.flat().map((c, i) => (
              <button key={`${c}-${i}`} type="button" className="h-5 w-5 rounded-xs border border-black/10" style={{ background: c }} title={c} aria-label={c} onClick={() => pick(c)} />
            ))}
          </div>
          <label className="mt-2 flex items-center justify-between gap-2 text-sm">
            {customLabel}
            <input type="color" defaultValue={value || '#000000'} onChange={(e) => onPick(e.target.value)} className="h-7 w-10 cursor-pointer rounded-sm border border-neutral-300 bg-transparent p-0 dark:border-neutral-700" />
          </label>
        </div>
      )}
    </>
  );
}
