/**
 * State of the open workbook. Every change goes through `commit` so it can be undone.
 * Selection coordinates are *view* rows (rows shown, after filtering) and columns of the
 * active sheet; `dataRow(v)` maps a view row to the sheet row.
 * Frozen rows (sheet.freeze.rows) are headers: kept out of sorting and filtering.
 */
import { create } from 'zustand';
import { useDocumentStore } from '../../core/documentStore';
import { canonicalize, localize, shiftFormula } from './model/formula/rewrite';
import { displayValue } from './model/values';
import { Sheet, mergeStyle, DEFAULT_ROW_H, DEFAULT_COL_W } from './model/engine';
import { rangeName } from './model/address';
import { newChartId } from './model/chart';
import { useEmbedStore } from '../embeds/embedStore';
import { chooseExistingMap } from '../embeds/existingMap';

export const ROW_H = DEFAULT_ROW_H;
export const DEFAULT_W = DEFAULT_COL_W;
export const MAX_COL = 18277;
const MAX_HISTORY = 100;
const MAX_STYLED_CELLS = 2_000_000;

const markDirty = () => useDocumentStore.getState().markDirty();

/** What a layout change can touch on a sheet (cell values excluded). */
function layoutOf(sheet) {
  return {
    styles: sheet.styles.map((row) => row && row.slice()),
    colStyles: sheet.colStyles.slice(),
    colFormats: sheet.colFormats.slice(),
    colWidths: { ...sheet.colWidths },
    rowHeights: { ...sheet.rowHeights },
    merges: sheet.merges.slice(),
    freeze: { ...sheet.freeze },
    cond: sheet.cond.slice(),
    charts: sheet.charts.slice(),
    print: sheet.print,
    tabColor: sheet.tabColor,
    hidden: sheet.hidden,
  };
}
function restoreLayout(sheet, layout) {
  Object.assign(sheet, {
    ...layout,
    styles: layout.styles.map((row) => row && row.slice()),
    colStyles: layout.colStyles.slice(),
    colFormats: layout.colFormats.slice(),
    colWidths: { ...layout.colWidths },
    rowHeights: { ...layout.rowHeights },
    merges: layout.merges.slice(),
    freeze: { ...layout.freeze },
    cond: layout.cond.slice(),
    charts: layout.charts.slice(),
  });
  sheet.invalidate();
}

/** Copy of a sheet (Duplicate). */
export function cloneSheet(sheet, name) {
  const s = new Sheet({ name, rows: sheet.rows.map((r) => r.slice()) });
  restoreLayout(s, layoutOf(sheet));
  s.charts = s.charts.map((ch) => ({ ...ch, id: newChartId() }));
  return s;
}

const MAP_WIDTH = 640;

/** Size of an image (its data URL), for a map placed on the sheet. */
const naturalSize = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 500 });
    img.onerror = () => resolve({ w: 800, h: 500 });
    img.src = src;
  });

export const useSheetStore = create((set, get) => ({
  book: null,
  sheet: null, // active sheet
  version: 0, // bumps on every change: components re-render from it
  file: null, // { meta, width } of an opened CSV
  sel: { r: 0, c: 0, r2: 0, c2: 0 }, // r,c = active cell; r2,c2 = opposite corner
  editing: null, // { value, mode: 'quick' | 'full', origin: 'cell' | 'bar' }
  filter: null, // { col, text }
  view: null, // data rows shown while filtering
  undoStack: [],
  redoStack: [],
  chartSel: null, // id of the selected chart
  dialog: null, // 'cond' | 'page' | 'chart' | 'rename'
  tabAnchor: null, // column where a run of Tab entries started: Enter goes back to it
  filterPrompt: null, // column whose filter dialog is open
  sheetSel: {}, // uid → selection, restored when coming back to a sheet

  init(state) {
    const book = state.book;
    set({
      sel: { r: 0, c: 0, r2: 0, c2: 0 },
      editing: null,
      filter: null,
      view: null,
      undoStack: [],
      redoStack: [],
      chartSel: null,
      dialog: null,
      sheetSel: {},
      ...state,
      sheet: book.sheets[Math.min(book.active || 0, book.sheets.length - 1)],
      version: get().version + 1,
    });
  },

  /** Rows kept out of sorting and filtering. */
  headerRows() {
    return get().sheet.freeze?.rows || 0;
  },

  dataRow(v) {
    const { view } = get();
    return view ? view[v] ?? -1 : v;
  },

  viewRowCount() {
    const { sheet, view } = get();
    if (view) return view.length;
    const used = sheet.usedRange.rows;
    const charts = sheet.charts.reduce((n, ch) => Math.max(n, ch.anchor.r + 20), 0);
    return Math.max(used + 50, charts, 100);
  },

  colCountShown() {
    const { sheet } = get();
    const charts = sheet.charts.reduce((n, ch) => Math.max(n, ch.anchor.c + 8), 0);
    return Math.max(sheet.usedRange.cols + 5, charts, 26);
  },

  bump() {
    set({ version: get().version + 1 });
  },

  /** Run a change and record how to undo it. */
  commit(redo, undo) {
    const sheet = get().sheet;
    redo();
    const undoStack = [...get().undoStack, { redo, undo, sheet }].slice(-MAX_HISTORY);
    set({ undoStack, redoStack: [], version: get().version + 1 });
    markDirty();
  },

  /** After undo/redo: show the sheet the change was made on. */
  showSheetOf(op) {
    const { book, sheet } = get();
    if (op.sheet && op.sheet !== sheet && book.sheets.includes(op.sheet)) get().switchSheet(book.sheets.indexOf(op.sheet));
    else if (!book.sheets.includes(sheet)) get().switchSheet(Math.min(book.active, book.sheets.length - 1));
  },

  undo() {
    const { undoStack, redoStack } = get();
    const op = undoStack[undoStack.length - 1];
    if (!op) return;
    op.undo();
    set({ undoStack: undoStack.slice(0, -1), redoStack: [...redoStack, op], version: get().version + 1, editing: null });
    get().showSheetOf(op);
    markDirty();
  },

  redo() {
    const { undoStack, redoStack } = get();
    const op = redoStack[redoStack.length - 1];
    if (!op) return;
    op.redo();
    set({ redoStack: redoStack.slice(0, -1), undoStack: [...undoStack, op], version: get().version + 1, editing: null });
    get().showSheetOf(op);
    markDirty();
  },

  /** A change of layout (styles, merges, sizes, charts…) of the active sheet, undoable as one step. */
  editLayout(fn) {
    const { sheet } = get();
    const before = layoutOf(sheet);
    let after = null;
    get().commit(
      () => {
        if (after) restoreLayout(sheet, after);
        else {
          fn(sheet);
          sheet.invalidate();
          after = layoutOf(sheet);
        }
      },
      () => restoreLayout(sheet, before)
    );
  },

  // ---- Sheets ----

  switchSheet(index) {
    const { book, sheet, sel, sheetSel } = get();
    const next = book.sheets[index];
    if (!next) return;
    if (get().editing) get().commitEdit();
    const saved = { ...sheetSel, [sheet.uid]: sel };
    book.active = index;
    set({
      sheet: next,
      sel: saved[next.uid] || { r: 0, c: 0, r2: 0, c2: 0 },
      sheetSel: saved,
      filter: null,
      view: null,
      chartSel: null,
      editing: null,
      version: get().version + 1,
    });
  },

  /** Undoable change to the list of sheets (formulas of the whole book restored on undo). */
  editBook(redoFn, undoFn) {
    const { book } = get();
    const snapshot = book.sheets[0].snapshotFormulas();
    const active = book.active;
    get().commit(redoFn, () => {
      undoFn();
      book.sheets[0]?.restoreFormulas(snapshot);
      book.active = Math.min(active, book.sheets.length - 1);
    });
    get().switchSheet(book.active);
  },

  addSheet(baseName) {
    const { book } = get();
    const index = book.active + 1;
    const sheet = new Sheet({ name: book.uniqueName(baseName) });
    get().editBook(
      () => {
        book.attach(sheet, index);
        book.active = index;
      },
      () => book.sheets.splice(book.sheets.indexOf(sheet), 1)
    );
  },

  duplicateSheet(index, copyName) {
    const { book } = get();
    const src = book.sheets[index];
    let name = `${src.name} (${copyName})`;
    for (let n = 2; book.byName(name); n += 1) name = `${src.name} (${copyName} ${n})`;
    const copy = cloneSheet(src, name);
    get().editBook(
      () => {
        book.attach(copy, index + 1);
        book.active = index + 1;
      },
      () => book.sheets.splice(book.sheets.indexOf(copy), 1)
    );
  },

  removeSheet(index) {
    const { book } = get();
    if (book.sheets.length <= 1) return;
    const sheet = book.sheets[index];
    get().editBook(
      () => {
        book.removeSheet(sheet);
        book.active = Math.min(index, book.sheets.length - 1);
      },
      () => book.attach(sheet, index)
    );
  },

  renameSheet(index, name) {
    const { book } = get();
    const sheet = book.sheets[index];
    const old = sheet.name;
    if (!name || name === old) return;
    get().editBook(
      () => book.renameSheet(sheet, name),
      () => book.renameSheet(sheet, old)
    );
  },

  moveSheet(index, to) {
    const { book } = get();
    if (to < 0 || to >= book.sheets.length || to === index) return;
    const sheet = book.sheets[index];
    get().editBook(
      () => {
        book.moveSheet(sheet, to);
        book.active = to;
      },
      () => book.moveSheet(sheet, index)
    );
  },

  setTabColor(index, color) {
    const { book } = get();
    const sheet = book.sheets[index];
    const old = sheet.tabColor;
    get().commit(
      () => (sheet.tabColor = color),
      () => (sheet.tabColor = old)
    );
  },

  // ---- Cells ----

  /** Value typed by the user (in the UI language) into view cell (r, c). */
  setInput(r, c, input) {
    const { sheet } = get();
    const raw = input[0] === '=' ? canonicalize(input, sheet.lang) : input;
    get().writeBlock(r, c, [[raw]]);
  },

  /** Raw text of the active cell as the user edits it (formulas in the UI language). */
  displayRaw() {
    const { sheet, sel } = get();
    const dr = get().dataRow(sel.r);
    return dr < 0 ? '' : localize(sheet.raw(dr, sel.c), sheet.lang);
  },

  /** Write a block of raw values with its top-left at view cell (r, c). */
  writeBlock(r, c, grid) {
    get().writeBlocks([{ r, c, grid }]);
  },

  /** Several blocks in one undoable step (cut + paste). */
  writeBlocks(blocks) {
    const { sheet } = get();
    const changes = [];
    const seen = new Set();
    for (const { r, c, grid } of blocks) {
      grid.forEach((row, i) => {
        const dr = get().dataRow(r + i);
        if (dr < 0) return;
        row.forEach((raw, j) => {
          const key = `${dr},${c + j}`;
          const before = sheet.raw(dr, c + j);
          // A later block wins over an earlier one on the same cell; "before" stays the original.
          const prev = seen.has(key) ? changes.findIndex((ch) => ch[0] === dr && ch[1] === c + j) : -1;
          if (prev >= 0) changes[prev][3] = raw;
          else if (before !== raw) {
            changes.push([dr, c + j, before, raw]);
            seen.add(key);
          }
        });
      });
    }
    if (!changes.length) return;
    const apply = (idx) => {
      for (const ch of changes) sheet.put(ch[0], ch[1], ch[idx]);
      sheet.trimRows();
      sheet.invalidate();
    };
    get().commit(
      () => apply(3),
      () => apply(2)
    );
  },

  /** Clear every cell of the selection. */
  clearSelection() {
    const { r1, c1, r2, c2 } = get().range();
    const { sheet } = get();
    const rows = Math.min(r2, get().viewRowCount() - 1) - r1 + 1;
    const cols = Math.min(c2, sheet.colCount - 1) - c1 + 1;
    if (rows <= 0 || cols <= 0) return;
    get().writeBlock(r1, c1, Array.from({ length: rows }, () => Array(cols).fill('')));
  },

  /** Copy the first row (down) or column (right) of the selection over the rest, shifting formulas. */
  fill(direction) {
    const { r1, c1, r2, c2 } = get().range();
    const { sheet } = get();
    const grid = [];
    for (let r = r1; r <= r2; r += 1) {
      const row = [];
      for (let c = c1; c <= c2; c += 1) {
        const [sr, sc] = direction === 'down' ? [r1, c] : [r, c1];
        const raw = sheet.raw(get().dataRow(sr), sc);
        const dr = get().dataRow(r) - get().dataRow(sr);
        row.push(raw[0] === '=' ? shiftFormula(raw, dr, c - sc) : raw);
      }
      grid.push(row);
    }
    get().writeBlock(r1, c1, grid);
  },

  // ---- Formatting ----

  /** Is the selection made of whole columns? */
  wholeCols() {
    const { r1, r2 } = get().range();
    return !get().view && r1 === 0 && r2 >= get().viewRowCount() - 1;
  },

  wholeRows() {
    const { c1, c2 } = get().range();
    return c1 === 0 && c2 >= get().colCountShown() - 1;
  },

  /** Data cells of the selection, clipped to what is used (whole rows/columns). */
  forEachSelected(fn) {
    const { sheet } = get();
    const { r1, c1, r2, c2 } = get().range();
    const used = sheet.usedRange;
    const lastR = get().wholeCols() ? Math.max(used.rows, sheet.styles.length) - 1 : r2;
    const lastC = get().wholeRows() ? Math.max(used.cols, ...sheet.styles.map((row) => row?.length || 0)) - 1 : c2;
    if ((lastR - r1 + 1) * (lastC - c1 + 1) > MAX_STYLED_CELLS) return;
    for (let r = r1; r <= lastR; r += 1) {
      const dr = get().dataRow(r);
      if (dr < 0) continue;
      for (let c = c1; c <= lastC; c += 1) fn(dr, c);
    }
  },

  /** Patch the style of the selection ({ bold: true }, { bg: null }…). Whole columns: column style. */
  setStyle(patch) {
    const { c1, c2 } = get().range();
    const whole = get().wholeCols();
    get().editLayout((sheet) => {
      if (whole) for (let c = c1; c <= c2; c += 1) sheet.colStyles[c] = mergeStyle(sheet.colStyles[c], patch) || undefined;
      get().forEachSelected((r, c) => {
        const own = sheet.cellStyle(r, c);
        if (!whole || own) {
          // Whole columns: a cell keeps only what the patch does not change.
          const next = whole ? mergeStyle(own, Object.fromEntries(Object.keys(patch).map((k) => [k, null]))) : mergeStyle(own, patch);
          if (next !== own) sheet.setCellStyle(r, c, next);
        }
      });
    });
  },

  /** Clear the formatting of the selection (notes and validations stay). */
  clearFormat() {
    const { c1, c2 } = get().range();
    const whole = get().wholeCols();
    get().editLayout((sheet) => {
      if (whole) for (let c = c1; c <= c2; c += 1) sheet.colStyles[c] = undefined;
      get().forEachSelected((r, c) => {
        const own = sheet.cellStyle(r, c);
        if (!own) return;
        const keep = {};
        if (own.note) keep.note = own.note;
        if (own.validation) keep.validation = own.validation;
        sheet.setCellStyle(r, c, Object.keys(keep).length ? keep : null);
      });
      if (whole) for (let c = c1; c <= c2; c += 1) if (sheet.colFormats[c]) sheet.colFormats[c] = 'auto';
    });
  },

  /** Number format of the selection. */
  setFormat(format) {
    get().setStyle({ fmt: format === 'auto' ? null : format, dec: null });
    // Column formats of CSV files give way to the cell format.
    const { c1, c2 } = get().range();
    const { sheet } = get();
    if (get().wholeCols()) for (let c = c1; c <= c2; c += 1) if (sheet.colFormats[c] && sheet.colFormats[c] !== 'auto') sheet.colFormats[c] = 'auto';
  },

  /** One more (+1) or one fewer (-1) decimal. */
  stepDecimals(delta, current) {
    get().setStyle({ dec: Math.max(0, Math.min(10, current + delta)) });
  },

  /** Borders: mode = all | outer | inner | none | top | bottom | left | right */
  setBorders(mode, line = '0.74pt solid #000000') {
    const { r1, c1 } = get().range();
    const rg = get().range();
    const r2 = get().wholeCols() ? Math.max(r1, get().sheet.usedRange.rows - 1) : rg.r2;
    const c2 = get().wholeRows() ? Math.max(c1, get().sheet.usedRange.cols - 1) : rg.c2;
    const side = { top: 'bt', bottom: 'bb', left: 'bl', right: 'br' }[mode];
    get().editLayout((sheet) => {
      for (let r = r1; r <= r2; r += 1) {
        const dr = get().dataRow(r);
        if (dr < 0) continue;
        for (let c = c1; c <= c2; c += 1) {
          const edge = { bt: r === r1, bb: r === r2, bl: c === c1, br: c === c2 };
          const p = {};
          for (const k of ['bt', 'bb', 'bl', 'br']) {
            if (mode === 'all') p[k] = line;
            else if (mode === 'none') p[k] = null;
            else if (mode === 'outer') {
              if (edge[k]) p[k] = line;
            } else if (mode === 'inner') {
              if (!edge[k]) p[k] = line;
            } else if (side === k && edge[k]) p[k] = line;
          }
          if (Object.keys(p).length) sheet.setCellStyle(dr, c, mergeStyle(sheet.cellStyle(dr, c), p));
        }
      }
    });
  },

  /** Merge the selection, or split the merged cells it touches. */
  toggleMerge() {
    const { sheet, view } = get();
    if (view) return;
    const { r1, c1, r2, c2 } = get().range();
    const touched = sheet.merges.filter((m) => m.r1 <= r2 && m.r2 >= r1 && m.c1 <= c2 && m.c2 >= c1);
    if (touched.length) {
      get().editLayout((s) => {
        s.merges = s.merges.filter((m) => !touched.includes(m));
      });
      return;
    }
    if (r1 === r2 && c1 === c2) return;
    get().editLayout((s) => {
      s.merges = [...s.merges, { r1, c1, r2, c2 }];
    });
    set({ sel: { r: r1, c: c1, r2, c2 } });
  },

  setColWidth(c, px, live = false) {
    const { sheet } = get();
    const w = Math.max(16, Math.round(px));
    if (live) {
      sheet.colWidths[c] = w;
      set({ version: get().version + 1 });
      return;
    }
    get().editLayout((s) => {
      s.colWidths[c] = w;
    });
  },

  setRowHeight(r, px, live = false) {
    const { sheet } = get();
    const h = Math.max(8, Math.round(px));
    if (live) {
      sheet.rowHeights[r] = h;
      set({ version: get().version + 1 });
      return;
    }
    get().editLayout((s) => {
      if (Math.abs(h - DEFAULT_ROW_H) < 1) delete s.rowHeights[r];
      else s.rowHeights[r] = h;
    });
  },

  /** End of a live resize: one undo step from `before` (layout taken when the drag started). */
  commitResize(before) {
    const { sheet } = get();
    const after = layoutOf(sheet);
    get().commit(
      () => restoreLayout(sheet, after),
      () => restoreLayout(sheet, before)
    );
  },

  layoutSnapshot() {
    return layoutOf(get().sheet);
  },

  setFreeze(rows, cols) {
    get().editLayout((s) => {
      s.freeze = { rows: Math.max(0, rows), cols: Math.max(0, cols) };
    });
  },

  setPrint(print) {
    get().editLayout((s) => {
      s.print = print;
    });
  },

  setCond(cond) {
    get().editLayout((s) => {
      s.cond = cond.map(({ _r, ...rule }) => rule);
    });
  },

  // ---- Charts ----

  insertChart(type = 'bar') {
    const { sheet } = get();
    const { r1, c1, c2 } = get().range();
    const rg = get().range();
    const r2 = get().wholeCols() ? Math.max(r1, sheet.usedRange.rows - 1) : rg.r2;
    const range = rangeName({ r1: get().dataRow(r1), c1, r2: get().dataRow(Math.min(r2, get().viewRowCount() - 1)), c2: Math.min(c2, Math.max(c1, sheet.colCount - 1)) });
    const chart = { id: newChartId(), type, range, title: '', anchor: { r: Math.max(get().dataRow(r1), get().headerRows()), c: Math.max(c2 + 1, sheet.colCount), dx: 12, dy: 0 }, w: 480, h: 288, legend: true };
    get().editLayout((s) => {
      s.charts = [...s.charts, chart];
    });
    set({ chartSel: chart.id, dialog: 'chart' });
  },

  /** Library media placed on the sheet (an image among the charts: same moving, sizing, undo). */
  insertImage(m, at = null) {
    if (get().editing) get().commitEdit();
    const { sel } = get();
    const anchor = at || { r: Math.min(sel.r, sel.r2 ?? sel.r), c: Math.min(sel.c, sel.c2 ?? sel.c), dx: 4, dy: 4 };
    const image = { id: newChartId(), type: 'image', src: m.src, alt: m.label || '', anchor, w: m.width, h: m.height };
    get().editLayout((s) => {
      s.charts = [...s.charts, image];
    });
    set({ chartSel: image.id });
    return image;
  },

  /**
   * Map editor for a map placed on the sheet: a new map (empty, or copied from `from` = { data, alt })
   * at the selected cell, or the given one. The map lives among the charts as a picture.
   */
  editMap(chart = null, from = null) {
    if (get().editing) get().commitEdit();
    const { sel } = get();
    const anchor = { r: Math.min(sel.r, sel.r2 ?? sel.r), c: Math.min(sel.c, sel.c2 ?? sel.c), dx: 4, dy: 4 };
    useEmbedStore.getState().editMapWith(
      chart ? { src: chart.src, alt: chart.alt, data: chart.data } : from,
      async (r) => {
        if (chart) return get().updateChart(chart.id, { src: r.src, alt: r.alt, data: r.data });
        const n = await naturalSize(r.src);
        const k = Math.min(1, MAP_WIDTH / n.w);
        const map = { id: newChartId(), type: 'map', src: r.src, alt: r.alt, data: r.data, anchor, w: Math.round(n.w * k), h: Math.round(n.h * k) };
        get().editLayout((s) => {
          s.charts = [...s.charts, map];
        });
        set({ chartSel: map.id });
      },
      !chart
    );
  },

  /** A new placed map that starts as a copy of an existing map (recent map or file). */
  insertExistingMap() {
    chooseExistingMap((attrs) => get().editMap(null, attrs));
  },

  updateChart(id, patch, live = false) {
    const { sheet } = get();
    if (live) {
      sheet.charts = sheet.charts.map((ch) => (ch.id === id ? { ...ch, ...patch } : ch));
      set({ version: get().version + 1 });
      return;
    }
    get().editLayout((s) => {
      s.charts = s.charts.map((ch) => (ch.id === id ? { ...ch, ...patch } : ch));
    });
  },

  deleteChart(id) {
    get().editLayout((s) => {
      s.charts = s.charts.filter((ch) => ch.id !== id);
    });
    set({ chartSel: null, dialog: get().dialog === 'chart' ? null : get().dialog });
  },

  selectChart(id) {
    if (get().editing) get().commitEdit();
    set({ chartSel: id });
  },

  // ---- Structure (disabled while filtering: view rows would no longer match) ----

  structural(redo, undoStructure) {
    const { sheet } = get();
    const snapshot = sheet.snapshotFormulas();
    const before = layoutOf(sheet);
    get().commit(redo, () => {
      undoStructure();
      sheet.restoreFormulas(snapshot);
      restoreLayout(sheet, before);
    });
  },

  insertRows(at, count = 1) {
    const { sheet } = get();
    get().structural(
      () => sheet.insertRows(at, count),
      () => sheet.deleteRows(at, count)
    );
  },

  deleteRows(at, count = 1) {
    const { sheet } = get();
    let removed = [];
    get().structural(
      () => {
        removed = sheet.deleteRows(at, count);
      },
      () => sheet.spliceRows(at, 0, removed.length ? removed : [])
    );
  },

  insertCols(at, count = 1) {
    const { sheet } = get();
    get().structural(
      () => sheet.insertCols(at, count),
      () => sheet.deleteCols(at, count)
    );
  },

  deleteCols(at, count = 1) {
    const { sheet } = get();
    let removed = null;
    get().structural(
      () => {
        removed = sheet.deleteCols(at, count);
      },
      () => sheet.spliceCols(at, 0, removed)
    );
  },

  sort(col, dir) {
    const { sheet } = get();
    const r1 = get().headerRows();
    let order = null;
    get().structural(
      () => {
        order = sheet.sortRows(r1, sheet.rowCount - 1, col, dir);
      },
      () => order && sheet.unpermuteRows(r1, order)
    );
  },

  // ---- Filtering ----

  setFilter(col, text) {
    const { sheet } = get();
    const head = get().headerRows();
    if (!text) {
      set({ filter: null, view: null, sel: { r: 0, c: col, r2: 0, c2: col }, version: get().version + 1 });
      return;
    }
    const needle = text.toLocaleLowerCase(sheet.lang);
    const view = [];
    for (let r = 0; r < sheet.rowCount; r += 1) {
      if (r < head) {
        view.push(r);
        continue;
      }
      const shown = displayValue(sheet.cell(r, col), sheet.numFmt(r, col), sheet.lang, sheet.style(r, col)?.dec);
      if (shown.toLocaleLowerCase(sheet.lang).includes(needle)) view.push(r);
    }
    set({ filter: { col, text }, view, sel: { r: 0, c: col, r2: 0, c2: col }, version: get().version + 1 });
  },

  // ---- Selection ----

  /** Normalized selection rectangle (view coordinates). */
  range() {
    const { r, c, r2, c2 } = get().sel;
    return { r1: Math.min(r, r2), c1: Math.min(c, c2), r2: Math.max(r, r2), c2: Math.max(c, c2) };
  },

  select(r, c, extend = false) {
    const maxR = get().viewRowCount() - 1;
    r = Math.max(0, Math.min(r, maxR));
    c = Math.max(0, Math.min(c, MAX_COL));
    const { sel, sheet, view } = get();
    // A merged cell is selected whole.
    if (!extend && !view) {
      const m = sheet.mergeAt(r, c);
      if (m) {
        set({ sel: { r: m.r1, c: m.c1, r2: m.r2, c2: m.c2 }, tabAnchor: null, chartSel: null });
        return;
      }
    }
    set({ sel: extend ? { ...sel, r2: r, c2: c } : { r, c, r2: r, c2: c }, tabAnchor: null, chartSel: null });
  },

  /** Tab / Shift+Tab: move sideways, remembering where the row of entries started. */
  tab(dir) {
    const { sel, tabAnchor, sheet } = get();
    const anchor = tabAnchor ?? sel.c;
    const m = sheet.mergeAt(sel.r, sel.c);
    const from = m ? (dir > 0 ? m.c2 : m.c1) : sel.c;
    get().select(sel.r, from + dir);
    set({ tabAnchor: anchor });
  },

  /** Enter: next row, back to the column where Tab entries started. */
  enter(dir = 1) {
    const { sel, tabAnchor, sheet } = get();
    const m = sheet.mergeAt(sel.r, sel.c);
    const from = m ? (dir > 0 ? m.r2 : m.r1) : sel.r;
    get().select(from + dir, tabAnchor ?? sel.c);
  },

  /** Select a whole block (header clicks). */
  selectBlock(r, c, r2, c2) {
    set({ sel: { r, c, r2, c2 }, chartSel: null });
  },

  startEdit(mode, value, origin = 'cell') {
    set({ editing: { mode, value, origin }, chartSel: null });
  },

  setEditValue(value) {
    const { editing } = get();
    if (editing) set({ editing: { ...editing, value } });
  },

  cancelEdit() {
    set({ editing: null });
  },

  /** Commit the edit, then optionally move the active cell. */
  commitEdit(move = null) {
    const { editing, sel } = get();
    if (!editing) return;
    set({ editing: null });
    get().setInput(sel.r, sel.c, editing.value);
    if (move === 'tab' || move === 'shift-tab') get().tab(move === 'tab' ? 1 : -1);
    else if (move === 'enter' || move === 'shift-enter') get().enter(move === 'enter' ? 1 : -1);
    else if (move) get().select(sel.r + move[0], sel.c + move[1]);
  },

  openFilterPrompt(col) {
    set({ filterPrompt: col });
  },

  closeFilterPrompt() {
    set({ filterPrompt: null });
  },

  openDialog(dialog) {
    if (get().editing) get().commitEdit();
    set({ dialog });
  },
}));
