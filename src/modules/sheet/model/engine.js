/**
 * A sheet: a grid of raw strings, plus everything that describes how it looks — cell styles,
 * merged cells, column widths and row heights, frozen panes, conditional formats, charts and
 * print settings. Values are computed lazily and cached until the next change.
 * A sheet usually belongs to a Book (several sheets, references between them, named ranges).
 */
import { interpret, err } from './values';
import { parse } from './formula/parser';
import { evaluate, Range } from './formula/evaluate';
import { moveCols, moveRows, shiftFormula, transformRefs } from './formula/rewrite';
import { parseRangeName, rangeName } from './address';

const KEY = 32768; // > max columns (ZZZ = 18278)
const SHEET_KEY = 1e11;
let uids = 0;

export const DEFAULT_ROW_H = 22;
export const DEFAULT_COL_W = 100;

/** Style properties a cell can carry (all optional). */
export const STYLE_KEYS = ['font', 'size', 'bold', 'italic', 'underline', 'strike', 'color', 'bg', 'align', 'valign', 'wrap', 'indent', 'fmt', 'dec', 'bt', 'br', 'bb', 'bl'];

/** Patch a style: keys set to null/undefined/false-y defaults are removed. Returns null when empty. */
export function mergeStyle(base, patch) {
  const out = { ...(base || {}) };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v == null || v === '' || v === false) delete out[k];
    else out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

/** [a, b] after inserting (count > 0) or deleting (count < 0) lines at `at`; null if all deleted. */
export function shiftSpan(a, b, at, count) {
  if (count > 0) {
    if (a >= at) return [a + count, b + count];
    if (b >= at) return [a, b + count];
    return [a, b];
  }
  const end = at - count; // deleted lines: [at, end)
  if (b < at) return [a, b];
  if (a >= end) return [a + count, b + count];
  if (a >= at && b < end) return null;
  const na = a < at ? a : at;
  const nb = b >= end ? b + count : at - 1;
  return nb < na ? null : [na, nb];
}

/** Shift the integer keys of a sparse { index: value } object. */
function shiftKeys(obj, at, count) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const i = Number(k);
    if (i < at) out[i] = v;
    else if (count < 0 && i < at - count) continue;
    else out[i + count] = v;
  }
  return out;
}

/** A range string ("A1:C9") after rows or columns moved; null when it vanished. */
function moveRangeName(name, fn) {
  const out = transformRefs(`=${name}`, fn);
  return out.includes('#REF!') ? null : out.slice(1);
}

export class Sheet {
  constructor({
    rows = [],
    colFormats = [],
    lang = 'en',
    now = () => new Date(),
    name = 'Sheet1',
    styles = [],
    colStyles = [],
    colWidths = {},
    rowHeights = {},
    merges = [],
    freeze = { rows: 0, cols: 0 },
    cond = [],
    charts = [],
    print = null,
    hidden = false,
    tabColor = null,
    kept = null,
  } = {}) {
    Object.assign(this, { rows, colFormats, lang, now, name, styles, colStyles, colWidths, rowHeights, merges, freeze, cond, charts, print, hidden, tabColor, kept });
    this.uid = (uids += 1);
    this.book = null;
    this.cache = new Map();
    this.asts = new Map();
    this.ownEvaluating = new Set();
    this.version = 0;
    this.cur = null;
  }

  get evaluating() {
    return this.book ? this.book.evaluating : this.ownEvaluating;
  }

  get rowCount() {
    return this.rows.length;
  }

  get colCount() {
    let n = 0;
    for (const row of this.rows) if (row.length > n) n = row.length;
    return n;
  }

  /** Extent of everything shown: data, styled cells, merges (for printing and saving). */
  get usedRange() {
    let rows = this.rowCount;
    let cols = this.colCount;
    this.styles.forEach((row, r) => {
      if (!row) return;
      row.forEach((st, c) => {
        if (st && (st.bg || st.bt || st.bb || st.bl || st.br)) {
          rows = Math.max(rows, r + 1);
          cols = Math.max(cols, c + 1);
        }
      });
    });
    for (const m of this.merges) {
      rows = Math.max(rows, m.r2 + 1);
      cols = Math.max(cols, m.c2 + 1);
    }
    return { rows, cols };
  }

  raw(r, c) {
    return this.rows[r]?.[c] ?? '';
  }

  setLang(lang) {
    if (lang !== this.lang) {
      this.lang = lang;
      this.invalidate();
    }
  }

  invalidate() {
    if (this.book) this.book.invalidate();
    else this.clearCache();
  }

  clearCache() {
    this.cache.clear();
    this.version += 1;
  }

  /** Low-level write without invalidation (batch writes then call invalidate()). */
  put(r, c, raw) {
    while (this.rows.length <= r) this.rows.push([]);
    const row = this.rows[r];
    if (raw === '' && c >= row.length) return;
    while (row.length < c) row.push('');
    row[c] = raw;
    // Keep rows free of trailing empty cells.
    while (row.length && row[row.length - 1] === '') row.pop();
  }

  setRaw(r, c, raw) {
    this.put(r, c, raw);
    this.trimRows();
    this.invalidate();
  }

  trimRows() {
    while (this.rows.length && this.rows[this.rows.length - 1].length === 0) this.rows.pop();
  }

  // ---- Styles ----

  /** Number format of a whole column (CSV files and column formats). */
  format(c) {
    return this.colFormats[c] || 'auto';
  }

  setFormat(c, format) {
    while (this.colFormats.length <= c) this.colFormats.push('auto');
    this.colFormats[c] = format;
    this.invalidate();
  }

  /** Style set on the cell itself. */
  cellStyle(r, c) {
    return this.styles[r]?.[c] || null;
  }

  /** Effective style: column style, then the cell's own. */
  style(r, c) {
    const own = this.styles[r]?.[c];
    const col = this.colStyles[c];
    if (!col) return own || null;
    if (!own) return col;
    return { ...col, ...own };
  }

  /** Number format of a cell. */
  numFmt(r, c) {
    return this.style(r, c)?.fmt || this.colFormats[c] || 'auto';
  }

  setCellStyle(r, c, style) {
    while (this.styles.length <= r) this.styles.push(undefined);
    const row = (this.styles[r] ||= []);
    row[c] = style || undefined;
  }

  hasStyles() {
    return this.styles.some((row) => row?.some(Boolean)) || this.colStyles.some(Boolean);
  }

  hasFormats() {
    return this.colFormats.some((f) => f && f !== 'auto') || this.styles.some((row) => row?.some((s) => s?.fmt));
  }

  /** Anything a CSV file cannot keep. */
  hasLayout() {
    return this.hasStyles() || this.merges.length > 0 || this.charts.length > 0 || this.cond.length > 0 || Object.keys(this.rowHeights).length > 0;
  }

  // ---- Merged cells ----

  /** Merge covering (r, c), if any. */
  mergeAt(r, c) {
    for (const m of this.merges) if (r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2) return m;
    return null;
  }

  // ---- Values ----

  value(r, c) {
    return this.cell(r, c).value;
  }

  sheetRef(name) {
    return this.book?.byName(name) ?? (name.toLocaleLowerCase() === this.name.toLocaleLowerCase() ? this : null);
  }

  named(name) {
    return this.book?.named(name, this);
  }

  /** { raw, kind, value, isDate } */
  cell(r, c) {
    const key = r * KEY + c;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const raw = this.raw(r, c);
    const it = interpret(raw, this.lang, this.numFmt(r, c));
    let out;
    if (it.kind === 'formula') {
      const ekey = this.uid * SHEET_KEY + key;
      if (this.evaluating.has(ekey)) return { raw, kind: 'formula', value: err('#CIRC!') };
      this.evaluating.add(ekey);
      const prev = this.cur;
      this.cur = { r, c };
      try {
        const ast = this.ast(raw);
        let value = ast instanceof Error ? err('#ERROR!') : evaluate(ast, this);
        if (value instanceof Range) value = value.rows === 1 && value.cols === 1 ? value.at(this, 0, 0) : err('#VALUE!');
        if (value == null) value = 0;
        out = { raw, kind: 'formula', value, isDate: typeof value === 'number' && this.isDateExpr(ast) };
      } catch (e) {
        this.evaluating.clear();
        if (e instanceof RangeError && !this.warming) {
          // Very long dependency chains: compute every formula top-down, then retry.
          this.warmUp();
          return this.cell(r, c);
        }
        throw e;
      } finally {
        this.cur = prev;
        this.evaluating.delete(ekey);
      }
    } else {
      out = { raw, kind: it.kind, value: it.value, isDate: it.kind === 'date' || it.kind === 'datetime' };
    }
    this.cache.set(key, out);
    return out;
  }

  /** Value of a formula evaluated as if it were in cell (r, c) (conditional formats). */
  evalAt(raw, r, c) {
    const ast = this.ast(raw);
    if (ast instanceof Error) return err('#ERROR!');
    const prev = this.cur;
    this.cur = { r, c };
    try {
      const v = evaluate(ast, this);
      return v instanceof Range ? v.at(this, 0, 0) : v;
    } catch {
      return err('#VALUE!');
    } finally {
      this.cur = prev;
    }
  }

  ast(raw) {
    let a = this.asts.get(raw);
    if (!a) {
      try {
        a = parse(raw.slice(1), { semicolon: false });
      } catch (e) {
        // A stack overflow is not a property of the formula: never cache it.
        if (e instanceof RangeError) throw e;
        a = e instanceof Error ? e : new Error(String(e));
      }
      if (this.asts.size > 50_000) this.asts.clear();
      this.asts.set(raw, a);
    }
    return a;
  }

  warmUp() {
    this.warming = true;
    try {
      this.rows.forEach((row, r) => row.forEach((raw, c) => raw[0] === '=' && this.cell(r, c)));
    } finally {
      this.warming = false;
    }
  }

  /** TODAY(), NOW(), DATE(), a date cell, or date ± number: show the result as a date. */
  isDateExpr(node) {
    if (!node || node instanceof Error) return false;
    if (node.type === 'call') return ['TODAY', 'NOW', 'DATE', 'EDATE', 'EOMONTH', 'WORKDAY', 'DATEVALUE'].includes(node.name) || (['MIN', 'MAX'].includes(node.name) && node.args.length > 0 && node.args.every((a) => this.isDateExpr(a)));
    if (node.type === 'cell') {
      if (node.sheet) return false;
      return !!this.cell(node.row, node.col).isDate;
    }
    if (node.type === 'range') return !node.from.sheet && !!this.cell(node.from.row, node.from.col).isDate;
    if (node.type === 'binary' && (node.op === '+' || node.op === '-')) {
      const l = this.isDateExpr(node.left);
      const r = this.isDateExpr(node.right);
      return node.op === '+' ? l !== r : l && !r;
    }
    return false;
  }

  hasFormulas() {
    return this.rows.some((row) => row.some((raw) => raw[0] === '=' && raw.length > 1));
  }

  // ---- Structure (formulas everywhere are rewritten so references keep pointing at the same data) ----

  /** Sheets whose formulas may point here. */
  get family() {
    return this.book ? this.book.sheets : [this];
  }

  /** Formula cells of every sheet, so undo of a structural change can restore references turned into #REF!. */
  snapshotFormulas() {
    const out = [];
    for (const sheet of this.family) sheet.rows.forEach((row, r) => row.forEach((raw, c) => raw[0] === '=' && out.push([sheet, r, c, raw])));
    return { cells: out, names: this.book ? { ...this.book.names } : null };
  }

  restoreFormulas(snapshot) {
    for (const [sheet, r, c, raw] of snapshot.cells) sheet.put(r, c, raw);
    if (snapshot.names && this.book) this.book.names = { ...snapshot.names };
    this.invalidate();
  }

  /** Rewrite every formula of the book that may point to this sheet. */
  rewriteRefs(fn) {
    for (const sheet of this.family) {
      const scope = { sheet: this.name, self: sheet.name };
      sheet.rows.forEach((row) => row.forEach((raw, c) => raw[0] === '=' && (row[c] = fn(raw, scope))));
    }
    if (this.book) {
      for (const [k, v] of Object.entries(this.book.names)) this.book.names[k] = fn(v, { sheet: this.name, self: null });
    }
  }

  /** Rows or columns moved: everything anchored to cells follows. */
  moveDecorations(axis, at, count) {
    const isRow = axis === 'row';
    this.merges = this.merges
      .map((m) => {
        const span = isRow ? shiftSpan(m.r1, m.r2, at, count) : shiftSpan(m.c1, m.c2, at, count);
        if (!span) return null;
        const out = isRow ? { ...m, r1: span[0], r2: span[1] } : { ...m, c1: span[0], c2: span[1] };
        return out.r1 === out.r2 && out.c1 === out.c2 ? null : out;
      })
      .filter(Boolean);
    const fn = isRow
      ? ({ row, col }) => (row < at ? { row, col } : count < 0 && row < at - count ? null : { row: row + count, col })
      : ({ row, col }) => (col < at ? { row, col } : count < 0 && col < at - count ? null : { row, col: col + count });
    this.cond = this.cond
      .map((rule) => {
        const range = moveRangeName(rule.range, fn);
        return range ? { ...rule, range } : null;
      })
      .filter(Boolean);
    this.charts = this.charts.map((ch) => {
      const range = moveRangeName(ch.range, fn) || ch.range;
      const a = ch.anchor;
      const pos = isRow ? a.r : a.c;
      const moved = pos < at ? pos : count < 0 && pos < at - count ? at : pos + count;
      return { ...ch, range, anchor: isRow ? { ...a, r: moved } : { ...a, c: moved } };
    });
    if (this.print?.area) this.print = { ...this.print, area: moveRangeName(this.print.area, fn) };
  }

  /** @returns removed rows (for undo) */
  spliceRows(at, deleteCount, insert = []) {
    const removed = this.rows.length > at ? this.rows.splice(at, deleteCount, ...insert.map((r) => r.cells ?? r)) : [];
    if (this.rows.length < at && insert.length) {
      while (this.rows.length < at) this.rows.push([]);
      this.rows.push(...insert.map((r) => r.cells ?? r));
    }
    const removedStyles = this.styles.length > at ? this.styles.splice(at, deleteCount, ...insert.map((r) => r.styles)) : [];
    if (insert.length && this.styles.length < at && insert.some((r) => r.styles)) {
      while (this.styles.length < at) this.styles.push(undefined);
      this.styles.push(...insert.map((r) => r.styles));
    }
    const removedHeights = {};
    for (let i = 0; i < deleteCount; i += 1) if (this.rowHeights[at + i]) removedHeights[i] = this.rowHeights[at + i];
    if (deleteCount) {
      this.rowHeights = shiftKeys(this.rowHeights, at, -deleteCount);
      this.rewriteRefs((raw, scope) => moveRows(raw, at, -deleteCount, scope));
      this.moveDecorations('row', at, -deleteCount);
    }
    if (insert.length) {
      this.rowHeights = shiftKeys(this.rowHeights, at, insert.length);
      insert.forEach((r, i) => r.height && (this.rowHeights[at + i] = r.height));
      this.rewriteRefs((raw, scope) => moveRows(raw, at, insert.length, scope));
      this.moveDecorations('row', at, insert.length);
    }
    this.trimRows();
    this.invalidate();
    return removed.map((cells, i) => ({ cells, styles: removedStyles[i], height: removedHeights[i] }));
  }

  insertRows(at, count) {
    this.spliceRows(at, 0, Array.from({ length: count }, () => ({ cells: [] })));
  }

  deleteRows(at, count) {
    return this.spliceRows(at, count);
  }

  /** @returns removed columns (for undo) */
  spliceCols(at, deleteCount, insert = null) {
    const removed = this.rows.map((row) => (row.length > at ? row.splice(at, deleteCount) : []));
    const removedStyles = this.styles.map((row) => (row && row.length > at ? row.splice(at, deleteCount) : []));
    const removedWidths = {};
    for (let i = 0; i < deleteCount; i += 1) if (this.colWidths[at + i]) removedWidths[i] = this.colWidths[at + i];
    if (insert) {
      this.rows.forEach((row, r) => {
        const cells = insert[r] || [];
        if (!cells.some((x) => x !== '') && row.length <= at) return;
        while (row.length < at) row.push('');
        row.splice(at, 0, ...Array.from({ length: insert.width }, (_, k) => cells[k] ?? ''));
      });
      const sts = insert.styles || [];
      const n = Math.max(this.styles.length, sts.length);
      for (let r = 0; r < n; r += 1) {
        const add = sts[r] || [];
        const row = this.styles[r];
        if (!row && !add.some(Boolean)) continue;
        const target = (this.styles[r] ||= []);
        while (target.length < at) target.push(undefined);
        target.splice(at, 0, ...Array.from({ length: insert.width }, (_, k) => add[k]));
      }
    }
    const fmts = this.colFormats.splice(at, deleteCount);
    const colSts = this.colStyles.splice(at, deleteCount);
    if (insert) {
      this.colFormats.splice(Math.min(at, this.colFormats.length), 0, ...(insert.formats || Array(insert.width).fill('auto')));
      if (insert.colStyles?.some(Boolean) || this.colStyles.length > at) this.colStyles.splice(at, 0, ...(insert.colStyles || Array(insert.width).fill(undefined)));
    }
    if (deleteCount) {
      this.colWidths = shiftKeys(this.colWidths, at, -deleteCount);
      this.rewriteRefs((raw, scope) => moveCols(raw, at, -deleteCount, scope));
      this.moveDecorations('col', at, -deleteCount);
    }
    if (insert) {
      this.colWidths = shiftKeys(this.colWidths, at, insert.width);
      Object.entries(insert.widths || {}).forEach(([k, w]) => (this.colWidths[at + Number(k)] = w));
      this.rewriteRefs((raw, scope) => moveCols(raw, at, insert.width, scope));
      this.moveDecorations('col', at, insert.width);
    }
    this.rows.forEach((row) => {
      while (row.length && row[row.length - 1] === '') row.pop();
    });
    this.trimRows();
    this.invalidate();
    return Object.assign(removed, { width: deleteCount, formats: fmts, styles: removedStyles, colStyles: colSts, widths: removedWidths });
  }

  insertCols(at, count) {
    this.spliceCols(at, 0, Object.assign([], { width: count }));
  }

  deleteCols(at, count) {
    return this.spliceCols(at, count);
  }

  /**
   * Sort rows [r1, r2] by column `col`. Empty cells go last; formulas in moved rows
   * are shifted like a cut/paste; styles and heights move with their rows. @returns the permutation (for undo)
   */
  sortRows(r1, r2, col, dir = 1) {
    const end = Math.min(r2, this.rows.length - 1);
    if (end <= r1) return null;
    const idx = [];
    for (let r = r1; r <= end; r += 1) idx.push(r);
    const key = (r) => this.cell(r, col);
    const ctx = this;
    idx.sort((a, b) => {
      const va = key(a);
      const vb = key(b);
      const ea = va.kind === 'empty';
      const eb = vb.kind === 'empty';
      if (ea || eb) return ea === eb ? a - b : ea ? 1 : -1;
      const x = va.value;
      const y = vb.value;
      const rx = typeof x === 'number' ? 0 : typeof x === 'string' ? 1 : 2;
      const ry = typeof y === 'number' ? 0 : typeof y === 'string' ? 1 : 2;
      let c = rx - ry;
      if (!c) c = typeof x === 'string' ? x.localeCompare(y, ctx.lang, { numeric: true, sensitivity: 'base' }) : x < y ? -1 : x > y ? 1 : 0;
      return c * dir || a - b;
    });
    this.permuteRows(r1, idx);
    return idx;
  }

  /** Row r1+i receives old row order[i]. */
  permuteRows(r1, order) {
    const old = order.map((r) => this.rows[r] || []);
    const oldStyles = order.map((r) => this.styles[r]);
    const oldHeights = order.map((r) => this.rowHeights[r]);
    order.forEach((from, i) => {
      const to = r1 + i;
      this.rows[to] = old[i].map((raw) => (raw[0] === '=' ? shiftFormula(raw, to - from, 0) : raw));
      if (oldStyles[i] || this.styles[to]) this.setRowStyles(to, oldStyles[i]);
      if (oldHeights[i]) this.rowHeights[to] = oldHeights[i];
      else delete this.rowHeights[to];
    });
    this.trimRows();
    this.invalidate();
  }

  setRowStyles(r, row) {
    while (this.styles.length <= r) this.styles.push(undefined);
    this.styles[r] = row;
  }

  /** Inverse of permuteRows(r1, order). */
  unpermuteRows(r1, order) {
    const inverse = [];
    order.forEach((from, i) => {
      inverse[from - r1] = r1 + i;
    });
    this.permuteRows(r1, inverse);
  }

  // ---- Conditional formats ----

  /**
   * Style added by conditional formats to (r, c), or null.
   * rule: { range: "A1:B9", type: 'gt'|'lt'|'ge'|'le'|'eq'|'ne'|'between'|'not-between'|'contains'|'formula', a, b, style: {bg, color, bold, italic} }
   */
  condStyle(r, c) {
    if (!this.cond.length) return null;
    let out = null;
    for (const rule of this.cond) {
      const rg = rule._r || (rule._r = parseRangeName(rule.range));
      if (!rg || r < rg.r1 || r > rg.r2 || c < rg.c1 || c > rg.c2) continue;
      if (this.condMatches(rule, r, c, rg)) out = { ...(out || {}), ...rule.style };
    }
    return out;
  }

  condOperand(x, r, c, rg) {
    if (typeof x === 'string' && x[0] === '=') return this.evalAt(shiftFormula(x, r - rg.r1, c - rg.c1), r, c);
    const it = interpret(String(x ?? ''), 'en');
    return it.kind === 'text' ? String(x ?? '') : it.value;
  }

  condMatches(rule, r, c, rg) {
    const cell = this.cell(r, c);
    const v = cell.value;
    if (rule.type === 'formula') {
      const out = this.condOperand(rule.a, r, c, rg);
      return out === true || (typeof out === 'number' && out !== 0);
    }
    if (rule.type === 'contains') {
      return cell.kind !== 'empty' && String(v ?? '').toLocaleLowerCase().includes(String(rule.a ?? '').toLocaleLowerCase());
    }
    if (cell.kind === 'empty') return false;
    const a = this.condOperand(rule.a, r, c, rg);
    const cmp = (x, y) => (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), this.lang, { sensitivity: 'base' }));
    switch (rule.type) {
      case 'gt':
        return cmp(v, a) > 0;
      case 'lt':
        return cmp(v, a) < 0;
      case 'ge':
        return cmp(v, a) >= 0;
      case 'le':
        return cmp(v, a) <= 0;
      case 'eq':
        return cmp(v, a) === 0;
      case 'ne':
        return cmp(v, a) !== 0;
      case 'between':
      case 'not-between': {
        const b = this.condOperand(rule.b, r, c, rg);
        const inside = cmp(v, Math.min(a, b)) >= 0 && cmp(v, Math.max(a, b)) <= 0;
        return rule.type === 'between' ? inside : !inside;
      }
      default:
        return false;
    }
  }

  /** Bounds of all charts and data, in cells (printing). */
  rangeName() {
    const { rows, cols } = this.usedRange;
    return rows && cols ? rangeName({ r1: 0, c1: 0, r2: rows - 1, c2: cols - 1 }) : 'A1';
  }
}
