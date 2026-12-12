import { useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  Check,
  X,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowUpToLine,
  FoldVertical,
  ArrowDownToLine,
  WrapText,
  TableCellsMerge,
  Eraser,
  Highlighter,
  Sigma,
  ArrowDownAZ,
  ArrowUpZA,
  Filter,
  FilterX,
  Snowflake,
  Plus,
  Keyboard,
  Rows3,
  Columns3,
  Trash2,
  BarChart3,
  ChartBar,
  ChartLine,
  ChartArea,
  ChartPie,
  Shapes,
  Map as MapIcon,
  Printer,
} from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { ActionBar, Action } from '../../../phone/ActionBar';
import { Picker, Row, Seg, Sheet, SheetLabel, Stepper, Swatches, Tiles } from '../../../phone/Sheet';
import { TopActions, TopButton } from '../../../phone/TopActions';
import { useKeyboardInset } from '../../../phone/useKeyboardInset';
import { openMedia } from '../../media/mediaStore';
import { useSheetStore } from '../sheetStore';
import { FORMATS, DEFAULT_DECIMALS, hasDecimals } from '../model/values';
import { cellName, colName } from '../model/address';
import { localName } from '../model/formula/names';
import { BASE } from '../../doc/rich/ColorPicker';
import { FONTS, FONT_SIZES } from '../../doc/rich/fonts';

export const PHONE_ENTRY_ID = 'sheet-phone-entry';
const FILLS = ['#f2f2f2', '#d9ead3', '#cfe2f3', '#fff2cc', '#fce5cd', '#f4cccc', '#e4d7f0', '#0f766e', '#1f3864'];
const FUNCTIONS = ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'COUNTA', 'IF', 'ROUND', 'SUMIF', 'COUNTIF', 'TODAY', 'CONCAT'];

/**
 * The spreadsheet on phones: a tap selects a cell, a second tap types into the entry bar above
 * the keyboard; formatting, functions, data tools and insertion are in bottom sheets.
 */
export function SheetPhone() {
  const { t } = useT();
  const { sheet, book, sel, undoStack, redoStack, filter, version, editing } = useSheetStore();
  const st = () => useSheetStore.getState();
  const [open, setOpen] = useState(null); // 'format' | 'functions' | 'data' | 'insert'
  const inputRef = useRef(null);
  const inset = useKeyboardInset();
  void version;

  const { c1, c2, r1, r2 } = st().range();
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
  const toggle = (key) => st().setStyle({ [key]: s[key] ? null : true });
  const single = r1 === r2 && c1 === c2;
  const address = single ? cellName(dr, sel.c) : `${cellName(st().dataRow(r1), c1)}:${cellName(st().dataRow(r2), c2)}`;
  const value = editing ? editing.value : st().displayRaw();

  const close = () => setOpen(null);
  const then = (fn) => () => {
    setOpen(null);
    fn();
  };
  const type = () => inputRef.current?.focus();
  const commit = () => {
    st().commitEdit();
    inputRef.current?.blur();
  };
  const cancel = () => {
    st().cancelEdit();
    inputRef.current?.blur();
  };
  const insertFunction = (name) => {
    const fn = `${localName(name, sheet.lang)}(`;
    const cur = st().editing?.value ?? '';
    const next = cur.startsWith('=') ? cur + fn : `=${fn}`;
    if (st().editing) st().setEditValue(next);
    else st().startEdit('full', next, 'bar');
    setOpen(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      el?.focus();
      el?.setSelectionRange(next.length, next.length);
    });
  };
  const sizeStep = (d) => {
    const i = sizes.indexOf(size);
    const v = sizes[Math.max(0, Math.min(sizes.length - 1, i + d))];
    st().setStyle({ size: v === defaults.size ? null : v });
  };

  return (
    <>
      <TopActions>
        <TopButton icon={Undo2} label={t('doc.undo')} disabled={!undoStack.length} onClick={() => st().undo()} />
        <TopButton icon={Redo2} label={t('doc.redo')} disabled={!redoStack.length} onClick={() => st().redo()} />
        {editing && <TopButton icon={Check} label={t('phone.done')} onClick={commit} className="text-brand-dark dark:text-brand" />}
      </TopActions>

      {/* Entry bar, above the action bar (and the keyboard). */}
      <div className="no-print flex h-14 shrink-0 items-center gap-2 border-t border-neutral-200 bg-white px-2 dark:border-neutral-800 dark:bg-neutral-950" style={inset ? { transform: `translateY(${-inset}px)` } : undefined}>
        <span className="w-14 shrink-0 truncate text-center font-mono text-xs font-semibold muted" aria-label={t('sheet.name-box')}>
          {address}
        </span>
        <input
          id={PHONE_ENTRY_ID}
          ref={inputRef}
          value={value}
          enterKeyHint="done"
          onFocus={() => {
            if (!st().editing) st().startEdit('full', st().displayRaw(), 'bar');
          }}
          onChange={(e) => {
            if (!st().editing) st().startEdit('full', e.target.value, 'bar');
            else st().setEditValue(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              st().commitEdit('enter');
            } else if (e.key === 'Escape') cancel();
          }}
          onBlur={() => {
            if (useSheetStore.getState().editing?.origin === 'bar') st().commitEdit();
          }}
          aria-label={t('sheet.formula-bar')}
          placeholder={t('phone.sheet.type')}
          spellCheck={false}
          autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-xl border border-neutral-300 bg-transparent px-3 text-base dark:border-neutral-700"
        />
        {editing ? (
          <>
            <button type="button" className="icon-btn h-11 w-11 shrink-0" aria-label={t('file.cancel')} title={t('file.cancel')} onMouseDown={(e) => e.preventDefault()} onClick={cancel}>
              <X size={20} aria-hidden />
            </button>
            <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-dark text-white" aria-label={t('phone.done')} title={t('phone.done')} onMouseDown={(e) => e.preventDefault()} onClick={commit}>
              <Check size={20} aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      <ActionBar>
        <Action text="Aa" label={t('phone.format')} active={open === 'format'} onClick={() => setOpen('format')} />
        <Action icon={Sigma} label={t('phone.sheet.functions')} active={open === 'functions'} onClick={() => setOpen('functions')} />
        <Action icon={ArrowDownAZ} label={t('phone.sheet.data')} active={open === 'data' || filtering} onClick={() => setOpen('data')} />
        <Action icon={Plus} label={t('doc.insert')} active={open === 'insert'} onClick={() => setOpen('insert')} />
        <Action icon={Keyboard} label={t('phone.sheet.type-short')} onClick={type} />
      </ActionBar>

      <Sheet
        open={open === 'format'}
        title={`${t('phone.format')} · ${address}`}
        tabs={[
          { id: 'text', label: t('phone.tab.text') },
          { id: 'cell', label: t('phone.tab.cell') },
          { id: 'number', label: t('phone.tab.number') },
        ]}
        onClose={close}
      >
        {(tab) =>
          tab === 'text' ? (
            <>
              <Seg
                items={[
                  { id: 'b', icon: Bold, label: t('doc.bold'), active: !!s.bold, onClick: () => toggle('bold') },
                  { id: 'i', icon: Italic, label: t('doc.italic'), active: !!s.italic, onClick: () => toggle('italic') },
                  { id: 'u', icon: Underline, label: t('doc.underline'), active: !!s.underline, onClick: () => toggle('underline') },
                  { id: 's', icon: Strikethrough, label: t('doc.strike'), active: !!s.strike, onClick: () => toggle('strike') },
                ]}
              />
              <Row label={t('doc.font')}>
                <Picker value={font} onChange={(v) => st().setStyle({ font: v === defaults.font ? null : v })} label={t('doc.font')} options={fonts.map((x) => ({ value: x, label: x }))} />
              </Row>
              <Row label={t('doc.font-size')}>
                <Stepper value={size} onMinus={() => sizeStep(-1)} onPlus={() => sizeStep(1)} minusLabel={t('phone.smaller')} plusLabel={t('phone.larger')} />
              </Row>
              <SheetLabel>{t('doc.text-color')}</SheetLabel>
              <Swatches colors={BASE} value={s.color} noneLabel={t('doc.color-auto')} customLabel={t('doc.color-custom')} onPick={(c) => st().setStyle({ color: c })} />
            </>
          ) : tab === 'cell' ? (
            <>
              <SheetLabel>{t('sheet.fill')}</SheetLabel>
              <Swatches colors={FILLS} value={s.bg} noneLabel={t('doc.highlight-none')} customLabel={t('doc.color-custom')} onPick={(c) => st().setStyle({ bg: c })} />
              <SheetLabel>{t('doc.align')}</SheetLabel>
              <Seg
                items={[
                  { id: 'l', icon: AlignLeft, label: t('doc.align.left'), active: s.align === 'left', onClick: () => st().setStyle({ align: s.align === 'left' ? null : 'left' }) },
                  { id: 'c', icon: AlignCenter, label: t('doc.align.center'), active: s.align === 'center', onClick: () => st().setStyle({ align: s.align === 'center' ? null : 'center' }) },
                  { id: 'r', icon: AlignRight, label: t('doc.align.right'), active: s.align === 'right', onClick: () => st().setStyle({ align: s.align === 'right' ? null : 'right' }) },
                  { id: 'vt', icon: ArrowUpToLine, label: t('sheet.valign.top'), active: s.valign === 'top', onClick: () => st().setStyle({ valign: 'top' }) },
                  { id: 'vm', icon: FoldVertical, label: t('sheet.valign.middle'), active: s.valign === 'middle', onClick: () => st().setStyle({ valign: 'middle' }) },
                  { id: 'vb', icon: ArrowDownToLine, label: t('sheet.valign.bottom'), active: !s.valign, onClick: () => st().setStyle({ valign: null }) },
                ]}
              />
              <Row label={t('sheet.borders')}>
                <Picker
                  value=""
                  onChange={(m) => m && (m === 'thick-bottom' ? st().setBorders('bottom', '1.75pt solid #000000') : st().setBorders(m))}
                  label={t('sheet.borders')}
                  options={[{ value: '', label: '…' }, ...['all', 'outer', 'inner', 'top', 'bottom', 'left', 'right', 'thick-bottom', 'none'].map((m) => ({ value: m, label: t(`sheet.border.${m}`) }))]}
                />
              </Row>
              <div className="mt-3">
                <Tiles
                  items={[
                    { id: 'wrap', icon: WrapText, label: t('sheet.wrap'), active: !!s.wrap, onClick: () => toggle('wrap') },
                    { id: 'merge', icon: TableCellsMerge, label: merged ? t('sheet.unmerge') : t('sheet.merge'), active: merged, disabled: filtering || (!merged && single), onClick: () => st().toggleMerge() },
                    { id: 'cond', icon: Highlighter, label: t('sheet.cond.title'), onClick: then(() => st().openDialog('cond')) },
                    { id: 'clear', icon: Eraser, label: t('sheet.clear-format'), onClick: () => st().clearFormat() },
                  ]}
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                {FORMATS.map((f) => (
                  <button key={f} type="button" className={`h-12 rounded-xl px-2 text-sm ${format === f ? 'bg-brand/15 font-semibold text-brand-dark dark:text-brand' : 'bg-neutral-100 dark:bg-neutral-800'}`} onClick={() => st().setFormat(f)}>
                    {t(`sheet.format.${f}`)}
                  </button>
                ))}
              </div>
              {hasDecimals(format) && (
                <Row label={t('phone.sheet.decimals')}>
                  <Stepper value={dec} onMinus={() => dec > 0 && st().stepDecimals(-1, dec)} onPlus={() => st().stepDecimals(1, dec)} minusLabel={t('sheet.dec-less')} plusLabel={t('sheet.dec-more')} />
                </Row>
              )}
            </>
          )
        }
      </Sheet>

      <Sheet open={open === 'functions'} title={t('phone.sheet.functions')} onClose={close}>
        <div className="grid grid-cols-3 gap-2">
          {FUNCTIONS.map((name) => (
            <button key={name} type="button" className="h-12 rounded-xl bg-neutral-100 font-mono text-sm dark:bg-neutral-800" onClick={() => insertFunction(name)}>
              {localName(name, sheet.lang)}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm muted">{t('phone.sheet.functions-hint')}</p>
      </Sheet>

      <Sheet open={open === 'data'} title={t('phone.sheet.data')} onClose={close}>
        <Tiles
          items={[
            { id: 'asc', icon: ArrowDownAZ, label: t('sheet.sort-asc'), disabled: filtering, onClick: then(() => st().sort(sel.c, 1)) },
            { id: 'desc', icon: ArrowUpZA, label: t('sheet.sort-desc'), disabled: filtering, onClick: then(() => st().sort(sel.c, -1)) },
            filtering
              ? { id: 'nofilter', icon: FilterX, label: t('sheet.filter-clear'), active: true, onClick: then(() => st().setFilter(filter.col, '')) }
              : { id: 'filter', icon: Filter, label: t('sheet.filter'), onClick: then(() => st().openFilterPrompt(sel.c)) },
            { id: 'cond', icon: Highlighter, label: t('sheet.cond.title'), onClick: then(() => st().openDialog('cond')) },
          ]}
        />
        <SheetLabel>{t('sheet.freeze')}</SheetLabel>
        <Tiles
          items={[
            { id: 'row', icon: Snowflake, label: t('sheet.freeze.first-row'), onClick: () => st().setFreeze(1, sheet.freeze?.cols || 0) },
            { id: 'col', icon: Snowflake, label: t('sheet.freeze.first-col'), onClick: () => st().setFreeze(sheet.freeze?.rows || 0, 1) },
            { id: 'at', icon: Snowflake, label: t('sheet.freeze.at', { cell: `${colName(sel.c)}${dr + 1}` }), disabled: filtering || (sel.r === 0 && sel.c === 0), onClick: () => st().setFreeze(sel.r, sel.c) },
            { id: 'none', icon: Snowflake, label: t('sheet.freeze.none'), disabled: !sheet.freeze?.rows && !sheet.freeze?.cols, onClick: () => st().setFreeze(0, 0) },
          ]}
        />
      </Sheet>

      <Sheet open={open === 'insert'} title={t('doc.insert')} onClose={close}>
        <SheetLabel>{t('sheet.rows-cols')}</SheetLabel>
        <Tiles
          items={[
            { id: 'ra', icon: Rows3, label: t('sheet.insert-row-above'), disabled: filtering, onClick: () => st().insertRows(st().dataRow(r1), 1) },
            { id: 'rb', icon: Rows3, label: t('sheet.insert-row-below'), disabled: filtering, onClick: () => st().insertRows(st().dataRow(r2) + 1, 1) },
            { id: 'cl', icon: Columns3, label: t('sheet.insert-col-left'), disabled: filtering, onClick: () => st().insertCols(c1, 1) },
            { id: 'cr', icon: Columns3, label: t('sheet.insert-col-right'), disabled: filtering, onClick: () => st().insertCols(c2 + 1, 1) },
            { id: 'dr', icon: Trash2, label: t(r2 > r1 ? 'sheet.delete-rows' : 'sheet.delete-row', { count: r2 - r1 + 1 }), danger: true, disabled: filtering, onClick: () => st().deleteRows(st().dataRow(r1), r2 - r1 + 1) },
            { id: 'dc', icon: Trash2, label: t(c2 > c1 ? 'sheet.delete-cols' : 'sheet.delete-col', { count: c2 - c1 + 1 }), danger: true, disabled: filtering, onClick: () => st().deleteCols(c1, c2 - c1 + 1) },
          ]}
        />
        <SheetLabel>{t('sheet.chart')}</SheetLabel>
        <Tiles
          items={[
            ['bar', BarChart3],
            ['barh', ChartBar],
            ['line', ChartLine],
            ['area', ChartArea],
            ['pie', ChartPie],
          ].map(([k, icon]) => ({ id: k, icon, label: t(`sheet.chart.${k}`), disabled: filtering, onClick: then(() => st().insertChart(k)) }))}
        />
        <SheetLabel>{t('phone.other')}</SheetLabel>
        <Tiles
          items={[
            { id: 'media', icon: Shapes, label: t('media.insert'), disabled: filtering, onClick: then(() => openMedia((m) => st().insertImage(m), { caption: false })) },
            { id: 'map', icon: MapIcon, label: t('embed.map.new'), disabled: filtering, onClick: then(() => st().editMap()) },
            { id: 'map2', icon: MapIcon, label: t('embed.map.existing'), disabled: filtering, onClick: then(() => st().insertExistingMap()) },
            { id: 'print', icon: Printer, label: t('sheet.page.title'), onClick: then(() => st().openDialog('page')) },
          ]}
        />
      </Sheet>
    </>
  );
}
