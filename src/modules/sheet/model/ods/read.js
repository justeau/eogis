/**
 * OpenDocument spreadsheet (.ods / .ots) → Book. Reads what the editor manages (values,
 * formulas, styles, number formats, merges, sizes, frozen panes, conditional formats, charts,
 * print settings, named ranges) and keeps the rest (comments, drawings, validations…) as XML
 * written back unchanged.
 */
import { unzipSync, strFromU8 } from 'fflate';
import { NS, attr, kid, kids } from '../../../../core/odf';
import { canonicalFont } from '../../../doc/rich/fonts';
import { interpret, dateToSerial, DEFAULT_DECIMALS, numberRaw } from '../values';
import { Sheet, DEFAULT_ROW_H, DEFAULT_COL_W } from '../engine';
import { Book } from '../book';
import { cellName, colIndex } from '../address';
import { odfToA1, odfAddressToRange } from './formula';
import { DEFAULT_FONT, PX_PER_CM } from './write';
import { PAGE_SIZES, resolvePrint, hasBand } from '../print';
import { newChartId } from '../chart';

const MAX_COLS = 1024;
const MAX_ROWS = 1_048_576;
const ALIGN = { start: 'left', left: 'left', center: 'center', end: 'right', right: 'right', justify: 'justify' };

/** "2.258cm", "12pt", "0.5in", "10mm" → px */
export function lengthPx(v) {
  const m = /^(-?[\d.]+)\s*(cm|mm|in|pt|pc|px)?$/.exec(String(v || '').trim());
  if (!m) return null;
  const n = Number(m[1]);
  const per = { cm: PX_PER_CM, mm: PX_PER_CM / 10, in: 96, pt: 96 / 72, pc: 16, px: 1 }[m[2] || 'cm'];
  return n * per;
}
const lengthCm = (v) => {
  const px = lengthPx(v);
  return px == null ? null : Math.round((px / PX_PER_CM) * 100) / 100;
};

const parseXml = (files, path) => {
  const f = files[path];
  return f ? new DOMParser().parseFromString(strFromU8(f), 'application/xml') : null;
};
const serialize = (el) => new XMLSerializer().serializeToString(el);

/** Text of a cell: paragraphs joined by line breaks, ODF spaces and tabs expanded. */
function cellText(el) {
  const lines = [];
  const walk = (node) => {
    let s = '';
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) s += c.nodeValue;
      else if (c.nodeType === 1) {
        if (c.namespaceURI === NS.text && c.localName === 's') s += ' '.repeat(Number(attr(c, 'text', 'c')) || 1);
        else if (c.namespaceURI === NS.text && c.localName === 'tab') s += '\t';
        else if (c.namespaceURI === NS.text && c.localName === 'line-break') s += '\n';
        else if (c.namespaceURI === NS.office && c.localName === 'annotation') continue;
        else s += walk(c);
      }
    }
    return s;
  };
  for (const p of kids(el, 'text')) if (p.localName === 'p' || p.localName === 'h') lines.push(walk(p));
  return lines.join('\n');
}

// ---- Styles ----

class Styles {
  constructor(docs) {
    this.byName = new Map(); // `${family}:${name}` → element
    this.numbers = new Map(); // name → element
    this.fontFaces = new Map();
    this.pageLayouts = new Map();
    this.masters = new Map();
    this.defaultCell = null;
    for (const doc of docs) {
      if (!doc) continue;
      for (const ff of doc.getElementsByTagNameNS(NS.style, 'font-face')) {
        this.fontFaces.set(attr(ff, 'style', 'name'), (attr(ff, 'svg', 'font-family') || attr(ff, 'style', 'name') || '').replace(/^['"]|['"]$/g, ''));
      }
      for (const container of ['styles', 'automatic-styles']) {
        for (const box of doc.getElementsByTagNameNS(NS.office, container)) {
          for (const el of kids(box)) {
            const name = attr(el, 'style', 'name');
            if (el.namespaceURI === NS.number) this.numbers.set(name, el);
            else if (el.localName === 'style') {
              const family = attr(el, 'style', 'family');
              this.byName.set(`${family}:${name}`, el);
              // LibreOffice's conditional formats refer to styles by their display name.
              const shown = attr(el, 'style', 'display-name');
              if (shown && !this.byName.has(`${family}:${shown}`)) this.byName.set(`${family}:${shown}`, el);
            }
            else if (el.localName === 'default-style' && attr(el, 'style', 'family') === 'table-cell') this.defaultCell = el;
            else if (el.localName === 'page-layout') this.pageLayouts.set(name, el);
          }
        }
      }
      for (const mp of doc.getElementsByTagNameNS(NS.style, 'master-page')) this.masters.set(attr(mp, 'style', 'name'), mp);
    }
    this.cache = new Map();
    this.defaults = this.computeDefaults();
  }

  get(family, name) {
    return name ? this.byName.get(`${family}:${name}`) || null : null;
  }

  font(el) {
    const name = attr(el, 'style', 'font-name');
    const family = name ? this.fontFaces.get(name) || name : attr(el, 'fo', 'font-family');
    return family ? canonicalFont(family) : null;
  }

  computeDefaults() {
    const out = { ...DEFAULT_FONT };
    const apply = (el) => {
      const tp = kid(el, 'style', 'text-properties');
      if (!tp) return;
      const f = this.font(tp);
      if (f) out.font = f;
      const size = attr(tp, 'fo', 'font-size');
      if (size && /pt$/.test(size)) out.size = Number.parseFloat(size);
    };
    if (this.defaultCell) apply(this.defaultCell);
    const def = this.get('table-cell', 'Default');
    if (def) apply(def);
    return out;
  }

  /** Our style for a named or automatic cell style (inherited properties included). */
  cell(name) {
    if (!name) return null;
    if (this.cache.has(name)) return this.cache.get(name);
    const chain = [];
    let el = this.get('table-cell', name);
    const seen = new Set();
    while (el && !seen.has(el)) {
      seen.add(el);
      chain.unshift(el);
      el = this.get('table-cell', attr(el, 'style', 'parent-style-name'));
    }
    const st = {};
    let maps = [];
    for (const e of chain) {
      Object.assign(st, this.props(e));
      const dataStyle = attr(e, 'style', 'data-style-name');
      if (dataStyle) Object.assign(st, this.numberFormat(dataStyle));
      const m = kids(e, 'style', 'map');
      if (m.length) maps = m;
    }
    // Default values are not stored on cells.
    if (st.font === this.defaults.font) delete st.font;
    if (st.size === this.defaults.size) delete st.size;
    const out = { style: Object.keys(st).length ? st : null, maps };
    this.cache.set(name, out);
    return out;
  }

  props(el) {
    const st = {};
    const cp = kid(el, 'style', 'table-cell-properties');
    const pp = kid(el, 'style', 'paragraph-properties');
    const tp = kid(el, 'style', 'text-properties');
    if (cp) {
      const bg = attr(cp, 'fo', 'background-color');
      if (bg && bg !== 'transparent') st.bg = bg.toLowerCase();
      const all = attr(cp, 'fo', 'border');
      for (const [k, side] of [['bt', 'top'], ['bb', 'bottom'], ['bl', 'left'], ['br', 'right']]) {
        const b = attr(cp, 'fo', `border-${side}`) || all;
        if (b && b !== 'none' && !/^0(\.0+)?\w*\s/.test(b)) st[k] = b;
        else if (b === 'none') st[k] = null;
      }
      const va = attr(cp, 'style', 'vertical-align');
      if (va && va !== 'automatic') st.valign = va;
      if (attr(cp, 'fo', 'wrap-option') === 'wrap') st.wrap = true;
    }
    if (pp) {
      const ta = attr(pp, 'fo', 'text-align');
      if (ta && ALIGN[ta] && (!cp || attr(cp, 'style', 'text-align-source') !== 'value-type')) st.align = ALIGN[ta];
      const ml = lengthCm(attr(pp, 'fo', 'margin-left'));
      if (ml) st.indent = Math.round(ml / 0.35);
    }
    if (tp) {
      const f = this.font(tp);
      if (f) st.font = f;
      const size = attr(tp, 'fo', 'font-size');
      if (size && /pt$/.test(size)) st.size = Number.parseFloat(size);
      const w = attr(tp, 'fo', 'font-weight');
      if (w) st.bold = w === 'bold' || Number(w) >= 600 || null;
      const it = attr(tp, 'fo', 'font-style');
      if (it) st.italic = it === 'italic' || it === 'oblique' || null;
      const u = attr(tp, 'style', 'text-underline-style');
      if (u) st.underline = u !== 'none' || null;
      const lt = attr(tp, 'style', 'text-line-through-style');
      if (lt) st.strike = lt !== 'none' || null;
      const color = attr(tp, 'fo', 'color');
      if (color) st.color = color.toLowerCase() === '#000000' ? null : color.toLowerCase();
    }
    for (const k of Object.keys(st)) if (st[k] == null) delete st[k];
    return st;
  }

  /** Data style → { fmt, dec } */
  numberFormat(name) {
    const el = this.numbers.get(name);
    if (!el) return {};
    const num = kid(el, 'number', 'number') || kid(el, 'number', 'scientific-number');
    const places = num ? Number(attr(num, 'number', 'decimal-places') ?? 0) : undefined;
    const decFor = (fmt) => (places === DEFAULT_DECIMALS[fmt] ? undefined : places);
    switch (el.localName) {
      case 'percentage-style':
        return { fmt: 'percent', dec: decFor('percent') };
      case 'currency-style': {
        const sym = kid(el, 'number', 'currency-symbol')?.textContent || '';
        const fmt = /€|EUR/.test(sym) ? 'currency-eur' : /£|GBP/.test(sym) ? 'currency-gbp' : /\$|USD/.test(sym) ? 'currency-usd' : 'number';
        return { fmt, dec: decFor(fmt) };
      }
      case 'date-style': {
        const hasTime = !!kid(el, 'number', 'hours');
        const textual = kids(el, 'number', 'month').some((m) => attr(m, 'number', 'textual') === 'true');
        return { fmt: hasTime ? 'datetime' : textual ? 'date-long' : 'date' };
      }
      case 'time-style':
        return { fmt: 'time' };
      case 'text-style':
        return { fmt: 'text' };
      case 'number-style': {
        if (kid(el, 'number', 'scientific-number')) return { fmt: 'scientific', dec: decFor('scientific') };
        if (!num) return {};
        const grouping = attr(num, 'number', 'grouping') === 'true';
        if (!grouping && !places) return {};
        if (grouping && !places) return { fmt: 'integer' };
        return { fmt: 'number', dec: decFor('number') };
      }
      default:
        return {};
    }
  }
}

// ---- Values ----

function timeRaw(duration) {
  const m = /^-?P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/.exec(duration || '');
  if (!m) return null;
  const h = Number(m[1] || 0) * 24 + Number(m[2] || 0);
  const min = Number(m[3] || 0);
  const s = Math.round(Number(m[4] || 0));
  if (h >= 24) return String((h * 3600 + min * 60 + s) / 86400);
  return `${h}:${String(min).padStart(2, '0')}${s ? `:${String(s).padStart(2, '0')}` : ''}`;
}

function dateRaw(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(v || '');
  if (!m) return v || '';
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4] || (m[4] === '00' && m[5] === '00' && (!m[6] || m[6] === '00'))) return date;
  return `${date} ${Number(m[4])}:${m[5]}${m[6] && m[6] !== '00' ? `:${m[6]}` : ''}`;
}

/** Raw text of a cell element. */
function cellRaw(el) {
  const f = attr(el, 'table', 'formula');
  if (f) return `=${odfToA1(f)}`;
  const type = attr(el, 'office', 'value-type') || attr(el, 'calcext', 'value-type');
  switch (type) {
    case 'float':
    case 'percentage':
    case 'currency': {
      const v = attr(el, 'office', 'value');
      return v == null ? cellText(el) : numberRaw(Number(v));
    }
    case 'date':
      return dateRaw(attr(el, 'office', 'date-value'));
    case 'time':
      return timeRaw(attr(el, 'office', 'time-value')) ?? cellText(el);
    case 'boolean':
      return attr(el, 'office', 'boolean-value') === 'true' ? 'TRUE' : 'FALSE';
    default: {
      const s = attr(el, 'office', 'string-value') ?? cellText(el);
      if (!s) return '';
      // Text that would be read as a number, date or formula stays text.
      return interpret(s, 'en').kind === 'text' && s[0] !== '=' && s[0] !== "'" ? s : `'${s}`;
    }
  }
}

// ---- Addresses ----

/** "Feuille1.$A$1:.$C$5" / "'Mon budget'.A1" → { sheet, r1, c1, r2, c2 } */
function parseOdfRange(address) {
  if (!address) return null;
  const part = splitTop(address.trim(), ' ')[0];
  const ref = odfAddressToRange(part); // "Feuille1!A1:C5"
  const m = /^(?:(?:'((?:[^']|'')+)'|([^!]+))!)?\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/.exec(ref);
  if (!m) return null;
  const r1 = Number(m[4]) - 1;
  const c1 = colIndex(m[3]);
  const r2 = m[6] ? Number(m[6]) - 1 : r1;
  const c2 = m[5] ? colIndex(m[5]) : c1;
  return { sheet: (m[1] ?? m[2] ?? '').replace(/''/g, "'"), r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) };
}
const rangeText = (g) => (g.r1 === g.r2 && g.c1 === g.c2 ? cellName(g.r1, g.c1) : `${cellName(g.r1, g.c1)}:${cellName(g.r2, g.c2)}`);

// ---- Conditional formats ----

/** Splits "a,b" at the top-level comma (strings and parentheses respected). */
function splitTop(s, sep = ',') {
  const out = [];
  let depth = 0;
  let inStr = false;
  let start = 0;
  let inName = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '"' && !inName) inStr = !inStr;
    else if (ch === "'" && !inStr) inName = !inName;
    else if (inName) continue;
    else if (!inStr && (ch === '(' || ch === '[')) depth += 1;
    else if (!inStr && (ch === ')' || ch === ']')) depth -= 1;
    else if (!inStr && depth === 0 && ch === sep) {
      out.push(s.slice(start, i));
      start = i + 1;
    }
  }
  out.push(s.slice(start));
  return out;
}

function operand(s) {
  const t = s.trim();
  if (/^-?[\d.]+(E[+-]?\d+)?$/i.test(t)) return t;
  if (/^".*"$/s.test(t)) return t.slice(1, -1).replace(/""/g, '"');
  return `=${odfToA1(t)}`;
}

/** ODF condition (style:map or calcext) → partial rule, or null when not supported. */
function parseCondition(cond) {
  const c = cond.trim();
  let m = /^(?:cell-content\(\))?\s*(<=|>=|!=|<>|<|>|=)\s*(.+)$/s.exec(c);
  if (m) {
    const type = { '>': 'gt', '<': 'lt', '>=': 'ge', '<=': 'le', '=': 'eq', '!=': 'ne', '<>': 'ne' }[m[1]];
    return { type, a: operand(m[2]) };
  }
  m = /^(?:cell-content-is-)?(between|not-between)\((.*)\)$/s.exec(c);
  if (m) {
    const [a, b] = splitTop(m[2]);
    return b === undefined ? null : { type: m[1], a: operand(a), b: operand(b) };
  }
  m = /^contains-text\((.*)\)$/s.exec(c);
  if (m) return { type: 'contains', a: operand(m[1]) };
  m = /^(?:is-true-formula|formula-is)\((.*)\)$/s.exec(c);
  if (m) {
    const body = m[1].trim();
    const contains = /^ISNUMBER\(SEARCH\(("(?:[^"]|"")*");\s*\[\.[A-Z]+\d+\]\)\)$/i.exec(body);
    if (contains) return { type: 'contains', a: operand(contains[1]) };
    return { type: 'formula', a: `=${odfToA1(body)}` };
  }
  return null;
}

function condStyle(styles, name) {
  const el = styles.get('table-cell', name);
  if (!el) return {};
  const p = styles.props(el);
  const out = {};
  if (p.bg) out.bg = p.bg;
  if (p.color) out.color = p.color;
  if (p.bold) out.bold = true;
  if (p.italic) out.italic = true;
  return out;
}

// ---- Charts ----

function readChart(files, href, frame, defaultSheet) {
  const path = href.replace(/^\.\//, '').replace(/\/$/, '');
  const doc = parseXml(files, `${path}/content.xml`);
  const chartEl = doc?.getElementsByTagNameNS(NS.chart, 'chart')[0];
  if (!chartEl) return null;
  const cls = (attr(chartEl, 'chart', 'class') || '').replace(/^chart:/, '');
  const plot = doc.getElementsByTagNameNS(NS.chart, 'plot-area')[0];
  let vertical = false;
  const paStyle = plot && attr(plot, 'chart', 'style-name');
  if (paStyle) {
    for (const st of doc.getElementsByTagNameNS(NS.style, 'style')) {
      if (attr(st, 'style', 'name') === paStyle) vertical = attr(kid(st, 'style', 'chart-properties'), 'chart', 'vertical') === 'true';
    }
  }
  const type = { bar: vertical ? 'barh' : 'bar', line: 'line', area: 'area', circle: 'pie', ring: 'pie' }[cls] || 'bar';
  let rg = parseOdfRange(plot && attr(plot, 'table', 'cell-range-address'));
  if (!rg) {
    // Union of the series and categories.
    const parts = [];
    for (const s of doc.getElementsByTagNameNS(NS.chart, 'series')) {
      parts.push(parseOdfRange(attr(s, 'chart', 'values-cell-range-address')), parseOdfRange(attr(s, 'chart', 'label-cell-address')));
    }
    for (const c of doc.getElementsByTagNameNS(NS.chart, 'categories')) parts.push(parseOdfRange(attr(c, 'table', 'cell-range-address')));
    const ok = parts.filter(Boolean);
    if (ok.length) rg = { sheet: ok[0].sheet, r1: Math.min(...ok.map((p) => p.r1)), c1: Math.min(...ok.map((p) => p.c1)), r2: Math.max(...ok.map((p) => p.r2)), c2: Math.max(...ok.map((p) => p.c2)) };
  }
  if (!rg) return null;
  const titleEl = kid(chartEl, 'chart', 'title');
  const w = lengthPx(attr(frame, 'svg', 'width')) || 480;
  const h = lengthPx(attr(frame, 'svg', 'height')) || 288;
  return {
    id: newChartId(),
    type,
    range: rangeText(rg),
    sheet: rg.sheet || defaultSheet,
    title: titleEl ? titleEl.textContent.trim() : '',
    legend: !!kid(chartEl, 'chart', 'legend'),
    w: Math.round(w),
    h: Math.round(h),
    x: lengthPx(attr(frame, 'svg', 'x')) || 0,
    y: lengthPx(attr(frame, 'svg', 'y')) || 0,
  };
}

const PICTURE_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

/** Picture frame (draw:frame > draw:image, the first one: SVG before its PNG copy) → placed image. */
/** A map placed by EoGIS keeps its data in the frame description ("eogis:map:…"). */
function mapData(frame) {
  const desc = kid(frame, 'svg', 'desc')?.textContent || '';
  return desc.startsWith('eogis:map:') ? { type: 'map', data: desc.slice(10) || null } : {};
}

function readPicture(files, frame) {
  const img = kid(frame, 'draw', 'image');
  const href = img && (img.getAttributeNS(NS.xlink, 'href') || '').replace(/^\.\//, '');
  const bytes = href && files[href];
  if (!bytes) return null;
  const mime = attr(img, 'draw', 'mime-type') || PICTURE_MIME[href.split('.').pop().toLowerCase()];
  if (!Object.values(PICTURE_MIME).includes(mime)) return null;
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return {
    id: newChartId(),
    type: 'image',
    src: `data:${mime};base64,${btoa(bin)}`,
    alt: kid(frame, 'svg', 'title')?.textContent || '',
    ...mapData(frame),
    w: Math.round(lengthPx(attr(frame, 'svg', 'width')) || 128),
    h: Math.round(lengthPx(attr(frame, 'svg', 'height')) || 128),
    x: lengthPx(attr(frame, 'svg', 'x')) || 0,
    y: lengthPx(attr(frame, 'svg', 'y')) || 0,
  };
}

// ---- Reader ----

export function readOds(bytes) {
  const files = unzipSync(bytes);
  const content = parseXml(files, 'content.xml');
  if (!content) throw new Error('Not an OpenDocument spreadsheet (content.xml missing)');
  const stylesDoc = parseXml(files, 'styles.xml');
  const settings = parseXml(files, 'settings.xml');
  const styles = new Styles([stylesDoc, content]);
  const spreadsheet = content.getElementsByTagNameNS(NS.office, 'spreadsheet')[0];
  const manifest = parseXml(files, 'META-INF/manifest.xml');
  const mimeOf = new Map();
  if (manifest) for (const e of manifest.getElementsByTagNameNS(NS.manifest, 'file-entry')) mimeOf.set(e.getAttributeNS(NS.manifest, 'full-path'), e.getAttributeNS(NS.manifest, 'media-type'));

  const kept = { spreadsheet: [], files: {} };
  const keepFilesFor = (xml) => {
    for (const m of xml.matchAll(/xlink:href="\.?\/?([^"#]+)"/g)) {
      const ref = decodeURIComponent(m[1]).replace(/\/$/, '');
      for (const path of Object.keys(files)) {
        if (path === ref || path.startsWith(`${ref}/`)) kept.files[path] = { bytes: files[path], mime: mimeOf.get(path) || '' };
      }
    }
  };

  const sheets = [];
  const names = {};
  for (const el of kids(spreadsheet)) {
    if (el.namespaceURI === NS.table && el.localName === 'table') sheets.push(readTable(el, styles, files, keepFilesFor));
    else if (el.namespaceURI === NS.table && el.localName === 'named-expressions') {
      for (const n of kids(el, 'table')) {
        const name = attr(n, 'table', 'name');
        if (n.localName === 'named-range') names[name] = `=${odfAddressToRange(attr(n, 'table', 'cell-range-address') || '')}`;
        else if (n.localName === 'named-expression') names[name] = `=${odfToA1(attr(n, 'table', 'expression') || '')}`;
      }
    } else if (el.namespaceURI === NS.table && el.localName === 'content-validations') kept.validations = serialize(el);
    else if (el.namespaceURI === NS.table && el.localName === 'database-ranges') kept.databaseRanges = serialize(el);
    else if (el.namespaceURI === NS.table && el.localName === 'calculation-settings') kept.calcSettings = serialize(el);
    else kept.spreadsheet.push(serialize(el));
  }
  if (!sheets.length) sheets.push(new Sheet({ name: 'Sheet1' }));

  // Frozen panes and active sheet.
  let active = 0;
  if (settings) {
    for (const entry of settings.getElementsByTagNameNS(NS.config, 'config-item-map-entry')) {
      const name = entry.getAttributeNS(NS.config, 'name');
      const sheet = name && sheets.find((s) => s.name === name);
      if (!sheet) continue;
      const item = (key) => {
        for (const it of kids(entry, 'config', 'config-item')) if (it.getAttributeNS(NS.config, 'name') === key) return it.textContent;
        return null;
      };
      if (item('VerticalSplitMode') == null && item('HorizontalSplitMode') == null) continue;
      const rows = item('VerticalSplitMode') === '2' ? Number(item('VerticalSplitPosition')) || 0 : 0;
      const cols = item('HorizontalSplitMode') === '2' ? Number(item('HorizontalSplitPosition')) || 0 : 0;
      sheet.freeze = { rows, cols };
    }
    for (const it of settings.getElementsByTagNameNS(NS.config, 'config-item')) {
      if (it.getAttributeNS(NS.config, 'name') === 'ActiveTable') {
        const i = sheets.findIndex((s) => s.name === it.textContent);
        if (i >= 0) active = i;
      }
    }
  }

  const book = new Book({ sheets, names, active });
  book.defaults = styles.defaults;
  book.kept = kept;
  // Charts read in one sheet may show data of another.
  for (const s of sheets) {
    s.charts = s.charts.filter((ch) => {
      if (!ch.sheet || ch.sheet === s.name) return true;
      const target = book.byName(ch.sheet);
      if (target) target.charts.push(ch);
      return false;
    });
    for (const ch of s.charts) delete ch.sheet;
  }
  const titleEl = parseXml(files, 'meta.xml')?.getElementsByTagNameNS(NS.dc, 'title')[0];
  return { book, title: titleEl?.textContent || '' };
}

function readTable(table, styles, files, keepFilesFor) {
  const name = attr(table, 'table', 'name') || 'Sheet';
  const sheet = new Sheet({ name });
  const tableStyle = styles.get('table', attr(table, 'table', 'style-name'));
  if (tableStyle) {
    const tp = kid(tableStyle, 'style', 'table-properties');
    if (attr(tp, 'table', 'display') === 'false') sheet.hidden = true;
    const tab = attr(tp, 'tableooo', 'tab-color');
    if (tab) sheet.tabColor = tab;
    sheet.print = readPrint(styles, attr(tableStyle, 'style', 'master-page-name'));
  }
  const area = attr(table, 'table', 'print-ranges');
  if (area) {
    const rg = parseOdfRange(area);
    if (rg) sheet.print = { ...(sheet.print || {}), area: rangeText(rg) };
  }

  const charts = [];
  const shapes = [];
  const frames = (container, cellPos = null) => {
    for (const frame of kids(container, 'draw')) {
      const obj = kid(frame, 'draw', 'object');
      const href = obj && obj.getAttributeNS(NS.xlink, 'href');
      const chart = href ? readChart(files, href, frame, name) : obj ? null : readPicture(files, frame);
      if (chart) charts.push({ ...chart, cellPos });
      else {
        const xml = serialize(frame);
        shapes.push(xml);
        keepFilesFor(xml);
      }
    }
  };

  // Columns
  let c = 0;
  const colDefaults = [];
  const readCols = (parent) => {
    for (const el of kids(parent, 'table')) {
      if (el.localName === 'table-column') {
        const rep = Math.min(Number(attr(el, 'table', 'number-columns-repeated')) || 1, MAX_COLS - c);
        const cs = styles.get('table-column', attr(el, 'table', 'style-name'));
        const w = lengthPx(attr(kid(cs, 'style', 'table-column-properties'), 'style', 'column-width'));
        const def = attr(el, 'table', 'default-cell-style-name');
        for (let k = 0; k < rep; k += 1) {
          if (w) sheet.colWidths[c + k] = Math.round(w);
          colDefaults[c + k] = def && def !== 'Default' ? def : null;
        }
        c += rep;
      } else if (['table-columns', 'table-header-columns', 'table-column-group'].includes(el.localName)) readCols(el);
    }
  };
  readCols(table);
  colDefaults.forEach((def, k) => {
    const st = def ? styles.cell(def).style : null;
    if (st) sheet.colStyles[k] = st;
  });

  // Rows
  let r = 0;
  let headerRows = 0;
  const condCells = new Map(); // key → { cond, apply, base, r2, c2 }
  const readRows = (parent, inHeader = false) => {
    for (const el of kids(parent)) {
      if (el.namespaceURI === NS.table && el.localName === 'table-row') {
        const rep = Number(attr(el, 'table', 'number-rows-repeated')) || 1;
        const used = readRow(el, Math.min(rep, MAX_ROWS - r));
        if (inHeader) headerRows += rep;
        r += used;
      } else if (el.namespaceURI === NS.table && ['table-rows', 'table-row-group'].includes(el.localName)) readRows(el, inHeader);
      else if (el.namespaceURI === NS.table && el.localName === 'table-header-rows') {
        if (r === 0) readRows(el, true);
        else readRows(el, false);
      } else if (el.namespaceURI === NS.table && el.localName === 'shapes') frames(el);
      else if (el.namespaceURI === NS.calcext && el.localName === 'conditional-formats') readCalcextCond(el);
    }
  };
  const calcextRules = [];
  const keptCond = [];
  const readCalcextCond = (el) => {
    for (const cf of kids(el, 'calcext', 'conditional-format')) {
      const target = parseOdfRange(attr(cf, 'calcext', 'target-range-address'));
      const conds = kids(cf, 'calcext', 'condition');
      const parsed = conds.map((cd) => {
        const rule = parseCondition(attr(cd, 'calcext', 'value') || '');
        return rule && { ...rule, style: condStyle(styles, attr(cd, 'calcext', 'apply-style-name')) };
      });
      if (!target || !conds.length || parsed.some((x) => !x) || kids(cf).length !== conds.length) {
        keptCond.push(serialize(cf));
        continue;
      }
      for (const rule of parsed) calcextRules.push({ range: rangeText(target), ...rule });
    }
  };

  const readRow = (row, rep) => {
    const rs = styles.get('table-row', attr(row, 'table', 'style-name'));
    const rp = kid(rs, 'style', 'table-row-properties');
    const optimal = attr(rp, 'style', 'use-optimal-row-height') !== 'false';
    const h = optimal ? null : lengthPx(attr(rp, 'style', 'row-height'));
    const cells = [];
    let cc = 0;
    let hasContent = false;
    for (const cell of kids(row, 'table')) {
      if (cell.localName !== 'table-cell' && cell.localName !== 'covered-table-cell') continue;
      const crep = Number(attr(cell, 'table', 'number-columns-repeated')) || 1;
      const covered = cell.localName === 'covered-table-cell';
      const raw = covered ? '' : cellRaw(cell);
      const styleName = attr(cell, 'table', 'style-name') || colDefaults[cc] || null;
      const resolved = styleName ? styles.cell(styleName) : { style: null, maps: [] };
      let style = resolved.style;
      const note = kid(cell, 'office', 'annotation');
      const validation = attr(cell, 'table', 'content-validation-name');
      if (note || validation) style = { ...(style || {}), ...(note ? { note: serialize(note) } : {}), ...(validation ? { validation } : {}) };
      // Properties the cell only inherits from its column are the column's.
      const colSt = colDefaults[cc] ? styles.cell(colDefaults[cc]).style : null;
      if (style && colSt && attr(cell, 'table', 'style-name')) {
        const own = { ...style };
        for (const [k, v] of Object.entries(colSt)) if (own[k] === v) delete own[k];
        style = Object.keys(own).length ? own : null;
      }
      const spanC = Number(attr(cell, 'table', 'number-columns-spanned')) || 1;
      const spanR = Number(attr(cell, 'table', 'number-rows-spanned')) || 1;
      const hasFrames = kids(cell, 'draw').length > 0;
      const meaningful = raw !== '' || (style && !sameStyle(style, colSt)) || spanC > 1 || spanR > 1 || resolved.maps.length || hasFrames;
      if (meaningful && cc < MAX_COLS) {
        // Whole-row formatting repeated over the rest of the row is not kept.
        const n = raw === '' && crep > 64 ? 0 : Math.min(crep, MAX_COLS - cc);
        for (let k = 0; k < n; k += 1) {
          cells.push({ c: cc + k, raw, style, spanC, spanR, maps: resolved.maps });
          if (raw !== '') hasContent = true;
        }
        if (hasFrames) frames(cell, { c: cc });
      }
      cc += crep;
    }
    // Rows repeated with nothing in them only move the cursor.
    const copies = cells.length || h ? (hasContent || rep <= 1000 ? rep : 0) : 0;
    for (let k = 0; k < copies; k += 1) {
      const rr = r + k;
      if (h && Math.abs(h - DEFAULT_ROW_H) > 0.5) sheet.rowHeights[rr] = Math.round(h);
      for (const cell of cells) {
        if (cell.raw !== '') sheet.put(rr, cell.c, cell.raw);
        if (cell.style) sheet.setCellStyle(rr, cell.c, cell.style);
        if (cell.spanC > 1 || cell.spanR > 1) sheet.merges.push({ r1: rr, c1: cell.c, r2: rr + cell.spanR - 1, c2: cell.c + cell.spanC - 1 });
        for (const map of cell.maps) {
          const cond = attr(map, 'style', 'condition');
          const apply = attr(map, 'style', 'apply-style-name');
          const base = attr(map, 'style', 'base-cell-address');
          const key = `${cond}\u0000${apply}\u0000${base}`;
          const e = condCells.get(key) || { cond, apply, base, r1: rr, c1: cell.c, r2: rr, c2: cell.c };
          e.r1 = Math.min(e.r1, rr);
          e.c1 = Math.min(e.c1, cell.c);
          e.r2 = Math.max(e.r2, rr);
          e.c2 = Math.max(e.c2, cell.c);
          condCells.set(key, e);
        }
      }
      for (const fr of charts) if (fr.cellPos && fr.cellPos.r == null) fr.cellPos.r = rr;
    }
    for (const fr of charts) if (fr.cellPos && fr.cellPos.r == null) fr.cellPos.r = r;
    return rep;
  };
  readRows(table);
  sheet.trimRows();

  // Conditional formats: the newer LibreOffice form wins over the style maps it mirrors.
  if (calcextRules.length || keptCond.length) sheet.cond = calcextRules;
  else {
    for (const e of condCells.values()) {
      const rule = parseCondition(e.cond || '');
      if (!rule) continue;
      const base = parseOdfRange(e.base);
      const top = base ? { r1: Math.min(base.r1, e.r1), c1: Math.min(base.c1, e.c1) } : e;
      sheet.cond.push({ range: rangeText({ r1: top.r1, c1: top.c1, r2: e.r2, c2: e.c2 }), ...rule, style: condStyle(styles, e.apply) });
    }
  }
  if (keptCond.length) sheet.kept = { ...(sheet.kept || {}), cond: keptCond };
  if (headerRows) sheet.print = { ...(sheet.print || {}), repeatRows: headerRows };

  // Charts: absolute position → anchor cell + offset.
  const width = (k) => sheet.colWidths[k] ?? DEFAULT_COL_W;
  const height = (k) => sheet.rowHeights[k] ?? DEFAULT_ROW_H;
  sheet.charts = charts.map(({ x, y, cellPos, ...ch }) => {
    let cx = 0;
    let col = 0;
    while (cx + width(col) <= x && col < 1000) cx += width(col++);
    let cy = 0;
    let row = 0;
    while (cy + height(row) <= y && row < 100000) cy += height(row++);
    void cellPos;
    return { ...ch, anchor: { r: row, c: col, dx: Math.round(x - cx), dy: Math.round(y - cy) } };
  });
  if (shapes.length) sheet.kept = { ...(sheet.kept || {}), shapes };

  // Widths far right of the data are the file's defaults: not kept.
  const used = Math.max(sheet.usedRange.cols, sheet.colStyles.length, ...sheet.charts.map((ch) => ch.anchor.c + 1)) + 10;
  for (const k of Object.keys(sheet.colWidths)) if (Number(k) >= used) delete sheet.colWidths[k];
  for (const [k, w] of Object.entries(sheet.colWidths)) if (Math.abs(w - DEFAULT_COL_W) <= 0.5) delete sheet.colWidths[k];
  return sheet;
}

const sameStyle = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

function readPrint(styles, masterName) {
  const master = styles.masters.get(masterName);
  if (!master) return null;
  const layout = styles.pageLayouts.get(attr(master, 'style', 'page-layout-name'));
  const pp = kid(layout, 'style', 'page-layout-properties');
  const p = resolvePrint(null);
  if (pp) {
    const w = lengthCm(attr(pp, 'fo', 'page-width'));
    const h = lengthCm(attr(pp, 'fo', 'page-height'));
    if (w && h) {
      const [a, b] = [Math.min(w, h), Math.max(w, h)];
      const paper = Object.entries(PAGE_SIZES).find(([, [x, y]]) => Math.abs(x - a) < 0.2 && Math.abs(y - b) < 0.2);
      if (paper) p.paper = paper[0];
      p.orientation = attr(pp, 'style', 'print-orientation') === 'landscape' || w > h ? 'landscape' : 'portrait';
    }
    for (const side of ['top', 'bottom', 'left', 'right']) {
      const m = lengthCm(attr(pp, 'fo', `margin-${side}`));
      if (m != null) p.margins[side] = m;
    }
    const what = (attr(pp, 'style', 'print') || '').split(/\s+/);
    p.gridlines = what.includes('grid');
    p.headings = what.includes('headers');
    p.fit = attr(pp, 'style', 'scale-to-X') === '1' ? 'width' : attr(pp, 'style', 'scale-to-pages') === '1' ? 'page' : 'none';
    p.center = /horizontal|both/.test(attr(pp, 'style', 'table-centering') || '');
  }
  const band = (tag) => {
    const el = kid(master, 'style', tag);
    if (!el || attr(el, 'style', 'display') === 'false') return null;
    const out = { left: '', center: '', right: '' };
    const regions = ['left', 'center', 'right'].map((k) => [k, kid(el, 'style', `region-${k}`)]);
    if (regions.some(([, x]) => x)) for (const [k, x] of regions) out[k] = x ? bandText(x) : '';
    else out.center = bandText(el);
    return hasBand(out) ? out : null;
  };
  p.header = band('header');
  p.footer = band('footer');
  return p;
}

function bandText(el) {
  const walk = (node) => {
    let s = '';
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) s += c.nodeValue;
      else if (c.nodeType === 1 && c.namespaceURI === NS.text) {
        const field = { 'page-number': '{page}', 'page-count': '{pages}', 'sheet-name': '{sheet}', title: '{title}', date: '{date}', 'file-name': '{title}' }[c.localName];
        if (field) s += field;
        else if (c.localName === 's') s += ' '.repeat(Number(attr(c, 'text', 'c')) || 1);
        else s += walk(c);
      }
    }
    return s;
  };
  return kids(el, 'text', 'p').map(walk).join(' ');
}

void dateToSerial;
