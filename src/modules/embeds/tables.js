/**
 * Tables from the spreadsheet: a range copied in the Spreadsheet (tab-separated text)
 * or a CSV / XLSX / ODS file becomes a Markdown table (values, as displayed; no formulas).
 */
import { extensionOf } from '../../core/fileTypes';

export const MAX_ROWS = 500;
export const MAX_COLS = 30;

/** Tab-separated text with at least 2 rows and 2 columns, as spreadsheets copy it. */
export function looksLikeTsv(text) {
  const lines = (text || '').replace(/\r?\n$/, '').split(/\r?\n/);
  if (lines.length < 2 || !lines.every((l) => l.includes('\t') || l === '')) return false;
  const widths = lines.filter(Boolean).map((l) => l.split('\t').length);
  return widths.length >= 2 && Math.max(...widths) >= 2;
}

/** Simple TSV reader (quotes as written by spreadsheets). */
export function parseTsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === '\t') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

/**
 * Grid of strings → TipTap table (first row = header, as GFM requires).
 * @returns {{ node, truncated: boolean }}
 */
export function gridToTable(grid) {
  let rows = grid.map((r) => r.map((v) => String(v ?? '').replace(/\s*\n\s*/g, ' ').trim()));
  // Drop empty trailing rows and columns.
  while (rows.length && rows[rows.length - 1].every((v) => !v)) rows.pop();
  let width = rows.reduce((w, r) => Math.max(w, r.reduceRight((last, v, i) => (last < 0 && v ? i : last), -1) + 1), 0);
  const truncated = rows.length > MAX_ROWS || width > MAX_COLS;
  rows = rows.slice(0, MAX_ROWS);
  width = Math.max(1, Math.min(width, MAX_COLS));
  if (!rows.length) rows = [['']];
  const cell = (type, text) => ({ type, content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }] });
  const node = {
    type: 'table',
    content: rows.map((r, i) => ({
      type: 'tableRow',
      content: Array.from({ length: width }, (_, c) => cell(i === 0 ? 'tableHeader' : 'tableCell', r[c] || '')),
    })),
  };
  return { node, truncated };
}

/** Displayed values of the first sheet of a CSV / TSV / XLSX / ODS file. */
export async function gridFromFile(file, lang) {
  const ext = extensionOf(file.name);
  const [{ Sheet }, { displayValue }] = await Promise.all([import('../sheet/model/engine'), import('../sheet/model/values')]);
  let sheet;
  if (ext === 'xlsx' || ext === 'ods') {
    const { firstSheet } = await import('../sheet/model/spreadsheet');
    sheet = await firstSheet(new Uint8Array(await file.arrayBuffer()));
    sheet.setLang(lang);
  } else {
    const { parseCsv } = await import('../sheet/model/csv');
    sheet = new Sheet({ rows: parseCsv(await file.text(), { tsv: ext === 'tsv' }).rows, lang });
  }
  return sheet.rows.slice(0, MAX_ROWS + 1).map((row, r) => row.slice(0, MAX_COLS + 1).map((_, c) => displayValue(sheet.cell(r, c), sheet.numFmt(r, c), lang, sheet.style(r, c)?.dec)));
}

export const TABLE_FILE_TYPES = '.csv,.tsv,.xlsx,.ods';

/** Opens the file picker; resolves with a File or null. */
export function pickTableFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = TABLE_FILE_TYPES;
    input.onchange = () => resolve(input.files?.[0] || null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
