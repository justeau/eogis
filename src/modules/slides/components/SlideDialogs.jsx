/** Dialogs of the Presentation module: slide background, chart data. */
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { toast } from '../../../ui/toastStore';
import { Modal } from '../../doc/rich/DocumentDialogs';
import { imageFileToDataUrl, pickImage } from '../../doc/images';
import { parseTsv } from '../../embeds/tables';
import { backgroundOf, masterOf, themeOf } from '../model/deck';
import { findObject, useSlidesStore } from '../slidesStore';
import { fillCss } from './objects';

const INPUT = 'h-8 rounded-md border border-neutral-200 bg-transparent px-2 text-sm dark:border-neutral-700';

export function BackgroundDialog() {
  const { t } = useT();
  const open = useSlidesStore((s) => s.dialog?.type === 'background');
  const deck = useSlidesStore((s) => s.deck);
  const current = useSlidesStore((s) => s.current);
  const masterMode = useSlidesStore((s) => s.masterMode);
  const slide = deck.slides[current];
  const [bg, setBg] = useState(null); // null: master's
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!open) return;
    setBg(masterMode ? masterOf(deck, slide).background : slide.background);
    setAll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const theme = themeOf(deck);
  const kind = bg?.type || 'master';
  const shown = bg || backgroundOf(deck, { master: slide.master });
  const close = () => useSlidesStore.getState().closeDialog();
  const choose = async (k) => {
    if (k === 'master') setBg(null);
    else if (k === 'color') setBg({ type: 'color', color: bg?.color || bg?.from || theme.colors.bg });
    else if (k === 'gradient') setBg({ type: 'gradient', from: bg?.color || bg?.from || theme.colors.bg, to: bg?.to || theme.colors.accent, angle: bg?.angle ?? 180 });
    else if (k === 'image') {
      const file = await pickImage();
      if (!file) return;
      try {
        setBg({ type: 'image', src: await imageFileToDataUrl(file) });
      } catch (e) {
        console.error(e);
        toast(t('doc.image-error', { name: file.name }), { tone: 'error' });
      }
    }
  };
  const kinds = masterMode ? ['color', 'gradient', 'image'] : ['master', 'color', 'gradient', 'image'];
  return (
    <Modal
      open={open}
      title={masterMode ? t('slides.background-master') : t('slides.background')}
      onClose={close}
      applyLabel={t('file.confirm')}
      cancelLabel={t('file.cancel')}
      onApply={() => {
        useSlidesStore.getState().setBackground(masterMode && !bg ? { type: 'color', color: theme.colors.bg } : bg, all);
        close();
      }}
    >
      <div className="flex gap-4">
        <fieldset className="flex flex-col gap-1.5 text-sm">
          <legend className="sr-only">{t('slides.background')}</legend>
          {kinds.map((k) => (
            <label key={k} className="flex items-center gap-2">
              <input type="radio" name="bg-kind" checked={kind === k} onChange={() => choose(k)} />
              {t(`slides.bg.${k}`)}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-1 flex-col gap-3 text-sm">
          <div className="aspect-video w-full rounded-md border border-neutral-200 dark:border-neutral-700" style={{ background: fillCss(shown) }} aria-hidden="true" />
          {bg?.type === 'color' && (
            <label className="flex items-center justify-between gap-2">
              {t('slides.bg.color')}
              <input type="color" value={bg.color} onChange={(e) => setBg({ ...bg, color: e.target.value })} className="h-8 w-12" />
            </label>
          )}
          {bg?.type === 'gradient' && (
            <>
              <label className="flex items-center justify-between gap-2">
                {t('slides.bg.from')}
                <input type="color" value={bg.from} onChange={(e) => setBg({ ...bg, from: e.target.value })} className="h-8 w-12" />
              </label>
              <label className="flex items-center justify-between gap-2">
                {t('slides.bg.to')}
                <input type="color" value={bg.to} onChange={(e) => setBg({ ...bg, to: e.target.value })} className="h-8 w-12" />
              </label>
              <label className="flex items-center justify-between gap-2">
                {t('slides.bg.angle')}
                <select className={INPUT} value={bg.angle} onChange={(e) => setBg({ ...bg, angle: Number(e.target.value) })}>
                  {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                    <option key={a} value={a}>
                      {a}°
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {bg?.type === 'image' && (
            <button type="button" className="btn-outline self-start" onClick={() => choose('image')}>
              {t('slides.bg.change-image')}
            </button>
          )}
          {!masterMode && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
              {t('slides.apply-all')}
            </label>
          )}
        </div>
      </div>
    </Modal>
  );
}

const KINDS = ['bar', 'barh', 'line', 'area', 'pie'];

/** Type, title and data of a chart (a small grid; a range copied from a spreadsheet can be pasted). */
export function ChartDialog() {
  const { t } = useT();
  const dialog = useSlidesStore((s) => (s.dialog?.type === 'chart' ? s.dialog : null));
  const [o, setO] = useState(null);
  useEffect(() => {
    if (!dialog) return;
    const st = useSlidesStore.getState();
    setO(structuredClone(findObject(st.objects(), dialog.id)));
  }, [dialog]);
  const close = () => useSlidesStore.getState().closeDialog();
  const open = !!dialog && !!o;
  const set = (patch) => setO((x) => ({ ...x, ...patch }));
  const setCell = (r, c, v) => {
    // r = -1: series names; c = -1: labels
    setO((x) => {
      const n = structuredClone(x);
      if (r === -1) n.series[c].name = v;
      else if (c === -1) n.labels[r] = v;
      else n.series[c].values[r] = v === '' ? null : Number(String(v).replace(',', '.'));
      return n;
    });
  };
  const onPaste = (e) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text.includes('\t')) return;
    e.preventDefault();
    const grid = parseTsv(text);
    if (grid.length < 2 || grid[0].length < 2) return;
    const head = grid[0];
    setO((x) => ({
      ...x,
      labels: grid.slice(1).map((r) => String(r[0] ?? '')),
      series: head.slice(1).map((name, i) => ({ name: String(name ?? ''), values: grid.slice(1).map((r) => (r[i + 1] === '' || r[i + 1] == null ? null : Number(String(r[i + 1]).replace(/\s/g, '').replace(',', '.')))) })),
    }));
  };
  return (
    <Modal
      open={open}
      wide
      title={t('slides.chart.title')}
      onClose={close}
      applyLabel={t('file.confirm')}
      cancelLabel={t('file.cancel')}
      onApply={() => {
        useSlidesStore.getState().updateObject(o.id, { chart: o.chart, labels: o.labels, series: o.series.map((s) => ({ ...s, values: s.values.map((v) => (v == null || Number.isNaN(v) ? null : v)) })) });
        close();
      }}
    >
      {o && (
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              {t('sheet.chart.type')}
              <select className={INPUT} value={o.chart.kind} onChange={(e) => set({ chart: { ...o.chart, kind: e.target.value } })}>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`sheet.chart.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-1 items-center gap-2">
              {t('sheet.chart.title')}
              <input className={`${INPUT} flex-1`} value={o.chart.title} onChange={(e) => set({ chart: { ...o.chart, title: e.target.value } })} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={o.chart.legend !== false} onChange={(e) => set({ chart: { ...o.chart, legend: e.target.checked } })} />
              {t('sheet.chart.legend')}
            </label>
          </div>
          <p className="text-xs muted">{t('slides.chart.paste-hint')}</p>
          <div className="max-h-80 overflow-auto" onPaste={onPaste}>
            <table className="chart-grid">
              <thead>
                <tr>
                  <th />
                  {o.series.map((s, c) => (
                    <th key={c}>
                      <div className="flex items-center gap-1">
                        <input aria-label={t('slides.chart.series-name', { n: c + 1 })} value={s.name} onChange={(e) => setCell(-1, c, e.target.value)} />
                        <button type="button" className="icon-btn h-6 w-6" aria-label={t('slides.chart.remove-series', { n: c + 1 })} disabled={o.series.length < 2} onClick={() => set({ series: o.series.filter((_, i) => i !== c) })}>
                          <Trash2 size={13} aria-hidden />
                        </button>
                      </div>
                    </th>
                  ))}
                  <th>
                    <button type="button" className="icon-btn h-7 w-7" aria-label={t('slides.chart.add-series')} onClick={() => set({ series: [...o.series, { name: t('slides.chart.series-n', { n: o.series.length + 1 }), values: o.labels.map(() => null) }] })}>
                      <Plus size={14} aria-hidden />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {o.labels.map((label, r) => (
                  <tr key={r}>
                    <th>
                      <input aria-label={t('slides.chart.label', { n: r + 1 })} value={label} onChange={(e) => setCell(r, -1, e.target.value)} />
                    </th>
                    {o.series.map((s, c) => (
                      <td key={c}>
                        <input inputMode="decimal" aria-label={`${s.name} · ${label}`} value={s.values[r] ?? ''} onChange={(e) => setCell(r, c, e.target.value)} />
                      </td>
                    ))}
                    <td>
                      <button type="button" className="icon-btn h-6 w-6" aria-label={t('slides.chart.remove-row', { n: r + 1 })} disabled={o.labels.length < 2} onClick={() => set({ labels: o.labels.filter((_, i) => i !== r), series: o.series.map((s) => ({ ...s, values: s.values.filter((_, i) => i !== r) })) })}>
                        <Trash2 size={13} aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="btn-ghost self-start" onClick={() => set({ labels: [...o.labels, ''], series: o.series.map((s) => ({ ...s, values: [...s.values, null] })) })}>
            <Plus size={14} aria-hidden />
            {t('slides.chart.add-row')}
          </button>
        </div>
      )}
    </Modal>
  );
}
