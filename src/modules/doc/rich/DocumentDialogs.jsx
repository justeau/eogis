import { useEffect, useRef, useState } from 'react';
import { useT } from '../../../i18n/I18nProvider';
import { FONTS } from './fonts';
import { PAGE_SIZES, STYLE_KEYS, pageDims, resolvePage, resolveStyles, round } from './page';

export function Modal({ open, title, onClose, onApply, children, applyLabel, cancelLabel, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-labelledby="doc-dialog-title"
      className={`surface m-auto w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} p-0 text-inherit shadow-xl backdrop:bg-black/40`}
    >
      {open && (
        <form
          method="dialog"
          className="p-5"
          onSubmit={(e) => {
            e.preventDefault();
            onApply();
          }}
        >
          <h2 id="doc-dialog-title" className="mb-4 text-base font-semibold">
            {title}
          </h2>
          {children}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>
              {cancelLabel}
            </button>
            <button type="submit" className="btn-primary">
              {applyLabel}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

const input = 'h-8 rounded-md border border-neutral-300 bg-transparent px-2 text-sm dark:border-neutral-700';
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));

const MARGIN_PRESETS = {
  normal: { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 },
  narrow: { top: 1.27, right: 1.27, bottom: 1.27, left: 1.27 },
  moderate: { top: 2.54, right: 1.91, bottom: 2.54, left: 1.91 },
  wide: { top: 2.54, right: 5.08, bottom: 2.54, left: 5.08 },
};

/** Page size, orientation, margins, header and footer. */
export function PageSetupDialog({ open, page, onClose, onApply }) {
  const { t } = useT();
  const [p, setP] = useState(() => resolvePage(page));
  useEffect(() => {
    if (open) setP(resolvePage(page));
  }, [open, page]);
  const set = (patch) => setP((cur) => ({ ...cur, ...patch }));
  const setMargin = (k, v) => setP((cur) => ({ ...cur, margins: { ...cur.margins, [k]: v } }));
  const setBand = (band, k, v) => setP((cur) => ({ ...cur, [band]: { left: '', center: '', right: '', ...(cur[band] || {}), [k]: v } }));
  const dims = pageDims(p);
  const apply = () => {
    const margins = Object.fromEntries(Object.entries(p.margins).map(([k, v]) => [k, Math.max(0, Math.min(10, num(v) ?? 2.5))]));
    const clean = (b) => (b && (b.left || b.center || b.right) ? b : null);
    const out = { ...p, margins, header: clean(p.header), footer: clean(p.footer) };
    if (p.size === 'custom') {
      out.width = Math.max(5, Math.min(120, num(p.width) ?? dims.width));
      out.height = Math.max(5, Math.min(120, num(p.height) ?? dims.height));
    } else {
      out.width = null;
      out.height = null;
    }
    onApply(out);
  };
  const preset = Object.entries(MARGIN_PRESETS).find(([, m]) => ['top', 'right', 'bottom', 'left'].every((k) => Number(p.margins[k]) === m[k]))?.[0] || '';
  const bandRow = (band) => (
    <fieldset className="mt-4">
      <legend className="mb-1 text-sm font-medium">{t(`doc.page.${band}`)}</legend>
      <div className="grid grid-cols-3 gap-2">
        {['left', 'center', 'right'].map((k) => (
          <input key={k} className={input} value={p[band]?.[k] || ''} placeholder={t(`doc.align.${k}`)} aria-label={`${t(`doc.page.${band}`)} — ${t(`doc.align.${k}`)}`} onChange={(e) => setBand(band, k, e.target.value)} />
        ))}
      </div>
    </fieldset>
  );
  return (
    <Modal open={open} title={t('doc.page-setup')} onClose={onClose} onApply={apply} applyLabel={t('file.confirm')} cancelLabel={t('file.cancel')}>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="flex flex-col gap-1">
          {t('doc.page.size')}
          <select className={input} value={p.size} onChange={(e) => set(e.target.value === 'custom' ? { size: 'custom', width: round(dims.width), height: round(dims.height) } : { size: e.target.value })}>
            {Object.entries(PAGE_SIZES).map(([k, [w, h]]) => (
              <option key={k} value={k}>
                {k} ({String(w).replace('.', t('number.decimal'))} × {String(h).replace('.', t('number.decimal'))} cm)
              </option>
            ))}
            <option value="custom">{t('doc.page.custom')}</option>
          </select>
        </label>
        {p.size === 'custom' ? (
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              {t('doc.page.width')}
              <input className={input} type="number" step="0.1" min="5" max="120" value={p.width ?? ''} onChange={(e) => set({ width: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              {t('doc.page.height')}
              <input className={input} type="number" step="0.1" min="5" max="120" value={p.height ?? ''} onChange={(e) => set({ height: e.target.value })} />
            </label>
          </div>
        ) : (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1">{t('doc.page.orientation')}</legend>
            <div className="flex gap-4">
              {['portrait', 'landscape'].map((o) => (
                <label key={o} className="flex items-center gap-1.5">
                  <input type="radio" name="orientation" checked={p.orientation === o} onChange={() => set({ orientation: o })} />
                  {t(`doc.page.${o}`)}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>
      <fieldset className="mt-4 text-sm">
        <legend className="mb-1 font-medium">{t('doc.page.margins')}</legend>
        <select className={`${input} mb-2`} value={preset} onChange={(e) => e.target.value && set({ margins: { ...MARGIN_PRESETS[e.target.value] } })} aria-label={t('doc.page.margins-preset')}>
          <option value="">{t('doc.page.margins-custom')}</option>
          {Object.keys(MARGIN_PRESETS).map((k) => (
            <option key={k} value={k}>
              {t(`doc.page.margins-${k}`)}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-4 gap-2">
          {['top', 'bottom', 'left', 'right'].map((k) => (
            <label key={k} className="flex flex-col gap-1">
              {t(`doc.page.margin-${k}`)}
              <input className={input} type="number" step="0.1" min="0" max="10" value={p.margins[k]} onChange={(e) => setMargin(k, e.target.value)} />
            </label>
          ))}
        </div>
      </fieldset>
      {bandRow('header')}
      {bandRow('footer')}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs muted">
        <span>{t('doc.page.fields')}</span>
        <button type="button" className="btn-outline px-2 py-0.5 text-xs" onClick={() => setBand('footer', 'center', t('doc.page.number-pattern'))}>
          {t('doc.page.number-pages')}
        </button>
      </div>
    </Modal>
  );
}

/** Fonts, sizes, colours and spacing of Normal text and the six heading levels. */
export function StylesDialog({ open, styles, onClose, onApply }) {
  const { t } = useT();
  const [s, setS] = useState(() => resolveStyles(styles));
  useEffect(() => {
    if (open) setS(resolveStyles(styles));
  }, [open, styles]);
  const set = (k, patch) => setS((cur) => ({ ...cur, [k]: { ...cur[k], ...patch } }));
  const apply = () => {
    const out = {};
    for (const k of STYLE_KEYS) {
      const st = s[k];
      out[k] = {
        ...st,
        size: Math.max(4, Math.min(200, num(st.size) ?? 11)),
        spaceBefore: Math.max(0, num(st.spaceBefore) ?? 0),
        spaceAfter: Math.max(0, num(st.spaceAfter) ?? 0),
        ...(k === 'normal' ? { lineHeight: Math.max(0.5, Math.min(5, num(st.lineHeight) ?? 1.15)) } : {}),
      };
    }
    onApply(out);
  };
  const cell = 'px-1 py-1';
  return (
    <Modal open={open} wide title={t('doc.styles')} onClose={onClose} onApply={apply} applyLabel={t('file.confirm')} cancelLabel={t('file.cancel')}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs muted">
              <th className={cell}>{t('doc.styles.style')}</th>
              <th className={cell}>{t('doc.font')}</th>
              <th className={cell}>{t('doc.font-size')}</th>
              <th className={cell}>{t('doc.text-color')}</th>
              <th className={cell}>{t('doc.bold')}</th>
              <th className={cell}>{t('doc.italic')}</th>
              <th className={cell}>{t('doc.styles.before')}</th>
              <th className={cell}>{t('doc.styles.after')}</th>
            </tr>
          </thead>
          <tbody>
            {STYLE_KEYS.map((k) => {
              const st = s[k];
              const name = k === 'normal' ? t('doc.style.paragraph') : t('doc.style.heading', { level: k.slice(1) });
              return (
                <tr key={k}>
                  <th scope="row" className={`${cell} whitespace-nowrap text-left font-medium`}>
                    {name}
                  </th>
                  <td className={cell}>
                    <select className={`${input} w-36`} aria-label={`${name} — ${t('doc.font')}`} value={st.font || ''} onChange={(e) => set(k, { font: e.target.value || null })}>
                      {k !== 'normal' && <option value="">{t('doc.styles.same-font')}</option>}
                      {[...(st.font && !FONTS.some((f) => f.name === st.font) ? [st.font] : []), ...FONTS.map((f) => f.name)].map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={cell}>
                    <input className={`${input} w-16`} type="number" step="0.5" min="4" max="200" aria-label={`${name} — ${t('doc.font-size')}`} value={st.size} onChange={(e) => set(k, { size: e.target.value })} />
                  </td>
                  <td className={cell}>
                    <input type="color" className="h-8 w-10 cursor-pointer rounded-md border border-neutral-300 bg-transparent p-0.5 dark:border-neutral-700" aria-label={`${name} — ${t('doc.text-color')}`} value={st.color} onChange={(e) => set(k, { color: e.target.value })} />
                  </td>
                  <td className={cell}>
                    {k !== 'normal' && <input type="checkbox" aria-label={`${name} — ${t('doc.bold')}`} checked={!!st.bold} onChange={(e) => set(k, { bold: e.target.checked })} />}
                  </td>
                  <td className={cell}>
                    {k !== 'normal' && <input type="checkbox" aria-label={`${name} — ${t('doc.italic')}`} checked={!!st.italic} onChange={(e) => set(k, { italic: e.target.checked })} />}
                  </td>
                  <td className={cell}>
                    <input className={`${input} w-16`} type="number" step="1" min="0" max="200" aria-label={`${name} — ${t('doc.styles.before')}`} value={st.spaceBefore} onChange={(e) => set(k, { spaceBefore: e.target.value })} />
                  </td>
                  <td className={cell}>
                    <input className={`${input} w-16`} type="number" step="1" min="0" max="200" aria-label={`${name} — ${t('doc.styles.after')}`} value={st.spaceAfter} onChange={(e) => set(k, { spaceAfter: e.target.value })} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm">
        {t('doc.line-spacing')} ({t('doc.style.paragraph')})
        <input className={`${input} w-20`} type="number" step="0.05" min="0.5" max="5" value={s.normal.lineHeight} onChange={(e) => set('normal', { lineHeight: e.target.value })} />
      </label>
      <p className="mt-2 text-xs muted">{t('doc.styles.hint')}</p>
    </Modal>
  );
}
