import { useKeyboardInset } from './useKeyboardInset';

/** The phone action bar: 4 or 5 large labelled buttons, fixed, never scrolling, above the keyboard. */
export function ActionBar({ children, className = '' }) {
  const inset = useKeyboardInset();
  return (
    <nav
      className={`phone-actionbar no-print flex h-16 shrink-0 items-stretch justify-around border-t border-neutral-200 bg-white px-1 dark:border-neutral-800 dark:bg-neutral-950 ${className}`}
      style={inset ? { transform: `translateY(${-inset}px)` } : undefined}
    >
      {children}
    </nav>
  );
}

export function Action({ icon: Icon, label, onClick, active, disabled, text }) {
  return (
    <button
      type="button"
      className={`flex min-w-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] disabled:opacity-35 ${active ? 'font-semibold text-brand-dark dark:text-brand' : 'text-neutral-600 dark:text-neutral-300'}`}
      aria-pressed={active ?? undefined}
      disabled={disabled}
      // Keep the text selection (and the keyboard) while tapping.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <span aria-hidden className={`flex h-8 w-12 items-center justify-center rounded-full ${active ? 'bg-brand/15' : ''}`}>{text ? <span className="text-lg font-semibold leading-none">{text}</span> : <Icon size={22} aria-hidden />}</span>
      <span className="max-w-full truncate">{label}</span>
    </button>
  );
}
