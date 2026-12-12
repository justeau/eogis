/**
 * Charts placed on a sheet. A chart reads a range of its own sheet:
 * the first column gives the labels when it holds text (or dates), every other column with
 * numbers is a series; a first row of text names the series.
 *
 * chart: { id, type: 'bar'|'barh'|'line'|'area'|'pie', range: "A1:C9", title, anchor: { r, c, dx, dy }, w, h, legend }
 */
import { displayValue } from './values';
import { colName, parseRangeName } from './address';

export const CHART_TYPES = ['bar', 'barh', 'line', 'area', 'pie'];
export const MAX_SERIES = 8;
export const MAX_POINTS = 500;

// Validated categorical palette (fixed order, never cycled), light and dark steps.
export const SERIES_COLORS = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
};

/**
 * @returns {{ labels, series: [{ name, values, col }], labelCol, headerRow, r1, r2, c1, c2, truncated } | null}
 */
export function chartData(sheet, range, columnLabel = (c) => `Column ${colName(c)}`) {
  const rg = typeof range === 'string' ? parseRangeName(range) : range;
  if (!rg) return null;
  const r1 = rg.r1;
  const c1 = rg.c1;
  const r2 = Math.min(rg.r2, sheet.rowCount - 1);
  const c2 = Math.min(rg.c2, sheet.colCount - 1);
  if (r2 < r1 || c2 < c1) return null;
  const cell = (r, c) => sheet.cell(r, c);
  const isNum = (r, c) => typeof cell(r, c).value === 'number';
  const shown = (r, c) => displayValue(cell(r, c), sheet.numFmt(r, c), sheet.lang, sheet.style(r, c)?.dec);

  const firstRowText = [];
  for (let c = c1; c <= c2; c += 1) firstRowText.push(cell(r1, c).kind !== 'empty' && !isNum(r1, c));
  const headerRow = r2 > r1 && firstRowText.some(Boolean) && firstRowText.filter(Boolean).length >= Math.ceil((c2 - c1 + 1) / 2);
  const rs = headerRow ? r1 + 1 : r1;
  let labelCol = null;
  if (c2 > c1) {
    let text = 0;
    for (let r = rs; r <= r2; r += 1) if (cell(r, c1).kind !== 'empty' && (!isNum(r, c1) || cell(r, c1).isDate || sheet.numFmt(r, c1).startsWith('date'))) text += 1;
    if (text >= (r2 - rs + 1) / 2) labelCol = c1;
  }
  const rows = [];
  for (let r = rs; r <= r2 && rows.length < MAX_POINTS; r += 1) rows.push(r);
  const labels = rows.map((r) => (labelCol != null ? shown(r, labelCol) : String(r + 1)));
  const series = [];
  for (let c = c1; c <= c2 && series.length < MAX_SERIES; c += 1) {
    if (c === labelCol) continue;
    if (!rows.some((r) => isNum(r, c))) continue;
    series.push({
      name: headerRow ? shown(r1, c) : columnLabel(c),
      values: rows.map((r) => (isNum(r, c) ? cell(r, c).value : null)),
      col: c,
    });
  }
  return series.length ? { labels, series, labelCol, headerRow, r1, r2, c1, c2, rs, truncated: r2 - rs + 1 > MAX_POINTS } : null;
}

let ids = 0;
export const newChartId = () => `chart-${Date.now().toString(36)}-${(ids += 1)}`;
