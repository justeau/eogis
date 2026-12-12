import { useLayoutEffect, useRef, useState } from 'react';
import { useSlashStore } from './slashCommands';

/** Floating list of blocks shown when the user types "/" at the start of a line. */
export function SlashMenu() {
  const { open, items, index, rect, command } = useSlashStore();
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!open || !rect || !ref.current) return;
    const h = ref.current.offsetHeight;
    const below = rect.bottom + 6;
    const top = below + h > window.innerHeight - 8 ? Math.max(8, rect.top - h - 6) : below;
    setPos({ top, left: Math.min(rect.left, window.innerWidth - ref.current.offsetWidth - 8) });
  }, [open, rect, items.length]);

  useLayoutEffect(() => {
    ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  if (!open) return null;
  return (
    <div
      ref={ref}
      role="listbox"
      className="surface fixed z-50 max-h-80 w-64 overflow-y-auto py-1 shadow-xl"
      style={{ top: pos.top, left: pos.left }}
    >
      {items.map((item, i) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={i === index}
            onMouseDown={(e) => {
              e.preventDefault(); // keep editor focus
              command(item);
            }}
            onMouseEnter={() => useSlashStore.setState({ index: i })}
            className={`flex w-full items-center gap-3 px-3 py-1.5 text-left text-sm ${
              i === index ? 'bg-neutral-100 dark:bg-neutral-800' : ''
            }`}
          >
            <Icon size={16} className="text-mod-doc" aria-hidden />
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
