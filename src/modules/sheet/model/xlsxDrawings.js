/**
 * Pictures, maps and charts of a workbook in .xlsx (SpreadsheetML drawings), written into the
 * package SheetJS produces and read back from any .xlsx.
 *
 * - Pictures: PNG, JPEG or GIF (SVG and WebP pictures go as their PNG copy). A map keeps its
 *   data in an extension of the picture's properties, ignored by other software.
 * - Charts: native DrawingML charts (bar, horizontal bar, line, area, pie) linked to the cells
 *   of their range, with cached values so they show before any recalculation.
 * Objects are anchored to a cell with an offset and a size (oneCellAnchor).
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { chartData, newChartId, SERIES_COLORS } from './chart';
import { colName } from './address';
import { isPicture } from './placed';

const EMU = 9525; // per CSS pixel
const NS = {
  xdr: 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  c: 'http://schemas.openxmlformats.org/drawingml/2006/chart',
  pkg: 'http://schemas.openxmlformats.org/package/2006/relationships',
};
const REL = {
  drawing: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing',
  image: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
  chart: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart',
};
/** Extension of a picture's properties holding the data of an EoGIS map. */
const MAP_EXT = '{6E0B5C3A-2F4D-4E8B-9A71-E0615A1B2C3D}';
const MAP_NS = 'https://eogis.com/ns/map';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const quoteSheet = (name) => `'${name.replace(/'/g, "''")}'`;
const absRef = (sheetName, r1, c1, r2 = r1, c2 = c1) => `${quoteSheet(sheetName)}!$${colName(c1)}$${r1 + 1}${r2 !== r1 || c2 !== c1 ? `:$${colName(c2)}$${r2 + 1}` : ''}`;

const PICTURE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif' };

/** "data:image/png;base64,…" → { bytes, ext } for the formats .xlsx readers support. */
function pictureBytes(src, images) {
  const copy = images?.get?.(src);
  if (copy) return { bytes: copy.bytes, ext: copy.ext === 'jpg' ? 'jpeg' : copy.ext };
  const m = /^data:(image\/[a-z+]+);base64,(.*)$/s.exec(src || '');
  const ext = m && PICTURE_TYPES[m[1]];
  if (!ext) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return { bytes, ext };
}

const anchorXml = (o, inner) => {
  const a = o.anchor;
  return (
    `<xdr:oneCellAnchor><xdr:from><xdr:col>${a.c}</xdr:col><xdr:colOff>${Math.round((a.dx || 0) * EMU)}</xdr:colOff><xdr:row>${a.r}</xdr:row><xdr:rowOff>${Math.round((a.dy || 0) * EMU)}</xdr:rowOff></xdr:from>` +
    `<xdr:ext cx="${Math.round(o.w * EMU)}" cy="${Math.round(o.h * EMU)}"/>${inner}<xdr:clientData/></xdr:oneCellAnchor>`
  );
};

function pictureXml(o, id, rid) {
  const ext = o.type === 'map' && o.data ? `<a:extLst><a:ext uri="${MAP_EXT}"><eogis:map xmlns:eogis="${MAP_NS}">${esc(o.data)}</eogis:map></a:ext></a:extLst>` : '';
  return anchorXml(
    o,
    `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id}" name="${o.type === 'map' ? 'Map' : 'Picture'} ${id}" descr="${esc(o.alt)}">${ext}</xdr:cNvPr><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
      `<xdr:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
      `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(o.w * EMU)}" cy="${Math.round(o.h * EMU)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>`
  );
}

function chartFrameXml(o, id, rid) {
  return anchorXml(
    o,
    `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id}" name="Chart ${id}" descr="${esc(o.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
      `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
      `<a:graphic><a:graphicData uri="${NS.c}"><c:chart xmlns:c="${NS.c}" r:id="${rid}"/></a:graphicData></a:graphic></xdr:graphicFrame>`
  );
}

const strCache = (values) => `<c:strCache><c:ptCount val="${values.length}"/>${values.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('')}</c:strCache>`;
const numCache = (values) =>
  `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${values.length}"/>${values.map((v, i) => (v == null ? '' : `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`)).join('')}</c:numCache>`;
const fill = (hex, alpha = 1) => `<a:solidFill><a:srgbClr val="${hex.slice(1).toUpperCase()}">${alpha < 1 ? `<a:alpha val="${Math.round(alpha * 100000)}"/>` : ''}</a:srgbClr></a:solidFill>`;

/** A native chart (chartSpace XML), or null when its range holds no series. */
export function chartXml(sheet, chart, sheetName) {
  const data = chartData(sheet, chart.range);
  if (!data) return null;
  const { labels, labelCol, headerRow, r1, rs, r2 } = data;
  const end = rs + labels.length - 1;
  const colors = SERIES_COLORS.light;
  const type = chart.type;
  const series = type === 'pie' ? data.series.slice(0, 1) : data.series;
  const ser = series
    .map((s, i) => {
      const color = colors[i % colors.length];
      const tx = headerRow ? `<c:tx><c:strRef><c:f>${esc(absRef(sheetName, r1, s.col))}</c:f>${strCache([s.name])}</c:strRef></c:tx>` : '';
      const look =
        type === 'line'
          ? `<c:spPr><a:ln w="28575" cap="rnd">${fill(color)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>`
          : type === 'pie'
            ? labels.map((_, k) => `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${fill(colors[k % colors.length])}<a:ln w="12700"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:dPt>`).join('')
            : `<c:spPr>${fill(color, type === 'area' ? 0.6 : 1)}</c:spPr>${type === 'bar' || type === 'barh' ? '<c:invertIfNegative val="0"/>' : ''}`; // areas see through, as on the sheet
      const cat = labelCol != null ? `<c:cat><c:strRef><c:f>${esc(absRef(sheetName, rs, labelCol, end, labelCol))}</c:f>${strCache(labels)}</c:strRef></c:cat>` : '';
      const val = `<c:val><c:numRef><c:f>${esc(absRef(sheetName, rs, s.col, end, s.col))}</c:f>${numCache(s.values)}</c:numRef></c:val>`;
      return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${tx}${look}${cat}${val}${type === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`;
    })
    .join('');
  const horizontal = type === 'barh';
  const axes = `<c:axId val="500000001"/><c:axId val="500000002"/>`;
  const catAx = `<c:catAx><c:axId val="500000001"/><c:scaling><c:orientation val="${horizontal ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="500000002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`;
  const valAx = `<c:valAx><c:axId val="500000002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="500000001"/><c:crosses val="${horizontal ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
  const plot =
    type === 'pie'
      ? `<c:pieChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/></c:pieChart>`
      : type === 'line'
        ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/>${axes}</c:lineChart>${catAx}${valAx}`
        : type === 'area'
          ? `<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}${axes}</c:areaChart>${catAx}${valAx}`
          : `<c:barChart><c:barDir val="${horizontal ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="80"/>${axes}</c:barChart>${catAx}${valAx}`;
  const title = chart.title
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1400" b="1"/></a:pPr><a:r><a:rPr lang="en-US" sz="1400" b="1"/><a:t>${esc(chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
    : '<c:autoTitleDeleted val="1"/>';
  const legend = chart.legend !== false ? `<c:legend><c:legendPos val="${type === 'pie' ? 'r' : 'b'}"/><c:overlay val="0"/></c:legend>` : '';
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="${NS.c}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><c:roundedCorners val="0"/>` +
    `<c:chart>${title}<c:plotArea><c:layout/>${plot}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>`
  );
}

const relsXml = (rels) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${NS.pkg}">${rels.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${r.target}"/>`).join('')}</Relationships>`;

/** Adds a relationship to an existing (or new) .rels file; returns the new id. */
function addRel(files, path, type, target) {
  const xml = files[path] ? strFromU8(files[path]) : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${NS.pkg}"></Relationships>`;
  const used = new Set([...xml.matchAll(/Id="([^"]+)"/g)].map((m) => m[1]));
  let n = 1;
  while (used.has(`rIdE${n}`)) n += 1;
  const id = `rIdE${n}`;
  files[path] = strToU8(xml.replace('</Relationships>', `<Relationship Id="${id}" Type="${type}" Target="${target}"/></Relationships>`));
  return id;
}

/** Sheet XML file of each sheet, in workbook order. */
function sheetPaths(files) {
  const wb = strFromU8(files['xl/workbook.xml'] || new Uint8Array());
  const rels = strFromU8(files['xl/_rels/workbook.xml.rels'] || new Uint8Array());
  return [...wb.matchAll(/<sheet\b[^>]*?r:id="([^"]*)"/g)].map((m) => {
    const t = new RegExp(`<Relationship\\b[^>]*Id="${m[1]}"[^>]*>`).exec(rels)?.[0] || '';
    const target = /Target="([^"]*)"/.exec(t)?.[1] || '';
    return target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  });
}

/**
 * Writes the pictures, maps and charts of `book` into the .xlsx package `bytes`.
 * @param images Map src → { bytes, ext } (PNG copies of SVG and WebP pictures, drawn in the browser)
 */
export function addDrawings(bytes, book, images = null) {
  if (!book.sheets.some((s) => s.charts?.length)) return bytes;
  const files = unzipSync(bytes);
  const paths = sheetPaths(files);
  let types = strFromU8(files['[Content_Types].xml']);
  const defaults = new Set();
  let mediaN = 0;
  let chartN = 0;
  book.sheets.forEach((sheet, i) => {
    const path = paths[i];
    if (!sheet.charts?.length || !path || !files[path]) return;
    const sheetName = sheet.name.slice(0, 31);
    const n = i + 1;
    const drawingRels = [];
    const anchors = [];
    let id = 1;
    for (const o of sheet.charts) {
      id += 1;
      if (isPicture(o)) {
        const pic = pictureBytes(o.src, images);
        if (!pic) continue;
        mediaN += 1;
        const name = `image${mediaN}.${pic.ext === 'jpeg' ? 'jpeg' : pic.ext}`;
        files[`xl/media/${name}`] = pic.bytes;
        defaults.add(pic.ext);
        const rid = `rId${drawingRels.length + 1}`;
        drawingRels.push({ id: rid, type: REL.image, target: `../media/${name}` });
        anchors.push(pictureXml(o, id, rid));
      } else {
        const xml = chartXml(sheet, o, sheetName);
        if (!xml) continue;
        chartN += 1;
        files[`xl/charts/chart${chartN}.xml`] = strToU8(xml);
        types = types.replace('</Types>', `<Override PartName="/xl/charts/chart${chartN}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>`);
        const rid = `rId${drawingRels.length + 1}`;
        drawingRels.push({ id: rid, type: REL.chart, target: `../charts/chart${chartN}.xml` });
        anchors.push(chartFrameXml(o, id, rid));
      }
    }
    if (!anchors.length) return;
    files[`xl/drawings/drawing${n}.xml`] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="${NS.xdr}" xmlns:a="${NS.a}" xmlns:r="${NS.r}">${anchors.join('')}</xdr:wsDr>`);
    files[`xl/drawings/_rels/drawing${n}.xml.rels`] = strToU8(relsXml(drawingRels));
    types = types.replace('</Types>', `<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
    const dir = path.slice(0, path.lastIndexOf('/'));
    const file = path.slice(path.lastIndexOf('/') + 1);
    const rid = addRel(files, `${dir}/_rels/${file}.rels`, REL.drawing, `../drawings/drawing${n}.xml`);
    let xml = strFromU8(files[path]);
    if (!/xmlns:r=/.test(xml)) xml = xml.replace(/<worksheet\b/, `<worksheet xmlns:r="${NS.r}"`);
    // CT_Worksheet order: <drawing> comes after the page setup elements, before legacyDrawing, tableParts and extLst.
    const tag = `<drawing r:id="${rid}"/>`;
    const before = /<(legacyDrawing|legacyDrawingHF|drawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)\b/.exec(xml);
    xml = before ? xml.slice(0, before.index) + tag + xml.slice(before.index) : xml.replace('</worksheet>', `${tag}</worksheet>`);
    files[path] = strToU8(xml);
  });
  for (const ext of defaults) {
    if (!new RegExp(`<Default Extension="${ext}"`, 'i').test(types)) types = types.replace('<Default ', `<Default Extension="${ext}" ContentType="image/${ext}"/><Default `);
  }
  files['[Content_Types].xml'] = strToU8(types);
  return zipSync(files, { level: 6 });
}

// ---------------------------------------------------------------- reading

const MIME = { png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

function resolvePath(base, target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const p of target.split('/')) {
    if (p === '..') parts.pop();
    else if (p !== '.') parts.push(p);
  }
  return parts.join('/');
}

function readRels(files, path) {
  const dir = path.slice(0, path.lastIndexOf('/'));
  const file = path.slice(path.lastIndexOf('/') + 1);
  const relsPath = `${dir}/_rels/${file}.rels`;
  const out = new Map();
  if (!files[relsPath]) return out;
  for (const m of strFromU8(files[relsPath]).matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /Id="([^"]*)"/.exec(m[0])?.[1];
    const target = /Target="([^"]*)"/.exec(m[0])?.[1];
    if (id && target && !/TargetMode="External"/.test(m[0])) out.set(id, resolvePath(path, target));
  }
  return out;
}

const dataUrl = (bytes, mime) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
};

const kids = (el, ns, name) => (el ? [...el.children].filter((c) => c.namespaceURI === ns && c.localName === name) : []);
const kid = (el, ns, name) => kids(el, ns, name)[0] || null;
const deep = (el, ns, name) => (el ? el.getElementsByTagNameNS(ns, name)[0] || null : null);
const num = (el) => Number(el?.textContent || 0) || 0;

/** "'My sheet'!$A$1:$C$9" → { sheet, r1, c1, r2, c2 } */
function parseRef(f) {
  const m = /^(?:(?:'((?:[^']|'')+)'|([^!]+))!)?\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/.exec((f || '').trim());
  if (!m) return null;
  const col = (s) => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const c1 = col(m[3]);
  const r1 = Number(m[4]) - 1;
  return { sheet: m[1] != null ? m[1].replace(/''/g, "'") : m[2] ?? null, r1, c1, r2: m[6] ? Number(m[6]) - 1 : r1, c2: m[5] ? col(m[5]) : c1 };
}

/** A chart part → { type, range, title, legend } or null (types EoGIS does not draw). */
function readChart(xml, sheetName) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const plot = deep(doc, NS.c, 'plotArea');
  if (!plot) return null;
  const first = [...plot.children].find((c) => /Chart$/.test(c.localName));
  if (!first) return null;
  const barDir = kid(first, NS.c, 'barDir')?.getAttribute('val');
  const type = { barChart: barDir === 'bar' ? 'barh' : 'bar', bar3DChart: barDir === 'bar' ? 'barh' : 'bar', lineChart: 'line', line3DChart: 'line', areaChart: 'area', area3DChart: 'area', pieChart: 'pie', pie3DChart: 'pie', doughnutChart: 'pie' }[first.localName];
  if (!type) return null;
  const refs = [...first.getElementsByTagNameNS(NS.c, 'f')].map((f) => parseRef(f.textContent)).filter(Boolean);
  if (!refs.length || refs.some((r) => r.sheet != null && r.sheet !== sheetName)) return null;
  const r1 = Math.min(...refs.map((r) => r.r1));
  const c1 = Math.min(...refs.map((r) => r.c1));
  const r2 = Math.max(...refs.map((r) => r.r2));
  const c2 = Math.max(...refs.map((r) => r.c2));
  const titleEl = kid(deep(doc, NS.c, 'chart'), NS.c, 'title');
  const title = titleEl ? [...titleEl.getElementsByTagNameNS(NS.a, 't')].map((t) => t.textContent).join('') : '';
  return { type, range: `${colName(c1)}${r1 + 1}:${colName(c2)}${r2 + 1}`, title, legend: !!kid(deep(doc, NS.c, 'chart'), NS.c, 'legend') };
}

/** Anchor (any of the three kinds) → { anchor, w, h } in pixels. */
function placement(anchorEl, frameExt) {
  const from = kid(anchorEl, NS.xdr, 'from');
  const pos = (el) => ({ c: num(kid(el, NS.xdr, 'col')), dx: Math.round(num(kid(el, NS.xdr, 'colOff')) / EMU), r: num(kid(el, NS.xdr, 'row')), dy: Math.round(num(kid(el, NS.xdr, 'rowOff')) / EMU) });
  const ext = kid(anchorEl, NS.xdr, 'ext') || frameExt;
  let w = ext ? Math.round(Number(ext.getAttribute('cx')) / EMU) : 0;
  let h = ext ? Math.round(Number(ext.getAttribute('cy')) / EMU) : 0;
  let anchor = from ? pos(from) : { r: 0, c: 0, dx: 0, dy: 0 };
  if (anchorEl.localName === 'absoluteAnchor') {
    const off = kid(anchorEl, NS.xdr, 'pos');
    anchor = { r: 0, c: 0, dx: Math.round(Number(off?.getAttribute('x') || 0) / EMU), dy: Math.round(Number(off?.getAttribute('y') || 0) / EMU) };
  }
  if ((!w || !h) && anchorEl.localName === 'twoCellAnchor') {
    // No size given: about 64 × 20 px per cell between the two corners.
    const to = pos(kid(anchorEl, NS.xdr, 'to'));
    w = w || Math.max(16, (to.c - anchor.c) * 64 + to.dx - anchor.dx);
    h = h || Math.max(16, (to.r - anchor.r) * 20 + to.dy - anchor.dy);
  }
  return { anchor, w: Math.max(16, w || 320), h: Math.max(16, h || 200) };
}

/**
 * Pictures, maps and charts of each sheet of an .xlsx, in workbook order.
 * @returns {Array<Array<object>>} objects as in sheet.charts
 */
export function readDrawings(bytes) {
  let files;
  try {
    files = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  } catch {
    return [];
  }
  const wbXml = strFromU8(files['xl/workbook.xml'] || new Uint8Array());
  const names = [...wbXml.matchAll(/<sheet\b[^>]*?name="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
  return sheetPaths(files).map((path, i) => {
    const out = [];
    if (!files[path]) return out;
    const rid = /<drawing\b[^>]*r:id="([^"]*)"/.exec(strFromU8(files[path]))?.[1];
    const drawingPath = rid && readRels(files, path).get(rid);
    if (!drawingPath || !files[drawingPath]) return out;
    const rels = readRels(files, drawingPath);
    const doc = new DOMParser().parseFromString(strFromU8(files[drawingPath]), 'application/xml');
    for (const a of [...doc.documentElement.children]) {
      if (!/^(oneCellAnchor|twoCellAnchor|absoluteAnchor)$/.test(a.localName)) continue;
      const pic = kid(a, NS.xdr, 'pic');
      const frame = kid(a, NS.xdr, 'graphicFrame');
      if (pic) {
        const embed = deep(pic, NS.a, 'blip')?.getAttributeNS(NS.r, 'embed');
        const media = embed && rels.get(embed);
        const ext = media?.split('.').pop().toLowerCase();
        if (!media || !files[media] || !MIME[ext]) continue;
        const cNvPr = deep(pic, NS.xdr, 'cNvPr');
        const mapEl = cNvPr ? cNvPr.getElementsByTagNameNS(MAP_NS, 'map')[0] : null;
        const { anchor, w, h } = placement(a, deep(kid(pic, NS.xdr, 'spPr'), NS.a, 'ext'));
        out.push({
          id: newChartId(),
          type: mapEl ? 'map' : 'image',
          src: dataUrl(files[media], MIME[ext]),
          alt: cNvPr?.getAttribute('descr') || '',
          ...(mapEl ? { data: mapEl.textContent || null } : {}),
          anchor,
          w,
          h,
        });
      } else if (frame) {
        const ref = deep(frame, NS.c, 'chart')?.getAttributeNS(NS.r, 'id');
        const chartPath = ref && rels.get(ref);
        if (!chartPath || !files[chartPath]) continue;
        const chart = readChart(strFromU8(files[chartPath]), names[i]);
        if (!chart) continue;
        const { anchor, w, h } = placement(a, deep(kid(frame, NS.xdr, 'xfrm'), NS.a, 'ext'));
        out.push({ id: newChartId(), ...chart, anchor, w: Math.max(160, w), h: Math.max(120, h) });
      }
    }
    return out;
  });
}
