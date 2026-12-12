/**
 * PowerPoint (.pptx) → presentation model, saved afterwards as a new .odp.
 *
 * PresentationML spreads an object over three parts: the slide gives what was changed,
 * its layout and the layout's master give the rest (placeholder positions, text styles per
 * level, backgrounds). Everything is resolved here into free EoGIS objects:
 * - text boxes and placeholders (title, subtitle, body roles), paragraphs, lists, runs;
 * - preset shapes (EoGIS's 19, any other becomes a rectangle), lines and connectors;
 * - pictures, tables, charts (from the values cached in the file), groups;
 * - SmartArt from the drawing PowerPoint stores with it, other objects from their picture;
 * - solid, gradient and picture backgrounds and fills, theme colours and fonts;
 * - one EoGIS master per layout used (the master's and the layout's drawings);
 * - transitions, speaker notes, slide numbers.
 * Elements are found by local name: files from other software vary in prefixes.
 */
import { strFromU8, unzipSync } from 'fflate';
import { canonicalFont } from '../../../doc/rich/fonts';
import { shapeFromOdf } from '../shapes';
import { SIZES, THEMES, newId, slideId, unionBounds } from '../deck';

const EMU_PX = 9525;
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', bmp: 'image/bmp' };
const SHAPE_ALIAS = {
  flowChartProcess: 'rect', flowChartAlternateProcess: 'round-rect', snip1Rect: 'rect', round1Rect: 'round-rect', round2SameRect: 'round-rect', snipRoundRect: 'round-rect',
  flowChartConnector: 'ellipse', flowChartDecision: 'diamond', wedgeRoundRectCallout: 'callout', wedgeEllipseCallout: 'callout', cloudCallout: 'callout', borderCallout1: 'callout',
  homePlate: 'arrow-right', notchedRightArrow: 'arrow-right', star4: 'star5', star6: 'star5', star7: 'star5', star8: 'star5', heptagon: 'hexagon', decagon: 'octagon', dodecagon: 'octagon', flowChartPreparation: 'hexagon', flowChartManualOperation: 'trapezoid', flowChartInputOutput: 'parallelogram', mathPlus: 'plus',
};
const TRANSITIONS = { fade: 'fade', dissolve: 'fade', push: 'push', wipe: 'wipe', split: 'wipe', cover: 'cover', pull: 'cover', fly: 'cover', reveal: 'cover' };

// ---- XML helpers (by local name) ----
const kids = (el, name) => (el ? [...el.children].filter((c) => !name || c.localName === name) : []);
const kid = (el, name) => (el ? [...el.children].find((c) => c.localName === name) || null : null);
const path = (el, ...names) => names.reduce((e, n) => kid(e, n), el);
function find(el, name) {
  if (!el) return null;
  for (const c of el.getElementsByTagName('*')) if (c.localName === name) return c;
  return null;
}
const findAll = (el, name) => (el ? [...el.getElementsByTagName('*')].filter((c) => c.localName === name) : []);
const at = (el, name) => el?.getAttribute(name) ?? null;
const rid = (el, name) => {
  if (!el) return null;
  for (const a of el.attributes) if (a.localName === name && (a.prefix === 'r' || /relationships$/.test(a.namespaceURI || ''))) return a.value;
  return null;
};

const toBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

// ---- Colours ----
function hexToRgb(hex) {
  const h = String(hex).replace('#', '').padEnd(6, '0');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
}
const rgbToHex = (rgb) => `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
function rgbToHsl([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslToRgb([h, s, l]) {
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    t = ((t % 1) + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
const PRESET = { black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff', yellow: 'ffff00', gray: '808080', grey: '808080', orange: 'ffa500', darkBlue: '00008b', darkRed: '8b0000' };

class Pptx {
  constructor(files) {
    this.files = files;
    this.docs = new Map();
    this.k = 1;
  }

  xml(p) {
    if (!p || !this.files[p]) return null;
    if (!this.docs.has(p)) this.docs.set(p, new DOMParser().parseFromString(strFromU8(this.files[p]), 'application/xml').documentElement);
    return this.docs.get(p);
  }

  rels(p) {
    const key = `rels:${p}`;
    if (this.docs.has(key)) return this.docs.get(key);
    const dir = p.slice(0, p.lastIndexOf('/'));
    const out = new Map();
    const doc = this.xml(`${dir}/_rels/${p.slice(p.lastIndexOf('/') + 1)}.rels`);
    for (const r of kids(doc, 'Relationship')) {
      const target = at(r, 'Target') || '';
      const external = at(r, 'TargetMode') === 'External';
      out.set(at(r, 'Id'), { type: (at(r, 'Type') || '').split('/').pop(), target: external ? target : resolve(p, target), external });
    }
    this.docs.set(key, out);
    return out;
  }

  relOfType(p, type) {
    return [...this.rels(p).values()].find((r) => r.type === type)?.target || null;
  }

  px(emu) {
    return Math.round((Number(emu || 0) / EMU_PX) * this.k * 100) / 100;
  }

  dataUrl(p) {
    const bytes = this.files[p];
    const mime = MIME[(p || '').split('.').pop().toLowerCase()];
    if (!bytes || !mime) return null; // EMF, WMF, TIFF…: browsers cannot show them
    return `data:${mime};base64,${toBase64(bytes)}`;
  }

  // ---- Colours, with the master's colour map and the theme ----
  color(el, ctx) {
    if (!el) return null;
    const COLOR = /^(srgbClr|sysClr|prstClr|scrgbClr|schemeClr|hslClr)$/;
    const c = COLOR.test(el.localName) ? el : kids(el).find((x) => COLOR.test(x.localName));
    if (!c) return null;
    let hex = null;
    if (c.localName === 'srgbClr') hex = at(c, 'val');
    else if (c.localName === 'sysClr') hex = at(c, 'lastClr') || (at(c, 'val') === 'window' ? 'ffffff' : '000000');
    else if (c.localName === 'prstClr') hex = PRESET[at(c, 'val')] || '000000';
    else if (c.localName === 'scrgbClr') hex = rgbToHex(['r', 'g', 'b'].map((k) => (Number(at(c, k)) / 100000) * 255)).slice(1);
    else if (c.localName === 'schemeClr') {
      let name = at(c, 'val');
      if (name === 'phClr') name = ctx?.ph || 'accent1';
      const mapped = ctx?.clrMap?.[name] || { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }[name] || name;
      hex = ctx?.theme?.colors?.[mapped] || null;
    }
    if (!hex) return null;
    let rgb = hexToRgb(hex);
    for (const m of kids(c)) {
      const v = Number(at(m, 'val')) / 100000;
      if (m.localName === 'lumMod' || m.localName === 'lumOff') {
        const hsl = rgbToHsl(rgb);
        hsl[2] = m.localName === 'lumMod' ? hsl[2] * v : hsl[2] + v;
        hsl[2] = Math.max(0, Math.min(1, hsl[2]));
        rgb = hslToRgb(hsl);
      } else if (m.localName === 'tint') rgb = rgb.map((x) => x + (255 - x) * (1 - v));
      else if (m.localName === 'shade') rgb = rgb.map((x) => x * v);
    }
    return rgbToHex(rgb);
  }

  /** A scheme colour by name (bg1, tx1, accent1…). */
  scheme(name, ctx) {
    const mapped = ctx?.clrMap?.[name] || { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }[name] || name;
    return ctx?.theme?.colors?.[mapped] || null;
  }

  alpha(el) {
    const a = find(el, 'alpha');
    return a ? Number(at(a, 'val')) / 100000 : 1;
  }

  /** a:solidFill / gradFill / blipFill / noFill of an element → EoGIS fill (undefined: not given). */
  fill(parent, ctx, partPath) {
    if (!parent) return undefined;
    for (const f of kids(parent)) {
      if (f.localName === 'noFill') return null;
      if (f.localName === 'solidFill') return { type: 'color', color: this.color(f, ctx) || '#ffffff' };
      if (f.localName === 'gradFill') {
        const stops = kids(kid(f, 'gsLst'), 'gs').sort((a, b) => Number(at(a, 'pos')) - Number(at(b, 'pos')));
        if (!stops.length) continue;
        const lin = kid(f, 'lin');
        const ang = lin ? Number(at(lin, 'ang') || 0) / 60000 : 90;
        // DrawingML: 0° runs left to right; CSS: 90° does.
        return { type: 'gradient', from: this.color(stops[0], ctx) || '#ffffff', to: this.color(stops[stops.length - 1], ctx) || '#000000', angle: Math.round((ang + 90) % 360) };
      }
      if (f.localName === 'blipFill') {
        const r = rid(kid(f, 'blip'), 'embed');
        const src = r && this.dataUrl(this.rels(partPath).get(r)?.target);
        if (src) return { type: 'image', src };
      }
      if (f.localName === 'pattFill') return { type: 'color', color: this.color(kid(f, 'fgClr'), ctx) || '#808080' };
    }
    return undefined;
  }

  /** Fill from a shape style reference (p:style/a:fillRef) when spPr gives none. */
  styleFill(styleEl, ctx) {
    const ref = kid(styleEl, 'fillRef');
    if (!ref || Number(at(ref, 'idx') || 0) === 0) return null;
    return this.color(ref, ctx);
  }

  stroke(spPr, styleEl, ctx) {
    const ln = kid(spPr, 'ln');
    const ref = kid(styleEl, 'lnRef');
    const fromRef = ref && Number(at(ref, 'idx') || 0) > 0 ? this.color(ref, ctx) : null;
    if (ln && kid(ln, 'noFill')) return null;
    const color = ln && kid(ln, 'solidFill') ? this.color(kid(ln, 'solidFill'), ctx) : ln && kid(ln, 'gradFill') ? this.color(find(kid(ln, 'gradFill'), 'gs'), ctx) : fromRef;
    if (!color) return null;
    const w = ln && at(ln, 'w') ? Number(at(ln, 'w')) : 12700;
    const dash = at(kid(ln, 'prstDash'), 'val') || 'solid';
    return { color, width: Math.max(1, Math.round(this.px(w) * 2) / 2), dash: dash === 'solid' ? 'solid' : /dot/i.test(dash) && !/dash/i.test(dash) ? 'dot' : 'dash' };
  }
}

function resolve(base, target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const p of target.split('/')) {
    if (p === '..') parts.pop();
    else if (p && p !== '.') parts.push(p);
  }
  return parts.join('/');
}

// ---- Text styles ----
/** Level properties (a:lvlNpPr) merged from the most general to the most specific. */
function levelProps(lists, lvl, x, refColor = null) {
  const out = { rPr: {} };
  for (const [i, list] of lists.entries()) {
    if (i === 1 && refColor) out.rPr.color = refColor;
    const p = list && (kid(list, `lvl${lvl}pPr`) || (lvl === 1 ? kid(list, 'pPr') : null));
    if (!p) continue;
    mergeParagraph(out, p, x);
  }
  return out;
}

function mergeParagraph(out, p, x) {
  if (at(p, 'algn')) out.algn = at(p, 'algn');
  if (at(p, 'marL')) out.marL = Number(at(p, 'marL'));
  for (const b of kids(p)) {
    if (b.localName === 'buNone') out.bullet = null;
    else if (b.localName === 'buChar') out.bullet = 'bullet';
    else if (b.localName === 'buAutoNum') out.bullet = 'ordered';
  }
  const def = kid(p, 'defRPr');
  if (def) mergeRun(out.rPr, def, x);
}

function mergeRun(out, r, { pptx, ctx }) {
  if (at(r, 'sz')) out.size = Number(at(r, 'sz')) / 100;
  if (at(r, 'b') != null) out.bold = at(r, 'b') === '1' || at(r, 'b') === 'true';
  if (at(r, 'i') != null) out.italic = at(r, 'i') === '1' || at(r, 'i') === 'true';
  if (at(r, 'u') != null) out.underline = at(r, 'u') !== 'none';
  if (at(r, 'strike') != null) out.strike = at(r, 'strike') !== 'noStrike';
  if (at(r, 'baseline')) {
    const b = Number(at(r, 'baseline'));
    out.superscript = b > 0;
    out.subscript = b < 0;
  }
  const latin = kid(r, 'latin');
  if (latin && at(latin, 'typeface')) out.font = at(latin, 'typeface');
  const fill = kid(r, 'solidFill');
  if (fill) out.color = pptx.color(fill, ctx);
  const hl = kid(r, 'highlight');
  if (hl) out.highlight = pptx.color(kids(hl)[0], ctx);
}

const fontName = (f, theme) => (!f ? null : canonicalFont(f.startsWith('+mj') ? theme.fonts.major : f.startsWith('+mn') ? theme.fonts.minor : f));

/** txBody → { doc, style } with the inherited style lists (general first). */
function readText(txBody, lists, x, { scale = 1, partPath, refColor = null }) {
  const { pptx, ctx } = x;
  const theme = ctx.theme;
  const paras = kids(txBody, 'p');
  const resolved = paras.map((p) => {
    const pPr = kid(p, 'pPr');
    const lvl = Math.min(9, Number(at(pPr, 'lvl') || 0) + 1);
    const lp = levelProps([...lists, kid(txBody, 'lstStyle')], lvl, x, refColor);
    if (pPr) mergeParagraph(lp, pPr, x);
    return { p, lvl, lp };
  });
  const base = resolved.find((r) => kids(r.p, 'r').length)?.lp || resolved[0]?.lp || { rPr: {} };
  const runValues = (rPr) => ({
    ...rPr,
    size: rPr.size ? Math.round(rPr.size * scale * pptx.k * 2) / 2 : rPr.size,
    font: fontName(rPr.font, theme),
  });
  const def = runValues(base.rPr);
  // Values every run shares become the object's (some software writes them on each run only).
  const runs = resolved.flatMap(({ p, lp }) =>
    kids(p, 'r')
      .filter((r) => kid(r, 't')?.textContent)
      .map((r) => {
        const v = { ...lp.rPr };
        if (kid(r, 'rPr')) mergeRun(v, kid(r, 'rPr'), x);
        return runValues(v);
      })
  );
  if (runs.length) {
    for (const key of ['color', 'size', 'font']) {
      const v = runs[0][key];
      if (v && runs.every((r) => r[key] === v)) def[key] = v;
    }
    for (const key of ['bold', 'italic']) if (runs.every((r) => r[key])) def[key] = true;
  }
  const style = {};
  if (def.size) style.size = def.size;
  if (def.font) style.font = def.font;
  if (def.color) style.color = def.color;
  if (def.bold) style.bold = true;
  if (def.italic) style.italic = true;
  const align = { ctr: 'center', r: 'right', just: 'justify', dist: 'justify' }[base.algn];
  if (align) style.align = align;

  const marksOf = (v) => {
    const m = [];
    if (v.bold && !def.bold) m.push({ type: 'bold' });
    if (v.italic && !def.italic) m.push({ type: 'italic' });
    if (v.underline) m.push({ type: 'underline' });
    if (v.strike) m.push({ type: 'strike' });
    if (v.superscript) m.push({ type: 'superscript' });
    else if (v.subscript) m.push({ type: 'subscript' });
    if (v.highlight) m.push({ type: 'highlight', attrs: { color: v.highlight } });
    const font = v.font && v.font !== def.font ? v.font : null;
    const size = v.size && v.size !== def.size ? v.size : null;
    const color = v.color && v.color !== def.color ? v.color : null;
    if (font || size || color) m.push({ type: 'textStyle', attrs: { fontFamily: font, fontSize: size, color } });
    if (v.link) m.push({ type: 'link', attrs: { href: v.link } });
    return m;
  };

  const blocks = [];
  const stack = []; // open lists: { kind, node, lvl }
  for (const { p, lvl, lp } of resolved) {
    const content = [];
    for (const r of kids(p)) {
      if (r.localName === 'br') {
        content.push({ type: 'hardBreak' });
        continue;
      }
      if (r.localName !== 'r' && r.localName !== 'fld') continue;
      const text = kid(r, 't')?.textContent || '';
      if (!text) continue;
      const v = { ...lp.rPr };
      const rPr = kid(r, 'rPr');
      if (rPr) {
        mergeRun(v, rPr, x);
        const link = rid(kid(rPr, 'hlinkClick'), 'id');
        const rel = link && pptx.rels(partPath).get(link);
        if (rel?.external && /^(https?:|mailto:)/i.test(rel.target)) v.link = rel.target;
      }
      const marks = marksOf(runValues(v));
      const last = content[content.length - 1];
      if (last?.type === 'text' && JSON.stringify(last.marks || []) === JSON.stringify(marks)) last.text += text;
      else content.push({ type: 'text', text, ...(marks.length ? { marks } : {}) });
    }
    const pAlign = { ctr: 'center', r: 'right', just: 'justify', dist: 'justify' }[lp.algn] || 'left';
    const para = { type: 'paragraph', ...(pAlign !== (style.align || 'left') ? { attrs: { textAlign: pAlign } } : {}), ...(content.length ? { content } : {}) };
    const kind = lp.bullet === 'bullet' ? 'bulletList' : lp.bullet === 'ordered' ? 'orderedList' : null;
    if (!kind) {
      stack.length = 0;
      blocks.push(para);
      continue;
    }
    while (stack.length && (stack[stack.length - 1].lvl > lvl || (stack[stack.length - 1].lvl === lvl && stack[stack.length - 1].kind !== kind))) stack.pop();
    const top = stack[stack.length - 1];
    if (top && top.lvl === lvl) top.node.content.push({ type: 'listItem', content: [para] });
    else {
      const node = { type: kind, content: [{ type: 'listItem', content: [para] }] };
      if (top) top.node.content[top.node.content.length - 1].content.push(node);
      else blocks.push(node);
      stack.push({ kind, node, lvl });
    }
  }
  return { doc: { type: 'doc', content: blocks.length ? blocks : [{ type: 'paragraph' }] }, style };
}

/** bodyPr anchor and autofit from the most specific bodyPr that gives them. */
function bodyProps(bodyPrs) {
  let valign = 'top';
  let scale = 1;
  for (const b of bodyPrs) {
    if (!b) continue;
    const a = at(b, 'anchor');
    if (a) valign = a === 'ctr' ? 'middle' : a === 'b' ? 'bottom' : 'top';
    const fit = kid(b, 'normAutofit');
    if (fit && at(fit, 'fontScale')) scale = Number(at(fit, 'fontScale')) / 100000;
  }
  return { valign, scale };
}

// ---- Placeholders ----
const phOf = (sp) => find(kid(sp, 'nvSpPr') || kid(sp, 'nvPicPr') || kid(sp, 'nvGraphicFramePr'), 'ph');
const phType = (ph) => at(ph, 'type') || (ph ? 'body' : null);
const roleOf = (type) => ({ title: 'title', ctrTitle: 'title', subTitle: 'subtitle', body: 'body', obj: 'body' })[type] || null;

function findPh(spTree, ph) {
  if (!spTree || !ph) return null;
  const type = phType(ph);
  const idx = at(ph, 'idx');
  const all = findAll(spTree, 'sp').filter((s) => phOf(s));
  const same = (t) => (t === 'ctrTitle' ? 'title' : t === 'subTitle' || t === 'obj' ? 'body' : t);
  return (
    (idx != null && all.find((s) => at(phOf(s), 'idx') === idx)) ||
    all.find((s) => phType(phOf(s)) === type) ||
    all.find((s) => same(phType(phOf(s))) === same(type)) ||
    null
  );
}

// ---- Reading a part's shape tree ----
class PartReader {
  constructor(pptx, part, { layout = null, master = null, ctx }) {
    this.pptx = pptx;
    this.part = part; // { path, root }
    this.layout = layout;
    this.master = master;
    this.ctx = ctx;
    this.ignored = 0;
  }

  get x() {
    return { pptx: this.pptx, ctx: this.ctx };
  }

  /** Shape tree → objects (placeholders skipped when `skipPh`). */
  tree(spTree, { skipPh = false, tf = null } = {}) {
    const FOOTERS = ['sldNum', 'dt', 'ftr', 'hdr'];
    const out = [];
    for (let el of kids(spTree)) {
      if (el.localName === 'AlternateContent') el = kid(el, 'Fallback') ? kids(kid(el, 'Fallback'))[0] : kids(kid(el, 'Choice'))[0];
      if (!el) continue;
      if (skipPh && phOf(el)) continue;
      // Footer, date and number placeholders are drawn by the deck, not as objects.
      if (FOOTERS.includes(at(phOf(el), 'type'))) continue;
      try {
        const o = this.object(el, tf);
        if (Array.isArray(o)) out.push(...o);
        else if (o) out.push(o);
      } catch (e) {
        console.warn('pptx: element skipped', e);
        this.ignored += 1;
      }
    }
    return out;
  }

  geometry(xfrm, tf) {
    const off = kid(xfrm, 'off');
    const ext = kid(xfrm, 'ext');
    if (!off || !ext) return null;
    let x = Number(at(off, 'x'));
    let y = Number(at(off, 'y'));
    let w = Number(at(ext, 'cx'));
    let h = Number(at(ext, 'cy'));
    if (tf) ({ x, y, w, h } = tf({ x, y, w, h }));
    const p = this.pptx;
    return { x: p.px(x), y: p.px(y), w: p.px(w), h: p.px(h), rot: Math.round((((Number(at(xfrm, 'rot') || 0) / 60000) % 360) + 360) % 360 * 100) / 100, flipH: at(xfrm, 'flipH') === '1', flipV: at(xfrm, 'flipV') === '1' };
  }

  object(el, tf) {
    switch (el.localName) {
      case 'sp':
        return this.shape(el, tf);
      case 'cxnSp':
        return this.connector(el, tf);
      case 'pic':
        return this.picture(el, tf);
      case 'graphicFrame':
        return this.frame(el, tf);
      case 'grpSp':
        return this.group(el, tf);
      default:
        return null;
    }
  }

  group(el, tf) {
    const xfrm = path(el, 'grpSpPr', 'xfrm');
    const off = kid(xfrm, 'off');
    const ext = kid(xfrm, 'ext');
    const chOff = kid(xfrm, 'chOff');
    const chExt = kid(xfrm, 'chExt');
    let inner = tf;
    if (off && ext && chOff && chExt) {
      const sx = Number(at(chExt, 'cx')) ? Number(at(ext, 'cx')) / Number(at(chExt, 'cx')) : 1;
      const sy = Number(at(chExt, 'cy')) ? Number(at(ext, 'cy')) / Number(at(chExt, 'cy')) : 1;
      const local = (b) => ({ x: Number(at(off, 'x')) + (b.x - Number(at(chOff, 'x'))) * sx, y: Number(at(off, 'y')) + (b.y - Number(at(chOff, 'y'))) * sy, w: b.w * sx, h: b.h * sy });
      inner = tf ? (b) => tf(local(b)) : local;
    }
    const children = this.tree(el, { tf: inner });
    if (!children.length) return null;
    if (children.length === 1) return children[0];
    return { id: newId(), type: 'group', ...unionBounds(children), rot: 0, children };
  }

  /** Inherited parts of a placeholder: [master shape, layout shape]. */
  inherited(ph) {
    if (!ph) return [];
    const lay = this.layout && findPh(path(this.layout.root, 'cSld', 'spTree'), ph);
    const mas = this.master && findPh(path(this.master.root, 'cSld', 'spTree'), lay ? phOf(lay) : ph);
    return [mas, lay];
  }

  /** Style lists for text, general first. */
  textLists(ph, chain) {
    const p = this.pptx;
    const tx = path(this.master?.root, 'txStyles');
    const type = phType(ph);
    const lists = [p.defaultText];
    if (ph) lists.push(type === 'title' || type === 'ctrTitle' ? kid(tx, 'titleStyle') : kid(tx, 'bodyStyle'));
    else if (this.part.isMaster) lists.push(kid(tx, 'otherStyle'));
    for (const s of chain) lists.push(path(s, 'txBody', 'lstStyle'));
    return lists;
  }

  shape(sp, tf) {
    // Lines drawn as shapes (some software writes them so).
    if (/^(line|straightConnector1|bentConnector\d|curvedConnector\d)$/.test(at(find(kid(sp, 'spPr'), 'prstGeom'), 'prst') || '')) return this.connector(sp, tf);
    const ph = phOf(sp);
    const chain = this.inherited(ph).filter(Boolean);
    const spPr = kid(sp, 'spPr');
    const xfrm = kid(spPr, 'xfrm') || [...chain].reverse().map((s) => path(s, 'spPr', 'xfrm')).find(Boolean);
    const geo = xfrm && this.geometry(xfrm, tf);
    if (!geo) return null;
    const styleEl = kid(sp, 'style');
    const ctx = { ...this.ctx, ph: null };
    const fontRef = kid(styleEl, 'fontRef');
    const refColor = fontRef ? this.pptx.color(fontRef, ctx) : null;
    let fill = this.pptx.fill(spPr, ctx, this.part.path);
    if (fill === undefined) for (const s of [...chain].reverse()) if ((fill = this.pptx.fill(kid(s, 'spPr'), ctx, this.part.path)) !== undefined) break;
    if (fill === undefined) {
      const c = this.pptx.styleFill(styleEl, ctx);
      fill = c ? { type: 'color', color: c } : null;
    }
    let stroke = this.pptx.stroke(spPr, styleEl, ctx);
    if (!kid(spPr, 'ln') && !styleEl) stroke = chain.length ? this.pptx.stroke(kid(chain[chain.length - 1], 'spPr'), null, ctx) : null;
    const txBody = kid(sp, 'txBody');
    const { valign, scale } = bodyProps([...chain.map((s) => path(s, 'txBody', 'bodyPr')), kid(txBody, 'bodyPr')]);
    const lists = this.textLists(ph, chain);
    const text = txBody ? readText(txBody, lists, this.x, { scale, partPath: this.part.path, refColor: ph ? null : refColor }) : null;
    const prst = at(kid(spPr, 'prstGeom'), 'prst');
    const kind = prst ? SHAPE_ALIAS[prst] || shapeFromOdf(prst) : null;
    const { flipH, flipV, ...box } = geo;
    const fillValue = fill?.type === 'color' ? fill.color : fill || null;
    const isText = ph || at(kid(sp, 'nvSpPr') && find(kid(sp, 'nvSpPr'), 'cNvSpPr'), 'txBox') === '1' || ((!prst || prst === 'rect') && !fillValue && !stroke);
    if (isText) {
      if (!text || !text.doc.content.some((b) => b.content?.length)) {
        if (!fillValue && !stroke) return null; // empty placeholder or text box
      }
      return { id: newId(), type: 'text', ...box, role: roleOf(phType(ph)), doc: text?.doc || { type: 'doc', content: [{ type: 'paragraph' }] }, style: { size: 18, ...(text?.style || {}), valign }, fill: fillValue, stroke };
    }
    const shapeKind = kind || 'rect';
    if (!kind && !prst && !kid(spPr, 'custGeom')) return null;
    const style = { size: 18, color: '#ffffff', align: 'center', ...(text?.style || {}), valign: txBody && at(kid(txBody, 'bodyPr'), 'anchor') ? valign : 'middle' };
    if (shapeKind === 'arrow-right' && flipH) return { id: newId(), type: 'shape', kind: 'arrow-left', ...box, fill: fillValue, stroke, doc: text?.doc || { type: 'doc', content: [{ type: 'paragraph' }] }, style };
    return { id: newId(), type: 'shape', kind: shapeKind === 'triangle' && flipV ? 'triangle' : shapeKind, ...box, fill: fillValue, stroke, doc: text?.doc || { type: 'doc', content: [{ type: 'paragraph' }] }, style };
  }

  connector(el, tf) {
    const spPr = kid(el, 'spPr');
    const geo = this.geometry(kid(spPr, 'xfrm'), tf);
    if (!geo) return null;
    const ctx = { ...this.ctx, ph: null };
    const stroke = this.pptx.stroke(spPr, kid(el, 'style'), ctx) || { color: '#000000', width: 1, dash: 'solid' };
    const ln = kid(spPr, 'ln');
    const head = (n) => {
      const t = at(kid(ln, n), 'type');
      return t && t !== 'none' ? 'arrow' : 'none';
    };
    let x1 = geo.x;
    let y1 = geo.y;
    let x2 = geo.x + geo.w;
    let y2 = geo.y + geo.h;
    if (geo.flipH) [x1, x2] = [x2, x1];
    if (geo.flipV) [y1, y2] = [y2, y1];
    if (geo.rot) {
      const cx = geo.x + geo.w / 2;
      const cy = geo.y + geo.h / 2;
      const a = (geo.rot * Math.PI) / 180;
      const turn = (px, py) => [cx + (px - cx) * Math.cos(a) - (py - cy) * Math.sin(a), cy + (px - cx) * Math.sin(a) + (py - cy) * Math.cos(a)];
      [x1, y1] = turn(x1, y1);
      [x2, y2] = turn(x2, y2);
    }
    const r = (v) => Math.round(v);
    return { id: newId(), type: 'line', x1: r(x1), y1: r(y1), x2: r(x2), y2: r(y2), stroke, start: head('headEnd'), end: head('tailEnd') };
  }

  picture(el, tf) {
    const ph = phOf(el);
    const chain = this.inherited(ph).filter(Boolean);
    const spPr = kid(el, 'spPr');
    const xfrm = kid(spPr, 'xfrm') || [...chain].reverse().map((s) => path(s, 'spPr', 'xfrm')).find(Boolean);
    const geo = xfrm && this.geometry(xfrm, tf);
    if (!geo) return null;
    const blip = find(kid(el, 'blipFill'), 'blip');
    const target = this.pptx.rels(this.part.path).get(rid(blip, 'embed'))?.target;
    const src = target && this.pptx.dataUrl(target);
    if (!src) {
      this.ignored += 1;
      return null;
    }
    const alt = at(find(kid(el, 'nvPicPr'), 'cNvPr'), 'descr') || '';
    const { flipH, flipV, ...box } = geo;
    return { id: newId(), type: 'image', ...box, src, alt };
  }

  frame(el, tf) {
    const geo = this.geometry(kid(el, 'xfrm'), tf);
    if (!geo) return null;
    const { flipH, flipV, ...box } = geo;
    const data = path(el, 'graphic', 'graphicData');
    const tbl = kid(data, 'tbl');
    if (tbl) return this.table(tbl, box);
    const chartRef = kid(data, 'chart');
    if (chartRef) {
      const c = this.chart(this.pptx.rels(this.part.path).get(rid(chartRef, 'id'))?.target, box);
      if (c) return c;
    }
    const dgm = kid(data, 'relIds');
    if (dgm) {
      // Each SmartArt has its own drawing: the one named after its data part, else the first.
      const dm = this.pptx.rels(this.part.path).get(rid(dgm, 'dm'))?.target;
      const own = dm && [...this.pptx.rels(this.part.path).values()].find((r) => r.type === 'diagramDrawing' && r.target.replace(/drawing(\d+)\.xml$/, '$1') === dm.replace(/data(\d+)\.xml$/, '$1'));
      const target = (own || [...this.pptx.rels(this.part.path).values()].find((r) => r.type === 'diagramDrawing'))?.target;
      const root = target && this.pptx.xml(target);
      if (root) {
        const sub = new PartReader(this.pptx, { path: target, root }, { ctx: this.ctx });
        const off = { x: 0, y: 0 };
        const xf = kid(el, 'xfrm');
        off.x = Number(at(kid(xf, 'off'), 'x') || 0);
        off.y = Number(at(kid(xf, 'off'), 'y') || 0);
        const shift = (b) => ({ ...b, x: b.x + off.x, y: b.y + off.y });
        const children = sub.tree(find(root, 'spTree'), { tf: tf ? (b) => tf(shift(b)) : shift });
        if (children.length) return { id: newId(), type: 'group', ...unionBounds(children), rot: 0, children };
      }
    }
    // OLE objects, equations, media…: the picture stored with them.
    const imgRel = rid(find(el, 'blip'), 'embed');
    const src = imgRel && this.pptx.dataUrl(this.pptx.rels(this.part.path).get(imgRel)?.target);
    if (src) return { id: newId(), type: 'image', ...box, src, alt: '' };
    this.ignored += 1;
    return null;
  }

  table(tbl, box) {
    const cols = kids(kid(tbl, 'tblGrid'), 'gridCol').map((c) => this.pptx.px(at(c, 'w')));
    const ctx = { ...this.ctx, ph: null };
    let size = null;
    let accent = null;
    const rows = kids(tbl, 'tr').slice(0, 200).map((tr, ri) =>
      kids(tr, 'tc').map((tc) => {
        const text = kids(kid(tc, 'txBody'), 'p').map((p) => findAll(p, 't').map((t) => t.textContent).join('')).join('\n');
        const rPr = find(kid(tc, 'txBody'), 'rPr') || find(kid(tc, 'txBody'), 'endParaRPr');
        if (!size && at(rPr, 'sz')) size = Math.round((Number(at(rPr, 'sz')) / 100) * this.pptx.k * 2) / 2;
        if (ri === 0 && !accent) {
          const f = this.pptx.fill(kid(tc, 'tcPr'), ctx, this.part.path);
          if (f?.type === 'color') accent = f.color;
        }
        return { text };
      })
    );
    const nCols = Math.max(cols.length, ...rows.map((r) => r.length), 1);
    for (const r of rows) while (r.length < nCols) r.push({ text: '' });
    const total = cols.reduce((a, b) => a + b, 0) || box.w;
    const colW = Array.from({ length: nCols }, (_, i) => (cols[i] ? (cols[i] * box.w) / total : box.w / nCols));
    const tblPr = kid(tbl, 'tblPr');
    return { id: newId(), type: 'table', ...box, rows, cols: colW, header: at(tblPr, 'firstRow') === '1' || !!accent, accent: accent || this.ctx.theme.colors.accent1 || '#1d64c8', style: { size: size || 16 } };
  }

  chart(target, box) {
    const root = target && this.pptx.xml(target);
    const plot = root && find(root, 'plotArea');
    if (!plot) return null;
    const first = kids(plot).find((c) => /Chart$/.test(c.localName));
    if (!first) return null;
    const dir = at(kid(first, 'barDir'), 'val');
    const kind = { barChart: dir === 'bar' ? 'barh' : 'bar', bar3DChart: dir === 'bar' ? 'barh' : 'bar', lineChart: 'line', line3DChart: 'line', areaChart: 'area', area3DChart: 'area', pieChart: 'pie', pie3DChart: 'pie', doughnutChart: 'pie', scatterChart: 'line', radarChart: 'line' }[first.localName];
    if (!kind) return null;
    const cache = (el) => {
      const c = find(el, 'strCache') || find(el, 'numCache') || find(el, 'multiLvlStrCache');
      const n = Number(at(kid(c, 'ptCount'), 'val') || 0);
      const out = Array.from({ length: n }, () => null);
      // Multi-level categories: the first level (the one next to the axis).
      for (const pt of kids(kid(c, 'lvl') || c, 'pt')) out[Number(at(pt, 'idx'))] = kid(pt, 'v')?.textContent ?? null;
      return out;
    };
    const sers = kids(first, 'ser');
    if (!sers.length) return null;
    const labels = cache(kid(sers[0], 'cat') || kid(sers[0], 'xVal')).map((v, i) => (v == null ? String(i + 1) : String(v)));
    const series = sers.slice(0, 8).map((s, i) => ({
      name: cache(kid(s, 'tx'))[0] || find(kid(s, 'tx'), 'v')?.textContent || `Series ${i + 1}`,
      values: cache(kid(s, 'val') || kid(s, 'yVal')).map((v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))),
    }));
    const n = Math.max(labels.length, ...series.map((s) => s.values.length));
    while (labels.length < n) labels.push(String(labels.length + 1));
    const chartEl = find(root, 'chart');
    const titleEl = kid(chartEl, 'title');
    const title = titleEl ? findAll(titleEl, 't').map((t) => t.textContent).join('') : '';
    return { id: newId(), type: 'chart', ...box, chart: { kind, title, legend: !!kid(chartEl, 'legend') }, labels: labels.slice(0, 500), series: series.map((s) => ({ ...s, values: s.values.slice(0, 500) })) };
  }

  background() {
    const bg = path(this.part.root, 'cSld', 'bg');
    if (!bg) return undefined;
    const bgPr = kid(bg, 'bgPr');
    if (bgPr) return this.pptx.fill(bgPr, { ...this.ctx, ph: null }, this.part.path) || null;
    const ref = kid(bg, 'bgRef');
    if (ref) {
      const color = this.pptx.color(ref, this.ctx);
      const idx = Number(at(ref, 'idx') || 0);
      const styles = idx >= 1001 ? kids(path(this.ctx.themeRoot, 'themeElements', 'fmtScheme', 'bgFillStyleLst'))[idx - 1001] : null;
      if (styles) {
        // The theme's background style, drawn in the colour the reference gives (phClr).
        const scheme = kids(ref).find((c) => c.localName === 'schemeClr');
        const f = this.pptx.fill({ children: [styles] }, { ...this.ctx, ph: scheme ? at(scheme, 'val') : null }, this.ctx.themePath);
        if (f) return f;
      }
      return color ? { type: 'color', color } : undefined;
    }
    return undefined;
  }
}

// ---- Theme ----
function readTheme(root) {
  const colors = {};
  const scheme = path(root, 'themeElements', 'clrScheme');
  for (const c of kids(scheme)) {
    const v = kids(c)[0];
    if (!v) continue;
    colors[c.localName] = v.localName === 'sysClr' ? at(v, 'lastClr') || (at(v, 'val') === 'window' ? 'ffffff' : '000000') : at(v, 'val');
  }
  const fonts = path(root, 'themeElements', 'fontScheme');
  return {
    colors: Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, `#${String(v).toLowerCase()}`])),
    fonts: { major: at(path(fonts, 'majorFont', 'latin'), 'typeface') || 'Calibri Light', minor: at(path(fonts, 'minorFont', 'latin'), 'typeface') || 'Calibri' },
  };
}

function clrMapOf(el) {
  const m = el && find(el, 'clrMap');
  if (!m) return { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' };
  const out = {};
  for (const a of m.attributes) out[a.localName] = a.value;
  return out;
}

function transitionOf(root) {
  const tr = find(root, 'transition');
  if (!tr) return null;
  const effect = kids(tr).find((c) => c.localName !== 'sndAc' && c.localName !== 'extLst');
  if (!effect) return null;
  const type = TRANSITIONS[effect.localName] || 'fade';
  const ms = [...tr.attributes].find((a) => a.localName === 'dur')?.value;
  const spd = at(tr, 'spd');
  return { type, duration: ms ? Number(ms) / 1000 : spd === 'slow' ? 1.2 : spd === 'med' ? 0.6 : spd === 'fast' ? 0.3 : 0.6 };
}

function notesOf(pptx, slidePath) {
  const p = pptx.relOfType(slidePath, 'notesSlide');
  const root = pptx.xml(p);
  if (!root) return '';
  const body = findAll(root, 'sp').find((s) => phType(phOf(s)) === 'body');
  if (!body) return '';
  return kids(kid(body, 'txBody'), 'p')
    .map((pp) => findAll(pp, 't').map((t) => t.textContent).join(''))
    .join('\n')
    .trim();
}

/** First bytes look like a PowerPoint package. */
export function isPptx(bytes) {
  try {
    const files = unzipSync(bytes, { filter: (f) => f.name === 'ppt/presentation.xml' });
    return !!files['ppt/presentation.xml'];
  } catch {
    return false;
  }
}

/**
 * @param bytes Uint8Array of a .pptx
 * @returns {{ deck, title, ignored }} `ignored`: objects that could not be brought over
 */
export function readPptx(bytes) {
  const files = unzipSync(bytes);
  const pptx = new Pptx(files);
  const presPath = 'ppt/presentation.xml';
  const pres = pptx.xml(presPath);
  if (!pres) throw new Error('ppt/presentation.xml missing');
  const sz = kid(pres, 'sldSz');
  const cx = Number(at(sz, 'cx') || 12192000);
  const cy = Number(at(sz, 'cy') || 6858000);
  const size = cx / cy < 1.5 ? '4:3' : '16:9';
  const target = SIZES[size];
  pptx.k = Math.min(target.w / (cx / EMU_PX), target.h / (cy / EMU_PX));
  pptx.defaultText = kid(pres, 'defaultTextStyle');

  const presRels = pptx.rels(presPath);
  const slidePaths = kids(kid(pres, 'sldIdLst'), 'sldId').map((s) => presRels.get(rid(s, 'id'))?.target).filter((p) => p && files[p]);

  const themes = new Map();
  const themeFor = (masterPath) => {
    const tp = pptx.relOfType(masterPath, 'theme');
    if (!themes.has(tp)) {
      const root = pptx.xml(tp);
      themes.set(tp, { theme: root ? readTheme(root) : { colors: {}, fonts: { major: 'Calibri', minor: 'Calibri' } }, root, path: tp });
    }
    return themes.get(tp);
  };

  let ignored = 0;
  let numbers = false;
  const masters = new Map(); // layout path → EoGIS master
  const masterFor = (layoutPath) => {
    if (masters.has(layoutPath)) return masters.get(layoutPath);
    const masterPath = pptx.relOfType(layoutPath, 'slideMaster');
    const mRoot = pptx.xml(masterPath);
    const lRoot = pptx.xml(layoutPath);
    const t = themeFor(masterPath);
    const ctx = { theme: t.theme, themeRoot: t.root, themePath: t.path, clrMap: clrMapOf(mRoot) };
    const mReader = new PartReader(pptx, { path: masterPath, root: mRoot, isMaster: true }, { master: { root: mRoot }, ctx });
    const lReader = new PartReader(pptx, { path: layoutPath, root: lRoot }, { master: { root: mRoot }, ctx });
    const showMaster = at(lRoot, 'showMasterSp') !== '0';
    const objects = [...(showMaster ? mReader.tree(path(mRoot, 'cSld', 'spTree'), { skipPh: true }) : []), ...lReader.tree(path(lRoot, 'cSld', 'spTree'), { skipPh: true })];
    ignored += mReader.ignored + lReader.ignored;
    const lb = lReader.background();
    const mb = mReader.background();
    const background = (lb !== undefined ? lb : mb) || { type: 'color', color: pptx.scheme('bg1', ctx) || '#ffffff' };
    const name = at(path(lRoot, 'cSld'), 'name') || `Layout ${masters.size + 1}`;
    const m = { id: newId('m'), name, background, objects, ctx, mRoot, lRoot, masterPath };
    masters.set(layoutPath, m);
    return m;
  };

  const slides = slidePaths.map((sp) => {
    const root = pptx.xml(sp);
    const layoutPath = pptx.relOfType(sp, 'slideLayout');
    const m = layoutPath && files[layoutPath] ? masterFor(layoutPath) : null;
    const ctx = m ? { ...m.ctx, clrMap: find(path(root, 'clrMapOvr'), 'overrideClrMapping') ? clrMapOf(path(root, 'clrMapOvr')) : m.ctx.clrMap } : { theme: { colors: {}, fonts: { major: 'Calibri', minor: 'Calibri' } }, clrMap: clrMapOf(null) };
    const reader = new PartReader(pptx, { path: sp, root }, { layout: m && { root: m.lRoot }, master: m && { root: m.mRoot }, ctx });
    const spTree = path(root, 'cSld', 'spTree');
    if (findAll(spTree, 'ph').some((p) => at(p, 'type') === 'sldNum')) numbers = true;
    const objects = reader.tree(spTree);
    ignored += reader.ignored;
    const bg = reader.background();
    return { id: slideId(), master: m?.id || null, background: bg || null, objects, transition: transitionOf(root), notes: notesOf(pptx, sp) };
  });

  const masterList = [...masters.values()].map(({ id, name, background, objects }) => ({ id, name, background, objects }));
  if (!masterList.length) masterList.push({ id: newId('m'), name: 'Default', background: { type: 'color', color: '#ffffff' }, objects: [] });
  for (const s of slides) if (!s.master) s.master = masterList[0].id;

  // Theme: the first master's colours and fonts.
  const first = [...masters.values()][0];
  const tc = first?.ctx.theme.colors || {};
  const map = first?.ctx.clrMap || {};
  const pick = (n) => tc[map[n] || n];
  const bg = masterList[0].background?.type === 'color' ? masterList[0].background.color : pick('bg1') || '#ffffff';
  const dark = luminance(bg) < 0.4;
  const preset = THEMES[dark ? 'dark' : 'light'];
  const text = pick('tx1') || preset.colors.text;
  const theme = {
    name: dark ? 'dark' : 'light',
    colors: { bg, text, muted: pick('tx2') && pick('tx2') !== text ? pick('tx2') : preset.colors.muted, accent: tc.accent1 || preset.colors.accent, accent2: tc.accent2 || preset.colors.accent2 },
    fonts: { heading: canonicalFont(first?.ctx.theme.fonts.major) || preset.fonts.heading, body: canonicalFont(first?.ctx.theme.fonts.minor) || preset.fonts.body },
  };
  // Font and colour equal to the theme's are left to the theme.
  const strip = (list) =>
    list.forEach((o) => {
      if (o.children) strip(o.children);
      if ((o.type !== 'text' && o.type !== 'shape') || !o.style) return;
      const font = o.role === 'title' ? theme.fonts.heading : theme.fonts.body;
      if (o.style.font === font) delete o.style.font;
      if (o.type === 'text' && o.role && o.role !== 'subtitle' && o.style.color === theme.colors.text) delete o.style.color;
    });
  masterList.forEach((m) => strip(m.objects));
  slides.forEach((s) => strip(s.objects));

  const core = pptx.xml('docProps/core.xml');
  const title = find(core, 'title')?.textContent || '';
  return {
    deck: { size, theme, masters: masterList, slides: slides.length ? slides : [{ id: slideId(), master: masterList[0].id, background: null, objects: [], transition: null, notes: '' }], numbers, kept: null },
    title,
    ignored,
  };
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
