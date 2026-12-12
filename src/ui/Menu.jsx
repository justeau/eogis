import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useAnchor } from './useAnchor';

/**
 * Minimal accessible dropdown menu.
 * items: [{ label, onSelect, shortcut?, disabled?, hint? } | 'separator']
 */
/** ariaLabel: the button's name when its visible label is (or may be, on small screens) only an icon. */
export function Menu({ label, ariaLabel, items, align = 'start', buttonClassName = 'btn-ghost', chevron = true }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const listRef = useRef(null);
  const buttonRef = useRef(null);
  const pos = useAnchor(buttonRef, open, { align, onClose: () => setOpen(false) });

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    listRef.current?.querySelector('button:not(:disabled)')?.focus();
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onListKey = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const buttons = [...listRef.current.querySelectorAll('button:not(:disabled)')];
    const i = buttons.indexOf(document.activeElement);
    const next = e.key === 'ArrowDown' ? (i + 1) % buttons.length : (i - 1 + buttons.length) % buttons.length;
    buttons[next]?.focus();
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={ariaLabel}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        {chevron && <ChevronDown size={14} aria-hidden />}
      </button>
      {open && (
        <div ref={listRef} role="menu" onKeyDown={onListKey} style={pos || { position: 'fixed', visibility: 'hidden' }} className="surface z-50 min-w-56 py-1 shadow-lg">
          {items.map((item, i) =>
            item === 'separator' ? (
              <div key={i} className="my-1 border-t border-neutral-200 dark:border-neutral-800" role="separator" />
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect?.();
                }}
                className="flex w-full items-center justify-between gap-6 px-3 py-1.5 text-left text-sm max-md:py-2.5 max-md:text-base hover:bg-neutral-100 focus:bg-neutral-100 focus:outline-hidden disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-neutral-800 dark:focus:bg-neutral-800"
              >
                <span>{item.label}</span>
                {item.shortcut && <span className="text-xs muted max-md:hidden">{item.shortcut}</span>}
                {!item.shortcut && item.hint && <span className="text-xs muted">{item.hint}</span>}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
