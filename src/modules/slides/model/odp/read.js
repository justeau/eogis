/**
 * OpenDocument presentation (.odp / .otp) → presentation model.
 *
 * Reads what EoGIS writes and what LibreOffice and PowerPoint write: text frames and
 * placeholders, custom shapes, rectangles, ellipses, lines and connectors, images, tables,
 * charts (from their own data), groups, backgrounds (colour, gradient, image), transitions,
 * masters and speaker notes. Elements EoGIS does not edit are kept as they are
 * (`kept` objects, with the styles and files they use) and written back on save.
 */
import { unzipSync, strFromU8 } from 'fflate';
import { NS, attr, kid, kids } from '../../../../core/odf';
import { canonicalFont } from '../../../doc/rich/fonts';
import { shapeFromOdf } from '../shapes';
import { SIZES, THEMES, newId, slideId, unionBounds } from '../deck';
import { TRANSITION_SMIL, PX_PER_CM } from './write';

const DR3D = 'urn:oasis:names:tc:opendocument:xmlns:dr3d:1.0';
/** XML of an element without the namespace declarations the written file already has. */
function serialize(el) {
  const extra = new Map(); // prefix → URI not declared by the written file
  const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const note = (n) => {
    if (n.prefix && n.namespaceURI && NS[n.prefix] !== n.namespaceURI) extra.set(n.prefix, n.namespaceURI);
  };
  const out = (n) => {
    if (n.nodeType === 3) return x(n.nodeValue);
    if (n.nodeType !== 1) return '';
    note(n);
    let s = `<${n.tagName}`;
    for (const a of n.attributes) {
      if (a.name.startsWith('xmlns')) continue;
      note(a);
      s += ` ${a.name}="${x(a.value)}"`;
    }
    const inner = [...n.childNodes].map(out).join('');
    return inner ? `${s}>${inner}</${n.tagName}>` : `${s}/>`;
  };
  const body = out(el);
  const decl = [...extra].map(([p, uri]) => ` xmlns:${p}="${x(uri)}"`).join('');
  return decl ? body.replace(/^<([\w:.-]+)/, `<$1${decl}`) : body;
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', bmp: 'image/bmp', wmf: 'image/x-wmf', emf: 'image/x-emf' };

/** Length → cm (cm, mm, in, pt, px). */
function lenCm(v) {
  const m = /^(-?[\d.]+)\s*(cm|mm|in|pt|pc|px)?$/.exec(String(v || '').trim());
  if (!m) return null;
  const n = Number(m[1]);
  return { cm: n, mm: n / 10, in: n * 2.54, pt: (n * 2.54) / 72, pc: (n * 2.54) / 6, px: n / PX_PER_CM }[m[2] || 'cm'];
}
const lenPt = (v) => {
  const c = lenCm(v);
  return c == null ? null : (c * 72) / 2.54;
};

const toBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

const ALIGN = { start: 'left', left: 'left', center: 'center', end: 'right', right: 'right', justify: 'justify' };

/** Styles of the document (automatic and common, from content.xml and styles.xml). */
class Styles {
  constructor() {
    this.byFamily = new Map(); // `${family}:${name}` → element
    this.named = new Map(); // draw:gradient, draw:fill-image… name → element
    this.raw = new Map(); // automatic style name → element (content.xml), for kept parts
  }
  add(root, { raw = false } = {}) {
    if (!root) return;
    for (const el of kids(root, 'style', 'style')) {
      this.byFamily.set(`${attr(el, 'style', 'family')}:${attr(el, 'style', 'name')}`, el);
      const display = attr(el, 'style', 'display-name');
      if (display) this.byFamily.set(`${attr(el, 'style', 'family')}:${display}`, el);
      if (raw) this.raw.set(attr(el, 'style', 'name'), el);
    }
    for (const el of kids(root, 'text', 'list-style')) {
      this.byFamily.set(`list:${attr(el, 'style', 'name')}`, el);
      if (raw) this.raw.set(attr(el, 'style', 'name'), el);
    }
    for (const el of [...kids(root, 'style', 'page-layout')]) this.byFamily.set(`page-layout:${attr(el, 'style', 'name')}`, el);
    for (const el of kids(root, 'draw')) {
      const n = attr(el, 'draw', 'name');
      if (n) this.named.set(`${el.localName}:${n}`, el);
      const dn = attr(el, 'draw', 'display-name');
      if (dn) this.named.set(`${el.localName}:${dn}`, el);
    }
  }
  get(family, name) {
    return name ? this.byFamily.get(`${family}:${name}`) || null : null;
  }
  /** Merged attributes of `<style:${props}>` along the parent chain (nearest wins). */
  props(family, name, props) {
    const chain = [];
    let el = this.get(family, name);
    for (let i = 0; el && i < 20; i += 1) {
      chain.unshift(el);
      el = this.get(family, attr(el, 'style', 'parent-style-name'));
    }
    if (family === 'graphic' || family === 'presentation') {
      const def = this.defaultGraphic;
      if (def) chain.unshift(def);
    }
    const out = {};
    for (const s of chain) {
      const p = kid(s, 'style', props);
      if (!p) continue;
      for (const a of p.attributes) out[`${a.prefix}:${a.localName}`] = a.value;
    }
    return out;
  }
}

/** Text properties → marks/style values. */
function textValues(p, k = 1) {
  const v = {};
  const font = p['style:font-name'] || p['fo:font-family'];
  if (font) v.font = canonicalFont(font);
  const size = p['fo:font-size'];
  if (size && !size.endsWith('%')) v.size = Math.round(lenPt(size) * k * 2) / 2;
  if (p['fo:color']) v.color = p['fo:color'].toLowerCase();
  if (p['fo:font-weight']) v.bold = p['fo:font-weight'] === 'bold' || Number(p['fo:font-weight']) >= 600;
  if (p['fo:font-style']) v.italic = p['fo:font-style'] === 'italic' || p['fo:font-style'] === 'oblique';
  if (p['style:text-underline-style'] && p['style:text-underline-style'] !== 'none') v.underline = true;
  if (p['style:text-line-through-style'] && p['style:text-line-through-style'] !== 'none') v.strike = true;
  const pos = p['style:text-position'];
  if (pos && /^super|^\d/.test(pos) && !/^0/.test(pos)) v.superscript = true;
  if (pos && /^sub|^-/.test(pos)) v.subscript = true;
  if (p['fo:background-color'] && p['fo:background-color'] !== 'transparent') v.highlight = p['fo:background-color'];
  return v;
}

class Reader {
  constructor(files) {
    this.files = files;
    this.styles = new Styles();
    this.k = 1; // file units → slide px
    this.kept = { styles: {}, named: {}, files: {} };
  }

  xml(path) {
    const f = this.files[path];
    if (!f) return null;
    return new DOMParser().parseFromString(strFromU8(f), 'application/xml');
  }

  px(v) {
    const c = lenCm(v);
    return c == null ? 0 : Math.round(c * PX_PER_CM * this.k * 100) / 100;
  }

  // ---- Images ----
  dataUrl(href) {
    const path = String(href || '').replace(/^\.\//, '');
    const bytes = this.files[path];
    if (!bytes) return /^(https?:|data:)/.test(href || '') ? href : null;
    const ext = path.split('.').pop().toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    if (!mime.startsWith('image/') || /x-wmf|x-emf|bmp/.test(mime)) return null;
    return `data:${mime};base64,${toBase64(bytes)}`;
  }

  // ---- Fills ----
  fill(p) {
    const kind = p['draw:fill'];
    if (kind === 'none') return null;
    if (kind === 'gradient') {
      const g = this.styles.named.get(`gradient:${p['draw:fill-gradient-name']}`);
      if (g) {
        const raw = attr(g, 'draw', 'angle') || '0';
        // "90deg", "1.57rad", or tenths of a degree without a unit (older files).
        const deg = /deg$/.test(raw) ? parseFloat(raw) : /rad$/.test(raw) ? (parseFloat(raw) * 180) / Math.PI : /grad$/.test(raw) ? parseFloat(raw) * 0.9 : parseFloat(raw) / 10;
        return { type: 'gradient', from: (attr(g, 'draw', 'start-color') || '#ffffff').toLowerCase(), to: (attr(g, 'draw', 'end-color') || '#000000').toLowerCase(), angle: Math.round((((180 - deg) % 360) + 360) % 360) };
      }
    }
    if (kind === 'bitmap') {
      const img = this.styles.named.get(`fill-image:${p['draw:fill-image-name']}`);
      const src = img && this.dataUrl(attr(img, 'xlink', 'href'));
      if (src) return { type: 'image', src };
    }
    if (kind === 'solid' || kind === 'gradient' || kind === 'bitmap' || kind === 'hatch') return { type: 'color', color: (p['draw:fill-color'] || '#ffffff').toLowerCase() };
    return undefined; // not given: inherited
  }

  stroke(p) {
    if (p['draw:stroke'] === 'none' || !p['draw:stroke']) return null;
    const dashName = p['draw:stroke-dash'];
    let dash = 'solid';
    if (p['draw:stroke'] === 'dash') {
      const d = this.styles.named.get(`stroke-dash:${dashName}`);
      dash = d && attr(d, 'draw', 'style') === 'round' && !attr(d, 'draw', 'dots2') ? 'dot' : 'dash';
    }
    const w = this.px(p['svg:stroke-width'] || '0cm');
    return { color: (p['svg:stroke-color'] || '#000000').toLowerCase(), width: Math.max(1, Math.round(w * 2) / 2), dash };
  }

  // ---- Text ----
  marks(styleName, family = 'text') {
    const v = textValues(this.styles.props(family, styleName, 'text-properties'), this.k);
    // Values equal to the object's defaults are not marks.
    const d = this.def || {};
    if (v.font === d.font) delete v.font;
    if (v.size === d.size) delete v.size;
    if (v.color === d.color) delete v.color;
    if (d.bold) delete v.bold;
    if (d.italic) delete v.italic;
    const marks = [];
    if (v.bold) marks.push({ type: 'bold' });
    if (v.italic) marks.push({ type: 'italic' });
    if (v.underline) marks.push({ type: 'underline' });
    if (v.strike) marks.push({ type: 'strike' });
    if (v.superscript) marks.push({ type: 'superscript' });
    else if (v.subscript) marks.push({ type: 'subscript' });
    if (v.highlight) marks.push({ type: 'highlight', attrs: { color: v.highlight } });
    if (v.font || v.size || v.color) marks.push({ type: 'textStyle', attrs: { fontFamily: v.font || null, fontSize: v.size || null, color: v.color || null } });
    return marks;
  }

  inline(el, marks = [], out = []) {
    const push = (text) => {
      if (!text) return;
      const last = out[out.length - 1];
      if (last?.type === 'text' && JSON.stringify(last.marks || []) === JSON.stringify(marks)) last.text += text;
      else out.push({ type: 'text', text, ...(marks.length ? { marks } : {}) });
    };
    for (let n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) push(n.nodeValue.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' '));
      else if (n.nodeType === 1) {
        const ln = n.localName;
        if (n.namespaceURI === NS.text) {
          if (ln === 's') push(' '.repeat(Number(attr(n, 'text', 'c') || 1)));
          else if (ln === 'tab') push('\t');
          else if (ln === 'line-break') out.push({ type: 'hardBreak' });
          else if (ln === 'span') this.inline(n, [...marks.filter((m) => !this.marks(attr(n, 'text', 'style-name')).some((x) => x.type === m.type)), ...this.marks(attr(n, 'text', 'style-name'))], out);
          else if (ln === 'a') this.inline(n, [...marks, { type: 'link', attrs: { href: attr(n, 'xlink', 'href') } }], out);
          else if (ln === 'page-number') push(n.textContent);
          else if (!/^(bookmark|soft-page-break|annotation|note|tracked)/.test(ln)) this.inline(n, marks, out);
        } else if (n.namespaceURI !== NS.office) this.inline(n, marks, out);
      }
    }
    return out;
  }

  paragraph(p) {
    const pp = this.styles.props('paragraph', attr(p, 'text', 'style-name'), 'paragraph-properties');
    let align = ALIGN[pp['fo:text-align']];
    if (align && align === (this.def?.align || 'left')) align = null;
    const base = this.marks(attr(p, 'text', 'style-name'), 'paragraph');
    const content = this.inline(p, base);
    // Trailing line breaks LibreOffice may leave.
    while (content.length && content[content.length - 1].type === 'hardBreak') content.pop();
    return { type: 'paragraph', ...(align && align !== 'left' ? { attrs: { textAlign: align } } : {}), ...(content.length ? { content } : {}) };
  }

  listKind(styleName, level, outline) {
    const ls = this.styles.get('list', styleName);
    const lvl = ls && kids(ls, 'text').find((l) => Number(attr(l, 'text', 'level')) === level);
    if (lvl) {
      if (lvl.localName === 'list-level-style-number') return attr(lvl, 'style', 'num-format') ? 'orderedList' : 'none';
      if (lvl.localName === 'list-level-style-bullet') return 'bulletList';
      return 'none';
    }
    return outline ? 'bulletList' : 'bulletList';
  }

  list(el, outline, level = 1, styleName = null) {
    const name = attr(el, 'text', 'style-name') || styleName;
    const kind = this.listKind(name, level, outline);
    const items = kids(el, 'text').filter((li) => li.localName === 'list-item' || li.localName === 'list-header');
    if (kind === 'none') return items.flatMap((li) => this.blocks(li, outline, level + 1, name));
    return [{ type: kind, content: items.map((li) => ({ type: 'listItem', content: this.blocks(li, outline, level + 1, name, true) })) }];
  }

  blocks(el, outline = false, level = 1, styleName = null, inItem = false) {
    const out = [];
    for (const n of kids(el, 'text')) {
      if (n.localName === 'p' || n.localName === 'h') out.push(this.paragraph(n));
      else if (n.localName === 'list') out.push(...this.list(n, outline, level, styleName));
    }
    if (inItem && (!out.length || out[0].type !== 'paragraph')) out.unshift({ type: 'paragraph' });
    return out;
  }

  textDoc(el, outline) {
    const content = this.blocks(el, outline);
    return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
  }

  // ---- Objects ----
  styleOf(el) {
    const pres = attr(el, 'presentation', 'style-name');
    const family = pres ? 'presentation' : 'graphic';
    const name = pres || attr(el, 'draw', 'style-name');
    const tsn = attr(el, 'draw', 'text-style-name');
    return {
      g: this.styles.props(family, name, 'graphic-properties'),
      p: { ...this.styles.props(family, name, 'paragraph-properties'), ...(tsn ? this.styles.props('paragraph', tsn, 'paragraph-properties') : {}) },
      t: { ...this.styles.props(family, name, 'text-properties'), ...(tsn ? this.styles.props('paragraph', tsn, 'text-properties') : {}) },
    };
  }

  textStyle({ g, p, t }) {
    const v = textValues(t, this.k);
    const style = {};
    if (v.font) style.font = v.font;
    if (v.size) style.size = v.size;
    if (v.color) style.color = v.color;
    if (v.bold) style.bold = true;
    if (v.italic) style.italic = true;
    const align = ALIGN[p['fo:text-align']];
    if (align && align !== 'left') style.align = align;
    const va = g['draw:textarea-vertical-align'];
    style.valign = va === 'middle' || va === 'center' ? 'middle' : va === 'bottom' ? 'bottom' : 'top';
    return style;
  }

  geometry(el) {
    const w = this.px(attr(el, 'svg', 'width'));
    const h = this.px(attr(el, 'svg', 'height'));
    const tr = attr(el, 'draw', 'transform');
    if (tr) {
      const rot = /rotate\s*\(\s*([-\d.e]+)\s*\)/.exec(tr);
      const tl = /translate\s*\(\s*([-\d.e]+\w*)[\s,]+([-\d.e]+\w*)\s*\)/.exec(tr);
      const a = rot ? Number(rot[1]) : 0;
      const x0 = tl ? this.px(tl[1]) : 0;
      const y0 = tl ? this.px(tl[2]) : 0;
      // ODF: rotate counter-clockwise around the top-left corner, then translate.
      const t = -a;
      const cx = x0 + (w / 2) * Math.cos(t) - (h / 2) * Math.sin(t);
      const cy = y0 + (w / 2) * Math.sin(t) + (h / 2) * Math.cos(t);
      let deg = Math.round(((t * 180) / Math.PI) * 100) / 100;
      deg = ((deg % 360) + 360) % 360;
      return { x: cx - w / 2, y: cy - h / 2, w, h, rot: deg };
    }
    return { x: this.px(attr(el, 'svg', 'x')), y: this.px(attr(el, 'svg', 'y')), w, h, rot: 0 };
  }

  name(el) {
    const n = attr(el, 'draw', 'name');
    return n ? { name: n } : {};
  }

  objects(parent) {
    const out = [];
    for (const el of kids(parent)) {
      if (el.namespaceURI !== NS.draw && el.namespaceURI !== DR3D) continue;
      const o = this.object(el);
      if (o) out.push(o);
    }
    return out;
  }

  object(el) {
    const ln = el.localName;
    try {
      if (ln === 'frame') return this.frame(el);
      if (ln === 'custom-shape') return this.customShape(el);
      if (ln === 'rect' || ln === 'ellipse' || ln === 'circle') return this.basicShape(el, ln === 'rect' ? (attr(el, 'draw', 'corner-radius') ? 'round-rect' : 'rect') : 'ellipse');
      if (ln === 'line' || ln === 'connector') return this.line(el);
      if (ln === 'g') {
        const children = this.objects(el);
        if (!children.length) return null;
        return { id: newId(), type: 'group', ...unionBounds(children), rot: 0, children, ...this.name(el) };
      }
    } catch (e) {
      console.warn('odp: element kept as is', e);
    }
    return this.keep(el);
  }

  shapeBase(el) {
    const st = this.styleOf(el);
    const fill = this.fill(st.g);
    return {
      st,
      fill: fill === undefined ? (st.g['draw:fill-color'] || '#729fcf').toLowerCase() : fill?.type === 'color' ? fill.color : fill,
      stroke: this.stroke(st.g),
    };
  }

  basicShape(el, kind) {
    const { st, fill, stroke } = this.shapeBase(el);
    const style = this.textStyle(st);
    return { id: newId(), type: 'shape', kind, ...this.geometry(el), ...this.name(el), fill, stroke, doc: this.withDefaults(style, () => this.textDoc(el)), style };
  }

  /** Reads text with the object's defaults known (so they do not become marks). */
  withDefaults(style, fn) {
    this.def = { ...style, align: style.align || 'left' };
    try {
      return fn();
    } finally {
      this.def = null;
    }
  }

  customShape(el) {
    const geo = kid(el, 'draw', 'enhanced-geometry');
    const kind = shapeFromOdf(attr(geo, 'draw', 'type'));
    if (!kind) return this.keep(el);
    return this.basicShape(el, kind);
  }

  line(el) {
    const st = this.styleOf(el);
    let x1 = this.px(attr(el, 'svg', 'x1'));
    let y1 = this.px(attr(el, 'svg', 'y1'));
    let x2 = this.px(attr(el, 'svg', 'x2'));
    let y2 = this.px(attr(el, 'svg', 'y2'));
    const tr = attr(el, 'draw', 'transform');
    if (tr && /rotate/.test(tr)) return this.keep(el);
    const tl = tr && /translate\s*\(\s*([-\d.e]+\w*)[\s,]+([-\d.e]+\w*)\s*\)/.exec(tr);
    if (tl) {
      const dx = this.px(tl[1]);
      const dy = this.px(tl[2]);
      x1 += dx;
      x2 += dx;
      y1 += dy;
      y2 += dy;
    }
    const stroke = this.stroke(st.g) || { color: '#000000', width: 1, dash: 'solid' };
    return { id: newId(), type: 'line', x1, y1, x2, y2, ...this.name(el), stroke, start: st.g['draw:marker-start'] ? 'arrow' : 'none', end: st.g['draw:marker-end'] ? 'arrow' : 'none' };
  }

  frame(el) {
    const geo = this.geometry(el);
    const name = this.name(el);
    const cls = attr(el, 'presentation', 'class');
    const box = kid(el, 'draw', 'text-box');
    if (box) {
      const st = this.styleOf(el);
      const named = /^(title|subtitle|text)(\s\d+)?$/i.exec(attr(el, 'draw', 'name') || '');
      const role = { title: 'title', subtitle: 'subtitle', outline: 'body', text: 'body' }[cls || named?.[1].toLowerCase()] || null;
      const fill = this.fill(st.g);
      const style = this.textStyle(st);
      return {
        id: newId(),
        type: 'text',
        ...geo,
        ...(named && !named[2] ? {} : name),
        role,
        doc: this.withDefaults(style, () => this.textDoc(box, cls === 'outline')),
        style: { size: 18, ...style },
        fill: fill?.type === 'color' ? fill.color : fill || null,
        stroke: this.stroke(st.g),
      };
    }
    const table = kid(el, 'table', 'table');
    if (table) return this.table(el, table, geo, name);
    const obj = kid(el, 'draw', 'object');
    if (obj) {
      const chart = this.chart(attr(obj, 'xlink', 'href'), geo, name);
      if (chart) return chart;
      return this.keep(el);
    }
    const img = kid(el, 'draw', 'image');
    if (img) {
      const src = this.dataUrl(attr(img, 'xlink', 'href'));
      if (!src) return this.keep(el);
      const alt = kid(el, 'svg', 'title')?.textContent || '';
      const desc = kid(el, 'svg', 'desc')?.textContent || '';
      if (desc.startsWith('eogis:map:')) return { id: newId(), type: 'map', ...geo, ...name, src, alt, data: desc.slice(10) || null };
      return { id: newId(), type: 'image', ...geo, ...name, src, alt };
    }
    return this.keep(el);
  }

  table(el, table, geo, name) {
    const cols = [];
    for (const c of kids(table, 'table', 'table-column')) {
      const w = this.px(this.styles.props('table-column', attr(c, 'table', 'style-name'), 'table-column-properties')['style:column-width'] || '0cm');
      const n = Number(attr(c, 'table', 'number-columns-repeated') || 1);
      for (let i = 0; i < Math.min(n, 50); i += 1) cols.push(w);
    }
    const rowEls = [...kids(table, 'table', 'table-row'), ...kids(table, 'table', 'table-header-rows').flatMap((h) => kids(h, 'table', 'table-row')), ...kids(table, 'table', 'table-rows').flatMap((h) => kids(h, 'table', 'table-row'))];
    let size = null;
    let accent = null;
    const rows = rowEls.slice(0, 200).map((r, ri) =>
      kids(r, 'table')
        .filter((c) => c.localName === 'table-cell' || c.localName === 'covered-table-cell')
        .map((c) => {
          const sn = attr(c, 'table', 'style-name');
          const t = textValues(this.styles.props('table-cell', sn, 'text-properties'), this.k);
          const g = this.styles.props('table-cell', sn, 'graphic-properties');
          size ??= t.size;
          if (ri === 0 && g['draw:fill'] === 'solid') accent ??= g['draw:fill-color'];
          const text = kids(c, 'text', 'p').map((p) => p.textContent).join('\n');
          const cell = { text };
          if (g['draw:fill'] === 'solid' && ri > 0 && !(ri % 2 === 0)) {
            // banding colours are the table's look, not the cell's
          }
          return cell;
        })
    );
    const nCols = Math.max(cols.length, ...rows.map((r) => r.length));
    for (const r of rows) while (r.length < nCols) r.push({ text: '' });
    const totalW = cols.reduce((a, b) => a + b, 0) || geo.w;
    const scale = totalW ? geo.w / totalW : 1;
    const colW = Array.from({ length: nCols }, (_, i) => (cols[i] ? cols[i] * scale : geo.w / nCols));
    return { id: newId(), type: 'table', ...geo, ...name, rows, cols: colW, header: attr(table, 'table', 'use-first-row-styles') === 'true' || !!accent, accent: (accent || '#1d64c8').toLowerCase(), style: { size: size || 16 } };
  }

  chart(href, geo, name) {
    const path = String(href || '').replace(/^\.\//, '').replace(/\/$/, '');
    const doc = this.xml(`${path}/content.xml`);
    const chart = doc && doc.getElementsByTagNameNS(NS.chart, 'chart')[0];
    if (!chart) return null;
    const cls = attr(chart, 'chart', 'class') || 'chart:bar';
    const plot = chart.getElementsByTagNameNS(NS.chart, 'plot-area')[0];
    const vertical = plot && doc.getElementsByTagNameNS(NS.style, 'style') && (() => {
      const sn = attr(plot, 'chart', 'style-name');
      const st = [...doc.getElementsByTagNameNS(NS.style, 'style')].find((s) => attr(s, 'style', 'name') === sn);
      return attr(kid(st, 'style', 'chart-properties'), 'chart', 'vertical') === 'true';
    })();
    const kind = { 'chart:bar': vertical ? 'barh' : 'bar', 'chart:line': 'line', 'chart:area': 'area', 'chart:circle': 'pie', 'chart:ring': 'pie' }[cls];
    if (!kind) return null;
    const local = [...chart.getElementsByTagNameNS(NS.table, 'table')].find((t) => attr(t, 'table', 'name') === 'local-table');
    if (!local) return null;
    const rows = [...local.getElementsByTagNameNS(NS.table, 'table-row')].map((r) =>
      kids(r, 'table', 'table-cell').flatMap((c) => {
        const n = Number(attr(c, 'table', 'number-columns-repeated') || 1);
        const v = attr(c, 'office', 'value');
        const val = v != null ? Number(v) : c.textContent;
        return Array.from({ length: Math.min(n, 50) }, () => val);
      })
    );
    if (rows.length < 2) return null;
    const head = rows[0];
    const labels = rows.slice(1).map((r) => String(r[0] ?? ''));
    const series = head.slice(1).map((n, i) => ({ name: String(n ?? ''), values: rows.slice(1).map((r) => (typeof r[i + 1] === 'number' && !Number.isNaN(r[i + 1]) ? r[i + 1] : null)) }));
    const title = chart.getElementsByTagNameNS(NS.chart, 'title')[0]?.textContent || '';
    const legend = chart.getElementsByTagNameNS(NS.chart, 'legend').length > 0;
    return { id: newId(), type: 'chart', ...geo, ...name, chart: { kind, title, legend }, labels, series };
  }

  /** An element EoGIS does not edit: XML kept with the styles and files it uses. */
  keep(el) {
    const refs = new Set();
    const hrefs = new Set();
    const walk = (n) => {
      for (const a of n.attributes || []) {
        if (/style-name$/.test(a.localName) || a.localName === 'text-style-name') refs.add(a.value);
        if (/^(marker-start|marker-end|fill-gradient-name|fill-image-name|stroke-dash|fill-hatch-name|opacity-name)$/.test(a.localName)) this.keepNamed(a.value);
        if (a.namespaceURI === NS.xlink && a.localName === 'href') hrefs.add(a.value.replace(/^\.\//, ''));
      }
      for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) walk(c);
    };
    walk(el);
    const doneStyles = new Set();
    const keepStyle = (name) => {
      if (doneStyles.has(name)) return;
      doneStyles.add(name);
      const st = this.styles.raw.get(name);
      if (!st) return;
      this.kept.styles[name] = serialize(st);
      const parent = attr(st, 'style', 'parent-style-name');
      if (parent) keepStyle(parent);
      const g = kid(st, 'style', 'graphic-properties');
      for (const a of g?.attributes || []) if (/^(marker-start|marker-end|fill-gradient-name|fill-image-name|stroke-dash|fill-hatch-name)$/.test(a.localName)) this.keepNamed(a.value);
    };
    refs.forEach(keepStyle);
    for (const h of hrefs) {
      if (/^[a-z]+:/i.test(h)) continue;
      for (const p of Object.keys(this.files)) if (p === h || p.startsWith(`${h.replace(/\/$/, '')}/`)) this.keepFile(p);
    }
    const xml = serialize(el);
    const geo = el.localName === 'line' ? null : this.geometry(el);
    const label = el.textContent.trim().slice(0, 200);
    const b = geo || { x: Math.min(this.px(attr(el, 'svg', 'x1')), this.px(attr(el, 'svg', 'x2'))), y: Math.min(this.px(attr(el, 'svg', 'y1')), this.px(attr(el, 'svg', 'y2'))), w: Math.abs(this.px(attr(el, 'svg', 'x2')) - this.px(attr(el, 'svg', 'x1'))), h: Math.abs(this.px(attr(el, 'svg', 'y2')) - this.px(attr(el, 'svg', 'y1'))), rot: 0 };
    let preview = null;
    const img = el.getElementsByTagNameNS(NS.draw, 'image')[0];
    if (img) preview = this.dataUrl(attr(img, 'xlink', 'href'));
    const { g } = this.styleOf(el);
    return { id: newId(), type: 'kept', ...b, xml, label, preview, fill: g['draw:fill'] === 'solid' ? g['draw:fill-color'] : null, element: el.localName };
  }

  keepNamed(name) {
    for (const [key, el] of this.styles.named) {
      if (key.endsWith(`:${name}`)) {
        this.kept.named[key] = serialize(el);
        const href = attr(el, 'xlink', 'href');
        if (href) this.keepFile(href.replace(/^\.\//, ''));
      }
    }
  }

  keepFile(p) {
    if (!this.files[p] || this.kept.files[p]) return;
    const ext = p.split('.').pop().toLowerCase();
    this.kept.files[p] = { bytes: this.files[p], mime: p.endsWith('content.xml') || p.endsWith('styles.xml') ? 'text/xml' : MIME[ext] || '' };
  }

  // ---- Pages ----
  pageProps(name, root = 'drawing-page') {
    return this.styles.props(root, name, 'drawing-page-properties');
  }

  background(p) {
    const f = this.fill(p);
    return f === undefined ? null : f || null;
  }

  /** Transition of a page: its animation node (LibreOffice), else its style. */
  transition(p, page) {
    const filter = page?.getElementsByTagNameNS(NS.anim, 'transitionFilter')[0];
    const type = attr(filter, 'smil', 'type') || p['smil:type'];
    if (!type) return null;
    const subtype = attr(filter, 'smil', 'subtype') || p['smil:subtype'];
    const found = Object.entries(TRANSITION_SMIL).find(([, v]) => v.type === type && (!subtype || v.subtype === subtype)) || Object.entries(TRANSITION_SMIL).find(([, v]) => v.type === type);
    const name = found ? found[0] : /push/i.test(type) ? 'push' : /slide/i.test(type) ? 'cover' : /wipe/i.test(type) ? 'wipe' : 'fade';
    const sdur = attr(filter, 'smil', 'dur');
    const fromAnim = sdur && /^([\d.]+)s$/.exec(sdur);
    const dur = /PT([\d.]+)S/.exec(p['presentation:duration'] || '');
    const speed = { fast: 0.3, medium: 0.6, slow: 1.2 }[p['presentation:transition-speed']];
    return { type: name, duration: fromAnim ? Number(fromAnim[1]) : dur ? Number(dur[1]) : speed || 0.6 };
  }

  notes(page) {
    const notes = kid(page, 'presentation', 'notes');
    if (!notes) return '';
    const frames = kids(notes, 'draw', 'frame');
    const frame = frames.find((f) => attr(f, 'presentation', 'class') === 'notes') || frames.find((f) => kid(f, 'draw', 'text-box'));
    const box = frame && kid(frame, 'draw', 'text-box');
    if (!box) return '';
    const lines = [];
    const walk = (n) => {
      for (const c of kids(n, 'text')) {
        if (c.localName === 'p' || c.localName === 'h') lines.push(this.inline(c).map((x) => (x.type === 'hardBreak' ? '\n' : x.text)).join(''));
        else walk(c);
      }
    };
    walk(box);
    return lines.join('\n').trim();
  }
}

/** First chunk of the bytes looks like a zip whose mimetype is a presentation. */
export function isOdp(bytes) {
  try {
    const files = unzipSync(bytes, { filter: (f) => f.name === 'mimetype' });
    return /opendocument\.presentation/.test(strFromU8(files.mimetype || new Uint8Array()));
  } catch {
    return false;
  }
}

/**
 * @returns {{ deck, title }}
 */
export function readOdp(bytes) {
  const files = unzipSync(bytes);
  const r = new Reader(files);
  const content = r.xml('content.xml');
  const stylesDoc = r.xml('styles.xml');
  const meta = r.xml('meta.xml');
  if (!content) throw new Error('content.xml missing');
  const sRoot = stylesDoc?.documentElement;
  const cRoot = content.documentElement;
  r.styles.add(kid(sRoot, 'office', 'styles'));
  r.styles.add(kid(sRoot, 'office', 'automatic-styles'), { raw: true });
  r.styles.add(kid(cRoot, 'office', 'automatic-styles'), { raw: true });
  r.styles.defaultGraphic = kids(kid(sRoot, 'office', 'styles'), 'style', 'default-style').find((d) => attr(d, 'style', 'family') === 'graphic') || null;

  // EoGIS data (theme)
  let eogis = null;
  const ud = meta && [...meta.getElementsByTagNameNS(NS.meta, 'user-defined')].find((u) => attr(u, 'meta', 'name') === 'eogis-slides');
  if (ud) {
    try {
      eogis = JSON.parse(ud.textContent);
    } catch {
      eogis = null;
    }
  }
  const title = meta?.getElementsByTagNameNS(NS.dc, 'title')[0]?.textContent || '';

  // Size: the first master's page layout.
  const masterEls = kids(kid(sRoot, 'office', 'master-styles'), 'style', 'master-page');
  const layout = r.styles.get('page-layout', attr(masterEls[0], 'style', 'page-layout-name'));
  const lp = kid(layout, 'style', 'page-layout-properties');
  const pw = lenCm(attr(lp, 'fo', 'page-width')) || 33.867;
  const ph = lenCm(attr(lp, 'fo', 'page-height')) || 19.05;
  const size = eogis?.size && SIZES[eogis.size] ? eogis.size : pw / ph < 1.5 ? '4:3' : '16:9';
  const target = SIZES[size];
  r.k = Math.min(target.w / (pw * PX_PER_CM), target.h / (ph * PX_PER_CM));

  // Masters
  let numbers = false;
  const masters = masterEls.map((m) => {
    const name = attr(m, 'style', 'name');
    const bg = r.background(r.pageProps(attr(m, 'draw', 'style-name')));
    const objects = [];
    for (const el of kids(m).filter((e) => e.namespaceURI === NS.draw || e.namespaceURI === DR3D)) {
      const cls = attr(el, 'presentation', 'class');
      if (cls === 'page-number') {
        numbers = true;
        continue;
      }
      if (cls) continue; // master placeholders (title, outline, footer…): not drawn on slides
      const o = r.object(el);
      if (o) objects.push(o);
    }
    return { id: newId('m'), name, background: bg || { type: 'color', color: '#ffffff' }, objects };
  });
  if (!masters.length) masters.push({ id: newId('m'), name: 'Default', background: { type: 'color', color: '#ffffff' }, objects: [] });

  // Slides
  const pres = kid(kid(cRoot, 'office', 'body'), 'office', 'presentation');
  const slides = kids(pres, 'draw', 'page').map((page) => {
    const masterName = attr(page, 'draw', 'master-page-name');
    const master = masters.find((m) => m.name === masterName) || masters[0];
    const props = r.pageProps(attr(page, 'draw', 'style-name'));
    if (props['presentation:display-page-number'] === 'true') numbers = true;
    const objects = [];
    for (const el of kids(page).filter((e) => e.namespaceURI === NS.draw || e.namespaceURI === DR3D)) {
      const cls = attr(el, 'presentation', 'class');
      if (cls === 'page-number' || cls === 'footer' || cls === 'date-time' || cls === 'header') continue;
      const o = r.object(el);
      if (o) objects.push(o);
    }
    return { id: slideId(), master: master.id, background: r.background(props), objects, transition: r.transition(props, page), notes: r.notes(page) };
  });
  if (!eogis && masterEls.length && !numbers) numbers = slides.some((s, i) => i > 0 && r.pageProps(attr(kids(pres, 'draw', 'page')[i], 'draw', 'style-name'))['presentation:display-page-number'] === 'true');

  // Theme: EoGIS's, else guessed from the master and the most used fonts.
  let theme = eogis?.theme;
  if (!theme) {
    const bg = masters[0].background?.type === 'color' ? masters[0].background.color : '#ffffff';
    const dark = luminance(bg) < 0.4;
    theme = { name: dark ? 'dark' : 'light', colors: { bg, text: dark ? '#f2f2f2' : '#1f2328' } };
  }
  // Font and colour equal to the theme's: left to the theme (so a new theme restyles them).
  const fonts = { ...(THEMES[theme.name] || THEMES.light).fonts, ...theme.fonts };
  const colors = { ...(THEMES[theme.name] || THEMES.light).colors, ...theme.colors };
  const strip = (list) =>
    list.forEach((o) => {
      if (o.children) strip(o.children);
      if ((o.type !== 'text' && o.type !== 'shape') || !o.style) return;
      const font = o.role === 'title' ? fonts.heading : fonts.body;
      const color = o.role === 'subtitle' ? colors.muted : colors.text;
      if (o.style.font === font) delete o.style.font;
      if (o.type === 'text' && o.style.color === color) delete o.style.color;
    });
  masters.forEach((m) => strip(m.objects));
  slides.forEach((s) => strip(s.objects));
  const kept = Object.keys(r.kept.styles).length || Object.keys(r.kept.named).length || Object.keys(r.kept.files).length ? r.kept : null;
  return { deck: { size, theme, masters, slides: slides.length ? slides : [{ id: slideId(), master: masters[0].id, background: null, objects: [], transition: null, notes: '' }], numbers, kept }, title };
}

function luminance(hex) {
  const h = String(hex).replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
