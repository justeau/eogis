/**
 * Book → OpenDocument spreadsheet (.ods), written by hand so that everything the editor
 * manages is kept: several sheets, cell styles, number formats, merges, sizes, frozen panes,
 * conditional formats, charts (embedded chart objects), print settings, named ranges.
 * Parts read from a file that the editor does not manage (comments, drawings, validations…)
 * are written back as they were.
 */
import { zipSync, strToU8 } from 'fflate';
import { svgBytes } from '../../../doc/convert/raster';
import { NS_DECL, ODS_MIME, ODC_MIME, esc, textXml } from '../../../../core/odf';
import { fontInfo } from '../../../doc/rich/fonts';
import { displayValue, isError, serialToDate, isDateFormat, DEFAULT_DECIMALS } from '../values';
import { DEFAULT_ROW_H, DEFAULT_COL_W } from '../engine';
import { colName, parseRangeName, cellName } from '../address';
import { a1ToOdf, odfSheet, rangeToOdfAddress } from './formula';
import { chartData, SERIES_COLORS } from '../chart';
import { resolvePrint, paperDims, hasBand } from '../print';
import { isPicture } from '../placed';

export const PX_PER_CM = 96 / 2.54;
const cm = (px) => `${(px / PX_PER_CM).toFixed(3)}cm`;
const CURRENCY = {
  'currency-eur': { code: 'EUR', symbol: '€', after: true, language: 'fr', country: 'FR' },
  'currency-usd': { code: 'USD', symbol: '$', after: false, language: 'en', country: 'US' },
  'currency-gbp': { code: 'GBP', symbol: '£', after: false, language: 'en', country: 'GB' },
};
export const DEFAULT_FONT = { font: 'Calibri', size: 11 };
const ALIGN = { left: 'start', center: 'center', right: 'end', justify: 'justify' };

const iso = (serial) => {
  const s = serialToDate(serial).toISOString().slice(0, 19);
  return Number.isInteger(serial) ? s.slice(0, 10) : s;
};
const isoTime = (serial) => {
  const secs = Math.round((serial - Math.floor(serial)) * 86400) + Math.floor(serial) * 86400;
  return `PT${String(Math.floor(secs / 3600)).padStart(2, '0')}H${String(Math.floor(secs / 60) % 60).padStart(2, '0')}M${String(secs % 60).padStart(2, '0')}S`;
};

/** Cell address in ODF form: Feuille1.B3 */
const odfCell = (sheetName, r, c) => `${odfSheet(sheetName)}.${cellName(r, c)}`;
const odfRange = (sheetName, r1, c1, r2, c2) => `${odfCell(sheetName, r1, c1)}:${odfCell(sheetName, r2, c2)}`;

class Writer {
  constructor(book, opts) {
    this.book = book;
    this.lang = opts.lang || book.lang || 'en';
    this.defaults = { ...DEFAULT_FONT, ...(book.defaults || {}) };
    this.cellStyles = new Map(); // key → name
    this.cellStyleXml = [];
    this.numberStyles = new Map();
    this.numberStyleXml = [];
    this.colStyles = new Map();
    this.rowStyles = new Map();
    this.condStyles = new Map();
    this.condStyleXml = [];
    this.fonts = new Set([this.defaults.font]);
    this.objects = []; // chart objects
    this.pictures = []; // { path, bytes, mime } of placed images
    this.pictureBySrc = new Map();
  }

  // ---- Number styles ----
  numberStyle(fmt, dec) {
    if (!fmt || fmt === 'auto') return null;
    const key = `${fmt}|${dec ?? ''}`;
    if (this.numberStyles.has(key)) return this.numberStyles.get(key);
    const name = `N${this.numberStyles.size + 100}`;
    const d = dec ?? DEFAULT_DECIMALS[fmt] ?? 0;
    const num = (grouping = true) => `<number:number number:decimal-places="${d}" number:min-decimal-places="${d}" number:min-integer-digits="1"${grouping ? ' number:grouping="true"' : ''}/>`;
    const fr = this.lang === 'fr';
    const sep = (t) => `<number:text>${esc(t)}</number:text>`;
    const dayMonthYear = fr
      ? `<number:day number:style="long"/>${sep('/')}<number:month number:style="long"/>${sep('/')}<number:year number:style="long"/>`
      : `<number:month number:style="long"/>${sep('/')}<number:day number:style="long"/>${sep('/')}<number:year number:style="long"/>`;
    const time = `<number:hours number:style="long"/>${sep(':')}<number:minutes number:style="long"/>`;
    let xml;
    switch (fmt) {
      case 'number':
      case 'integer':
        xml = `<number:number-style style:name="${name}">${num()}</number:number-style>`;
        break;
      case 'percent':
        xml = `<number:percentage-style style:name="${name}">${num(false)}${sep('%')}</number:percentage-style>`;
        break;
      case 'currency-eur':
      case 'currency-usd':
      case 'currency-gbp': {
        const c = CURRENCY[fmt];
        const sym = `<number:currency-symbol number:language="${c.language}" number:country="${c.country}">${esc(c.symbol)}</number:currency-symbol>`;
        xml = `<number:currency-style style:name="${name}">${c.after ? `${num()}${sep(' ')}${sym}` : `${sym}${num()}`}</number:currency-style>`;
        break;
      }
      case 'scientific':
        xml = `<number:number-style style:name="${name}"><number:scientific-number number:decimal-places="${d}" number:min-decimal-places="${d}" number:min-integer-digits="1" number:min-exponent-digits="2"/></number:number-style>`;
        break;
      case 'date':
        xml = `<number:date-style style:name="${name}">${dayMonthYear}</number:date-style>`;
        break;
      case 'date-long':
        xml = fr
          ? `<number:date-style style:name="${name}"><number:day/>${sep(' ')}<number:month number:textual="true" number:style="long"/>${sep(' ')}<number:year number:style="long"/></number:date-style>`
          : `<number:date-style style:name="${name}"><number:month number:textual="true" number:style="long"/>${sep(' ')}<number:day/>${sep(', ')}<number:year number:style="long"/></number:date-style>`;
        break;
      case 'datetime':
        xml = `<number:date-style style:name="${name}">${dayMonthYear}${sep(' ')}${time}</number:date-style>`;
        break;
      case 'time':
        xml = `<number:time-style style:name="${name}">${time}</number:time-style>`;
        break;
      case 'text':
        xml = `<number:text-style style:name="${name}"><number:text-content/></number:text-style>`;
        break;
      default:
        return null;
    }
    this.numberStyles.set(key, name);
    this.numberStyleXml.push(xml);
    return name;
  }

  // ---- Cell styles ----
  styleProps(st) {
    const cellProps = [];
    const textProps = [];
    const paraProps = [];
    if (st.bg) cellProps.push(`fo:background-color="${esc(st.bg)}"`);
    const sides = { bt: 'top', bb: 'bottom', bl: 'left', br: 'right' };
    for (const [k, side] of Object.entries(sides)) if (st[k]) cellProps.push(`fo:border-${side}="${esc(st[k])}"`);
    if (st.valign) cellProps.push(`style:vertical-align="${st.valign}"`);
    if (st.wrap) cellProps.push('fo:wrap-option="wrap"');
    if (st.align) {
      cellProps.push('style:text-align-source="fix"', 'style:repeat-content="false"');
      paraProps.push(`fo:text-align="${ALIGN[st.align] || 'start'}"`);
    }
    if (st.indent) paraProps.push(`fo:margin-left="${(st.indent * 0.35).toFixed(2)}cm"`);
    if (st.font) {
      this.fonts.add(st.font);
      textProps.push(`style:font-name="${esc(st.font)}"`);
    }
    if (st.size) textProps.push(`fo:font-size="${st.size}pt"`, `style:font-size-asian="${st.size}pt"`, `style:font-size-complex="${st.size}pt"`);
    if (st.bold) textProps.push('fo:font-weight="bold"', 'style:font-weight-asian="bold"', 'style:font-weight-complex="bold"');
    if (st.italic) textProps.push('fo:font-style="italic"', 'style:font-style-asian="italic"', 'style:font-style-complex="italic"');
    if (st.underline) textProps.push('style:text-underline-style="solid"', 'style:text-underline-width="auto"', 'style:text-underline-color="font-color"');
    if (st.strike) textProps.push('style:text-line-through-style="solid"', 'style:text-line-through-type="single"');
    if (st.color) textProps.push(`fo:color="${esc(st.color)}"`);
    return (
      (cellProps.length ? `<style:table-cell-properties ${cellProps.join(' ')}/>` : '') +
      (paraProps.length ? `<style:paragraph-properties ${paraProps.join(' ')}/>` : '') +
      (textProps.length ? `<style:text-properties ${textProps.join(' ')}/>` : '')
    );
  }

  /** Name of the automatic cell style for a style (and conditional formats), or null. */
  cellStyle(st, maps = null) {
    const clean = st ? Object.fromEntries(Object.entries(st).filter(([k, v]) => v != null && k !== 'note' && k !== 'validation' && k[0] !== '_')) : {};
    if (!Object.keys(clean).length && !maps) return null;
    const key = JSON.stringify(clean) + (maps || '');
    if (this.cellStyles.has(key)) return this.cellStyles.get(key);
    const name = `ce${this.cellStyles.size + 1}`;
    const data = this.numberStyle(clean.fmt, clean.dec);
    this.cellStyleXml.push(
      `<style:style style:name="${name}" style:family="table-cell" style:parent-style-name="Default"${data ? ` style:data-style-name="${data}"` : ''}>${this.styleProps(clean)}${maps || ''}</style:style>`
    );
    this.cellStyles.set(key, name);
    return name;
  }

  colStyle(px) {
    const w = cm(px);
    if (!this.colStyles.has(w)) this.colStyles.set(w, `co${this.colStyles.size + 1}`);
    return this.colStyles.get(w);
  }

  rowStyle(px) {
    const key = px == null ? 'auto' : cm(px);
    if (!this.rowStyles.has(key)) this.rowStyles.set(key, `ro${this.rowStyles.size + 1}`);
    return this.rowStyles.get(key);
  }

  // ---- Conditional formats ----
  condStyle(style) {
    const key = JSON.stringify(style);
    if (this.condStyles.has(key)) return this.condStyles.get(key);
    const name = `EoGIS_CF_${this.condStyles.size + 1}`;
    const parts = [];
    if (style.bg) parts.push(`<style:table-cell-properties fo:background-color="${esc(style.bg)}"/>`);
    const text = [];
    if (style.color) text.push(`fo:color="${esc(style.color)}"`);
    if (style.bold) text.push('fo:font-weight="bold"');
    if (style.italic) text.push('fo:font-style="italic"');
    if (text.length) parts.push(`<style:text-properties ${text.join(' ')}/>`);
    this.condStyleXml.push(`<style:style style:name="${name}" style:display-name="${name}" style:family="table-cell" style:parent-style-name="Default">${parts.join('')}</style:style>`);
    this.condStyles.set(key, name);
    return name;
  }

  operand(x) {
    if (typeof x === 'string' && x[0] === '=') return a1ToOdf(x)?.replace(/^of:=/, '') ?? '0';
    const n = Number(x);
    if (x !== '' && x != null && Number.isFinite(n)) return String(n);
    return `"${String(x ?? '').replace(/"/g, '""')}"`;
  }

  condMap(rule, sheet) {
    const rg = parseRangeName(rule.range);
    if (!rg) return '';
    const base = odfCell(sheet.name, rg.r1, rg.c1);
    const ops = { gt: '>', lt: '<', ge: '>=', le: '<=', eq: '=', ne: '!=' };
    let condition;
    if (ops[rule.type]) condition = `cell-content()${ops[rule.type]}${this.operand(rule.a)}`;
    else if (rule.type === 'between') condition = `cell-content-is-between(${this.operand(rule.a)},${this.operand(rule.b)})`;
    else if (rule.type === 'not-between') condition = `cell-content-is-not-between(${this.operand(rule.a)},${this.operand(rule.b)})`;
    else if (rule.type === 'contains') condition = `is-true-formula(ISNUMBER(SEARCH(${this.operand(String(rule.a ?? ''))};[.${cellName(rg.r1, rg.c1)}])))`;
    else if (rule.type === 'formula') condition = `is-true-formula(${this.operand(rule.a)})`;
    else return '';
    return `<style:map style:condition="${esc(condition)}" style:apply-style-name="${this.condStyle(rule.style || {})}" style:base-cell-address="${esc(base)}"/>`;
  }

  /** The same rules in LibreOffice's own form (it prefers it to style maps when present). */
  calcextCond(sheet) {
    const out = [];
    for (const rule of sheet.cond) {
      const rg = parseRangeName(rule.range);
      if (!rg) continue;
      const ops = { gt: '>', lt: '<', ge: '>=', le: '<=', eq: '=', ne: '!=' };
      let value;
      if (ops[rule.type]) value = `${ops[rule.type]}${this.operand(rule.a)}`;
      else if (rule.type === 'between' || rule.type === 'not-between') value = `${rule.type}(${this.operand(rule.a)},${this.operand(rule.b)})`;
      else if (rule.type === 'contains') value = `contains-text(${this.operand(String(rule.a ?? ''))})`;
      else if (rule.type === 'formula') value = `formula-is(${this.operand(rule.a)})`;
      else continue;
      const target = odfRange(sheet.name, rg.r1, rg.c1, rg.r2, rg.c2);
      out.push(
        `<calcext:conditional-format calcext:target-range-address="${esc(target)}"><calcext:condition calcext:apply-style-name="${this.condStyle(rule.style || {})}" calcext:value="${esc(value)}" calcext:base-cell-address="${esc(odfCell(sheet.name, rg.r1, rg.c1))}"/></calcext:conditional-format>`
      );
    }
    out.push(...(sheet.kept?.cond || []));
    return out.length ? `<calcext:conditional-formats>${out.join('')}</calcext:conditional-formats>` : '';
  }

  // ---- Cells ----
  cellXml(sheet, r, c, extra) {
    const raw = sheet.raw(r, c);
    const own = sheet.style(r, c);
    // A cell style replaces the column's default style in ODF: carry the column format into it.
    const colFmt = sheet.colFormats[c];
    const st = (own || extra.maps) && !own?.fmt && colFmt && colFmt !== 'auto' ? { ...(own || {}), fmt: colFmt } : own;
    const styleName = this.cellStyle(st, extra.maps);
    const attrs = [];
    if (styleName) attrs.push(`table:style-name="${styleName}"`);
    if (st?.validation) attrs.push(`table:content-validation-name="${esc(st.validation)}"`);
    if (extra.span) {
      attrs.push(`table:number-columns-spanned="${extra.span.c2 - extra.span.c1 + 1}"`, `table:number-rows-spanned="${extra.span.r2 - extra.span.r1 + 1}"`);
    }
    let body = '';
    if (raw !== '') {
      const cell = sheet.cell(r, c);
      const fmt = sheet.numFmt(r, c);
      const v = cell.value;
      if (cell.kind === 'formula') {
        const f = a1ToOdf(raw);
        if (f) attrs.push(`table:formula="${esc(f)}"`);
      }
      if (isError(v)) attrs.push('office:value-type="string"', 'calcext:value-type="error"');
      else if (typeof v === 'number') {
        const asDate = isDateFormat(fmt) ? fmt !== 'time' : (cell.kind === 'date' || cell.kind === 'datetime' || (cell.kind === 'formula' && cell.isDate)) && fmt === 'auto';
        if (fmt === 'time' || (cell.kind === 'time' && fmt === 'auto')) attrs.push('office:value-type="time"', `office:time-value="${isoTime(v)}"`);
        else if (asDate) attrs.push('office:value-type="date"', `office:date-value="${iso(v)}"`);
        else if (fmt === 'percent') attrs.push('office:value-type="percentage"', `office:value="${v}"`);
        else if (CURRENCY[fmt]) attrs.push('office:value-type="currency"', `office:currency="${CURRENCY[fmt].code}"`, `office:value="${v}"`);
        else attrs.push('office:value-type="float"', `office:value="${v}"`);
      } else if (typeof v === 'boolean') attrs.push('office:value-type="boolean"', `office:boolean-value="${v}"`);
      else attrs.push('office:value-type="string"');
      const shown = cell.kind === 'text' || (cell.kind === 'formula' && typeof v === 'string') ? String(v ?? '') : displayValue(cell, fmt, this.lang, st?.dec);
      body = shown.split('\n').map((line) => `<text:p>${textXml(line, true)}</text:p>`).join('');
    }
    const note = st?.note || '';
    const shapes = extra.shapes || '';
    return `<table:table-cell${attrs.length ? ` ${attrs.join(' ')}` : ''}${body || note || shapes ? `>${shapes}${note}${body}</table:table-cell>` : '/>'}`;
  }

  // ---- Charts ----
  chartObject(sheet, chart, index) {
    const data = chartData(sheet, chart.range);
    const path = `EoGISChart${index}`;
    const kind = { bar: 'chart:bar', barh: 'chart:bar', line: 'chart:line', area: 'chart:area', pie: 'chart:circle' }[chart.type] || 'chart:bar';
    const w = (chart.w || 480) / PX_PER_CM;
    const h = (chart.h || 288) / PX_PER_CM;
    const colors = SERIES_COLORS.light;
    const name = sheet.name;
    const seriesXml = [];
    const styles = [];
    let categories = '';
    let localRows = '';
    if (data) {
      const { rs, r2, labelCol, headerRow, r1 } = data;
      if (labelCol != null) categories = `<chart:categories table:cell-range-address="${esc(odfRange(name, rs, labelCol, r2, labelCol))}"/>`;
      const series = chart.type === 'pie' ? data.series.slice(0, 1) : data.series;
      series.forEach((s, i) => {
        styles.push(`<style:style style:name="S${i}" style:family="chart"><style:graphic-properties draw:fill-color="${colors[i]}" svg:stroke-color="${colors[i]}" svg:stroke-width="0.05cm"/></style:style>`);
        const pts =
          chart.type === 'pie'
            ? data.labels.map((_, k) => `<chart:data-point chart:style-name="P${k}"/>`).join('')
            : '';
        seriesXml.push(
          `<chart:series chart:style-name="S${i}" chart:values-cell-range-address="${esc(odfRange(name, rs, s.col, r2, s.col))}"${headerRow ? ` chart:label-cell-address="${esc(odfCell(name, r1, s.col))}"` : ''} chart:class="${kind}">${pts}</chart:series>`
        );
      });
      if (chart.type === 'pie') data.labels.forEach((_, k) => styles.push(`<style:style style:name="P${k}" style:family="chart"><style:graphic-properties draw:fill-color="${colors[k % colors.length]}"/></style:style>`));
      // Local copy of the data, so the chart shows even before the sheet recalculates.
      const head = `<table:table-header-rows><table:table-row><table:table-cell/>${series.map((s) => `<table:table-cell office:value-type="string"><text:p>${esc(s.name)}</text:p></table:table-cell>`).join('')}</table:table-row></table:table-header-rows>`;
      const body = data.labels
        .map((label, k) => `<table:table-row><table:table-cell office:value-type="string"><text:p>${esc(label)}</text:p></table:table-cell>${series.map((s) => (s.values[k] == null ? '<table:table-cell/>' : `<table:table-cell office:value-type="float" office:value="${s.values[k]}"><text:p>${s.values[k]}</text:p></table:table-cell>`)).join('')}</table:table-row>`)
        .join('');
      localRows = `<table:table table:name="local-table"><table:table-header-columns><table:table-column/></table:table-header-columns><table:table-columns><table:table-column table:number-columns-repeated="${series.length}"/></table:table-columns>${head}<table:table-rows>${body}</table:table-rows></table:table>`;
    }
    const rg = parseRangeName(chart.range);
    const plotRange = rg ? odfRange(name, rg.r1, rg.c1, rg.r2, rg.c2) : '';
    const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS_DECL} office:version="1.3">
<office:automatic-styles>
<style:style style:name="ch" style:family="chart"><style:graphic-properties draw:stroke="none" draw:fill-color="#ffffff"/></style:style>
<style:style style:name="pa" style:family="chart"><style:chart-properties${chart.type === 'barh' ? ' chart:vertical="true"' : ''}/></style:style>
<style:style style:name="ax" style:family="chart"><style:chart-properties chart:display-label="true"/><style:graphic-properties svg:stroke-color="#b3b3b3"/><style:text-properties fo:font-size="9pt" fo:color="#595959"/></style:style>
<style:style style:name="gr" style:family="chart"><style:graphic-properties svg:stroke-color="#e6e6e6"/></style:style>
<style:style style:name="ti" style:family="chart"><style:text-properties fo:font-size="13pt" fo:font-weight="bold"/></style:style>
<style:style style:name="lg" style:family="chart"><style:text-properties fo:font-size="9pt"/></style:style>
${styles.join('\n')}
</office:automatic-styles>
<office:body><office:chart>
<chart:chart svg:width="${w.toFixed(3)}cm" svg:height="${h.toFixed(3)}cm" chart:class="${kind}" chart:style-name="ch">
${chart.title ? `<chart:title chart:style-name="ti"><text:p>${esc(chart.title)}</text:p></chart:title>` : ''}
${chart.legend === false ? '' : '<chart:legend chart:legend-position="bottom" style:legend-expansion="balanced" chart:style-name="lg"/>'}
<chart:plot-area chart:style-name="pa" table:cell-range-address="${esc(plotRange)}" chart:data-source-has-labels="${data?.headerRow ? (data?.labelCol != null ? 'both' : 'row') : data?.labelCol != null ? 'column' : 'none'}">
<chart:axis chart:dimension="x" chart:name="primary-x" chart:style-name="ax">${categories}</chart:axis><chart:axis chart:dimension="y" chart:name="primary-y" chart:style-name="ax">${chart.type === 'pie' ? '' : '<chart:grid chart:class="major" chart:style-name="gr"/>'}</chart:axis>
${seriesXml.join('\n')}
<chart:wall><style:graphic-properties draw:fill="none"/></chart:wall><chart:floor/>
</chart:plot-area>
${localRows}
</chart:chart></office:chart></office:body></office:document-content>`;
    const styles2 = `<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${NS_DECL} office:version="1.3"><office:styles/></office:document-styles>`;
    this.objects.push({ path, content, styles: styles2 });
    return path;
  }

  chartFrame(sheet, chart, index, lefts, tops) {
    const path = this.chartObject(sheet, chart, index);
    const a = chart.anchor || { r: 0, c: 0, dx: 0, dy: 0 };
    const x = (lefts(a.c) + (a.dx || 0)) / PX_PER_CM;
    const y = (tops(a.r) + (a.dy || 0)) / PX_PER_CM;
    const rg = parseRangeName(chart.range);
    const ranges = rg ? odfRange(sheet.name, rg.r1, rg.c1, rg.r2, rg.c2) : '';
    return `<draw:frame draw:z-index="${index}" draw:name="${esc(chart.title || `Chart ${index}`)}" svg:width="${((chart.w || 480) / PX_PER_CM).toFixed(3)}cm" svg:height="${((chart.h || 288) / PX_PER_CM).toFixed(3)}cm" svg:x="${x.toFixed(3)}cm" svg:y="${y.toFixed(3)}cm"><draw:object draw:notify-on-update-of-ranges="${esc(ranges)}" xlink:href="./${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>${chart.title ? `<svg:title>${esc(chart.title)}</svg:title>` : ''}</draw:frame>`;
  }

  /** Path of a picture in the file (written once per source). */
  picture(key, bytes, mime, ext) {
    if (!this.pictureBySrc.has(key)) {
      const path = `Pictures/${String(this.pictures.length + 1).padStart(4, '0')}.${ext}`;
      this.pictures.push({ path, bytes, mime });
      this.pictureBySrc.set(key, path);
    }
    return this.pictureBySrc.get(key);
  }

  /** Image placed on the sheet: SVG first (read back as is), then its PNG copy (opts.images). */
  imageFrame(o, index, lefts, tops) {
    const a = o.anchor || { r: 0, c: 0, dx: 0, dy: 0 };
    const x = (lefts(a.c) + (a.dx || 0)) / PX_PER_CM;
    const y = (tops(a.r) + (a.dy || 0)) / PX_PER_CM;
    const svg = svgBytes(o.src);
    const parts = [];
    const image = (path, mime) => `<draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${mime}"><text:p/></draw:image>`;
    if (svg) parts.push(image(this.picture(`svg:${o.src}`, svg, 'image/svg+xml', 'svg'), 'image/svg+xml'));
    const raster = this.images?.get(o.src) || (svg ? null : decodePicture(o.src));
    if (raster) parts.push(image(this.picture(o.src, raster.bytes, raster.mime, raster.ext), raster.mime));
    if (!parts.length) return '';
    return `<draw:frame draw:z-index="${index}" draw:name="${esc(o.alt || `Image ${index}`)}" svg:width="${((o.w || 128) / PX_PER_CM).toFixed(3)}cm" svg:height="${((o.h || 128) / PX_PER_CM).toFixed(3)}cm" svg:x="${x.toFixed(3)}cm" svg:y="${y.toFixed(3)}cm">${parts.join('')}${o.alt ? `<svg:title>${esc(o.alt)}</svg:title>` : ''}${o.type === 'map' && o.data ? `<svg:desc>eogis:map:${esc(o.data)}</svg:desc>` : ''}</draw:frame>`;
  }

  // ---- Sheets ----
  table(sheet, index) {
    const { rows: usedRows, cols: usedCols } = sheet.usedRange;
    const maxHeightRow = Math.max(-1, ...Object.keys(sheet.rowHeights).map(Number));
    const maxWidthCol = Math.max(-1, ...Object.keys(sheet.colWidths).map(Number));
    const condRanges = sheet.cond.map((rule) => ({ rule, rg: parseRangeName(rule.range) })).filter((x) => x.rg);
    const condRows = Math.max(0, ...condRanges.map(({ rg }) => rg.r2 + 1));
    const condCols = Math.max(0, ...condRanges.map(({ rg }) => rg.c2 + 1));
    const nRows = Math.max(usedRows, maxHeightRow + 1, condRows, sheet.styles.length, 1);
    const nCols = Math.max(usedCols, maxWidthCol + 1, sheet.colStyles.length, condCols, ...sheet.styles.map((r) => r?.length || 0), 1);
    const width = (c) => sheet.colWidths[c] ?? DEFAULT_COL_W;
    const height = (r) => sheet.rowHeights[r] ?? DEFAULT_ROW_H;
    const lefts = (c) => {
      let x = 0;
      for (let i = 0; i < c; i += 1) x += width(i);
      return x;
    };
    const tops = (r) => {
      let y = 0;
      for (let i = 0; i < r; i += 1) y += height(i);
      return y;
    };

    // Columns
    const cols = [];
    for (let c = 0; c < nCols; c += 1) {
      const def = sheet.colStyles[c] ? this.cellStyle(sheet.colStyles[c]) : null;
      cols.push(`<table:table-column table:style-name="${this.colStyle(width(c))}" table:default-cell-style-name="${def || 'Default'}"/>`);
    }

    // Merged cells
    const anchors = new Map();
    const covered = new Set();
    for (const m of sheet.merges) {
      anchors.set(`${m.r1},${m.c1}`, m);
      for (let r = m.r1; r <= m.r2; r += 1) for (let c = m.c1; c <= m.c2; c += 1) if (r !== m.r1 || c !== m.c1) covered.add(`${r},${c}`);
    }
    // Conditional formats: style maps per cell
    const mapsAt = (r, c) => {
      let out = '';
      for (const { rule, rg } of condRanges) if (r >= rg.r1 && r <= rg.r2 && c >= rg.c1 && c <= rg.c2) out += this.condMap(rule, sheet);
      return out || null;
    };

    const rowXml = [];
    for (let r = 0; r < nRows; r += 1) {
      const cells = [];
      for (let c = 0; c < nCols; c += 1) {
        const key = `${r},${c}`;
        if (covered.has(key)) {
          const st = this.cellStyle(sheet.style(r, c));
          cells.push(`<table:covered-table-cell${st ? ` table:style-name="${st}"` : ''}/>`);
          continue;
        }
        cells.push(this.cellXml(sheet, r, c, { span: anchors.get(key), maps: mapsAt(r, c) }));
      }
      // Trailing empty cells without style are implied.
      while (cells.length && cells[cells.length - 1] === '<table:table-cell/>') cells.pop();
      const rowStyle = this.rowStyle(sheet.rowHeights[r] ?? null);
      rowXml.push({ style: rowStyle, cells: repeat(cells, 'table:number-columns-repeated') });
    }
    const repeatRows = Math.min(resolvePrint(sheet.print).repeatRows || 0, rowXml.length);
    const rowsOut = (list) => repeatRowsXml(list.map((x) => `<table:table-row table:style-name="${x.style}">${x.cells || '<table:table-cell/>'}</table:table-row>`));
    const shapes = sheet.charts.map((ch) => {
      this.objIndex = (this.objIndex || 0) + 1;
      return isPicture(ch) ? this.imageFrame(ch, this.objIndex, lefts, tops) : this.chartFrame(sheet, ch, this.objIndex, lefts, tops);
    });
    const keptShapes = sheet.kept?.shapes || [];
    const shapesXml = shapes.length || keptShapes.length ? `<table:shapes>${shapes.join('')}${keptShapes.join('')}</table:shapes>` : '';
    const area = sheet.print?.area ? rangeToOdfAddress(sheet.print.area, sheet.name) : null;
    return `<table:table table:name="${esc(sheet.name)}" table:style-name="ta${index + 1}"${area ? ` table:print-ranges="${esc(area)}"` : ''}>${shapesXml}${repeat(cols, 'table:number-columns-repeated')}${repeatRows ? `<table:table-header-rows>${rowsOut(rowXml.slice(0, repeatRows))}</table:table-header-rows>` : ''}${rowsOut(rowXml.slice(repeatRows))}${this.calcextCond(sheet)}</table:table>`;
  }

  // ---- Print settings: one page layout and master page per sheet ----
  pageLayouts() {
    const layouts = [];
    const masters = [];
    this.book.sheets.forEach((sheet, i) => {
      const p = resolvePrint(sheet.print);
      const { width, height } = paperDims(p);
      const printWhat = ['charts', 'drawings', 'objects', 'zero-values', ...(p.gridlines ? ['grid'] : []), ...(p.headings ? ['headers'] : [])].join(' ');
      const scale = p.fit === 'width' ? ' style:scale-to-X="1" style:scale-to-Y="0"' : p.fit === 'page' ? ' style:scale-to-pages="1"' : '';
      const band = (b, tag) =>
        hasBand(b)
          ? `<style:${tag}>${['left', 'center', 'right'].map((k) => `<style:region-${k}><text:p>${fields(b[k] || '')}</text:p></style:region-${k}>`).join('')}</style:${tag}>`
          : `<style:${tag} style:display="false"/>`;
      layouts.push(
        `<style:page-layout style:name="pm${i + 1}"><style:page-layout-properties fo:page-width="${width}cm" fo:page-height="${height}cm" style:print-orientation="${p.orientation}" fo:margin-top="${p.margins.top}cm" fo:margin-bottom="${p.margins.bottom}cm" fo:margin-left="${p.margins.left}cm" fo:margin-right="${p.margins.right}cm" style:print="${printWhat}" style:print-page-order="ttb" style:first-page-number="continue"${scale}${p.center ? ' style:table-centering="horizontal"' : ''} style:writing-mode="lr-tb"/><style:header-style><style:header-footer-properties fo:min-height="0.6cm" fo:margin-bottom="0.25cm"/></style:header-style><style:footer-style><style:header-footer-properties fo:min-height="0.6cm" fo:margin-top="0.25cm"/></style:footer-style></style:page-layout>`
      );
      masters.push(`<style:master-page style:name="PS${i + 1}" style:page-layout-name="pm${i + 1}">${band(p.header, 'header')}${band(p.footer, 'footer')}</style:master-page>`);
    });
    return { layouts: layouts.join(''), masters: masters.join('') };
  }

  settings() {
    const tables = this.book.sheets
      .map((s) => {
        const f = s.freeze || { rows: 0, cols: 0 };
        const item = (name, type, v) => `<config:config-item config:name="${name}" config:type="${type}">${v}</config:config-item>`;
        const parts = [
          item('HorizontalSplitMode', 'short', f.cols ? 2 : 0),
          item('VerticalSplitMode', 'short', f.rows ? 2 : 0),
          item('HorizontalSplitPosition', 'int', f.cols || 0),
          item('VerticalSplitPosition', 'int', f.rows || 0),
          item('ActiveSplitRange', 'short', f.rows ? 2 : f.cols ? 3 : 2),
          item('PositionLeft', 'int', 0),
          item('PositionRight', 'int', f.cols || 0),
          item('PositionTop', 'int', 0),
          item('PositionBottom', 'int', f.rows || 0),
          item('ShowGrid', 'boolean', 'true'),
        ];
        return `<config:config-item-map-entry config:name="${esc(s.name)}">${parts.join('')}</config:config-item-map-entry>`;
      })
      .join('');
    const active = this.book.sheets[this.book.active || 0]?.name || this.book.sheets[0].name;
    return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-settings ${NS_DECL} office:version="1.3"><office:settings><config:config-item-set config:name="ooo:view-settings"><config:config-item-map-indexed config:name="Views"><config:config-item-map-entry><config:config-item config:name="ViewId" config:type="string">view1</config:config-item><config:config-item-map-named config:name="Tables">${tables}</config:config-item-map-named><config:config-item config:name="ActiveTable" config:type="string">${esc(active)}</config:config-item><config:config-item config:name="ShowGrid" config:type="boolean">true</config:config-item></config:config-item-map-entry></config:config-item-map-indexed></config:config-item-set></office:settings></office:document-settings>`;
  }

  namedExpressions() {
    const entries = Object.entries(this.book.names || {});
    if (!entries.length) return '';
    const first = this.book.sheets[0]?.name || 'Sheet1';
    const out = entries.map(([name, ref]) => {
      const address = rangeToOdfAddress(ref, first);
      if (address) return `<table:named-range table:name="${esc(name)}" table:base-cell-address="$${odfSheet(first)}.$A$1" table:cell-range-address="${esc(address)}"/>`;
      const f = a1ToOdf(ref.startsWith('=') ? ref : `=${ref}`);
      return f ? `<table:named-expression table:name="${esc(name)}" table:base-cell-address="$${odfSheet(first)}.$A$1" table:expression="${esc(f)}"/>` : '';
    });
    return `<table:named-expressions>${out.join('')}</table:named-expressions>`;
  }
}

/** Header/footer text with fields. */
function fields(text) {
  return String(text)
    .split(/(\{page\}|\{pages\}|\{sheet\}|\{title\}|\{date\})/)
    .filter(Boolean)
    .map((part) => {
      if (part === '{page}') return '<text:page-number>1</text:page-number>';
      if (part === '{pages}') return '<text:page-count>1</text:page-count>';
      if (part === '{sheet}') return '<text:sheet-name>???</text:sheet-name>';
      if (part === '{title}') return '<text:title>???</text:title>';
      if (part === '{date}') return '<text:date>1</text:date>';
      return textXml(part);
    })
    .join('');
}

/** Consecutive identical elements → one with a repeat count. */
function repeat(list, attrName) {
  let out = '';
  for (let i = 0; i < list.length; ) {
    let j = i + 1;
    while (j < list.length && list[j] === list[i]) j += 1;
    const n = j - i;
    out += n > 1 ? list[i].replace(/^<([\w:-]+)/, `<$1 ${attrName}="${n}"`) : list[i];
    i = j;
  }
  return out;
}
const repeatRowsXml = (list) => repeat(list, 'table:number-rows-repeated');

/**
 * @param book Book
 * @returns Uint8Array
 */
/** Bytes of a raster data URL (placed images other than SVG). */
function decodePicture(src) {
  const m = /^data:(image\/(png|jpeg|gif|webp));base64,(.*)$/s.exec(src || '');
  if (!m) return null;
  const bin = atob(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return { bytes, mime: m[1], ext: m[2] === 'jpeg' ? 'jpg' : m[2] };
}

/** @param images Map src → { bytes, mime, ext }: PNG copies of SVG images (prepared in the browser). */
export function writeOds(book, { title = '', lang, images = null } = {}) {
  const w = new Writer(book, { lang });
  w.images = images;
  const tables = book.sheets.map((s, i) => w.table(s, i)).join('');
  const { layouts, masters } = w.pageLayouts();
  const tableStyles = book.sheets
    .map((s, i) => `<style:style style:name="ta${i + 1}" style:family="table" style:master-page-name="PS${i + 1}"><style:table-properties table:display="${s.hidden ? 'false' : 'true'}" style:writing-mode="lr-tb"${s.tabColor ? ` tableooo:tab-color="${esc(s.tabColor)}"` : ''}/></style:style>`)
    .join('');
  const colStyles = [...w.colStyles].map(([width, name]) => `<style:style style:name="${name}" style:family="table-column"><style:table-column-properties fo:break-before="auto" style:column-width="${width}"/></style:style>`).join('');
  const rowStyles = [...w.rowStyles]
    .map(([h, name]) =>
      h === 'auto'
        ? `<style:style style:name="${name}" style:family="table-row"><style:table-row-properties style:row-height="${cm(DEFAULT_ROW_H)}" fo:break-before="auto" style:use-optimal-row-height="true"/></style:style>`
        : `<style:style style:name="${name}" style:family="table-row"><style:table-row-properties style:row-height="${h}" fo:break-before="auto" style:use-optimal-row-height="false"/></style:style>`
    )
    .join('');
  const kept = book.kept || {};
  const fontDecl = [...w.fonts]
    .map((f) => {
      const info = fontInfo(f);
      return `<style:font-face style:name="${esc(f)}" svg:font-family="'${esc(f).replace(/'/g, '')}'"${info?.generic ? ` style:font-family-generic="${info.generic}"` : ''} style:font-pitch="${info?.fixed ? 'fixed' : 'variable'}"/>`;
    })
    .join('');
  const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS_DECL} office:version="1.3">
<office:font-face-decls>${fontDecl}</office:font-face-decls>
<office:automatic-styles>${colStyles}${rowStyles}${tableStyles}${w.numberStyleXml.join('')}${w.cellStyleXml.join('')}</office:automatic-styles>
<office:body><office:spreadsheet>${kept.calcSettings || ''}${kept.validations || ''}${tables}${w.namedExpressions()}${kept.databaseRanges || ''}${(kept.spreadsheet || []).join('')}</office:spreadsheet></office:body>
</office:document-content>`;
  const d = w.defaults;
  const styles = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS_DECL} office:version="1.3">
<office:font-face-decls>${fontDecl}</office:font-face-decls>
<office:styles>
<style:default-style style:family="table-cell"><style:paragraph-properties style:tab-stop-distance="1.25cm"/><style:text-properties style:font-name="${esc(d.font)}" fo:font-size="${d.size}pt" style:font-size-asian="${d.size}pt" style:font-size-complex="${d.size}pt" fo:language="${w.lang}"/></style:default-style>
<style:style style:name="Default" style:family="table-cell"/>
${w.condStyleXml.join('')}
</office:styles>
<office:automatic-styles>${layouts}</office:automatic-styles>
<office:master-styles>${masters}</office:master-styles>
</office:document-styles>`;
  const meta = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta ${NS_DECL} office:version="1.3"><office:meta><meta:generator>EoGIS</meta:generator>${title ? `<dc:title>${esc(title)}</dc:title>` : ''}<meta:document-statistic meta:table-count="${book.sheets.length}"/></office:meta></office:document-meta>`;
  const keptFiles = Object.entries(kept.files || {});
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
<manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="${ODS_MIME}"/>
<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="settings.xml" manifest:media-type="text/xml"/>
${w.objects.map((o) => `<manifest:file-entry manifest:full-path="${o.path}/" manifest:version="1.3" manifest:media-type="${ODC_MIME}"/><manifest:file-entry manifest:full-path="${o.path}/content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="${o.path}/styles.xml" manifest:media-type="text/xml"/>`).join('\n')}
${w.pictures.map((p) => `<manifest:file-entry manifest:full-path="${p.path}" manifest:media-type="${p.mime}"/>`).join('\n')}
${keptFiles.map(([path, f]) => `<manifest:file-entry manifest:full-path="${esc(path)}" manifest:media-type="${esc(f.mime || '')}"/>`).join('\n')}
</manifest:manifest>`;
  const files = {
    mimetype: [strToU8(ODS_MIME), { level: 0 }],
    'content.xml': strToU8(content),
    'styles.xml': strToU8(styles),
    'meta.xml': strToU8(meta),
    'settings.xml': strToU8(w.settings()),
    'META-INF/manifest.xml': strToU8(manifest),
  };
  for (const o of w.objects) {
    files[`${o.path}/content.xml`] = strToU8(o.content);
    files[`${o.path}/styles.xml`] = strToU8(o.styles);
  }
  for (const [path, f] of keptFiles) files[path] = f.bytes;
  for (const p of w.pictures) files[p.path] = p.bytes;
  void colName;
  return zipSync(files, { level: 6 });
}
