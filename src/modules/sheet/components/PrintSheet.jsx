import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useT } from '../../../i18n/I18nProvider';
import { useDocumentStore } from '../../../core/documentStore';
import { baseName } from '../../../core/fileTypes';
import { useSheetStore, ROW_H, DEFAULT_W } from '../sheetStore';
import { colName, parseRangeName } from '../model/address';
import { resolvePrint, paperDims, hasBand } from '../model/print';
import { fontCss } from '../../doc/rich/fonts';
import { cellView, cellCss, borderCss, PT } from './cellView';
import { isPicture } from '../model/placed';

const MAX_ROWS = 5000;
const MAX_COLS = 200;
const PX_PER_CM = 96 / 2.54;

/** "Page {page} / {pages}" → CSS content value. */
function bandContent(text, fields) {
  const parts = [];
  let rest = text;
  const re = /\{(page|pages|sheet|title|date)\}/;
  while (rest) {
    const m = re.exec(rest);
    if (!m) {
      parts.push(JSON.stringify(rest));
      break;
    }
    if (m.index) parts.push(JSON.stringify(rest.slice(0, m.index)));
    if (m[1] === 'page') parts.push('counter(page)');
    else if (m[1] === 'pages') parts.push('counter(pages)');
    else parts.push(JSON.stringify(fields[m[1]] || ''));
    rest = rest.slice(m.index + m[0].length);
  }
  return parts.join(' ') || '""';
}

/** Everything needed to print one sheet. */
function buildSheet(sheet, index, { t, title, lang, defaults, charting }) {
  const p = resolvePrint(sheet.print);
  const used = sheet.usedRange;
  let area = p.area ? parseRangeName(p.area) : null;
  if (!area) {
    let rows = used.rows;
    let cols = used.cols;
    // Charts are printed too: the area reaches them.
    const width = (c) => sheet.colWidths[c] ?? DEFAULT_W;
    const height = (r) => sheet.rowHeights[r] ?? ROW_H;
    for (const ch of sheet.charts) {
      let c = ch.anchor.c;
      let x = ch.anchor.dx + ch.w;
      while (x > 0 && c < MAX_COLS) x -= width(c++);
      let r = ch.anchor.r;
      let y = ch.anchor.dy + ch.h;
      while (y > 0 && r < MAX_ROWS) y -= height(r++);
      rows = Math.max(rows, r);
      cols = Math.max(cols, c);
    }
    if (!rows || !cols) return null;
    area = { r1: 0, c1: 0, r2: rows - 1, c2: cols - 1 };
  }
  area = { ...area, r2: Math.min(area.r2, area.r1 + MAX_ROWS - 1), c2: Math.min(area.c2, area.c1 + MAX_COLS - 1) };
  const widths = [];
  for (let c = area.c1; c <= area.c2; c += 1) widths.push(sheet.colWidths[c] ?? DEFAULT_W);
  const heights = [];
  for (let r = area.r1; r <= area.r2; r += 1) heights.push(sheet.rowHeights[r] ?? ROW_H);

  // Merged cells: anchors get spans, covered cells are skipped.
  const span = new Map();
  const covered = new Set();
  for (const m of sheet.merges) {
    if (m.r1 < area.r1 || m.c1 < area.c1 || m.r1 > area.r2 || m.c1 > area.c2) continue;
    const r2 = Math.min(m.r2, area.r2);
    const c2 = Math.min(m.c2, area.c2);
    span.set(`${m.r1},${m.c1}`, { rowSpan: r2 - m.r1 + 1, colSpan: c2 - m.c1 + 1 });
    for (let r = m.r1; r <= r2; r += 1) for (let c = m.c1; c <= c2; c += 1) if (r !== m.r1 || c !== m.c1) covered.add(`${r},${c}`);
  }

  const rows = [];
  for (let r = area.r1; r <= area.r2; r += 1) {
    const cells = [];
    for (let c = area.c1; c <= area.c2; c += 1) {
      if (covered.has(`${r},${c}`)) continue;
      const { text, st, align } = cellView(sheet, r, c);
      const css = { ...cellCss(st, align, defaults), textAlign: align };
      for (const [k, side] of [['bt', 'Top'], ['bb', 'Bottom'], ['bl', 'Left'], ['br', 'Right']]) {
        const b = borderCss(st?.[k]);
        if (b) css[`border${side}`] = b;
      }
      if (st?.valign) css.verticalAlign = st.valign;
      if (st?.wrap) css.whiteSpace = 'pre-wrap';
      cells.push({ c, text, css, ...(span.get(`${r},${c}`) || {}) });
    }
    rows.push({ r, cells, h: heights[r - area.r1] });
  }

  // Charts and images placed in the area.
  const left = (c) => widths.slice(0, c - area.c1).reduce((a, b) => a + b, 0);
  const top = (r) => heights.slice(0, r - area.r1).reduce((a, b) => a + b, 0);
  // Images placed on the sheet are printed as they are; charts need Chart.js (charting).
  const charts = sheet.charts
    .filter((ch) => ch.anchor.r >= area.r1 && ch.anchor.r <= area.r2 && ch.anchor.c >= area.c1 && ch.anchor.c <= area.c2)
    .map((ch) => ({ id: ch.id, x: left(ch.anchor.c) + ch.anchor.dx, y: top(ch.anchor.r) + ch.anchor.dy, w: ch.w, h: ch.h, src: isPicture(ch) ? ch.src : charting ? charting.chartImage(charting.dataOf(sheet, ch, t), ch, { lang, t }) : null }))
    .filter((ch) => ch.src);

  const tableW = widths.reduce((a, b) => a + b, 0) + (p.headings ? 40 : 0);
  const tableH = heights.reduce((a, b) => a + b, 0) + (p.headings ? 20 : 0);
  const dims = paperDims(p);
  const printW = (dims.width - p.margins.left - p.margins.right) * PX_PER_CM;
  const printH = (dims.height - p.margins.top - p.margins.bottom) * PX_PER_CM - (hasBand(p.header) || hasBand(p.footer) ? 40 : 0);
  let zoom = 1;
  if (p.fit === 'width') zoom = Math.min(1, printW / tableW);
  else if (p.fit === 'page') zoom = Math.min(1, printW / tableW, printH / tableH);

  const name = `s${index}`;
  const fields = { sheet: sheet.name, title, date: new Date().toLocaleDateString(lang) };
  const box = (band, pos) => (p[band]?.[pos] ? `@${band === 'header' ? 'top' : 'bottom'}-${pos} { content: ${bandContent(p[band][pos], fields)}; font: 9pt ${fontCss(defaults.font)}; }` : '');
  const bands = ['header', 'footer'].flatMap((b) => ['left', 'center', 'right'].map((pos) => box(b, pos))).join(' ');
  const css = `@page ${name} { size: ${dims.width}cm ${dims.height}cm; margin: ${p.margins.top}cm ${p.margins.right}cm ${p.margins.bottom}cm ${p.margins.left}cm; ${bands} }`;
  return { name, css, p, area, widths, rows, charts, zoom, repeat: Math.max(0, Math.min(p.repeatRows, rows.length - 1)) };
}

/**
 * The workbook as styled tables, shown only when printing (the grid is virtualized: it would
 * print only the visible cells). Built when the print dialog opens; each sheet has its own
 * page size, margins, header and footer.
 */
export function PrintSheet() {
  const { t } = useT();
  const [pages, setPages] = useState(null);
  // Chart.js is downloaded only for a workbook with charts, ahead of printing ("beforeprint" can't wait).
  const charting = useRef(null);
  const hasCharts = useSheetStore((s) => s.book?.sheets.some((sh) => sh.charts?.some((ch) => !isPicture(ch))));
  useEffect(() => {
    if (!hasCharts || charting.current) return;
    import('../charts/chartConfig').then((m) => {
      charting.current = m;
    });
  }, [hasCharts]);

  useEffect(() => {
    let sheetCss = null;
    const build = () => {
      const { book } = useSheetStore.getState();
      useSheetStore.getState().commitEdit();
      const title = baseName(useDocumentStore.getState().doc?.name || '');
      const defaults = book.defaults || { font: 'Calibri', size: 11 };
      const out = book.sheets
        .map((s, i) => (s.hidden ? null : buildSheet(s, i, { t, title, lang: book.lang, defaults, charting: charting.current })))
        .filter(Boolean);
      sheetCss = new CSSStyleSheet();
      sheetCss.replaceSync(out.map((x) => x.css).join('\n'));
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheetCss];
      // Rendered synchronously: the browser lays out the page right after this event.
      flushSync(() => setPages({ sheets: out, defaults }));
    };
    const clear = () => {
      if (sheetCss) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheetCss);
      sheetCss = null;
      setPages(null);
    };
    window.addEventListener('beforeprint', build);
    window.addEventListener('afterprint', clear);
    return () => {
      window.removeEventListener('beforeprint', build);
      window.removeEventListener('afterprint', clear);
      clear();
    };
  }, [t]);

  if (!pages) return null;
  const { defaults } = pages;
  return (
    <div className="print-book" style={{ fontFamily: fontCss(defaults.font), fontSize: `${defaults.size * PT}px` }}>
      {pages.sheets.map(({ name, p, area, widths, rows, charts, zoom, repeat }) => {
        const head = p.headings ? (
          <tr className="print-heads">
            <th />
            {widths.map((_, i) => (
              <th key={i}>{colName(area.c1 + i)}</th>
            ))}
          </tr>
        ) : null;
        const row = ({ r, cells, h }) => (
          <tr key={r} style={{ height: h }}>
            {p.headings && <th className="print-rowhead">{r + 1}</th>}
            {cells.map(({ c, text, css, rowSpan, colSpan }) => (
              <td key={c} rowSpan={rowSpan} colSpan={colSpan} style={css}>
                {text}
              </td>
            ))}
          </tr>
        );
        return (
          <section key={name} className="print-page" style={{ page: name, zoom }}>
            <div className={`print-wrap ${p.center ? 'mx-auto' : ''}`} style={{ width: widths.reduce((a, b) => a + b, 0) + (p.headings ? 40 : 0) }}>
              <table className={`print-sheet ${p.gridlines ? 'with-grid' : ''}`}>
                <colgroup>
                  {p.headings && <col style={{ width: 40 }} />}
                  {widths.map((w, i) => (
                    <col key={i} style={{ width: w }} />
                  ))}
                </colgroup>
                <thead>
                  {head}
                  {rows.slice(0, repeat).map(row)}
                </thead>
                <tbody>{rows.slice(repeat).map(row)}</tbody>
              </table>
              {charts.map((ch) => (
                <img key={ch.id} src={ch.src} alt="" className="print-chart" style={{ left: ch.x + (p.headings ? 40 : 0), top: ch.y + (p.headings ? 20 : 0), width: ch.w, height: ch.h }} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
