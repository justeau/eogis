/**
 * Interpretation of what the user typed, and display of computed values.
 * A cell always keeps its raw text; numbers, dates, booleans are derived from it.
 */

export class FormulaError {
  constructor(code) {
    this.code = code; // '#DIV/0!', '#VALUE!', '#REF!', '#NAME?', '#N/A', '#NUM!', '#CIRC!'
  }
  toString() {
    return this.code;
  }
}
export const isError = (v) => v instanceof FormulaError;
export const err = (code) => new FormulaError(code);

// ---- Dates as spreadsheet serial numbers (days since 1899-12-30, like Excel/LibreOffice) ----
const EPOCH = Date.UTC(1899, 11, 30);
const DAY = 86_400_000;
export const dateToSerial = (y, m, d) => (Date.UTC(y, m - 1, d) - EPOCH) / DAY;
export const serialToDate = (n) => new Date(EPOCH + Math.round(n * DAY));
export function todaySerial(now = new Date()) {
  return dateToSerial(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

const validDate = (y, m, d) => {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/** "2026-12-09", "09/12/2026" (fr), "12/09/2026" (en) → serial, or null. */
export function parseDate(s, lang) {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) {
    const [y, mo, d] = [+m[1], +m[2], +m[3]];
    return validDate(y, mo, d) ? dateToSerial(y, mo, d) : null;
  }
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(s);
  if (m) {
    const [a, b, y] = [+m[1], +m[2], +m[3]];
    const [d, mo] = lang === 'en' ? [b, a] : [a, b];
    return validDate(y, mo, d) ? dateToSerial(y, mo, d) : null;
  }
  return null;
}

const SPACES = /[\s  ]/g;

/**
 * Number in either convention. Unambiguous forms are accepted whatever the language
 * ("3,5" and "3.5" are both 3.5); "1,234" / "1.234" follow the UI language.
 */
/**
 * A number as a raw cell value that reads the same in every language: "0.035" would be
 * 35 in French ("." groups thousands there), so such values get a trailing zero ("0.0350").
 */
export function numberRaw(n) {
  const s = String(n);
  return /^[+-]?\d{1,3}\.\d{3}$/.test(s) ? `${s}0` : s;
}

export function parseNumber(input, lang) {
  let s = input.trim();
  if (!s) return null;
  let factor = 1;
  if (/%$/.test(s)) {
    factor = 0.01;
    s = s.slice(0, -1).trim();
  }
  s = s.replace(/^[€$£]\s*|\s*[€$£]$/g, '');
  if (/[\s  ]/.test(s)) {
    // Spaces are only allowed as thousands separators: "1 234,5".
    if (!/^[+-]?\d{1,3}([\s  ]\d{3})+([.,]\d+)?$/.test(s)) return null;
    s = s.replace(SPACES, '');
  }
  if (!/^[+-]?[\d.,]+([eE][+-]?\d+)?$/.test(s) || !/\d/.test(s)) return null;
  const commas = (s.match(/,/g) || []).length;
  const dots = (s.match(/\./g) || []).length;
  let normalized;
  if (commas && dots) {
    // The last separator is the decimal one: "1.234,5" or "1,234.5".
    const dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
    const thou = dec === ',' ? '.' : ',';
    if (!new RegExp(`^[+-]?\\d{1,3}(\\${thou}\\d{3})*\\${dec}\\d+$`).test(s)) return null;
    normalized = s.split(thou).join('').replace(dec, '.');
  } else if (commas > 1 || dots > 1) {
    const sep = commas > 1 ? ',' : '.';
    if (!new RegExp(`^[+-]?\\d{1,3}(\\${sep}\\d{3})+$`).test(s)) return null;
    normalized = s.split(sep).join('');
  } else if (commas === 1 || dots === 1) {
    const sep = commas ? ',' : '.';
    const [, frac] = s.split(sep);
    const ambiguous = frac.length === 3 && /^[+-]?\d{1,3}[.,]\d{3}$/.test(s);
    // "1,234": thousands in English, decimal in French; "1.234": the opposite.
    const isThousands = ambiguous && ((sep === ',' && lang === 'en') || (sep === '.' && lang === 'fr'));
    normalized = isThousands ? s.replace(sep, '') : s.replace(sep, '.');
  } else normalized = s;
  const n = Number(normalized);
  return Number.isFinite(n) ? n * factor : null;
}

const BOOLEANS = { TRUE: true, FALSE: false, VRAI: true, FAUX: false };

/** "14:30", "14:30:15" → fraction of a day, or null. */
export function parseTime(s) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m || +m[1] > 23 || +m[2] > 59 || +(m[3] || 0) > 59) return null;
  return (+m[1] * 3600 + +m[2] * 60 + +(m[3] || 0)) / 86400;
}

/**
 * @returns {{ kind: 'empty'|'formula'|'number'|'date'|'bool'|'text', value: any }}
 * Dates are numbers (serials) with kind 'date' so arithmetic works on them.
 */
export function interpret(raw, lang, colFormat) {
  if (raw == null || raw === '') return { kind: 'empty', value: null };
  if (raw[0] === '=' && raw.length > 1) return { kind: 'formula', value: null };
  if (colFormat === 'text') return { kind: 'text', value: raw };
  if (raw[0] === "'") return { kind: 'text', value: raw.slice(1) };
  const n = parseNumber(raw, lang);
  if (n !== null) return { kind: 'number', value: n };
  const trimmed = raw.trim();
  const d = parseDate(trimmed, lang);
  if (d !== null) return { kind: 'date', value: d };
  const tm = parseTime(trimmed);
  if (tm !== null) return { kind: 'time', value: tm };
  const sp = trimmed.lastIndexOf(' ');
  if (sp > 0) {
    const dd = parseDate(trimmed.slice(0, sp), lang);
    const tt = dd === null ? null : parseTime(trimmed.slice(sp + 1));
    if (tt !== null) return { kind: 'datetime', value: dd + tt };
  }
  const b = BOOLEANS[raw.trim().toUpperCase()];
  if (b !== undefined) return { kind: 'bool', value: b };
  return { kind: 'text', value: raw };
}

// ---- Display ----

/** Number formats a cell can have. `dec` (decimals) refines number, percent, currency and scientific. */
export const FORMATS = ['auto', 'number', 'integer', 'percent', 'currency-eur', 'currency-usd', 'currency-gbp', 'date', 'date-long', 'time', 'datetime', 'scientific', 'text'];
export const DEFAULT_DECIMALS = { number: 2, percent: 2, 'currency-eur': 2, 'currency-usd': 2, 'currency-gbp': 2, scientific: 2, integer: 0 };
export const hasDecimals = (format) => format in DEFAULT_DECIMALS && format !== 'integer';
export const isDateFormat = (format) => format === 'date' || format === 'date-long' || format === 'datetime' || format === 'time';

const nf = new Map();
const numberFormat = (lang, opts) => {
  const key = lang + JSON.stringify(opts);
  if (!nf.has(key)) nf.set(key, new Intl.NumberFormat(lang, opts));
  return nf.get(key);
};
const dfCache = new Map();
const dateFormat = (lang, opts) => {
  const key = lang + JSON.stringify(opts);
  if (!dfCache.has(key)) dfCache.set(key, new Intl.DateTimeFormat(lang, { timeZone: 'UTC', ...opts }));
  return dfCache.get(key);
};

/** Removes floating noise: 0.1 + 0.2 → 0.3. */
export const clean = (n) => (Number.isInteger(n) ? n : Number(n.toPrecision(15)));

const CURRENCY = { 'currency-eur': 'EUR', 'currency-usd': 'USD', 'currency-gbp': 'GBP' };

export function formatNumber(n, format, lang, dec) {
  const fixed = dec != null ? { minimumFractionDigits: dec, maximumFractionDigits: dec } : null;
  switch (format) {
    case 'number':
      return numberFormat(lang, fixed || { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
    case 'integer':
      return numberFormat(lang, { maximumFractionDigits: 0 }).format(n);
    case 'percent':
      return numberFormat(lang, { style: 'percent', ...(fixed || { maximumFractionDigits: 2 }) }).format(n);
    case 'currency-eur':
    case 'currency-usd':
    case 'currency-gbp':
      return numberFormat(lang, { style: 'currency', currency: CURRENCY[format], ...(fixed || {}) }).format(n);
    case 'scientific': {
      const [m, e] = n.toExponential(dec ?? 2).split('e');
      return `${lang === 'fr' ? m.replace('.', ',') : m}E${e[0] === '-' ? '-' : '+'}${e.replace(/^[+-]/, '').padStart(2, '0')}`;
    }
    case 'date':
      return Number.isFinite(n) ? dateFormat(lang, {}).format(serialToDate(n)) : String(n);
    case 'date-long':
      return Number.isFinite(n) ? dateFormat(lang, { dateStyle: 'long' }).format(serialToDate(n)) : String(n);
    case 'time':
      return Number.isFinite(n) ? dateFormat(lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(serialToDate(n)) : String(n);
    case 'datetime':
      return Number.isFinite(n) ? dateFormat(lang, { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' }).format(serialToDate(n)) : String(n);
    default:
      return numberFormat(lang, { useGrouping: false, maximumFractionDigits: 10 }).format(clean(n));
  }
}

/**
 * Text shown in a cell.
 * @param cell { raw, kind, value } where value is the computed value for formulas
 */
export function displayValue({ raw, kind, value }, format, lang, dec) {
  if (kind === 'empty') return '';
  if (value instanceof FormulaError) return value.code;
  if (typeof value === 'boolean') return lang === 'fr' ? (value ? 'VRAI' : 'FAUX') : value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') {
    const auto = !format || format === 'auto' || format === 'text';
    // A typed literal keeps its look unless a format is chosen, except a decimal point
    // where the language uses a comma (numbers read from .xlsx/.ods or an English CSV).
    if (auto && kind !== 'formula') {
      if (kind === 'number' && lang === 'fr' && /^[+-]?\d*\.\d+$/.test(raw.trim())) return formatNumber(value, 'auto', lang);
      return raw;
    }
    return formatNumber(value, kind === 'date' && auto ? 'date' : auto ? 'auto' : format, lang, dec);
  }
  if (value == null) return '';
  return String(value);
}

// ---- Format codes, for TEXT() ("0.00", "#,##0 €", "dd/mm/yyyy", "jj mmmm aaaa", "0%") ----

const pad = (n, w) => String(n).padStart(w, '0');

function formatDateCode(serial, code, lang) {
  const d = serialToDate(serial);
  const secs = Math.round((serial - Math.floor(serial)) * 86400);
  const parts = { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: Math.floor(secs / 3600) % 24, n: Math.floor(secs / 60) % 60, s: secs % 60 };
  const ampm = /AM\/PM/i.test(code);
  const tokens = code.match(/"[^"]*"|\[[^\]]*\]|AM\/PM|yyyy|aaaa|yy|aa|mmmm|mmm|mm|m|dddd|jjjj|ddd|jjj|dd|jj|d|j|hh|h|ss|s|\\.|./gi) || [];
  let out = '';
  tokens.forEach((tok, i) => {
    const low = tok.toLowerCase();
    // "m" after h or before s means minutes.
    const prev = tokens.slice(0, i).reverse().find((t) => /^[a-z]/i.test(t) && !/^"/.test(t));
    const next = tokens.slice(i + 1).find((t) => /^[a-z]/i.test(t) && !/^"/.test(t));
    const minutes = /^m{1,2}$/.test(low) && (/^h/i.test(prev || '') || /^s/i.test(next || ''));
    if (tok[0] === '"') out += tok.slice(1, -1);
    else if (tok[0] === '\\') out += tok[1];
    else if (tok[0] === '[') out += '';
    else if (low === 'am/pm') out += parts.h < 12 ? 'AM' : 'PM';
    else if (low === 'yyyy' || low === 'aaaa') out += parts.y;
    else if (low === 'yy' || low === 'aa') out += pad(parts.y % 100, 2);
    else if (minutes) out += low === 'mm' ? pad(parts.n, 2) : parts.n;
    else if (low === 'mmmm') out += dateFormat(lang, { month: 'long' }).format(d);
    else if (low === 'mmm') out += dateFormat(lang, { month: 'short' }).format(d);
    else if (low === 'mm') out += pad(parts.m, 2);
    else if (low === 'm') out += parts.m;
    else if (low === 'dddd' || low === 'jjjj') out += dateFormat(lang, { weekday: 'long' }).format(d);
    else if (low === 'ddd' || low === 'jjj') out += dateFormat(lang, { weekday: 'short' }).format(d);
    else if (low === 'dd' || low === 'jj') out += pad(parts.d, 2);
    else if (low === 'd' || low === 'j') out += parts.d;
    else if (low === 'hh') out += pad(ampm ? parts.h % 12 || 12 : parts.h, 2);
    else if (low === 'h') out += ampm ? parts.h % 12 || 12 : parts.h;
    else if (low === 'ss') out += pad(parts.s, 2);
    else if (low === 's') out += parts.s;
    else out += tok;
  });
  return out;
}

/** Formats a number with a spreadsheet format code. */
export function formatCode(value, code, lang) {
  if (typeof value !== 'number') return value == null ? '' : String(value);
  const sections = code.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  let section = sections[0];
  let n = value;
  if (value < 0 && sections[1] !== undefined) {
    section = sections[1];
    n = -value;
  } else if (value === 0 && sections[2] !== undefined) section = sections[2];
  const bare = section.replace(/"[^"]*"|\\./g, '');
  if (/[ymdhsjaq]/i.test(bare.replace(/E[+-]/i, '')) && !/^[#0.,\s%]*$/.test(bare)) return formatDateCode(n, section, lang);
  if (/^@$/.test(section.trim())) return String(value);
  const dec = lang === 'fr' ? ',' : '.';
  const group = lang === 'fr' ? ' ' : ',';
  const m = /([#0?][#0?,\s ]*)?(?:[.,]([0#?]+))?/.exec(bare);
  // Locate the numeric pattern in the section, keep literal text around it.
  const numMatch = /[#0?](?:[#0?,  ]*[#0?])?(?:[.,][#0?]+)?|[.,][#0?]+/.exec(section.replace(/"[^"]*"/g, (q) => '\u0000'.repeat(q.length)));
  if (!numMatch || !m) return section.replace(/"([^"]*)"/g, '$1');
  const pattern = numMatch[0];
  const hasPercent = section.includes('%');
  if (hasPercent) n *= 100;
  // Decimal separator in the pattern: the last "." or "," followed only by digits placeholders.
  const dm = /[.,]([0#?]+)$/.exec(pattern);
  const intPat = dm ? pattern.slice(0, dm.index) : pattern;
  const decPat = dm ? dm[1] : '';
  const grouping = /[#0?][,  ][#0?]{3}/.test(intPat);
  const minDec = (decPat.match(/0/g) || []).length;
  const maxDec = decPat.length;
  const minInt = (intPat.match(/0/g) || []).length;
  let [ip, fp = ''] = Math.abs(n).toFixed(maxDec).split('.');
  fp = fp.replace(/0+$/, '');
  while (fp.length < minDec) fp += '0';
  ip = ip.replace(/^0+(?=\d)/, '');
  if (ip === '0' && minInt === 0) ip = '';
  ip = ip.padStart(minInt, '0');
  if (grouping) ip = ip.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  let num = ip + (fp ? dec + fp : '');
  if (n < 0 && !(value < 0 && sections[1] !== undefined)) num = `-${num}`;
  const before = section.slice(0, numMatch.index);
  const after = section.slice(numMatch.index + pattern.length);
  const lit = (s) => s.replace(/"([^"]*)"/g, '$1').replace(/\\(.)/g, '$1');
  return lit(before) + num + lit(after);
}
