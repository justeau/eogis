import {
  Undo2,
  Redo2,
  ArrowDownAZ,
  ArrowUpZA,
  Filter,
  FilterX,
  BarChart3,
  Rows3,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Baseline,
  PaintBucket,
  AlignLeft,
  AlignCenter,
  AlignRight,
  WrapText,
  TableCellsMerge,
  Grid2x2,
  Snowflake,
  Highlighter,
  Printer,
  Eraser,
  DecimalsArrowLeft,
  DecimalsArrowRight,
  Shapes,
  Map as MapIcon,
} from 'lucide-react';
import { openMedia } from '../../media/mediaStore';
import { mediaColor, recolorMedia } from '../../media/library';
import { useT } from '../../../i18n/I18nProvider';
import { Menu } from '../../../ui/Menu';
import { useSheetStore } from '../sheetStore';
import { FORMATS, DEFAULT_DECIMALS, hasDecimals } from '../model/values';
import { colName } from '../model/address';
import { ColorPicker } from '../../doc/rich/ColorPicker';
import { FONTS, FONT_SIZES } from '../../doc/rich/fonts';
import { More, ToolbarFrame } from '../../../ui/PhoneToolbar';

const focusGrid = () => document.querySelector('.sheet-grid')?.focus();

function Btn({ icon: Icon, label, active, disabled, onClick }) {
  return (
    <button
      type="button"
      className={`icon-btn h-8 w-8 shrink-0 ${active ? 'bg-neutral-200 text-neutral-900 dark:bg-neutral-700 dark:text-white' : ''}`}
      aria-label={label}
      title={label}
      aria-pressed={active ?? undefined}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        onClick();
        focusGrid();
      }}
    >
      <Icon size={17} />
    </button>
  );
}

const Sep = () => <span className="mx-1 h-5 shrink-0 border-s border-neutral-200 dark:border-neutral-700" aria-hidden />;
const selectCls = 'h-8 shrink-0 rounded-md border-0 bg-transparent py-0 ps-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800';
const menuBtn = 'btn-ghost h-8 shrink-0 gap-1 px-2 py-0';

export function SheetToolbar() {
  const { t } = useT();
  const { sheet, book, sel, undoStack, redoStack, filter, version, chartSel } = useSheetStore();
  const st = () => useSheetStore.getState();
  const { c1, c2, r1, r2 } = st().range();
  void version;
  const dr = st().dataRow(sel.r);
  const s = (dr >= 0 ? sheet.style(dr, sel.c) : null) || {};
  const defaults = book.defaults || { font: 'Calibri', size: 11 };
  const format = dr >= 0 ? sheet.numFmt(dr, sel.c) : 'auto';
  const dec = s.dec ?? DEFAULT_DECIMALS[format] ?? 2;
  const filtering = !!filter;
  const font = s.font || defaults.font;
  const size = s.size || defaults.size;
  const fonts = FONTS.some((f) => f.name === font) ? FONTS.map((f) => f.name) : [font, ...FONTS.map((f) => f.name)];
  const sizes = FONT_SIZES.includes(size) ? FONT_SIZES : [...FONT_SIZES, size].sort((a, b) => a - b);
  const merged = sheet.merges.some((m) => m.r1 <= r2 && m.r2 >= r1 && m.c1 <= c2 && m.c2 >= c1);
  const { rows: frozenRows, cols: frozenCols } = sheet.freeze || { rows: 0, cols: 0 };
  const placed = chartSel ? sheet.charts.find((ch) => ch.id === chartSel && ch.type === 'image') : null;
  const placedColor = placed ? mediaColor(placed.src) : null;
  const toggle = (key) => st().setStyle({ [key]: s[key] ? null : true });

  return (
    <ToolbarFrame className="no-print flex h-11 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-neutral-200 px-2 dark:border-neutral-800">
      <Btn icon={Undo2} label={`${t('doc.undo')} (Ctrl+Z)`} disabled={!undoStack.length} onClick={() => st().undo()} />
      <Btn icon={Redo2} label={`${t('doc.redo')} (Ctrl+Y)`} disabled={!redoStack.length} onClick={() => st().redo()} />
      <Sep />
      <More>
      <select
        value={font}
        onChange={(e) => {
          st().setStyle({ font: e.target.value === defaults.font ? null : e.target.value });
          focusGrid();
        }}
        aria-label={t('doc.font')}
        title={t('doc.font')}
        className={`${selectCls} w-32 pe-7`}
      >
        {fonts.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </select>
      <select
        value={size}
        onChange={(e) => {
          const v = Number(e.target.value);
          st().setStyle({ size: v === defaults.size ? null : v });
          focusGrid();
        }}
        aria-label={t('doc.font-size')}
        title={t('doc.font-size')}
        className={`${selectCls} w-[4.5rem] pe-6`}
      >
        {sizes.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      </More>
      <Btn icon={Bold} label={`${t('doc.bold')} (Ctrl+B)`} active={!!s.bold} onClick={() => toggle('bold')} />
      <Btn icon={Italic} label={`${t('doc.italic')} (Ctrl+I)`} active={!!s.italic} onClick={() => toggle('italic')} />
      <Btn icon={Underline} label={`${t('doc.underline')} (Ctrl+U)`} active={!!s.underline} onClick={() => toggle('underline')} />
      <More>
      <Btn icon={Strikethrough} label={t('doc.strike')} active={!!s.strike} onClick={() => toggle('strike')} />
      <ColorPicker icon={Baseline} label={t('doc.text-color')} value={s.color} autoLabel={t('doc.color-auto')} customLabel={t('doc.color-custom')} onPick={(c) => st().setStyle({ color: c })} />
      <ColorPicker icon={PaintBucket} label={t('sheet.fill')} value={s.bg} autoLabel={t('doc.highlight-none')} customLabel={t('doc.color-custom')} onPick={(c) => st().setStyle({ bg: c })} />
      <Menu
        label={<Grid2x2 size={16} aria-hidden />}
        ariaLabel={t('sheet.borders')}
        buttonClassName={menuBtn}
        items={['all', 'outer', 'inner', 'top', 'bottom', 'left', 'right', 'thick-bottom', 'none'].map((m) => ({
          label: t(`sheet.border.${m}`),
          onSelect: () => (m === 'thick-bottom' ? st().setBorders('bottom', '1.75pt solid #000000') : st().setBorders(m)),
        }))}
      />
      </More>
      <Sep />
      <Btn icon={AlignLeft} label={t('doc.align.left')} active={s.align === 'left'} onClick={() => st().setStyle({ align: s.align === 'left' ? null : 'left' })} />
      <Btn icon={AlignCenter} label={t('doc.align.center')} active={s.align === 'center'} onClick={() => st().setStyle({ align: s.align === 'center' ? null : 'center' })} />
      <Btn icon={AlignRight} label={t('doc.align.right')} active={s.align === 'right'} onClick={() => st().setStyle({ align: s.align === 'right' ? null : 'right' })} />
      <More>
      <Menu
        label={<span className="text-xs">{t(`sheet.valign.${s.valign || 'bottom'}`)}</span>}
        ariaLabel={`${t('sheet.valign')} : ${t(`sheet.valign.${s.valign || 'bottom'}`)}`}
        buttonClassName={menuBtn}
        items={['top', 'middle', 'bottom'].map((v) => ({ label: t(`sheet.valign.${v}`), onSelect: () => st().setStyle({ valign: v === 'bottom' ? null : v }) }))}
      />
      <Btn icon={WrapText} label={t('sheet.wrap')} active={!!s.wrap} onClick={() => toggle('wrap')} />
      <Btn icon={TableCellsMerge} label={merged ? t('sheet.unmerge') : t('sheet.merge')} active={merged} disabled={filtering || (!merged && r1 === r2 && c1 === c2)} onClick={() => st().toggleMerge()} />
      <Sep />
      <select
        value={format}
        onChange={(e) => {
          st().setFormat(e.target.value);
          focusGrid();
        }}
        aria-label={t('sheet.format')}
        title={t('sheet.format-hint')}
        className={`${selectCls} pe-8`}
      >
        {FORMATS.map((f) => (
          <option key={f} value={f}>
            {t(`sheet.format.${f}`)}
          </option>
        ))}
      </select>
      <Btn icon={DecimalsArrowLeft} label={t('sheet.dec-less')} disabled={!hasDecimals(format) || dec <= 0} onClick={() => st().stepDecimals(-1, dec)} />
      <Btn icon={DecimalsArrowRight} label={t('sheet.dec-more')} disabled={!hasDecimals(format)} onClick={() => st().stepDecimals(1, dec)} />
      <Btn icon={Eraser} label={t('sheet.clear-format')} onClick={() => st().clearFormat()} />
      <Btn icon={Highlighter} label={t('sheet.cond.title')} onClick={() => st().openDialog('cond')} />
      </More>
      <Sep />
      <Btn icon={ArrowDownAZ} label={t('sheet.sort-asc')} disabled={filtering} onClick={() => st().sort(sel.c, 1)} />
      <Btn icon={ArrowUpZA} label={t('sheet.sort-desc')} disabled={filtering} onClick={() => st().sort(sel.c, -1)} />
      {filtering ? <Btn icon={FilterX} label={t('sheet.filter-clear')} active onClick={() => st().setFilter(filter.col, '')} /> : <Btn icon={Filter} label={t('sheet.filter')} onClick={() => st().openFilterPrompt(sel.c)} />}
      <Sep />
      <More>
      <Menu
        label={
          <>
            <Rows3 size={16} aria-hidden />
            <span className="hidden 2xl:inline">{t('sheet.rows-cols')}</span>
          </>
        }
        ariaLabel={t('sheet.rows-cols')}
        buttonClassName={menuBtn}
        items={[
          { label: t('sheet.insert-row-above'), onSelect: () => st().insertRows(st().dataRow(r1), 1), disabled: filtering },
          { label: t('sheet.insert-row-below'), onSelect: () => st().insertRows(st().dataRow(r2) + 1, 1), disabled: filtering },
          { label: t('sheet.insert-col-left'), onSelect: () => st().insertCols(c1, 1), disabled: filtering },
          { label: t('sheet.insert-col-right'), onSelect: () => st().insertCols(c2 + 1, 1), disabled: filtering },
          'separator',
          { label: t(r2 > r1 ? 'sheet.delete-rows' : 'sheet.delete-row', { count: r2 - r1 + 1 }), onSelect: () => st().deleteRows(st().dataRow(r1), r2 - r1 + 1), disabled: filtering },
          { label: t(c2 > c1 ? 'sheet.delete-cols' : 'sheet.delete-col', { count: c2 - c1 + 1 }), onSelect: () => st().deleteCols(c1, c2 - c1 + 1), disabled: filtering },
        ]}
      />
      <Menu
        label={
          <>
            <Snowflake size={16} aria-hidden />
            <span className="hidden 2xl:inline">{t('sheet.freeze')}</span>
          </>
        }
        ariaLabel={t('sheet.freeze')}
        buttonClassName={menuBtn}
        items={[
          { label: t('sheet.freeze.at', { cell: `${colName(sel.c)}${dr + 1}` }), onSelect: () => st().setFreeze(sel.r, sel.c), disabled: filtering || (sel.r === 0 && sel.c === 0) },
          { label: t('sheet.freeze.first-row'), onSelect: () => st().setFreeze(1, frozenCols) },
          { label: t('sheet.freeze.first-col'), onSelect: () => st().setFreeze(frozenRows, 1) },
          { label: t('sheet.freeze.none'), onSelect: () => st().setFreeze(0, 0), disabled: !frozenRows && !frozenCols },
        ]}
      />
      </More>
      <Menu
        label={
          <>
            <BarChart3 size={16} aria-hidden />
            <span className="hidden 2xl:inline">{t('sheet.chart')}</span>
          </>
        }
        ariaLabel={t('sheet.chart.insert')}
        buttonClassName={menuBtn}
        items={['bar', 'barh', 'line', 'area', 'pie'].map((k) => ({ label: t(`sheet.chart.${k}`), onSelect: () => st().insertChart(k), disabled: filtering }))}
      />
      <More>
      <Btn icon={Shapes} label={t('media.insert')} disabled={filtering} onClick={() => openMedia((m) => st().insertImage(m), { caption: false })} />
      <Menu
        label={<MapIcon size={16} aria-hidden />}
        ariaLabel={t('embed.map.block')}
        buttonClassName={menuBtn}
        items={[
          { label: t('embed.map.new'), onSelect: () => st().editMap(), disabled: filtering },
          { label: t('embed.map.existing'), onSelect: () => st().insertExistingMap(), disabled: filtering },
        ]}
      />
      </More>
      {placedColor && (
        <ColorPicker icon={PaintBucket} label={t('media.recolor')} value={placedColor} customLabel={t('doc.color-custom')} onPick={(c) => c && st().updateChart(placed.id, { src: recolorMedia(placed.src, c) || placed.src })} />
      )}
      <More>
        <Btn icon={Printer} label={t('sheet.page.title')} onClick={() => st().openDialog('page')} />
      </More>
    </ToolbarFrame>
  );
}
