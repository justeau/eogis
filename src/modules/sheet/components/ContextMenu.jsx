import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Floating menu at a point (right-click on headers). items: [{ label, onSelect, disabled } | 'separator'] */
export function ContextMenu({ x, y, items, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = ref.current;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setPos({ left: Math.min(x, window.innerWidth - w - 8), top: Math.min(y, window.innerHeight - h - 8) });
    el.querySelector('button:not(:disabled)')?.focus();
  }, [x, y]);

  useEffect(() => {
    const down = (e) => !ref.current?.contains(e.target) && onClose();
    const key = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [onClose]);

  const onKeyDown = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    e.stopPropagation();
    const buttons = [...ref.current.querySelectorAll('button:not(:disabled)')];
    const i = buttons.indexOf(document.activeElement);
    buttons[(i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
  };

  return (
    <div ref={ref} role="menu" onKeyDown={onKeyDown} className="surface fixed z-50 min-w-56 py-1 shadow-xl" style={pos}>
      {items.map((item, i) =>
        item === 'separator' ? (
          <div key={i} role="separator" className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
        ) : (
          <button
            key={i}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => {
              onClose();
              item.onSelect();
              document.querySelector('.sheet-grid')?.focus();
            }}
            className="flex w-full px-3 py-1.5 text-left text-sm hover:bg-neutral-100 focus:bg-neutral-100 focus:outline-hidden disabled:opacity-40 dark:hover:bg-neutral-800 dark:focus:bg-neutral-800"
          >
            {item.label}
          </button>
        )
      )}
    </div>
  );
}
