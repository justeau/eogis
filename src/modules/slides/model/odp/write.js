/**
 * Presentation model → OpenDocument presentation (.odp), the native format of the module.
 *
 * Every object becomes a native drawing element (frames with text, images, tables and charts,
 * custom shapes, lines, groups), so LibreOffice and PowerPoint open the file as their own.
 * EoGIS-only data travels in standard places: the theme in a user-defined meta field, a map's
 * data in its frame description. Parts read from another program's file that EoGIS does not
 * edit (`kept` objects, with their styles and files) are written back as read.
 */
import { svgBytes } from '../../../doc/convert/raster';
import { zipSync, strToU8 } from 'fflate';
import { NS_DECL, ODP_MIME, esc, textXml } from '../../../../core/odf';
import { fontInfo } from '../../../doc/rich/fonts';
import { SERIES_COLORS } from '../../../sheet/model/chart';
import { SHAPES, SHAPE_BOX } from '../shapes';
import { masterOf, mixColor, sizeOf, themeOf } from '../deck';

export const PX_PER_CM = 96 / 2.54;
const r3 = (n) => Math.round(n * 1000) / 1000;
const cm = (px) => `${r3(px / PX_PER_CM)}cm`;
const pt = (n) => `${Math.round(n * 100) / 100}pt`;
const ALIGN = { left: 'start', center: 'center', right: 'end', justify: 'justify' };
const VALIGN = { top: 'top', middle: 'middle', bottom: 'bottom' };

export const ROLE_NAMES = { title: 'Title', subtitle: 'Subtitle', body: 'Text' };

/** Transition → SMIL attributes (as LibreOffice writes them). */
export const TRANSITION_SMIL = {
  fade: { type: 'fade', subtype: 'crossfade' },
  push: { type: 'pushWipe', subtype: 'fromRight' },
  wipe: { type: 'barWipe', subtype: 'leftToRight' },
  cover: { type: 'slideWipe', subtype: 'fromRight' },
};

class StyleSet {
  constructor(prefix) {
    this.prefix = prefix;
    this.map = new Map();
  }
  name(key, build) {
    if (!this.map.has(key)) this.map.set(key, { name: `${this.prefix}${this.map.size + 1}`, build });
    return this.map.get(key).name;
  }
  xml() {
    return [...this.map.values()].map((s) => s.build(s.name)).join('\n');
  }
}

/** Bytes and type of an image source (data URLs; other sources through `images`). */
function decodeDataUrl(src) {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(src || '');
  if (!m) return null;
  const mime = m[1];
  let bytes;
  if (m[2]) {
    const bin = atob(m[3]);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  } else bytes = strToU8(decodeURIComponent(m[3]));
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/webp': 'webp' }[mime] || 'bin';
  return { bytes, mime, ext };
}

function textProps(m, { asian = true } = {}) {
  const a = [];
  if (m.fontFamily) a.push(`style:font-name="${esc(m.fontFamily)}"${asian ? ` style:font-name-asian="${esc(m.fontFamily)}" style:font-name-complex="${esc(m.fontFamily)}"` : ''}`);
  if (m.fontSize) a.push(`fo:font-size="${pt(m.fontSize)}" style:font-size-asian="${pt(m.fontSize)}" style:font-size-complex="${pt(m.fontSize)}"`);
  if (m.color) a.push(`fo:color="${esc(m.color)}"`);
  if (m.bold != null) a.push(m.bold ? 'fo:font-weight="bold" style:font-weight-asian="bold" style:font-weight-complex="bold"' : 'fo:font-weight="normal" style:font-weight-asian="normal" style:font-weight-complex="normal"');
  if (m.italic != null) a.push(m.italic ? 'fo:font-style="italic" style:font-style-asian="italic" style:font-style-complex="italic"' : 'fo:font-style="normal" style:font-style-asian="normal" style:font-style-complex="normal"');
  if (m.underline) a.push('style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"');
  if (m.strike) a.push('style:text-line-through-style="solid" style:text-line-through-type="single"');
  if (m.superscript) a.push('style:text-position="super 58%"');
  else if (m.subscript) a.push('style:text-position="sub 58%"');
  if (m.highlight) a.push(`fo:background-color="${esc(m.highlight)}"`);
  return a.join(' ');
}

const marksOf = (node) => {
  const m = {};
  for (const mark of node.marks || []) {
    if (mark.type === 'textStyle') {
      if (mark.attrs?.fontFamily) m.fontFamily = mark.attrs.fontFamily;
      if (mark.attrs?.fontSize) m.fontSize = mark.attrs.fontSize;
      if (mark.attrs?.color) m.color = mark.attrs.color;
    } else if (mark.type === 'highlight') m.highlight = mark.attrs?.color || '#fff59d';
    else if (mark.type === 'link') m.link = mark.attrs?.href;
    else m[mark.type] = true;
  }
  return m;
};

const listStyleXml = (name, kind) =>
  `<text:list-style style:name="${name}">${Array.from({ length: 9 }, (_, i) => {
    const props = `<style:list-level-properties text:space-before="${r3(0.9 * i)}cm" text:min-label-width="0.9cm"/>`;
    if (kind === 'number') return `<text:list-level-style-number text:level="${i + 1}" style:num-suffix="." style:num-format="${['1', 'a', 'i'][i % 3]}">${props}<style:text-properties fo:font-family="inherit"/></text:list-level-style-number>`;
    return `<text:list-level-style-bullet text:level="${i + 1}" text:bullet-char="${['•', '–', '▪'][i % 3]}">${props}<style:text-properties fo:font-family="OpenSymbol" style:font-pitch="variable" fo:color="#000000" style:use-window-font-color="true" fo:font-size="100%"/></text:list-level-style-bullet>`;
  }).join('')}</text:list-style>`;

/** Styles and pictures of one XML part (content.xml or styles.xml). */
class Part {
  constructor(w, prefix) {
    this.w = w;
    this.graphic = new StyleSet(`${prefix}gr`);
    this.pres = new StyleSet(`${prefix}pr`);
    this.para = new StyleSet(`${prefix}P`);
    this.text = new StyleSet(`${prefix}T`);
    this.page = new StyleSet(`${prefix}dp`);
    this.cell = new StyleSet(`${prefix}ce`);
    this.col = new StyleSet(`${prefix}co`);
    this.row = new StyleSet(`${prefix}ro`);
    this.lists = { bullet: `${prefix}L1`, number: `${prefix}L2` };
  }

  automaticStyles() {
    return [
      this.page.xml(),
      this.graphic.xml(),
      this.pres.xml(),
      this.para.xml(),
      this.text.xml(),
      this.col.xml(),
      this.row.xml(),
      this.cell.xml(),
      listStyleXml(this.lists.bullet, 'bullet'),
      listStyleXml(this.lists.number, 'number'),
    ]
      .filter(Boolean)
      .join('\n');
  }

  // ---- Text ----
  /** Paragraph style: alignment, with the object's default character properties. */
  paraStyle(attrs, def = this.def) {
    const align = ALIGN[attrs?.textAlign] || def?.align || 'start';
    const text = def?.text || '';
    const key = `${align}|${text}`;
    return this.para.name(key, (n) => `<style:style style:name="${n}" style:family="paragraph"><style:paragraph-properties fo:text-align="${align}"/>${text ? `<style:text-properties ${text}/>` : ''}</style:style>`);
  }

  spanStyle(m) {
    const props = textProps(m);
    if (!props) return null;
    this.w.font(m.fontFamily);
    return this.text.name(props, (n) => `<style:style style:name="${n}" style:family="text"><style:text-properties ${props}/></style:style>`);
  }

  inline(nodes = []) {
    let out = '';
    let first = true;
    for (const n of nodes) {
      if (n.type === 'hardBreak') {
        out += '<text:line-break/>';
        continue;
      }
      if (n.type !== 'text') continue;
      const m = marksOf(n);
      let x = textXml(n.text, first);
      first = false;
      // Impress reads links as fields: the link goes inside the span, around plain text.
      if (m.link) x = `<text:a xlink:type="simple" xlink:href="${esc(m.link)}">${x}</text:a>`;
      const st = this.spanStyle(m);
      if (st) x = `<text:span text:style-name="${st}">${x}</text:span>`;
      out += x;
    }
    return out;
  }

  paragraphXml(node) {
    return `<text:p text:style-name="${this.paraStyle(node.attrs)}">${this.inline(node.content)}</text:p>`;
  }

  blocks(nodes = []) {
    return nodes
      .map((n) => {
        if (n.type === 'paragraph' || n.type === 'heading') return this.paragraphXml(n);
        if (n.type === 'bulletList' || n.type === 'orderedList') return this.list(n, true);
        return '';
      })
      .join('');
  }

  list(node, top) {
    const style = node.type === 'orderedList' ? this.lists.number : this.lists.bullet;
    const items = (node.content || [])
      .map((li) => `<text:list-item>${(li.content || []).map((c) => (c.type === 'bulletList' || c.type === 'orderedList' ? this.list(c, false) : this.paragraphXml(c))).join('')}</text:list-item>`)
      .join('');
    return `<text:list${top ? ` text:style-name="${style}"` : ''}>${items}</text:list>`;
  }

  textBody(doc, def = null) {
    this.def = def;
    const x = this.blocks(doc?.content);
    this.def = null;
    return x || `<text:p text:style-name="${this.paraStyle(null, def)}"/>`;
  }

  /** Default text of an object: character properties and alignment. */
  textDefaults(o) {
    const theme = this.w.theme;
    const st = o.style || {};
    const font = st.font || (o.role === 'title' ? theme.fonts.heading : theme.fonts.body);
    const color = st.color || (o.role === 'subtitle' ? theme.colors.muted : theme.colors.text);
    this.w.font(font);
    return { text: textProps({ fontFamily: font, fontSize: st.size || 18, color, bold: !!st.bold, italic: !!st.italic }), align: ALIGN[st.align] || 'start' };
  }

  // ---- Graphic styles ----
  fillAttrs(fill) {
    if (!fill) return 'draw:fill="none"';
    if (typeof fill === 'string') return `draw:fill="solid" draw:fill-color="${esc(fill)}"`;
    if (fill.type === 'color') return `draw:fill="solid" draw:fill-color="${esc(fill.color)}"`;
    if (fill.type === 'gradient') return `draw:fill="gradient" draw:fill-gradient-name="${this.w.gradient(fill)}" draw:gradient-step-count="0"`;
    if (fill.type === 'image') {
      const name = this.w.fillImage(fill.src);
      return name ? `draw:fill="bitmap" draw:fill-image-name="${name}" style:repeat="stretch"` : 'draw:fill="none"';
    }
    return 'draw:fill="none"';
  }

  strokeAttrs(stroke) {
    if (!stroke || !stroke.width) return 'draw:stroke="none"';
    const dash = stroke.dash && stroke.dash !== 'solid' ? this.w.dash(stroke.dash) : null;
    return `draw:stroke="${dash ? 'dash' : 'solid'}"${dash ? ` draw:stroke-dash="${dash}"` : ''} svg:stroke-color="${esc(stroke.color || '#000000')}" svg:stroke-width="${cm(stroke.width)}"`;
  }

  /** Graphic style of an object (its text defaults: textDefaults, as LibreOffice does). */
  objectStyle(o, family = 'graphic') {
    const st = o.style || {};
    const { text, align } = this.textDefaults(o);
    const graphic = [];
    if (o.type === 'line') {
      graphic.push(this.strokeAttrs(o.stroke));
      if (o.start === 'arrow') graphic.push(`draw:marker-start="${this.w.marker()}" draw:marker-start-width="${cm(Math.max(10, (o.stroke?.width || 2) * 4))}"`);
      if (o.end === 'arrow') graphic.push(`draw:marker-end="${this.w.marker()}" draw:marker-end-width="${cm(Math.max(10, (o.stroke?.width || 2) * 4))}"`);
    } else if (o.type === 'image' || o.type === 'map' || o.type === 'chart') {
      graphic.push('draw:fill="none"', this.strokeAttrs(o.stroke));
    } else {
      graphic.push(this.fillAttrs(o.fill), this.strokeAttrs(o.stroke));
      graphic.push(`draw:textarea-vertical-align="${VALIGN[st.valign] || 'top'}" draw:auto-grow-height="false" draw:auto-grow-width="false" fo:min-height="${cm(o.h)}"`);
      graphic.push('fo:padding-top="0.13cm" fo:padding-bottom="0.13cm" fo:padding-left="0.25cm" fo:padding-right="0.25cm" fo:wrap-option="wrap"');
      if (o.type === 'text') graphic.push('draw:textarea-horizontal-align="justify"');
    }
    const key = `${family}|${graphic.join(' ')}|${text}|${align}`;
    const set = family === 'presentation' ? this.pres : this.graphic;
    return set.name(key, (n) => `<style:style style:name="${n}" style:family="${family}"><style:graphic-properties ${graphic.join(' ')}/><style:paragraph-properties fo:text-align="${align}"/><style:text-properties ${text}/></style:style>`);
  }

  pageStyle(bg, { transition, numbers, master = false } = {}) {
    const a = [];
    if (bg) a.push(this.fillAttrs(bg), 'draw:background-size="full"');
    a.push('presentation:background-visible="true" presentation:background-objects-visible="true"');
    if (!master) a.push(`presentation:display-page-number="${numbers ? 'true' : 'false'}" presentation:display-footer="false" presentation:display-date-time="false"`);
    if (transition && TRANSITION_SMIL[transition.type]) {
      const s = TRANSITION_SMIL[transition.type];
      const d = transition.duration || 0.6;
      a.push(`presentation:transition-type="manual" smil:type="${s.type}" smil:subtype="${s.subtype}" presentation:transition-speed="${d < 0.5 ? 'fast' : d > 1 ? 'slow' : 'medium'}" presentation:duration="PT${d}S"`);
    }
    const props = a.join(' ');
    return this.page.name(props, (n) => `<style:style style:name="${n}" style:family="drawing-page"><style:drawing-page-properties ${props}/></style:style>`);
  }

  // ---- Objects ----
  geometry(o) {
    const pos = `svg:width="${cm(o.w)}" svg:height="${cm(o.h)}"`;
    if (!o.rot) return `${pos} svg:x="${cm(o.x)}" svg:y="${cm(o.y)}"`;
    // ODF rotates around the top-left corner, counter-clockwise: give the rotated corner.
    const t = (o.rot * Math.PI) / 180;
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    const x = cx + (-o.w / 2) * Math.cos(t) - (-o.h / 2) * Math.sin(t);
    const y = cy + (-o.w / 2) * Math.sin(t) + (-o.h / 2) * Math.cos(t);
    return `${pos} draw:transform="rotate(${r3(-t * 1000) / 1000}) translate(${cm(x)} ${cm(y)})"`;
  }

  /** Object name; a placeholder role without a name is written as its name (Title, Subtitle, Text). */
  names(o) {
    const name = o.name || ROLE_NAMES[o.role];
    return name ? ` draw:name="${esc(name)}"` : '';
  }

  object(o, z) {
    const zi = z != null ? ` draw:z-index="${z}"` : '';
    switch (o.type) {
      case 'text': {
        const def = this.textDefaults(o);
        return `<draw:frame draw:style-name="${this.objectStyle(o)}" draw:text-style-name="${this.paraStyle(null, def)}" draw:layer="layout"${this.names(o)}${zi} ${this.geometry(o)}><draw:text-box>${this.textBody(o.doc, def)}</draw:text-box></draw:frame>`;
      }
      case 'shape': {
        const shape = SHAPES[o.kind] || SHAPES.rect;
        const def = this.textDefaults(o);
        return `<draw:custom-shape draw:style-name="${this.objectStyle(o)}" draw:text-style-name="${this.paraStyle(null, def)}" draw:layer="layout"${this.names(o)}${zi} ${this.geometry(o)}>${this.textBody(o.doc, def)}<draw:enhanced-geometry svg:viewBox="0 0 ${SHAPE_BOX} ${SHAPE_BOX}" draw:type="${shape.odf}" draw:enhanced-path="${shape.path} N"/></draw:custom-shape>`;
      }
      case 'line':
        return `<draw:line draw:style-name="${this.objectStyle(o)}" draw:layer="layout"${this.names(o)}${zi} svg:x1="${cm(o.x1)}" svg:y1="${cm(o.y1)}" svg:x2="${cm(o.x2)}" svg:y2="${cm(o.y2)}"><text:p/></draw:line>`;
      case 'image':
      case 'map': {
        const pic = this.w.picture(o.src);
        if (!pic) return '';
        const desc = o.type === 'map' && o.data ? `<svg:desc>eogis:map:${esc(o.data)}</svg:desc>` : '';
        // SVG first (read back as is), then the PNG copy for applications without SVG.
        const svg = pic.mime !== 'image/svg+xml' && svgBytes(o.src) ? this.w.picture(`svg:${o.src}`, null, { bytes: svgBytes(o.src), mime: 'image/svg+xml', ext: 'svg' }) : null;
        const vector = svg ? `<draw:image xlink:href="${svg.path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="image/svg+xml"><text:p/></draw:image>` : '';
        return `<draw:frame draw:style-name="${this.objectStyle(o)}" draw:layer="layout"${this.names(o)}${zi} ${this.geometry(o)}>${vector}<draw:image xlink:href="${pic.path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${pic.mime}"><text:p/></draw:image>${o.alt ? `<svg:title>${esc(o.alt)}</svg:title>` : ''}${desc}</draw:frame>`;
      }
      case 'table':
        return this.table(o, zi);
      case 'chart':
        return this.chart(o, zi);
      case 'group':
        return `<draw:g${this.names(o)}${zi}>${o.children.map((c) => this.object(c)).join('')}</draw:g>`;
      case 'kept':
        return o.xml;
      default:
        return '';
    }
  }

  table(o, zi) {
    const theme = this.w.theme;
    const st = o.style || {};
    const font = st.font || theme.fonts.body;
    this.w.font(font);
    const rowH = o.h / Math.max(1, o.rows.length);
    const cols = o.cols.map((w) => `<table:table-column table:style-name="${this.col.name(r3(w), (n) => `<style:style style:name="${n}" style:family="table-column"><style:table-column-properties style:column-width="${cm(w)}"/></style:style>`)}"/>`).join('');
    const rowStyle = this.row.name(r3(rowH), (n) => `<style:style style:name="${n}" style:family="table-row"><style:table-row-properties style:row-height="${cm(rowH)}"/></style:style>`);
    const cellStyle = (head, odd, cell) => {
      const fill = cell.fill || (head ? o.accent : odd ? mixColor(o.accent, theme.colors.bg, 0.86) : null);
      const color = cell.color || (head ? '#ffffff' : theme.colors.text);
      const props = `${fill ? `draw:fill="solid" draw:fill-color="${esc(fill)}"` : 'draw:fill="none"'} draw:textarea-vertical-align="middle" fo:padding-top="0.1cm" fo:padding-bottom="0.1cm" fo:padding-left="0.2cm" fo:padding-right="0.2cm"`;
      const text = textProps({ fontFamily: font, fontSize: st.size || 16, color, bold: head || !!cell.bold });
      const key = `${props}|${text}|${cell.align || ''}`;
      return this.cell.name(key, (n) => `<style:style style:name="${n}" style:family="table-cell"><style:graphic-properties ${props}/><style:paragraph-properties fo:border="0.03cm solid ${esc(theme.colors.muted)}"${cell.align ? ` fo:text-align="${ALIGN[cell.align]}"` : ''}/><style:text-properties ${text}/></style:style>`);
    };
    const rows = o.rows
      .map((row, r) => {
        const head = o.header && r === 0;
        const odd = (r - (o.header ? 1 : 0)) % 2 === 1;
        return `<table:table-row table:style-name="${rowStyle}">${row
          .map((cell) => `<table:table-cell table:style-name="${cellStyle(head, odd, cell)}" office:value-type="string">${String(cell.text || '')
            .split('\n')
            .map((line) => `<text:p>${textXml(line, true)}</text:p>`)
            .join('')}</table:table-cell>`)
          .join('')}</table:table-row>`;
      })
      .join('');
    return `<draw:frame draw:style-name="${this.objectStyle({ ...o, type: 'chart' })}" draw:layer="layout"${this.names(o)}${zi} ${this.geometry(o)}><table:table${o.header ? ' table:use-first-row-styles="true"' : ''} table:use-banding-rows-styles="true">${cols}${rows}</table:table></draw:frame>`;
  }

  chart(o, zi) {
    const path = this.w.chartObject(o);
    const repl = this.w.images.get(`chart:${o.id}`);
    const pic = repl ? this.w.picture(`chart:${o.id}`, `ObjectReplacements/${path}`) : null;
    return `<draw:frame draw:style-name="${this.objectStyle(o)}" draw:layer="layout"${this.names(o)}${zi} ${this.geometry(o)}><draw:object xlink:href="./${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"><text:p/></draw:object>${pic ? `<draw:image xlink:href="./${pic.path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${pic.mime}"/>` : ''}${o.chart.title ? `<svg:title>${esc(o.chart.title)}</svg:title>` : ''}</draw:frame>`;
  }
}

const A1 = (c, r) => {
  let s = '';
  let n = c + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return `$${s}$${r + 1}`;
};

class Writer {
  constructor(deck, { images = new Map() } = {}) {
    this.deck = deck;
    this.theme = themeOf(deck);
    this.images = images;
    this.fonts = new Set();
    this.pictures = [];
    this.pictureBySrc = new Map();
    this.gradients = new Map();
    this.fillImages = new Map();
    this.dashes = new Map();
    this.hasMarker = false;
    this.objects = [];
    this.content = new Part(this, 'e');
    this.styles = new Part(this, 'es');
  }

  font(name) {
    if (name) this.fonts.add(name);
  }

  picture(src, path, given = null) {
    if (this.pictureBySrc.has(src)) return this.pictureBySrc.get(src);
    const pic = given || this.images.get(src) || decodeDataUrl(src);
    if (!pic) return null;
    const out = { path: path || `Pictures/${String(this.pictures.length + 1).padStart(4, '0')}.${pic.ext}`, mime: pic.mime, bytes: pic.bytes };
    this.pictures.push(out);
    this.pictureBySrc.set(src, out);
    return out;
  }

  gradient(g) {
    const key = `${g.from}|${g.to}|${g.angle ?? 180}`;
    if (!this.gradients.has(key)) {
      const name = `EoGIS_Gradient_${this.gradients.size + 1}`;
      // CSS angle (180 = top to bottom) → ODF (0 = top to bottom, counter-clockwise, tenths of a degree).
      const odf = (((180 - (g.angle ?? 180)) % 360) + 360) % 360;
      this.gradients.set(key, { name, xml: `<draw:gradient draw:name="${name}" draw:style="linear" draw:start-color="${esc(g.from)}" draw:end-color="${esc(g.to)}" draw:start-intensity="100%" draw:end-intensity="100%" draw:angle="${Math.round(odf)}deg" draw:border="0%"/>` });
    }
    return this.gradients.get(key).name;
  }

  fillImage(src) {
    if (this.fillImages.has(src)) return this.fillImages.get(src).name;
    const pic = this.picture(src);
    if (!pic) return null;
    const name = `EoGIS_Bitmap_${this.fillImages.size + 1}`;
    this.fillImages.set(src, { name, xml: `<draw:fill-image draw:name="${name}" xlink:href="${pic.path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>` });
    return name;
  }

  dash(kind) {
    const name = kind === 'dot' ? 'EoGIS_Dot' : 'EoGIS_Dash';
    if (!this.dashes.has(name)) {
      this.dashes.set(
        name,
        kind === 'dot'
          ? `<draw:stroke-dash draw:name="${name}" draw:style="round" draw:dots1="1" draw:dots1-length="100%" draw:distance="200%"/>`
          : `<draw:stroke-dash draw:name="${name}" draw:style="rect" draw:dots1="1" draw:dots1-length="400%" draw:distance="300%"/>`
      );
    }
    return name;
  }

  marker() {
    this.hasMarker = true;
    return 'Arrow';
  }

  /** Chart as an embedded chart document with its own data (local table). */
  chartObject(o) {
    const index = this.objects.length + 1;
    const path = `Object ${index}`;
    const { kind = 'bar', title, legend } = o.chart || {};
    const cls = { bar: 'chart:bar', barh: 'chart:bar', line: 'chart:line', area: 'chart:area', pie: 'chart:circle' }[kind] || 'chart:bar';
    const series = kind === 'pie' ? o.series.slice(0, 1) : o.series;
    const n = o.labels.length;
    const colors = SERIES_COLORS.light;
    const styles = series.map((_, i) => `<style:style style:name="S${i}" style:family="chart"><style:graphic-properties draw:fill-color="${colors[i % colors.length]}" svg:stroke-color="${colors[i % colors.length]}" svg:stroke-width="0.05cm"/></style:style>`);
    if (kind === 'pie') o.labels.forEach((_, k) => styles.push(`<style:style style:name="P${k}" style:family="chart"><style:graphic-properties draw:fill-color="${colors[k % colors.length]}"/></style:style>`));
    const seriesXml = series
      .map(
        (s, i) =>
          `<chart:series chart:style-name="S${i}" chart:values-cell-range-address="local-table.${A1(i + 1, 1)}:.${A1(i + 1, n)}" chart:label-cell-address="local-table.${A1(i + 1, 0)}" chart:class="${cls}">${kind === 'pie' ? o.labels.map((_, k) => `<chart:data-point chart:style-name="P${k}"/>`).join('') : ''}</chart:series>`
      )
      .join('');
    const head = `<table:table-header-rows><table:table-row><table:table-cell/>${series.map((s) => `<table:table-cell office:value-type="string"><text:p>${esc(s.name)}</text:p></table:table-cell>`).join('')}</table:table-row></table:table-header-rows>`;
    const body = o.labels
      .map((label, k) => `<table:table-row><table:table-cell office:value-type="string"><text:p>${esc(label)}</text:p></table:table-cell>${series.map((s) => (s.values[k] == null || s.values[k] === '' ? '<table:table-cell/>' : `<table:table-cell office:value-type="float" office:value="${Number(s.values[k])}"><text:p>${Number(s.values[k])}</text:p></table:table-cell>`)).join('')}</table:table-row>`)
      .join('');
    const local = `<table:table table:name="local-table"><table:table-header-columns><table:table-column/></table:table-header-columns><table:table-columns><table:table-column table:number-columns-repeated="${Math.max(1, series.length)}"/></table:table-columns>${head}<table:table-rows>${body}</table:table-rows></table:table>`;
    const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS_DECL} office:version="1.3">
<office:automatic-styles>
<style:style style:name="ch" style:family="chart"><style:graphic-properties draw:stroke="none" draw:fill="none"/></style:style>
<style:style style:name="pa" style:family="chart"><style:chart-properties${kind === 'barh' ? ' chart:vertical="true"' : ''}/></style:style>
<style:style style:name="ax" style:family="chart"><style:chart-properties chart:display-label="true"/><style:graphic-properties svg:stroke-color="#b3b3b3"/><style:text-properties fo:font-size="12pt" fo:color="${esc(this.theme.colors.muted)}"/></style:style>
<style:style style:name="wa" style:family="chart"><style:graphic-properties draw:fill="none" draw:stroke="none"/></style:style>
<style:style style:name="gr" style:family="chart"><style:graphic-properties svg:stroke-color="#e0e0e0"/></style:style>
<style:style style:name="ti" style:family="chart"><style:text-properties fo:font-size="18pt" fo:font-weight="bold" fo:color="${esc(this.theme.colors.text)}"/></style:style>
<style:style style:name="lg" style:family="chart"><style:text-properties fo:font-size="12pt" fo:color="${esc(this.theme.colors.text)}"/></style:style>
${styles.join('\n')}
</office:automatic-styles>
<office:body><office:chart>
<chart:chart svg:width="${cm(o.w)}" svg:height="${cm(o.h)}" chart:class="${cls}" chart:style-name="ch">
${title ? `<chart:title chart:style-name="ti"><text:p>${esc(title)}</text:p></chart:title>` : ''}
${legend === false ? '' : '<chart:legend chart:legend-position="bottom" style:legend-expansion="balanced" chart:style-name="lg"/>'}
<chart:plot-area chart:style-name="pa" table:cell-range-address="local-table.$A$1:.${A1(series.length, n)}" chart:data-source-has-labels="both">
<chart:axis chart:dimension="x" chart:name="primary-x" chart:style-name="ax"><chart:categories table:cell-range-address="local-table.$A$2:.${A1(0, n)}"/></chart:axis><chart:axis chart:dimension="y" chart:name="primary-y" chart:style-name="ax">${kind === 'pie' ? '' : '<chart:grid chart:class="major" chart:style-name="gr"/>'}</chart:axis>
${seriesXml}
<chart:wall chart:style-name="wa"/><chart:floor/>
</chart:plot-area>
${local}
</chart:chart></office:chart></office:body></office:document-content>`;
    const styles2 = `<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${NS_DECL} office:version="1.3"><office:styles/></office:document-styles>`;
    this.objects.push({ path, content, styles: styles2 });
    return path;
  }

  fontDecls() {
    return `<office:font-face-decls>${[...this.fonts]
      .map((f) => {
        const info = fontInfo(f);
        return `<style:font-face style:name="${esc(f)}" svg:font-family="${esc(/\s/.test(f) ? `'${f}'` : f)}"${info?.generic ? ` style:font-family-generic="${info.generic}"` : ''} style:font-pitch="${info?.fixed ? 'fixed' : 'variable'}"/>`;
      })
      .join('')}<style:font-face style:name="OpenSymbol" svg:font-family="OpenSymbol" style:font-pitch="variable"/></office:font-face-decls>`;
  }
}

/** Objects of a slide: z-order is the drawing order. */
const objectsXml = (part, objects) => objects.map((o, i) => part.object(o, i)).join('\n');

/**
 * @param deck    presentation model
 * @param images  Map src → { bytes, mime, ext } for sources that are not PNG/JPEG data URLs
 *                (see prepareDeckImages); `chart:<id>` keys give chart replacement images
 * @returns Uint8Array (the .odp file)
 */
export function writeOdp(deck, { images = new Map(), title = '', lang = 'en', template = false } = {}) {
  const w = new Writer(deck, { images });
  const { w: W, h: H } = sizeOf(deck);
  const theme = w.theme;
  w.font(theme.fonts.heading);
  w.font(theme.fonts.body);
  const c = w.content;
  const s = w.styles;

  // Slides
  const pages = deck.slides
    .map((slide, i) => {
      const master = masterOf(deck, slide);
      const mi = Math.max(0, deck.masters.indexOf(master));
      const dp = c.pageStyle(slide.background, { transition: slide.transition, numbers: deck.numbers });
      const notes = slide.notes?.trim()
        ? `<presentation:notes><draw:page-thumbnail draw:layer="layout" svg:width="14cm" svg:height="${r3((14 * H) / W)}cm" svg:x="3.5cm" svg:y="2cm" draw:page-number="${i + 1}" presentation:class="page"/><draw:frame draw:layer="layout" svg:width="17cm" svg:height="12cm" svg:x="2cm" svg:y="${r3(3 + (14 * H) / W)}cm" presentation:class="notes" presentation:placeholder="false"><draw:text-box>${slide.notes
            .trim()
            .split('\n')
            .map((l) => `<text:p>${textXml(l, true)}</text:p>`)
            .join('')}</draw:text-box></draw:frame></presentation:notes>`
        : '';
      // Transition also as an animation node, as LibreOffice writes it (it reads the duration there).
      const tr = slide.transition && TRANSITION_SMIL[slide.transition.type];
      const anim = tr ? `<anim:par presentation:node-type="timing-root"><anim:par smil:begin="page${i + 1}.begin"><anim:transitionFilter smil:dur="${slide.transition.duration || 0.6}s" smil:type="${tr.type}" smil:subtype="${tr.subtype}"/></anim:par></anim:par>` : '';
      return `<draw:page draw:name="page${i + 1}" draw:style-name="${dp}" draw:master-page-name="${esc(masterName(master, mi))}"${tr ? ` xml:id="page${i + 1}" draw:id="page${i + 1}"` : ''} presentation:presentation-page-layout-name="AL0T0">\n${objectsXml(c, slide.objects)}\n${anim}${notes}</draw:page>`;
    })
    .join('\n');

  // Masters (styles.xml)
  const masters = deck.masters
    .map((m, i) => {
      const dp = s.pageStyle(m.background || { type: 'color', color: theme.colors.bg }, { master: true });
      const number = deck.numbers
        ? (() => {
            const o = { type: 'text', w: 160, h: 40, style: { size: 14, color: theme.colors.muted, align: 'right', valign: 'bottom' } };
            const def = s.textDefaults(o);
            return `<draw:frame presentation:style-name="${s.objectStyle(o, 'presentation')}" draw:text-style-name="${s.paraStyle(null, def)}" draw:layer="backgroundobjects" svg:width="${cm(160)}" svg:height="${cm(40)}" svg:x="${cm(W - 200)}" svg:y="${cm(H - 60)}" presentation:class="page-number"><draw:text-box><text:p text:style-name="${s.paraStyle(null, def)}"><text:page-number>&lt;number&gt;</text:page-number></text:p></draw:text-box></draw:frame>`;
          })()
        : '';
      const objects = m.objects.map((o) => s.object(o).replace(/draw:layer="layout"/g, 'draw:layer="backgroundobjects"')).join('');
      return `<style:master-page style:name="${esc(masterName(m, i))}" style:page-layout-name="PM1" draw:style-name="${dp}">${objects}${number}<presentation:notes><draw:page-thumbnail presentation:class="page" svg:width="14cm" svg:height="${r3((14 * H) / W)}cm" svg:x="3.5cm" svg:y="2cm"/><draw:frame presentation:class="notes" svg:width="17cm" svg:height="12cm" svg:x="2cm" svg:y="${r3(3 + (14 * H) / W)}cm"><draw:text-box/></draw:frame></presentation:notes></style:master-page>`;
    })
    .join('\n');

  const kept = deck.kept || {};
  const keptStyles = Object.values(kept.styles || {}).join('\n');
  const named = [
    ...[...w.gradients.values()].map((g) => g.xml),
    ...[...w.fillImages.values()].map((g) => g.xml),
    ...w.dashes.values(),
    w.hasMarker ? '<draw:marker draw:name="Arrow" svg:viewBox="0 0 20 30" svg:d="M10 0l-10 30h20z"/>' : '',
    ...Object.values(kept.named || {}),
  ].join('\n');

  const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS_DECL} office:version="1.3">
${w.fontDecls()}
<office:automatic-styles>
${c.automaticStyles()}
${keptStyles}
</office:automatic-styles>
<office:body><office:presentation>
${pages}
<presentation:settings presentation:mouse-visible="true"/>
</office:presentation></office:body>
</office:document-content>`;

  const styles = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS_DECL} office:version="1.3">
${w.fontDecls()}
<office:styles>
${named}
<style:default-style style:family="graphic"><style:graphic-properties svg:stroke-color="#3465a4" draw:fill-color="#729fcf" fo:wrap-option="no-wrap"/><style:paragraph-properties style:text-autospace="ideograph-alpha" style:punctuation-wrap="simple" style:line-break="strict" style:writing-mode="lr-tb" style:font-independent-line-spacing="false"/><style:text-properties style:font-name="${esc(theme.fonts.body)}" fo:font-size="18pt" fo:language="${esc(lang)}" style:letter-kerning="true"/></style:default-style>
<style:style style:name="standard" style:family="graphic"><style:graphic-properties draw:stroke="solid" svg:stroke-width="0cm" svg:stroke-color="#3465a4" draw:fill="solid" draw:fill-color="#729fcf"/><style:text-properties style:font-name="${esc(theme.fonts.body)}" fo:font-size="18pt" fo:color="${esc(theme.colors.text)}"/></style:style>
</office:styles>
<office:automatic-styles>
${keptStyles}
<style:page-layout style:name="PM1"><style:page-layout-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:margin-left="0cm" fo:margin-right="0cm" fo:page-width="${cm(W)}" fo:page-height="${cm(H)}" style:print-orientation="landscape"/></style:page-layout>
${s.automaticStyles()}
</office:automatic-styles>
<office:master-styles>
${masters}
</office:master-styles>
</office:document-styles>`;

  const now = new Date().toISOString().slice(0, 19);
  const themeMeta = JSON.stringify({ theme: deck.theme, size: deck.size });
  const meta = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta ${NS_DECL} office:version="1.3"><office:meta><meta:generator>EoGIS</meta:generator>${title ? `<dc:title>${esc(title)}</dc:title>` : ''}<meta:creation-date>${now}</meta:creation-date><dc:date>${now}</dc:date><meta:user-defined meta:name="eogis-slides">${esc(themeMeta)}</meta:user-defined></office:meta></office:document-meta>`;

  const mime = template ? 'application/vnd.oasis.opendocument.presentation-template' : ODP_MIME;
  const keptFiles = Object.entries(kept.files || {});
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
<manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="${mime}"/>
<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
${w.pictures.map((p) => `<manifest:file-entry manifest:full-path="${esc(p.path)}" manifest:media-type="${p.mime}"/>`).join('\n')}
${w.objects.map((o) => `<manifest:file-entry manifest:full-path="${o.path}/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.chart"/><manifest:file-entry manifest:full-path="${o.path}/content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="${o.path}/styles.xml" manifest:media-type="text/xml"/>`).join('\n')}
${keptFiles.map(([p, f]) => `<manifest:file-entry manifest:full-path="${esc(p)}" manifest:media-type="${esc(f.mime || '')}"/>`).join('\n')}
</manifest:manifest>`;

  const files = {
    mimetype: [strToU8(mime), { level: 0 }],
    'content.xml': strToU8(content),
    'styles.xml': strToU8(styles),
    'meta.xml': strToU8(meta),
    'META-INF/manifest.xml': strToU8(manifest),
  };
  for (const p of w.pictures) files[p.path] = [p.bytes, { level: 0 }];
  for (const o of w.objects) {
    files[`${o.path}/content.xml`] = strToU8(o.content);
    files[`${o.path}/styles.xml`] = strToU8(o.styles);
  }
  for (const [p, f] of keptFiles) if (!files[p]) files[p] = [f.bytes, { level: 0 }];
  return zipSync(files, { level: 6 });
}

/** Master page name (unique, as written in the file). */
export const masterName = (m, i) => m.name && m.name !== 'Default' ? m.name : i ? `Default ${i + 1}` : 'Default';

/** Every image source of the deck (objects, masters, backgrounds). */
export function deckImageSources(deck) {
  const out = new Set();
  const bg = (b) => b?.type === 'image' && b.src && out.add(b.src);
  const walk = (list) =>
    list.forEach((o) => {
      if ((o.type === 'image' || o.type === 'map') && o.src) out.add(o.src);
      if (o.fill?.type === 'image') out.add(o.fill.src);
      if (o.children) walk(o.children);
    });
  deck.masters.forEach((m) => {
    bg(m.background);
    walk(m.objects);
  });
  deck.slides.forEach((s) => {
    bg(s.background);
    walk(s.objects);
  });
  return [...out];
}

