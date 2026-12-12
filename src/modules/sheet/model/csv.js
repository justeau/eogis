/**
 * CSV/TSV ⇄ rows of raw strings. Keeps the file's conventions (delimiter, line ending,
 * BOM, final newline) so opening and saving a file does not rewrite it needlessly.
 */
import Papa from 'papaparse';
import { isError } from './values';

export const DEFAULT_META = { delimiter: ',', newline: '\r\n', bom: true, trailingNewline: true };

/**
 * Delimiter whose count is the same on every record (quotes respected), preferring the
 * most frequent. Papa's guess picks "," for short ";" files, which French users produce.
 */
export function guessDelimiter(text) {
  const sample = text.slice(0, 64 * 1024);
  const candidates = [',', ';', '\t', '|'];
  const records = [];
  let counts = Object.fromEntries(candidates.map((c) => [c, 0]));
  let inQuotes = false;
  for (let i = 0; i < sample.length; i += 1) {
    const ch = sample[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && sample[i + 1] === '\n') i += 1;
      records.push(counts);
      counts = Object.fromEntries(candidates.map((c) => [c, 0]));
    } else if (!inQuotes && ch in counts) counts[ch] += 1;
  }
  if (Object.values(counts).some((n) => n > 0) || !records.length) records.push(counts);
  let best = ',';
  let bestScore = 0;
  for (const c of candidates) {
    const n = records.map((r) => r[c]);
    if (!n[0]) continue;
    const consistent = n.every((x) => x === n[0]);
    const score = (consistent ? 1000 : 0) + n[0];
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

export function parseCsv(text, { tsv = false } = {}) {
  const bom = text.charCodeAt(0) === 0xfeff;
  const body = bom ? text.slice(1) : text;
  if (!body) return { rows: [], meta: { ...DEFAULT_META, delimiter: tsv ? '\t' : ',', bom } };
  const res = Papa.parse(body, {
    delimiter: tsv ? '\t' : guessDelimiter(body),
    skipEmptyLines: false,
  });
  const rows = res.data;
  const trailingNewline = /\r?\n$/.test(body);
  if (trailingNewline && rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') rows.pop();
  // Papa guesses "," for single-column files; keep that.
  const meta = { delimiter: res.meta.delimiter || ',', newline: res.meta.linebreak || '\n', bom, trailingNewline };
  // Original column count, measured before the grid drops trailing empty cells.
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  for (const row of rows) while (row.length && row[row.length - 1] === '') row.pop();
  while (rows.length && rows[rows.length - 1].length === 0) rows.pop();
  return { rows, meta, width };
}

/** Value written for a formula cell: CSV only keeps values. */
function csvValue(cell, meta) {
  const v = cell.value;
  if (v == null) return '';
  if (isError(v)) return v.code;
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') {
    const s = String(Number(v.toPrecision(15)));
    // Files separated by ";" are usually French: decimal comma.
    return meta.delimiter === ';' ? s.replace('.', ',') : s;
  }
  return String(v);
}

/**
 * @param sheet Sheet instance
 * @param meta conventions of the original file (DEFAULT_META for a new one)
 * @param minWidth original column count, so trailing empty columns survive
 */
export function serializeCsv(sheet, meta = DEFAULT_META, minWidth = 0) {
  const width = Math.max(sheet.colCount, minWidth);
  const data = sheet.rows.map((row, r) => {
    const out = new Array(width).fill('');
    row.forEach((raw, c) => {
      out[c] = raw[0] === '=' && raw.length > 1 ? csvValue(sheet.cell(r, c), meta) : raw;
    });
    return out;
  });
  if (!data.length) return meta.bom ? '﻿' : '';
  const text = Papa.unparse(data, { delimiter: meta.delimiter, newline: meta.newline, quotes: false, escapeFormulae: false });
  return (meta.bom ? '﻿' : '') + text + (meta.trailingNewline ? meta.newline : '');
}

/** Clipboard: tab-separated text, as spreadsheets exchange it. */
export function toTsv(grid) {
  return grid.map((row) => row.map((v) => (/[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join('\t')).join('\n');
}

export function fromTsv(text) {
  const clean = text.replace(/\r?\n$/, '');
  if (!clean.includes('\t') && !clean.includes('\n')) return [[clean]];
  return Papa.parse(clean, { delimiter: '\t', skipEmptyLines: false }).data;
}
