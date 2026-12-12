/**
 * Spreadsheet templates: a small builder over the spreadsheet model (a Book of Sheets),
 * written as .ods when the template is used.
 *
 * Cells are raw values as the editor stores them: numbers ("12.5"), dates ("2026-01-31"),
 * formulas in English with commas ("=SUM(B2:B9)"), text. A cell can also be
 * { v, s: style } where style uses the model's keys (bold, bg, color, fmt, align, …).
 */
import { colName } from '../../modules/sheet/model/address';
import { numberRaw } from '../../modules/sheet/model/values';

const LINE = '0.74pt solid #b7bfca';
const THICK = '1.5pt solid #1f2328';

export const A = (c, r) => `${colName(c)}${r + 1}`; // 0-based → "B3"
export const RANGE = (c1, r1, c2, r2) => `${A(c1, r1)}:${A(c2, r2)}`;

export class SheetBuilder {
  /** @param o { accent, font, size } */
  constructor(name, o = {}) {
    this.name = name;
    this.accent = o.accent || '#1d64c8';
    this.soft = o.soft || mix(this.accent, '#ffffff', 0.85);
    this.font = o.font || null;
    this.rows = [];
    this.styles = [];
    this.colWidths = {};
    this.colStyles = [];
    this.rowHeights = {};
    this.merges = [];
    this.freeze = { rows: 0, cols: 0 };
    this.cond = [];
    this.charts = [];
    this.print = null;
    this.tabColor = o.tab || null;
  }

  /** Index of the next row. */
  get r() {
    return this.rows.length;
  }

  /** Column widths in px (array, or { index: px }). */
  widths(ws) {
    (Array.isArray(ws) ? ws : Object.entries(ws)).forEach((w, i) => {
      const [k, v] = Array.isArray(w) ? w : [i, w];
      if (v) this.colWidths[k] = v;
    });
    return this;
  }

  formats(fs) {
    fs.forEach((f, i) => {
      if (f) this.colStyles[i] = { ...(this.colStyles[i] || {}), fmt: f };
    });
    return this;
  }

  /** Append a row; cells are raw values or { v, s }. `style` applies to every cell given. */
  row(cells = [], style = null, height = null) {
    const r = this.r;
    const raws = [];
    const sts = [];
    cells.forEach((cell, c) => {
      const isObj = cell && typeof cell === 'object';
      const v = isObj ? cell.v : cell;
      raws[c] = v == null ? '' : String(v);
      const st = { ...(this.font ? { font: this.font } : {}), ...(style || {}), ...(isObj ? cell.s || {} : {}) };
      if (Object.keys(st).length) sts[c] = st;
    });
    this.rows.push(raws);
    this.styles[r] = sts.length ? sts : undefined;
    if (height) this.rowHeights[r] = height;
    return r;
  }

  blank(n = 1) {
    for (let i = 0; i < n; i += 1) this.row([]);
    return this;
  }

  /** Style a cell after the fact. */
  style(r, c, st) {
    this.styles[r] = this.styles[r] || [];
    this.styles[r][c] = { ...(this.styles[r][c] || {}), ...st };
    return this;
  }

  merge(r1, c1, r2, c2) {
    this.merges.push({ r1, c1, r2, c2 });
    return this;
  }

  /** Big title (merged over `span` columns) and an optional subtitle line. */
  title(text, span = 6, sub = null) {
    const r = this.row([{ v: text, s: { bold: true, size: 18, color: this.accent } }], null, 36);
    if (span > 1) this.merge(r, 0, r, span - 1);
    if (sub) {
      const r2 = this.row([{ v: sub, s: { italic: true, color: '#5b6470' } }]);
      if (span > 1) this.merge(r2, 0, r2, span - 1);
    }
    return r;
  }

  /** Header row: bold white text on the accent colour, bottom border. */
  header(cells, o = {}) {
    const st = { bold: true, color: '#ffffff', bg: o.bg || this.accent, valign: 'middle', wrap: true, bt: LINE, bb: LINE, bl: LINE, br: LINE };
    return this.row(
      cells.map((x) => (x && typeof x === 'object' ? { ...x, s: { ...st, ...(x.s || {}) } } : { v: x, s: st })),
      null,
      o.height || 28
    );
  }

  /** Data rows with light borders; `zebra` shades every other row. */
  table(rows, o = {}) {
    const first = this.r;
    rows.forEach((cells, i) => {
      const st = { bt: LINE, bb: LINE, bl: LINE, br: LINE, ...(o.zebra && i % 2 === 1 ? { bg: this.soft } : {}) };
      const n = Math.max(cells.length, o.width || 0);
      const full = Array.from({ length: n }, (_, c) => cells[c] ?? '');
      this.row(full.map((x) => (x && typeof x === 'object' ? { ...x, s: { ...st, ...(x.s || {}) } } : { v: x, s: st })));
    });
    return { first, last: this.r - 1 };
  }

  /** Empty bordered rows to fill in (n rows × width columns, optional formulas per column). */
  empty(n, width, formulas = {}, o = {}) {
    const rows = [];
    for (let i = 0; i < n; i += 1) {
      const r = this.r + i;
      rows.push(Array.from({ length: width }, (_, c) => (formulas[c] ? formulas[c](r) : '')));
    }
    return this.table(rows, o);
  }

  /** Total row: label then SUM formulas over [first..last] for the given columns. */
  total(label, cols, first, last, o = {}) {
    const width = Math.max(...cols) + 1;
    const cells = Array.from({ length: width }, () => '');
    cells[o.labelCol ?? 0] = label;
    for (const c of cols) cells[c] = `=${o.fn || 'SUM'}(${RANGE(c, first, c, last)})`;
    return this.row(
      cells.map((v) => ({ v, s: { bold: true, bg: this.soft, bt: THICK, bb: LINE, bl: LINE, br: LINE } }))
    );
  }

  /** Label: value line (key in bold). */
  kv(label, value, vs = {}) {
    return this.row([{ v: label, s: { bold: true } }, { v: value, s: vs }]);
  }

  freezeAt(rows, cols = 0) {
    this.freeze = { rows, cols };
    return this;
  }

  /** Conditional format. rule: { range, type: 'gt'|'lt'|'ge'|'le'|'eq'|'ne'|'between'|'contains'|'formula', a, b, style } */
  when(rule) {
    this.cond.push(rule);
    return this;
  }

  /** Chart reading `range`, placed at cell (r, c), size in px. */
  chart(type, range, r, c, o = {}) {
    this.charts.push({ id: `c${this.charts.length + 1}`, type, range, title: o.title || '', anchor: { r, c, dx: 8, dy: 8 }, w: o.w || 480, h: o.h || 300, legend: o.legend ?? type !== 'bar' });
    return this;
  }

  setPrint(p) {
    this.print = p;
    return this;
  }

  /** Plain object the Sheet constructor takes. */
  spec() {
    return {
      name: this.name,
      rows: this.rows.map((row) => row.map(raw)),
      styles: this.styles,
      colWidths: this.colWidths,
      colStyles: this.colStyles,
      rowHeights: this.rowHeights,
      merges: this.merges,
      freeze: this.freeze,
      cond: this.cond,
      charts: this.charts,
      print: this.print,
      tabColor: this.tabColor,
    };
  }
}

/** Raw values as the model reads them in any language ("0.035" stays 0.035 in French). */
const raw = (v) => (v == null ? '' : /^[+-]?\d+\.\d+$/.test(String(v)) ? numberRaw(Number(v)) : String(v));

/** A colour between a and b (t = 0 → a). */
export function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** A workbook description: { sheets: [spec…], names, active }. */
export const book = (sheets, o = {}) => ({ sheets: sheets.map((s) => (s instanceof SheetBuilder ? s.spec() : s)), names: o.names || {}, active: o.active || 0 });

/** ISO date of day `offset` from 2026-01-05 (a Monday), for sample dates. */
export function day(offset = 0, base = '2026-01-05') {
  const d = new Date(`${base}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

export const STYLE = { LINE, THICK };
