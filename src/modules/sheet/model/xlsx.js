/**
 * .xlsx through SheetJS (loaded on demand): every sheet with values, formulas, number
 * formats, merges, column widths, row heights, named ranges and frozen panes.
 * Pictures, maps and charts go as SpreadsheetML drawings (xlsxDrawings.js). Cell styles (fonts,
 * colours, borders) and conditional formats are not written: those need .ods, the native format.
 */
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { interpret, serialToDate, isError, DEFAULT_DECIMALS, numberRaw } from './values';
import { Sheet } from './engine';
import { Book } from './book';
import { tokenize } from './formula/tokenizer';
import { XLFN } from './formula/names';
import { addDrawings, readDrawings } from './xlsxDrawings';

let xlsxPromise = null;
export const loadXlsx = () => (xlsxPromise ??= import('xlsx'));

/** Number format code → { fmt, dec } */
export function formatFromCode(z, XLSX) {
  if (!z || z === 'General') return {};
  if (z === '@') return { fmt: 'text' };
  const first = z.split(';')[0].replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  if (XLSX?.SSF?.is_date?.(z)) {
    const hasDate = /[dy]/i.test(first) || /m{3,}/i.test(first);
    const hasTime = /[hs]/i.test(first);
    if (hasTime && !hasDate) return { fmt: 'time' };
    if (hasTime) return { fmt: 'datetime' };
    return { fmt: /mmmm|mmm/i.test(first) ? 'date-long' : 'date' };
  }
  const dm = /[.]([0#]+)/.exec(first);
  const dec = dm ? dm[1].length : 0;
  if (/E[+-]/i.test(first)) return { fmt: 'scientific', dec };
  if (first.includes('%')) return { fmt: 'percent', dec };
  if (z.includes('€') || /EUR/.test(z)) return { fmt: 'currency-eur', dec };
  if (z.includes('£') || /GBP/.test(z)) return { fmt: 'currency-gbp', dec };
  if (z.includes('$')) return { fmt: 'currency-usd', dec };
  if (/#,##0|#\s##0/.test(first)) return dec ? { fmt: 'number', dec: dec === 2 ? undefined : dec } : { fmt: 'integer' };
  if (dec) return { fmt: 'number', dec: dec === 2 ? undefined : dec };
  return {};
}

const CODES = {
  number: (d) => `#,##0${d ? `.${'0'.repeat(d)}` : ''}`,
  integer: () => '#,##0',
  percent: (d) => `0${d ? `.${'0'.repeat(d)}` : ''}%`,
  'currency-eur': (d) => `#,##0${d ? `.${'0'.repeat(d)}` : ''} [$€-40C]`,
  'currency-usd': (d) => `[$$-409]#,##0${d ? `.${'0'.repeat(d)}` : ''}`,
  'currency-gbp': (d) => `[$£-809]#,##0${d ? `.${'0'.repeat(d)}` : ''}`,
  scientific: (d) => `0${d ? `.${'0'.repeat(d)}` : ''}E+00`,
  date: () => 'yyyy-mm-dd',
  'date-long': () => 'd mmmm yyyy',
  datetime: () => 'yyyy-mm-dd hh:mm',
  time: () => 'hh:mm',
  text: () => '@',
};
export const formatCodeFor = (fmt, dec) => (CODES[fmt] ? CODES[fmt](dec ?? DEFAULT_DECIMALS[fmt] ?? 0) : undefined);

const isoOf = (serial) => {
  const d = serialToDate(serial);
  const date = d.toISOString().slice(0, 10);
  if (Number.isInteger(serial)) return date;
  return `${date} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};

/** Raw text for a cell read from a workbook. */
function rawFromCell(cell, XLSX) {
  if (!cell) return '';
  if (cell.f) return `=${cell.f.replace(/_xlfn\.|_xlws\./g, '')}`;
  switch (cell.t) {
    case 'n':
      if (cell.z && XLSX.SSF.is_date(cell.z)) {
        if (cell.v < 1 && cell.v >= 0) {
          const secs = Math.round(cell.v * 86400);
          return `${Math.floor(secs / 3600)}:${String(Math.floor(secs / 60) % 60).padStart(2, '0')}`;
        }
        return isoOf(cell.v);
      }
      return numberRaw(cell.v);
    case 'b':
      return cell.v ? 'TRUE' : 'FALSE';
    case 'e':
      return cell.w ?? '#VALUE!';
    case 'd':
      return cell.v instanceof Date ? cell.v.toISOString().slice(0, 10) : String(cell.v);
    case 's': {
      const s = String(cell.v ?? '');
      return interpret(s, 'en').kind === 'text' && s[0] !== '=' ? s : `'${s}`;
    }
    default:
      return '';
  }
}

/** Frozen panes, read from the sheet XML (SheetJS does not expose them). */
function frozenPanes(bytes) {
  const out = new Map();
  try {
    const files = unzipSync(bytes, { filter: (f) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(f.name) });
    const wb = strFromU8(files['xl/workbook.xml']);
    const rels = strFromU8(files['xl/_rels/workbook.xml.rels']);
    for (const m of wb.matchAll(/<sheet\b[^>]*name="([^"]*)"[^>]*r:id="([^"]*)"/g)) {
      const target = new RegExp(`Id="${m[2]}"[^>]*Target="([^"]*)"|Target="([^"]*)"[^>]*Id="${m[2]}"`).exec(rels);
      const path = `xl/${(target?.[1] || target?.[2] || '').replace(/^\/?xl\//, '')}`;
      const xml = files[path] ? strFromU8(files[path]) : '';
      const pane = /<pane\b[^>]*>/.exec(xml)?.[0];
      if (pane && /state="frozen"/.test(pane)) {
        out.set(m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'), {
          cols: Number(/xSplit="(\d+)"/.exec(pane)?.[1] || 0),
          rows: Number(/ySplit="(\d+)"/.exec(pane)?.[1] || 0),
        });
      }
    }
  } catch {
    /* not a zip we understand: no frozen panes */
  }
  return out;
}

export async function readXlsx(bytes) {
  const XLSX = await loadXlsx();
  const wb = XLSX.read(bytes, { type: 'array', cellFormula: true, cellNF: true, cellStyles: true, cellDates: false });
  const freezes = frozenPanes(bytes);
  const drawings = readDrawings(bytes);
  const sheets = wb.SheetNames.map((name, i) => {
    const ws = wb.Sheets[name];
    const sheet = new Sheet({ name });
    if (ws?.['!ref']) {
      const range = XLSX.utils.decode_range(ws['!ref']);
      for (let r = 0; r <= range.e.r; r += 1) {
        for (let c = 0; c <= range.e.c; c += 1) {
          const cell = ws[XLSX.utils.encode_cell({ r, c })];
          if (!cell) continue;
          const raw = rawFromCell(cell, XLSX);
          if (raw !== '') sheet.put(r, c, raw);
          const st = {};
          if (cell.z) Object.assign(st, formatFromCode(cell.z, XLSX));
          const fill = cell.s?.fgColor?.rgb;
          if (cell.s?.patternType === 'solid' && fill && /^[0-9A-F]{6,8}$/i.test(fill)) st.bg = `#${fill.slice(-6).toLowerCase()}`;
          for (const k of Object.keys(st)) if (st[k] == null) delete st[k];
          if (Object.keys(st).length) sheet.setCellStyle(r, c, st);
        }
      }
    }
    sheet.trimRows();
    for (const m of ws?.['!merges'] || []) sheet.merges.push({ r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c });
    (ws?.['!cols'] || []).forEach((col, c) => {
      const w = col?.wpx ?? (col?.wch ? col.wch * 7 + 5 : null);
      if (w) sheet.colWidths[c] = Math.round(w);
    });
    (ws?.['!rows'] || []).forEach((row, r) => {
      const h = row?.hpx ?? (row?.hpt ? (row.hpt * 96) / 72 : null);
      if (h) sheet.rowHeights[r] = Math.round(h);
    });
    const f = freezes.get(name);
    if (f) sheet.freeze = f;
    if (drawings[i]?.length) sheet.charts = drawings[i];
    const hidden = wb.Workbook?.Sheets?.[i]?.Hidden;
    if (hidden) sheet.hidden = true;
    return sheet;
  });
  const names = {};
  for (const n of wb.Workbook?.Names || []) if (n.Sheet == null && n.Ref && !n.Name.startsWith('_xlnm')) names[n.Name] = `=${n.Ref.replace(/_xlfn\./g, '')}`;
  const book = new Book({ sheets: sheets.length ? sheets : [new Sheet()], names, active: wb.Workbook?.WBView?.[0]?.activeTab || 0 });
  return { book, title: wb.Props?.Title || '' };
}

/** "=XLOOKUP(...)" → "_xlfn.XLOOKUP(...)" (no "="), as .xlsx files store newer functions. */
function xlsxFormula(raw) {
  let tokens;
  try {
    tokens = tokenize(raw.slice(1), { semicolon: false });
  } catch {
    return raw.slice(1);
  }
  return (
    tokens
      .map((t, i) => {
        const call = t.t === 'name' && tokens[i + 1]?.t === 'op' && tokens[i + 1].v === '(';
        return t.pre + (call && XLFN.has(t.v) ? `_xlfn.${t.v}` : t.text);
      })
      .join('') + (tokens.trail || '')
  );
}

function cellFor(sheet, r, c) {
  const raw = sheet.raw(r, c);
  if (raw === '') return null;
  const fmt = sheet.numFmt(r, c);
  const z = formatCodeFor(fmt, sheet.style(r, c)?.dec);
  const computed = sheet.cell(r, c);
  const dateZ = computed.kind === 'time' ? CODES.time() : computed.kind === 'datetime' ? CODES.datetime() : CODES.date();
  if (computed.kind === 'formula') {
    const v = computed.value;
    const cell = { f: xlsxFormula(raw) };
    if (isError(v)) Object.assign(cell, { t: 'e', v: 0x0f, w: v.code });
    else if (typeof v === 'number') Object.assign(cell, { t: 'n', v, z: computed.isDate && fmt === 'auto' ? CODES.date() : z });
    else if (typeof v === 'boolean') Object.assign(cell, { t: 'b', v });
    else Object.assign(cell, { t: 's', v: v == null ? '' : String(v) });
    return cell;
  }
  switch (computed.kind) {
    case 'number':
      return { t: 'n', v: computed.value, z };
    case 'date':
    case 'time':
    case 'datetime':
      return { t: 'n', v: computed.value, z: fmt === 'auto' ? dateZ : z };
    case 'bool':
      return { t: 'b', v: computed.value };
    default:
      return { t: 's', v: computed.value ?? '', z: fmt === 'text' ? '@' : undefined };
  }
}

/** Frozen panes written into the sheet XML after SheetJS. */
function addPanes(bytes, book) {
  const frozen = book.sheets.map((s, i) => [i, s.freeze]).filter(([, f]) => f && (f.rows || f.cols));
  if (!frozen.length) return bytes;
  const files = unzipSync(bytes);
  for (const [i, f] of frozen) {
    const path = `xl/worksheets/sheet${i + 1}.xml`;
    if (!files[path]) continue;
    const col = String.fromCharCode(65 + Math.min(f.cols, 25));
    const top = `${f.cols ? col : 'A'}${(f.rows || 0) + 1}`;
    const paneName = f.rows && f.cols ? 'bottomRight' : f.rows ? 'bottomLeft' : 'topRight';
    const pane = `<pane${f.cols ? ` xSplit="${f.cols}"` : ''}${f.rows ? ` ySplit="${f.rows}"` : ''} topLeftCell="${top}" activePane="${paneName}" state="frozen"/><selection pane="${paneName}"/>`;
    let xml = strFromU8(files[path]);
    if (/<sheetView\b[^>]*\/>/.test(xml)) xml = xml.replace(/<sheetView\b([^>]*)\/>/, `<sheetView$1>${pane}</sheetView>`);
    else if (/<sheetView\b[^>]*>/.test(xml)) xml = xml.replace(/(<sheetView\b[^>]*>)/, `$1${pane}`);
    else xml = xml.replace(/(<sheetPr\b[^>]*\/>|<sheetPr\b[\s\S]*?<\/sheetPr>)?(<dimension\b[^>]*\/>)?/, (m) => `${m}<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>`);
    files[path] = strToU8(xml);
  }
  return zipSync(files, { level: 6 });
}

/** @returns Uint8Array */
/** @param images Map src → { bytes, ext }: PNG copies of SVG and WebP pictures (prepared in the browser). */
export async function writeXlsx(book, { title = '', images = null } = {}) {
  const XLSX = await loadXlsx();
  const wb = XLSX.utils.book_new();
  for (const sheet of book.sheets) {
    const ws = {};
    let maxR = -1;
    let maxC = -1;
    sheet.rows.forEach((row, r) =>
      row.forEach((_, c) => {
        const cell = cellFor(sheet, r, c);
        if (!cell) return;
        if (cell.z === undefined) delete cell.z;
        ws[XLSX.utils.encode_cell({ r, c })] = cell;
        maxR = Math.max(maxR, r);
        maxC = Math.max(maxC, c);
      })
    );
    for (const m of sheet.merges) {
      maxR = Math.max(maxR, m.r2);
      maxC = Math.max(maxC, m.c2);
    }
    ws['!ref'] = maxR < 0 ? 'A1' : XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
    if (sheet.merges.length) ws['!merges'] = sheet.merges.map((m) => ({ s: { r: m.r1, c: m.c1 }, e: { r: m.r2, c: m.c2 } }));
    const widths = Object.entries(sheet.colWidths);
    if (widths.length) {
      ws['!cols'] = [];
      for (const [c, px] of widths) ws['!cols'][Number(c)] = { wpx: px };
    }
    const heights = Object.entries(sheet.rowHeights);
    if (heights.length) {
      ws['!rows'] = [];
      for (const [r, px] of heights) ws['!rows'][Number(r)] = { hpx: px };
    }
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  const names = Object.entries(book.names || {}).map(([Name, ref]) => ({ Name, Ref: ref.replace(/^=/, '') }));
  wb.Workbook = { ...(wb.Workbook || {}), Names: names, Sheets: book.sheets.map((s) => ({ Hidden: s.hidden ? 1 : 0 })), WBView: [{ activeTab: book.active || 0 }] };
  if (title) wb.Props = { Title: title };
  const out = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }));
  return addDrawings(addPanes(out, book), book, images);
}
