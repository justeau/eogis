/**
 * Presentation → PowerPoint (.pptx), with pptxgenjs (loaded on demand). Each object becomes
 * a native PowerPoint object: text boxes and preset shapes with their text, lines and arrows,
 * pictures, tables, charts (editable, with their data), at the same place and size
 * (96 px per inch). Master objects are drawn on each slide; transitions and backgrounds kept.
 */
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { rasterize } from '../../doc/convert/raster';
import { backgroundOf, masterOf, mixColor, sizeOf, themeOf } from '../model/deck';
import { SERIES_COLORS } from '../../sheet/model/chart';

const IN = (px) => px / 96;
const PT = (px) => px * 0.75;
const hex = (c) => String(c || '#000000').replace('#', '').slice(0, 6).toUpperCase();
const SHAPES = {
  rect: 'rect', 'round-rect': 'roundRect', ellipse: 'ellipse', triangle: 'triangle', 'right-triangle': 'rtTriangle', diamond: 'diamond', pentagon: 'pentagon', hexagon: 'hexagon', octagon: 'octagon', star5: 'star5',
  'arrow-right': 'rightArrow', 'arrow-left': 'leftArrow', 'arrow-up': 'upArrow', 'arrow-down': 'downArrow', chevron: 'chevron', parallelogram: 'parallelogram', trapezoid: 'trapezoid', callout: 'wedgeRectCallout', plus: 'plus',
};
const DASH = { dash: 'dash', dot: 'sysDot' };
const MARGIN = [7.09, 7.09, 3.69, 3.69]; // left, right, bottom, top (pt): 0.25 cm, 0.13 cm as in the .odp

const toBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Picture for PowerPoint (PNG / JPEG, as a data string pptxgenjs accepts). */
async function picture(src) {
  const img = await rasterize(src);
  return img ? `${img.mime};base64,${toBase64(img.bytes)}` : null;
}

/** Gradient background as a picture (PowerPoint backgrounds from pptxgenjs are colour or picture). */
function gradientPicture(g, w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.round(w);
  c.height = Math.round(h);
  const ctx = c.getContext('2d');
  const a = (((g.angle ?? 180) - 90) * Math.PI) / 180;
  const r = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) / 2;
  const lg = ctx.createLinearGradient(w / 2 - Math.cos(a) * r, h / 2 - Math.sin(a) * r, w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
  lg.addColorStop(0, g.from);
  lg.addColorStop(1, g.to);
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, w, h);
  return c.toDataURL('image/png').replace(/^data:/, '');
}

/** Rich text → pptxgenjs runs (one paragraph ends with breakLine). */
function textRuns(doc, base) {
  const runs = [];
  const para = (p, extra) => {
    const nodes = p.content || [];
    const align = p.attrs?.textAlign || base.align;
    const pOpts = { align, ...extra };
    if (!nodes.length) runs.push({ text: '', options: { ...pOpts, breakLine: true } });
    nodes.forEach((n, i) => {
      const last = i === nodes.length - 1;
      if (n.type === 'hardBreak') {
        runs.push({ text: '', options: { ...pOpts, breakLine: true, softBreakBefore: false } });
        return;
      }
      if (n.type !== 'text') return;
      const o = { ...pOpts };
      for (const m of n.marks || []) {
        if (m.type === 'bold') o.bold = true;
        else if (m.type === 'italic') o.italic = true;
        else if (m.type === 'underline') o.underline = { style: 'sng' };
        else if (m.type === 'strike') o.strike = 'sngStrike';
        else if (m.type === 'superscript') o.superscript = true;
        else if (m.type === 'subscript') o.subscript = true;
        else if (m.type === 'highlight') o.highlight = hex(m.attrs?.color || '#fff59d');
        else if (m.type === 'link' && /^(https?:|mailto:)/i.test(m.attrs?.href || '')) o.hyperlink = { url: m.attrs.href };
        else if (m.type === 'textStyle') {
          if (m.attrs?.fontFamily) o.fontFace = m.attrs.fontFamily;
          if (m.attrs?.fontSize) o.fontSize = m.attrs.fontSize;
          if (m.attrs?.color) o.color = hex(m.attrs.color);
        }
      }
      runs.push({ text: n.text, options: last ? { ...o, breakLine: true } : o });
    });
  };
  const walk = (nodes, level, list) => {
    for (const n of nodes || []) {
      if (n.type === 'paragraph' || n.type === 'heading') para(n, list ? { bullet: list === 'orderedList' ? { type: 'number' } : true, indentLevel: level } : {});
      else if (n.type === 'bulletList' || n.type === 'orderedList') for (const li of n.content || []) walk(li.content, list ? level + 1 : 0, n.type);
    }
  };
  walk(doc?.content, 0, null);
  // The last paragraph does not open a new empty one.
  if (runs.length) runs[runs.length - 1] = { ...runs[runs.length - 1], options: { ...runs[runs.length - 1].options, breakLine: false } };
  return runs.length ? runs : [{ text: '' }];
}

function textOptions(o, theme) {
  const st = o.style || {};
  const font = st.font || (o.role === 'title' ? theme.fonts.heading : theme.fonts.body);
  const color = st.color || (o.role === 'subtitle' ? theme.colors.muted : theme.colors.text);
  return { fontFace: font, fontSize: st.size || 18, color: hex(color), bold: !!st.bold, italic: !!st.italic, align: st.align || 'left', valign: st.valign || 'top', margin: MARGIN, fit: 'none', wrap: true };
}

function fillOpts(fill) {
  if (!fill) return undefined;
  const c = typeof fill === 'string' ? fill : fill.color || fill.from;
  return c ? { color: hex(c) } : undefined;
}

function lineOpts(stroke) {
  if (!stroke?.width) return undefined;
  return { color: hex(stroke.color), width: PT(stroke.width), dashType: DASH[stroke.dash] || 'solid' };
}

async function addObject(pptx, s, o, theme) {
  const pos = o.type === 'line' ? null : { x: IN(o.x), y: IN(o.y), w: IN(o.w), h: IN(o.h), rotate: o.rot || 0 };
  switch (o.type) {
    case 'text':
      s.addText(textRuns(o.doc, { align: o.style?.align }), { ...pos, ...textOptions(o, theme), fill: fillOpts(o.fill), line: lineOpts(o.stroke) });
      break;
    case 'shape':
      s.addText(textRuns(o.doc, { align: o.style?.align || 'center' }), { ...pos, ...textOptions(o, theme), shape: SHAPES[o.kind] || 'rect', fill: fillOpts(o.fill) || { type: 'none' }, line: lineOpts(o.stroke) || { type: 'none' } });
      break;
    case 'line': {
      const x = Math.min(o.x1, o.x2);
      const y = Math.min(o.y1, o.y2);
      const line = { ...lineOpts(o.stroke || { color: '#000000', width: 2 }) };
      // The arrow ends follow the flips: start = the end at (x1, y1).
      if (o.start === 'arrow') line.beginArrowType = 'triangle';
      if (o.end === 'arrow') line.endArrowType = 'triangle';
      s.addShape('line', { x: IN(x), y: IN(y), w: IN(Math.abs(o.x2 - o.x1)) || 0.001, h: IN(Math.abs(o.y2 - o.y1)) || 0.001, flipH: o.x2 < o.x1, flipV: o.y2 < o.y1, line });
      break;
    }
    case 'image':
    case 'map': {
      const data = await picture(o.src);
      if (data) s.addImage({ data, ...pos, altText: o.alt || '' });
      break;
    }
    case 'kept':
      if (o.preview) {
        const data = await picture(o.preview);
        if (data) s.addImage({ data, ...pos });
      }
      break;
    case 'table': {
      const band = mixColor(o.accent, theme.colors.bg, 0.86);
      const rows = o.rows.map((row, r) =>
        row.map((cell) => {
          const head = o.header && r === 0;
          const odd = (r - (o.header ? 1 : 0)) % 2 === 1;
          const fill = cell.fill || (head ? o.accent : odd ? band : null);
          return { text: String(cell.text || ''), options: { bold: head || !!cell.bold, color: hex(cell.color || (head ? '#ffffff' : theme.colors.text)), ...(fill ? { fill: { color: hex(fill) } } : {}), ...(cell.align ? { align: cell.align } : {}) } };
        })
      );
      s.addTable(rows, { x: pos.x, y: pos.y, w: pos.w, colW: o.cols.map(IN), rowH: IN(o.h / o.rows.length), fontFace: o.style?.font || theme.fonts.body, fontSize: o.style?.size || 16, valign: 'middle', border: { type: 'solid', pt: 0.75, color: hex(theme.colors.muted) }, margin: 0.06, autoPage: false });
      break;
    }
    case 'chart': {
      const kind = o.chart?.kind || 'bar';
      const type = { bar: pptx.ChartType.bar, barh: pptx.ChartType.bar, line: pptx.ChartType.line, area: pptx.ChartType.area, pie: pptx.ChartType.pie }[kind];
      const series = kind === 'pie' ? o.series.slice(0, 1) : o.series;
      const data = series.map((sr) => ({ name: sr.name, labels: o.labels.map(String), values: sr.values.map((v) => (v == null ? 0 : Number(v))) }));
      s.addChart(type, data, {
        ...pos,
        barDir: kind === 'barh' ? 'bar' : 'col',
        // One series: one colour for all its bars (pptxgenjs colours each bar when given several).
        chartColors: (kind !== 'pie' && data.length === 1 ? SERIES_COLORS.light.slice(0, 1) : SERIES_COLORS.light).map(hex),
        showLegend: o.chart?.legend !== false,
        legendPos: 'b',
        showTitle: !!o.chart?.title,
        title: o.chart?.title || undefined,
        titleFontSize: 18,
        titleColor: hex(theme.colors.text),
        legendColor: hex(theme.colors.text),
        catAxisLabelColor: hex(theme.colors.muted),
        valAxisLabelColor: hex(theme.colors.muted),
        valGridLine: { color: 'E0E0E0', size: 0.75 },
        catGridLine: { style: 'none' },
        lineDataSymbol: 'circle',
        altText: o.chart?.title || '',
      });
      break;
    }
    case 'group':
      for (const c of o.children) await addObject(pptx, s, c, theme);
      break;
    default:
  }
}

const TRANSITION_XML = { fade: '<p:fade/>', push: '<p:push dir="l"/>', wipe: '<p:wipe dir="r"/>', cover: '<p:cover dir="l"/>' };

/** @returns Promise<Blob> */
export async function toPptx(deck, { title = '' } = {}) {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  const { w, h } = sizeOf(deck);
  pptx.defineLayout({ name: 'EOGIS', width: IN(w), height: IN(h) });
  pptx.layout = 'EOGIS';
  pptx.title = title;
  pptx.company = '';
  pptx.author = '';
  const theme = themeOf(deck);
  for (let i = 0; i < deck.slides.length; i += 1) {
    const slide = deck.slides[i];
    const s = pptx.addSlide();
    const bg = backgroundOf(deck, slide);
    if (bg?.type === 'color') s.background = { color: hex(bg.color) };
    else if (bg?.type === 'gradient') {
      const data = gradientPicture(bg, w, h);
      s.background = data ? { data } : { color: hex(bg.from) };
    } else if (bg?.type === 'image') {
      const data = await picture(bg.src);
      if (data) s.background = { data };
    }
    for (const o of masterOf(deck, slide)?.objects || []) await addObject(pptx, s, o, theme);
    if (deck.numbers) s.addText(String(i + 1), { x: IN(w - 200), y: IN(h - 60), w: IN(160), h: IN(40), fontFace: theme.fonts.body, fontSize: 14, color: hex(theme.colors.muted), align: 'right', valign: 'bottom', margin: MARGIN });
    for (const o of slide.objects) await addObject(pptx, s, o, theme);
    if (slide.notes?.trim()) s.addNotes(slide.notes.trim());
  }
  const bytes = await pptx.write({ outputType: 'uint8array' });
  return new Blob([finish(bytes, deck)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}

const PPR = /<a:pPr\b[^>]*\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/g;

/**
 * pptxgenjs writes paragraph properties (<a:pPr>) before every run of a paragraph; OOXML allows
 * one, first. Keep the first (which carries the bullet and level), drop the others.
 */
export function fixParagraphXml(xml) {
  return xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (m, inner) => {
    let i = 0;
    const kept = inner.replace(PPR, (ppr, offset) => (i++ === 0 && offset === 0 ? ppr : ''));
    return `<a:p>${kept}</a:p>`;
  });
}

/** Paragraph fix, and slide transitions (pptxgenjs does not write them). */
function finish(bytes, deck) {
  const files = unzipSync(bytes);
  for (const name of Object.keys(files)) {
    if (!/^ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(name)) continue;
    let xml = fixParagraphXml(strFromU8(files[name]));
    const m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(name);
    const tr = m && deck.slides[Number(m[1]) - 1]?.transition;
    if (tr && TRANSITION_XML[tr.type]) {
      const spd = tr.duration < 0.5 ? 'fast' : tr.duration > 1 ? 'slow' : 'med';
      const el = `<p:transition spd="${spd}">${TRANSITION_XML[tr.type]}</p:transition>`;
      xml = xml.includes('</p:clrMapOvr>') ? xml.replace('</p:clrMapOvr>', `</p:clrMapOvr>${el}`) : xml.replace('</p:cSld>', `</p:cSld>${el}`);
    }
    files[name] = strToU8(xml);
  }
  return zipSync(files);
}
