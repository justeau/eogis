import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useT } from '../i18n/I18nProvider';

/**
 * Bottom sheet: rises from the bottom over a dimmed page; closes with ✕, a tap outside,
 * Escape or a swipe down. tabs: [{ id, label }] shows a tab row; children may be a function of the tab.
 */
export function Sheet({ open, title, onClose, tabs, initialTab, children, dim = true }) {
  const { t } = useT();
  const [tab, setTab] = useState(initialTab || tabs?.[0]?.id);
  const [drag, setDrag] = useState(0);
  const start = useRef(null);
  useEffect(() => {
    if (open) setTab((cur) => (tabs?.some((x) => x.id === cur) ? cur : initialTab || tabs?.[0]?.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tabs?.map((x) => x.id).join()]);
  useEffect(() => {
    if (!open) return undefined;
    const key = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, onClose]);
  if (!open) return null;
  const onTouchStart = (e) => {
    start.current = e.touches[0].clientY;
  };
  const onTouchMove = (e) => {
    if (start.current != null) setDrag(Math.max(0, e.touches[0].clientY - start.current));
  };
  const onTouchEnd = () => {
    if (drag > 80) onClose();
    setDrag(0);
    start.current = null;
  };
  return createPortal(
    <div className="phone-sheet-root fixed inset-0 z-50 flex flex-col justify-end">
      {dim ? <div className="absolute inset-0 bg-black/35" onClick={onClose} aria-hidden /> : <div className="absolute inset-0" onClick={onClose} aria-hidden />}
      <section
        role="dialog"
        aria-label={title}
        className="relative flex max-h-[75dvh] flex-col rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgb(0_0_0/0.25)] dark:bg-neutral-900"
        style={drag ? { transform: `translateY(${drag}px)` } : undefined}
        onMouseDown={(e) => e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT' && e.target.tagName !== 'TEXTAREA' && e.preventDefault()}
      >
        <div className="shrink-0 touch-none px-4 pt-2" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
          <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-neutral-300 dark:bg-neutral-700" aria-hidden />
          <div className="flex items-center gap-2 pb-2">
            <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h2>
            <button type="button" className="icon-btn h-10 w-10" aria-label={t('phone.close')} title={t('phone.close')} onClick={onClose}>
              <X size={20} aria-hidden />
            </button>
          </div>
          {tabs?.length > 1 && (
            <div className="flex gap-1.5 pb-3" role="tablist">
              {tabs.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === x.id}
                  className={`h-10 flex-1 rounded-xl text-sm font-semibold ${tab === x.id ? 'bg-brand-dark text-white' : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'}`}
                  onClick={() => setTab(x.id)}
                >
                  {x.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{typeof children === 'function' ? children(tab) : children}</div>
      </section>
    </div>,
    document.body
  );
}

/** Segmented row of large toggle buttons: items [{ id, icon?, text?, label, active, onClick }]. */
export function Seg({ items }) {
  return (
    <div className="mb-3 flex overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-700">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className={`flex h-12 flex-1 items-center justify-center border-e border-neutral-200 last:border-e-0 disabled:opacity-35 dark:border-neutral-700 ${it.active ? 'bg-brand/15 text-brand-dark dark:text-brand' : ''}`}
          aria-label={it.label}
          title={it.label}
          aria-pressed={it.active ?? undefined}
          disabled={it.disabled}
          onClick={it.onClick}
        >
          {it.icon ? <it.icon size={20} aria-hidden /> : <span className="text-base">{it.text}</span>}
        </button>
      ))}
    </div>
  );
}

/** A labelled line of the sheet, with its control on the end side. */
export function Row({ label, children }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 border-b border-neutral-100 py-1 last:border-b-0 dark:border-neutral-800">
      <span className="text-[15px]">{label}</span>
      <div className="flex min-w-0 items-center gap-2">{children}</div>
    </div>
  );
}

/** − value + */
export function Stepper({ value, onMinus, onPlus, minusLabel, plusLabel }) {
  const b = 'flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-xl dark:bg-neutral-800 disabled:opacity-35';
  return (
    <div className="flex items-center gap-3">
      <button type="button" className={b} aria-label={minusLabel} onClick={onMinus}>
        −
      </button>
      <span className="min-w-8 text-center font-semibold tabular-nums">{value}</span>
      <button type="button" className={b} aria-label={plusLabel} onClick={onPlus}>
        +
      </button>
    </div>
  );
}

/** Native select styled as a sheet control: the phone's own picker opens. */
export function Picker({ value, onChange, label, options }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="h-11 max-w-[11rem] truncate rounded-xl border border-neutral-200 bg-transparent px-3 text-[15px] dark:border-neutral-700">
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Colour swatches (36 px) with "none/automatic" and a custom colour. */
export function Swatches({ colors, value, onPick, noneLabel, customLabel }) {
  return (
    <div className="flex flex-wrap items-center gap-2 py-1">
      {noneLabel && (
        <button type="button" className={`h-9 w-9 rounded-full border-2 border-dashed border-neutral-300 dark:border-neutral-600 ${!value ? 'ring-2 ring-brand ring-offset-2 dark:ring-offset-neutral-900' : ''}`} aria-label={noneLabel} title={noneLabel} onClick={() => onPick(null)} />
      )}
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          className={`h-9 w-9 rounded-full border border-black/10 ${value && value.toLowerCase() === c ? 'ring-2 ring-brand ring-offset-2 dark:ring-offset-neutral-900' : ''}`}
          style={{ background: c }}
          aria-label={c}
          title={c}
          onClick={() => onPick(c)}
        />
      ))}
      <label className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]" title={customLabel}>
        <span className="sr-only">{customLabel}</span>
        <input type="color" className="absolute inset-0 opacity-0" defaultValue={value || '#000000'} onChange={(e) => onPick(e.target.value)} />
      </label>
    </div>
  );
}

/** Grid of large tiles (icon + label). */
export function Tiles({ items }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          disabled={it.disabled}
          className={`flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 text-center text-[11.5px] leading-tight disabled:opacity-35 ${it.active ? 'bg-brand/15 text-brand-dark dark:text-brand' : 'bg-neutral-100 dark:bg-neutral-800'} ${it.danger ? 'text-red-600 dark:text-red-400' : ''}`}
          onClick={it.onClick}
        >
          {it.icon && <it.icon size={22} aria-hidden />}
          <span className="line-clamp-2">{it.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Heading inside a sheet. */
export const SheetLabel = ({ children }) => <h3 className="mb-2 mt-3 text-xs font-semibold uppercase tracking-wide text-neutral-500 first:mt-0">{children}</h3>;

/** Big floating action button. */
export function Fab({ icon: Icon, label, onClick, round = false, className = '' }) {
  return (
    <button
      type="button"
      className={`no-print fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] end-4 z-30 flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand-dark font-semibold text-white shadow-[0_6px_18px_rgb(0_0_0/0.3)] ${round ? 'w-14' : 'px-5'} ${className}`}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon size={22} aria-hidden />
      {!round && <span>{label}</span>}
    </button>
  );
}
