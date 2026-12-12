import { useEffect, useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { Modal } from '../../doc/rich/DocumentDialogs';
import { useSheetStore } from '../sheetStore';
import { PAGE_SIZES, resolvePrint } from '../model/print';
import { rangeName, parseRangeName } from '../model/address';
import { CHART_TYPES } from '../model/chart';
import { canonicalize, localize } from '../model/formula/rewrite';

const input = 'h-8 rounded-md border border-neutral-300 bg-transparent px-2 text-sm dark:border-neutral-700';
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const st = () => useSheetStore.getState();
const close = () => {
  st().openDialog(null);
  requestAnimationFrame(() => document.querySelector('.sheet-grid')?.focus());
};

/** Selection as "A1:C9" in sheet rows. */
function selectionRange() {
  const s = st();
  const { r1, c1, r2, c2 } = s.range();
  const used = s.sheet.usedRange;
  const lastR = s.wholeCols() ? Math.max(r1, used.rows - 1) : r2;
  const lastC = s.wholeRows() ? Math.max(c1, used.cols - 1) : c2;
  return rangeName({ r1: s.dataRow(r1), c1, r2: s.dataRow(Math.min(lastR, s.viewRowCount() - 1)), c2: lastC });
}
const validRange = (v) => !!parseRangeName(String(v || '').trim().toUpperCase().replace(/\$/g, ''));
const cleanRange = (v) => String(v).trim().toUpperCase().replace(/\$/g, '');

// ---- Print settings ----

export function PrintDialog() {
  const { t } = useT();
  const { dialog, sheet } = useSheetStore();
  const open = dialog === 'page';
  const [p, setP] = useState(() => resolvePrint(sheet.print));
  useEffect(() => {
    if (open) setP({ ...resolvePrint(sheet.print), area: sheet.print?.area || '' });
  }, [open, sheet]);
  const set = (patch) => setP((cur) => ({ ...cur, ...patch }));
  const setBand = (band, k, v) => setP((cur) => ({ ...cur, [band]: { left: '', center: '', right: '', ...(cur[band] || {}), [k]: v } }));
  const apply = () => {
    const margins = Object.fromEntries(Object.entries(p.margins).map(([k, v]) => [k, Math.max(0, Math.min(10, num(v) ?? 1.8))]));
    const clean = (b) => (b && (b.left || b.center || b.right) ? b : null);
    const area = p.area && validRange(p.area) ? cleanRange(p.area) : undefined;
    const out = { ...p, margins, header: clean(p.header), footer: clean(p.footer), repeatRows: Math.max(0, Math.min(50, Math.round(num(p.repeatRows) ?? 0))) };
    if (area) out.area = area;
    else delete out.area;
    st().setPrint(out);
    close();
  };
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
  const check = (key, label) => (
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={!!p[key]} onChange={(e) => set({ [key]: e.target.checked })} />
      {label}
    </label>
  );
  return (
    <Modal open={open} title={t('sheet.page.title')} onClose={close} onApply={apply} applyLabel={t('file.confirm')} cancelLabel={t('file.cancel')}>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="flex flex-col gap-1">
          {t('doc.page.size')}
          <select className={input} value={p.paper} onChange={(e) => set({ paper: e.target.value })}>
            {Object.entries(PAGE_SIZES).map(([k, [w, h]]) => (
              <option key={k} value={k}>
                {k} ({String(w).replace('.', t('number.decimal'))} × {String(h).replace('.', t('number.decimal'))} cm)
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1">{t('doc.page.orientation')}</legend>
          <div className="flex gap-4">
            {['portrait', 'landscape'].map((o) => (
              <label key={o} className="flex items-center gap-1.5">
                <input type="radio" name="sheet-orientation" checked={p.orientation === o} onChange={() => set({ orientation: o })} />
                {t(`doc.page.${o}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1">
          {t('sheet.page.fit')}
          <select className={input} value={p.fit} onChange={(e) => set({ fit: e.target.value })}>
            {['none', 'width', 'page'].map((k) => (
              <option key={k} value={k}>
                {t(`sheet.page.fit-${k}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          {t('sheet.page.area')}
          <input className={input} value={p.area || ''} placeholder={t('sheet.page.area-all')} onChange={(e) => set({ area: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1">
          {t('sheet.page.repeat-rows')}
          <input className={input} type="number" min="0" max="50" value={p.repeatRows} onChange={(e) => set({ repeatRows: e.target.value })} />
        </label>
        <div className="flex flex-col justify-end gap-1">
          {check('gridlines', t('sheet.page.gridlines'))}
          {check('headings', t('sheet.page.headings'))}
          {check('center', t('sheet.page.center'))}
        </div>
      </div>
      <fieldset className="mt-4 text-sm">
        <legend className="mb-1 font-medium">{t('doc.page.margins')}</legend>
        <div className="grid grid-cols-4 gap-2">
          {['top', 'bottom', 'left', 'right'].map((k) => (
            <label key={k} className="flex flex-col gap-1">
              {t(`doc.page.margin-${k}`)}
              <input className={input} type="number" step="0.1" min="0" max="10" value={p.margins[k]} onChange={(e) => set({ margins: { ...p.margins, [k]: e.target.value } })} />
            </label>
          ))}
        </div>
      </fieldset>
      {bandRow('header')}
      {bandRow('footer')}
      <p className="mt-2 text-xs muted">{t('sheet.page.fields')}</p>
    </Modal>
  );
}

// ---- Conditional formatting ----

const COND_TYPES = ['gt', 'lt', 'ge', 'le', 'eq', 'ne', 'between', 'not-between', 'contains', 'formula'];
export const COND_PRESETS = {
  green: { bg: '#c6efce', color: '#006100' },
  red: { bg: '#ffc7ce', color: '#9c0006' },
  yellow: { bg: '#ffeb9c', color: '#9c5700' },
  blue: { bg: '#cfe2f3', color: '#1f3864' },
  bold: { bold: true },
  'red-text': { color: '#c00000' },
};
const presetOf = (style) => Object.entries(COND_PRESETS).find(([, s]) => JSON.stringify(s) === JSON.stringify(style || {}))?.[0] || 'custom';

export function CondDialog() {
  const { t } = useT();
  const { dialog, sheet } = useSheetStore();
  const open = dialog === 'cond';
  const [rules, setRules] = useState([]);
  const lang = sheet.lang;
  // Formulas are shown in the UI language.
  const show = (v) => (typeof v === 'string' && v[0] === '=' ? localize(v, lang) : v ?? '');
  const store = (v) => (typeof v === 'string' && v[0] === '=' ? canonicalize(v, lang) : String(v ?? '').trim());
  useEffect(() => {
    if (open) setRules(sheet.cond.map(({ _r, ...r }) => ({ ...r, a: show(r.a), b: show(r.b) })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sheet]);
  const set = (i, patch) => setRules((cur) => cur.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const add = () => setRules((cur) => [...cur, { range: selectionRange(), type: 'gt', a: '0', b: '', style: { ...COND_PRESETS.green } }]);
  const apply = () => {
    const out = rules
      .filter((r) => validRange(r.range) && (r.type === 'contains' || String(r.a ?? '').trim() !== ''))
      .map((r) => {
        const rule = { range: cleanRange(r.range), type: r.type, a: r.type === 'formula' && !String(r.a).startsWith('=') ? store(`=${r.a}`) : store(r.a), style: r.style };
        if (r.type === 'between' || r.type === 'not-between') rule.b = store(r.b);
        return rule;
      });
    st().setCond(out);
    close();
  };
  return (
    <Modal open={open} wide title={t('sheet.cond.title')} onClose={close} onApply={apply} applyLabel={t('file.confirm')} cancelLabel={t('file.cancel')}>
      {rules.length === 0 && <p className="mb-3 text-sm muted">{t('sheet.cond.empty')}</p>}
      <ul className="flex flex-col gap-3">
        {rules.map((r, i) => {
          const two = r.type === 'between' || r.type === 'not-between';
          const preset = presetOf(r.style);
          return (
            <li key={i} className="flex flex-wrap items-end gap-2 rounded-lg border border-neutral-200 p-2 text-sm dark:border-neutral-800">
              <label className="flex flex-col gap-1">
                {t('sheet.cond.range')}
                <input className={`${input} w-28 ${validRange(r.range) ? '' : 'border-red-500'}`} value={r.range} onChange={(e) => set(i, { range: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1">
                {t('sheet.cond.when')}
                <select className={input} value={r.type} onChange={(e) => set(i, { type: e.target.value })}>
                  {COND_TYPES.map((k) => (
                    <option key={k} value={k}>
                      {t(`sheet.cond.${k}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                {r.type === 'formula' ? t('sheet.cond.formula-label') : t('sheet.cond.value')}
                <input className={`${input} ${r.type === 'formula' ? 'w-56' : 'w-28'}`} value={r.a ?? ''} placeholder={r.type === 'formula' ? t('sheet.cond.formula-example') : ''} onChange={(e) => set(i, { a: e.target.value })} />
              </label>
              {two && (
                <label className="flex flex-col gap-1">
                  {t('sheet.cond.and')}
                  <input className={`${input} w-28`} value={r.b ?? ''} onChange={(e) => set(i, { b: e.target.value })} />
                </label>
              )}
              <label className="flex flex-col gap-1">
                {t('sheet.cond.style')}
                <select className={input} value={preset} onChange={(e) => e.target.value !== 'custom' && set(i, { style: { ...COND_PRESETS[e.target.value] } })}>
                  {Object.keys(COND_PRESETS).map((k) => (
                    <option key={k} value={k}>
                      {t(`sheet.cond.preset.${k}`)}
                    </option>
                  ))}
                  {preset === 'custom' && <option value="custom">{t('sheet.cond.preset.custom')}</option>}
                </select>
              </label>
              <span className="inline-flex h-8 items-center rounded-md px-2" style={{ background: r.style?.bg, color: r.style?.color, fontWeight: r.style?.bold ? 700 : undefined, fontStyle: r.style?.italic ? 'italic' : undefined }}>
                123 abc
              </span>
              <button type="button" className="icon-btn ms-auto h-8 w-8" aria-label={t('sheet.cond.remove')} title={t('sheet.cond.remove')} onClick={() => setRules((cur) => cur.filter((_, k) => k !== i))}>
                <Trash2 size={16} />
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="btn-outline mt-3" onClick={add}>
        <Plus size={16} aria-hidden /> {t('sheet.cond.add')}
      </button>
      <p className="mt-2 text-xs muted">{t('sheet.cond.hint')}</p>
    </Modal>
  );
}

// ---- Chart ----

export function ChartDialog() {
  const { t } = useT();
  const { dialog, sheet, chartSel } = useSheetStore();
  const chart = sheet.charts.find((ch) => ch.id === chartSel);
  const open = dialog === 'chart' && !!chart;
  const [c, setC] = useState(chart);
  useEffect(() => {
    if (open) setC(chart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, chartSel]);
  useEffect(() => {
    if (dialog === 'chart' && !chart) st().openDialog(null);
  }, [dialog, chart]);
  if (!c) return <Modal open={false} />;
  const set = (patch) => setC((cur) => ({ ...cur, ...patch }));
  const apply = () => {
    st().updateChart(c.id, { type: c.type, title: c.title.trim(), range: validRange(c.range) ? cleanRange(c.range) : chart.range, legend: c.legend });
    close();
  };
  return (
    <Modal open={open} title={t('sheet.chart.edit')} onClose={close} onApply={apply} applyLabel={t('file.confirm')} cancelLabel={t('file.cancel')}>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="flex flex-col gap-1">
          {t('sheet.chart.type')}
          <select className={input} value={c.type} onChange={(e) => set({ type: e.target.value })}>
            {CHART_TYPES.map((k) => (
              <option key={k} value={k}>
                {t(`sheet.chart.${k}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          {t('sheet.chart.range')}
          <input className={`${input} ${validRange(c.range) ? '' : 'border-red-500'}`} value={c.range} onChange={(e) => set({ range: e.target.value })} />
        </label>
        <label className="col-span-2 flex flex-col gap-1">
          {t('sheet.chart.title')}
          <input className={input} value={c.title || ''} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={c.legend !== false} onChange={(e) => set({ legend: e.target.checked })} />
          {t('sheet.chart.legend')}
        </label>
      </div>
      <p className="mt-3 text-xs muted">{t('sheet.chart.hint')}</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            st().deleteChart(c.id);
            close();
          }}
        >
          <Trash2 size={16} aria-hidden /> {t('sheet.chart.delete')}
        </button>
      </div>
    </Modal>
  );
}
