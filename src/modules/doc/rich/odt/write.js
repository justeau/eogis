/**
 * Rich text (TipTap JSON) → OpenDocument text (.odt), the native format of the Text module.
 *
 * Named styles follow LibreOffice's standard names (Heading 1…, Quotations, Table Contents…)
 * so the file behaves like a native one; direct formatting becomes automatic styles.
 * Parts of an opened file EoGIS does not edit (odfBlock / odfInline) are written back as read.
 */
import { zipSync, strToU8 } from 'fflate';
import { NS_DECL, ODT_MIME, esc, textXml } from '../../../../core/odf';
import { fontInfo } from '../fonts';
import { svgBytes } from '../../convert/raster';
import { PX_PER_CM, hasBand, pageDims, resolvePage, resolveStyles, round } from '../page';

// Header/footer band: height + gap to the body, taken from the margin.
export const BAND = { height: 0.6, gap: 0.3 };
const cm = (n) => `${round(n, 3)}cm`;
const pt = (n) => `${round(n, 2)}pt`;
const ALIGN = { left: 'start', center: 'center', right: 'end', justify: 'justify' };
const BORDER = '0.5pt solid #000000';

class StyleSet {
  constructor(prefix) {
    this.prefix = prefix;
    this.map = new Map();
  }
  name(key, build) {
    if (!this.map.has(key)) this.map.set(key, { name: `${this.prefix}${this.map.size + 1}`, xml: build });
    return this.map.get(key).name;
  }
  xml() {
    return [...this.map.values()].map((s) => s.xml(s.name)).join('\n');
  }
}

function textProps(m) {
  const a = [];
  if (m.fontFamily) a.push(`style:font-name="${esc(m.fontFamily)}"`);
  if (m.fontSize) a.push(`fo:font-size="${pt(m.fontSize)}" style:font-size-asian="${pt(m.fontSize)}" style:font-size-complex="${pt(m.fontSize)}"`);
  if (m.color) a.push(`fo:color="${esc(m.color)}"`);
  if (m.bold) a.push('fo:font-weight="bold" style:font-weight-asian="bold" style:font-weight-complex="bold"');
  if (m.italic) a.push('fo:font-style="italic" style:font-style-asian="italic" style:font-style-complex="italic"');
  if (m.underline) a.push('style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"');
  if (m.strike) a.push('style:text-line-through-style="solid" style:text-line-through-type="single"');
  if (m.superscript) a.push('style:text-position="super 58%"');
  else if (m.subscript) a.push('style:text-position="sub 58%"');
  if (m.highlight) a.push(`fo:background-color="${esc(m.highlight)}"`);
  return a.join(' ');
}

function paragraphProps(attrs, extra = {}) {
  attrs = attrs || {};
  const a = [];
  if (attrs.textAlign && ALIGN[attrs.textAlign]) a.push(`fo:text-align="${ALIGN[attrs.textAlign]}"`);
  if (attrs.lineHeight) a.push(`fo:line-height="${Math.round(attrs.lineHeight * 100)}%"`);
  if (attrs.indent != null) a.push(`fo:margin-left="${cm(attrs.indent)}"`);
  if (attrs.firstLine != null) a.push(`fo:text-indent="${cm(attrs.firstLine)}"`);
  if (attrs.spaceBefore != null) a.push(`fo:margin-top="${pt(attrs.spaceBefore)}"`);
  if (attrs.spaceAfter != null) a.push(`fo:margin-bottom="${pt(attrs.spaceAfter)}"`);
  if (extra.breakBefore) a.push('fo:break-before="page"');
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

const listStyle = (name, kind) =>
  `<text:list-style style:name="${name}">${Array.from({ length: 10 }, (_, i) => {
    const props = `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="${cm(0.635 * (i + 1))}" fo:text-indent="-0.635cm" fo:margin-left="${cm(0.635 * (i + 1))}"/></style:list-level-properties>`;
    if (kind === 'number') return `<text:list-level-style-number text:level="${i + 1}" text:style-name="Numbering_20_Symbols" style:num-suffix="." style:num-format="${['1', 'a', 'i'][i % 3]}">${props}</text:list-level-style-number>`;
    const char = kind === 'task' ? '☐' : kind === 'done' ? '☒' : ['•', '◦', '▪'][i % 3];
    return `<text:list-level-style-bullet text:level="${i + 1}" text:style-name="Bullet_20_Symbols" text:bullet-char="${char}">${props}</text:list-level-style-bullet>`;
  }).join('')}</text:list-style>`;

class Writer {
  constructor(doc, { images, tocTitle }) {
    this.images = images;
    this.tocTitle = tocTitle;
    this.page = resolvePage(doc.attrs?.page);
    this.styles = resolveStyles(doc.attrs?.styles);
    const { width } = pageDims(this.page);
    this.bodyWidth = width - this.page.margins.left - this.page.margins.right;
    this.fonts = new Set([this.styles.normal.font, ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((k) => this.styles[k].font)].filter(Boolean));
    this.pStyles = new StyleSet('P');
    this.tStyles = new StyleSet('T');
    this.tableStyles = new StyleSet('Tbl');
    this.cellStyles = new StyleSet('Cell');
    this.colStyles = new StyleSet('Col');
    this.sectStyles = new StyleSet('Sect');
    this.frStyles = new StyleSet('fr');
    this.pictures = [];
    this.pictureBySrc = new Map();
    this.counters = { table: 0, section: 0, frame: 0, list: 0 };
    this.pendingBreak = false;
  }

  takeBreak() {
    const b = this.pendingBreak;
    this.pendingBreak = false;
    return b;
  }

  paragraphStyle(parent, attrs, extra = {}) {
    const props = paragraphProps(attrs, extra);
    if (!props) return parent;
    return this.pStyles.name(`${parent}|${props}`, (name) => `<style:style style:name="${name}" style:family="paragraph" style:parent-style-name="${parent}"><style:paragraph-properties ${props}/></style:style>`);
  }

  span(m) {
    if (m.fontFamily) this.fonts.add(m.fontFamily);
    const props = textProps(m);
    if (!props) return null;
    return this.tStyles.name(props, (name) => `<style:style style:name="${name}" style:family="text"><style:text-properties ${props}/></style:style>`);
  }

  inline(nodes = []) {
    let first = true;
    return nodes
      .map((n) => {
        const atStart = first;
        first = false;
        if (n.type === 'hardBreak') return '<text:line-break/>';
        if (n.type === 'odfInline') return n.attrs?.xml || '';
        if (n.type !== 'text') return '';
        const m = marksOf(n);
        let x = textXml(n.text, atStart);
        if (m.code) x = `<text:span text:style-name="Source_20_Text">${x}</text:span>`;
        const style = this.span(m);
        if (style) x = `<text:span text:style-name="${style}">${x}</text:span>`;
        if (m.link) x = `<text:a xlink:type="simple" xlink:href="${esc(m.link)}" text:style-name="Internet_20_link" text:visited-style-name="Visited_20_Internet_20_Link">${x}</text:a>`;
        return x;
      })
      .join('');
  }

  para(parent, node, ctx = {}) {
    const style = this.paragraphStyle(parent, node.attrs, { breakBefore: this.takeBreak() });
    return `<text:p text:style-name="${style}">${this.inline(node.content)}</text:p>`;
  }

  frame(src, { alt, width, height, align, name, desc }) {
    const img = this.images.get(src);
    if (!img) return alt ? `<text:p text:style-name="Caption">[${textXml(alt)}]</text:p>` : '';
    let path = this.pictureBySrc.get(src);
    if (!path) {
      path = `Pictures/image${this.pictures.length + 1}.${img.ext}`;
      this.pictures.push({ path, bytes: img.bytes, mime: img.mime });
      this.pictureBySrc.set(src, path);
    }
    // SVG first (read back as is), then the PNG copy for applications without SVG.
    let vector = '';
    const svg = svgBytes(src);
    if (svg) {
      const key = `svg:${src}`;
      let svgPath = this.pictureBySrc.get(key);
      if (!svgPath) {
        svgPath = `Pictures/image${this.pictures.length + 1}.svg`;
        this.pictures.push({ path: svgPath, bytes: svg, mime: 'image/svg+xml' });
        this.pictureBySrc.set(key, svgPath);
      }
      vector = `<draw:image xlink:href="${svgPath}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="image/svg+xml"/>`;
    }
    let wCm = width ? width / PX_PER_CM : img.width / PX_PER_CM;
    let hCm = width && height ? height / PX_PER_CM : (wCm * img.height) / img.width;
    const s = Math.min(1, this.bodyWidth / wCm, 24 / hCm);
    wCm *= s;
    hCm *= s;
    this.counters.frame += 1;
    const fr = this.frStyles.name('as-char', (n) => `<style:style style:name="${n}" style:family="graphic" style:parent-style-name="Graphics"><style:graphic-properties style:vertical-pos="top" style:vertical-rel="baseline" fo:border="none" fo:padding="0cm"/></style:style>`);
    const pStyle = this.paragraphStyle('Standard', { textAlign: align && align !== 'left' ? align : null }, { breakBefore: this.takeBreak() });
    return `<text:p text:style-name="${pStyle}"><draw:frame draw:style-name="${fr}" draw:name="${esc(name || `Image${this.counters.frame}`)}" text:anchor-type="as-char" svg:width="${cm(wCm)}" svg:height="${cm(hCm)}" draw:z-index="0">${vector}<draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${img.mime}"/>${alt ? `<svg:title>${esc(alt)}</svg:title>` : ''}${desc ? `<svg:desc>${esc(desc)}</svg:desc>` : ''}</draw:frame></text:p>`;
  }

  block(n, ctx = {}) {
    switch (n.type) {
      case 'paragraph':
        return this.para(ctx.parent || 'Standard', n, ctx);
      case 'heading': {
        const level = Math.min(6, n.attrs?.level || 1);
        if (ctx.parent) return this.para(ctx.parent, n, ctx); // headings in quotes/cells keep their text
        const style = this.paragraphStyle(`Heading_20_${level}`, n.attrs, { breakBefore: this.takeBreak() });
        return `<text:h text:style-name="${style}" text:outline-level="${level}">${this.inline(n.content)}</text:h>`;
      }
      case 'blockquote':
        return (n.content || []).map((c) => this.block(c, { ...ctx, parent: 'Quotations' })).join('');
      case 'codeBlock':
        return (n.content || [])
          .map((t) => t.text)
          .join('')
          .split('\n')
          .map((line) => `<text:p text:style-name="${this.paragraphStyle('Preformatted_20_Text', null, { breakBefore: this.takeBreak() })}">${textXml(line, true)}</text:p>`)
          .join('');
      case 'horizontalRule':
        return `<text:p text:style-name="${this.paragraphStyle('Horizontal_20_Line', null, { breakBefore: this.takeBreak() })}"/>`;
      case 'pageBreak':
        this.pendingBreak = true;
        return '';
      case 'image':
        return this.frame(n.attrs?.src, n.attrs || {});
      case 'eogisMap':
        return this.frame(n.attrs?.src, { alt: n.attrs?.alt, name: 'eogis-map', desc: n.attrs?.data || '' });
      case 'bulletList':
      case 'orderedList':
      case 'taskList':
        return this.list(n, ctx);
      case 'table':
        return this.table(n);
      case 'columns':
        return this.columns(n);
      case 'tableOfContents':
        return this.toc(n);
      case 'odfBlock':
        return n.attrs?.xml || '';
      default:
        return (n.content || []).map((c) => this.block(c, ctx)).join('');
    }
  }

  list(n, ctx, nested = false) {
    const kind = n.type === 'orderedList' ? 'LNum' : n.type === 'taskList' ? 'LTask' : 'LBul';
    const start = n.type === 'orderedList' && (n.attrs?.start ?? 1) !== 1 ? n.attrs.start : null;
    this.counters.list += 1;
    const items = (n.content || [])
      .map((item, i) => {
        const inner = (item.content || [])
          .map((c) => (['bulletList', 'orderedList', 'taskList'].includes(c.type) ? this.list(c, ctx, true) : this.block(c, { ...ctx, parent: ctx.parent || 'List_20_Paragraph' })))
          .join('');
        const override = n.type === 'taskList' && item.attrs?.checked ? ' text:style-override="LDone"' : '';
        return `<text:list-item${start && i === 0 ? ` text:start-value="${start}"` : ''}${override}>${inner || '<text:p text:style-name="List_20_Paragraph"/>'}</text:list-item>`;
      })
      .join('');
    return `<text:list${nested ? '' : ` xml:id="list${this.counters.list}"`} text:style-name="${kind}">${items}</text:list>`;
  }

  table(n) {
    const rows = n.content || [];
    this.counters.table += 1;
    const name = `Table${this.counters.table}`;
    // Grid: which cell starts where, which positions are covered by a span.
    const grid = [];
    let width = 0;
    rows.forEach((r, ri) => {
      grid[ri] = grid[ri] || [];
      let c = 0;
      for (const cell of r.content || []) {
        while (grid[ri][c]) c += 1;
        const cs = cell.attrs?.colspan || 1;
        const rs = cell.attrs?.rowspan || 1;
        for (let y = 0; y < rs; y += 1)
          for (let x = 0; x < cs; x += 1) {
            grid[ri + y] = grid[ri + y] || [];
            grid[ri + y][c + x] = y === 0 && x === 0 ? { cell } : { covered: true };
          }
        c += cs;
        width = Math.max(width, c);
      }
    });
    width = Math.max(width, 1);
    // Column widths from the first cells that carry them (px), else equal.
    const px = Array(width).fill(null);
    rows.forEach((r, ri) => {
      let c = 0;
      (grid[ri] || []).forEach((g, ci) => {
        if (g?.cell?.attrs?.colwidth) g.cell.attrs.colwidth.forEach((w, k) => (px[ci + k] = px[ci + k] ?? w));
      });
      c += 1;
    });
    const known = px.filter(Boolean);
    let widths;
    if (known.length === width) {
      widths = px.map((w) => w / PX_PER_CM);
      const total = widths.reduce((a, b) => a + b, 0);
      if (total > this.bodyWidth) widths = widths.map((w) => (w * this.bodyWidth) / total);
    } else {
      const fixed = known.reduce((a, b) => a + b / PX_PER_CM, 0);
      const free = Math.max(1, (this.bodyWidth - fixed) / (width - known.length));
      widths = px.map((w) => (w ? w / PX_PER_CM : free));
    }
    const total = widths.reduce((a, b) => a + b, 0);
    const brk = this.takeBreak();
    const tStyle = this.tableStyles.name(`${round(total, 3)}|${brk}`, (s) => `<style:style style:name="${s}" style:family="table"><style:table-properties style:width="${cm(total)}" table:align="left" fo:margin-top="0.1cm" fo:margin-bottom="0.3cm"${brk ? ' fo:break-before="page"' : ''}/></style:style>`);
    const cols = widths
      .map((w) => `<table:table-column table:style-name="${this.colStyles.name(round(w, 3), (s) => `<style:style style:name="${s}" style:family="table-column"><style:table-column-properties style:column-width="${cm(w)}"/></style:style>`)}"/>`)
      .join('');
    const borders = n.attrs?.borders || 'all';
    const cellStyle = (cell, ri, ci) => {
      const cs = cell.attrs?.colspan || 1;
      const rs = cell.attrs?.rowspan || 1;
      const side = { top: false, bottom: false, left: false, right: false };
      if (borders === 'all') Object.keys(side).forEach((k) => (side[k] = true));
      else if (borders === 'horizontal') side.top = side.bottom = true;
      else if (borders === 'outer') {
        side.top = ri === 0;
        side.bottom = ri + rs >= rows.length;
        side.left = ci === 0;
        side.right = ci + cs >= width;
      }
      const parts = ['fo:padding="0.1cm"'];
      if (Object.values(side).every(Boolean)) parts.push(`fo:border="${BORDER}"`);
      else Object.entries(side).forEach(([k, on]) => parts.push(`fo:border-${k}="${on ? BORDER : 'none'}"`));
      if (cell.attrs?.background) parts.push(`fo:background-color="${esc(cell.attrs.background)}"`);
      if (cell.attrs?.valign) parts.push(`style:vertical-align="${cell.attrs.valign === 'middle' ? 'middle' : cell.attrs.valign}"`);
      const props = parts.join(' ');
      return this.cellStyles.name(props, (s) => `<style:style style:name="${s}" style:family="table-cell"><style:table-cell-properties ${props}/></style:style>`);
    };
    const rowXml = (ri) =>
      `<table:table-row>${Array.from({ length: width }, (_, ci) => {
        const g = grid[ri]?.[ci];
        if (!g) return `<table:table-cell table:style-name="${cellStyle({ attrs: {} }, ri, ci)}" office:value-type="string"><text:p text:style-name="Table_20_Contents"/></table:table-cell>`;
        if (g.covered) return '<table:covered-table-cell/>';
        const { cell } = g;
        const head = cell.type === 'tableHeader';
        const pStyle = head ? 'Table_20_Heading' : 'Table_20_Contents';
        const inner = (cell.content || []).map((b) => this.block(b, { parent: pStyle })).join('') || `<text:p text:style-name="${pStyle}"/>`;
        const cs = cell.attrs?.colspan > 1 ? ` table:number-columns-spanned="${cell.attrs.colspan}"` : '';
        const rs = cell.attrs?.rowspan > 1 ? ` table:number-rows-spanned="${cell.attrs.rowspan}"` : '';
        return `<table:table-cell table:style-name="${cellStyle(cell, ri, ci)}"${cs}${rs} office:value-type="string">${inner}</table:table-cell>`;
      }).join('')}</table:table-row>`;
    let headerRows = 0;
    while (headerRows < rows.length && (rows[headerRows].content || []).every((c) => c.type === 'tableHeader')) headerRows += 1;
    if (headerRows === rows.length) headerRows = 0;
    const body = rows.map((_, ri) => rowXml(ri));
    const head = headerRows ? `<table:table-header-rows>${body.slice(0, headerRows).join('')}</table:table-header-rows>` : '';
    return `<table:table table:name="${name}" table:style-name="${tStyle}">${cols}${head}${body.slice(headerRows).join('')}</table:table>`;
  }

  columns(n) {
    this.counters.section += 1;
    const count = n.attrs?.count || 2;
    const gap = n.attrs?.gap ?? 1.25;
    const style = this.sectStyles.name(`${count}|${gap}`, (s) => `<style:style style:name="${s}" style:family="section"><style:section-properties text:dont-balance-text-columns="false"><style:columns fo:column-count="${count}" fo:column-gap="${cm(gap)}"/></style:section-properties></style:style>`);
    const inner = (n.content || []).map((c) => this.block(c)).join('') || '<text:p text:style-name="Standard"/>';
    return `<text:section text:style-name="${style}" text:name="Section${this.counters.section}">${inner}</text:section>`;
  }

  toc(n) {
    this.counters.section += 1;
    const depth = n.attrs?.depth || 3;
    const entries = [];
    (this.headings || []).forEach((h) => h.level <= depth && entries.push(h));
    const name = `Table of Contents${this.counters.section}`;
    const templates = Array.from(
      { length: 10 },
      (_, i) =>
        `<text:table-of-content-entry-template text:outline-level="${i + 1}" text:style-name="Contents_20_${i + 1}"><text:index-entry-link-start text:style-name="Index_20_Link"/><text:index-entry-chapter/><text:index-entry-text/><text:index-entry-tab-stop style:type="right" style:leader-char="."/><text:index-entry-page-number/><text:index-entry-link-end/></text:table-of-content-entry-template>`
    ).join('');
    const brk = this.takeBreak();
    const title = esc(this.tocTitle);
    return `<text:table-of-content text:style-name="Sect0" text:protected="true" text:name="${name}"><text:table-of-content-source text:outline-level="${depth}"><text:index-title-template text:style-name="Contents_20_Heading">${title}</text:index-title-template>${templates}</text:table-of-content-source><text:index-body><text:index-title text:style-name="Sect0" text:name="${name}_Head"><text:p text:style-name="${this.paragraphStyle('Contents_20_Heading', null, { breakBefore: brk })}">${title}</text:p></text:index-title>${entries
      .map((e) => `<text:p text:style-name="Contents_20_${e.level}">${textXml(e.text)}</text:p>`)
      .join('')}</text:index-body></text:table-of-content>`;
  }

  fontDecls() {
    return [...this.fonts]
      .map((f) => {
        const info = fontInfo(f);
        return `<style:font-face style:name="${esc(f)}" svg:font-family="'${esc(f).replace(/'/g, '')}'"${info?.generic ? ` style:font-family-generic="${info.generic}"` : ''}${info?.fixed ? ' style:font-pitch="fixed"' : ' style:font-pitch="variable"'}/>`;
      })
      .join('\n');
  }

  automaticStyles() {
    return [
      this.pStyles.xml(),
      this.tStyles.xml(),
      this.tableStyles.xml(),
      this.colStyles.xml(),
      this.cellStyles.xml(),
      this.sectStyles.xml(),
      this.frStyles.xml(),
      '<style:style style:name="Sect0" style:family="section"><style:section-properties style:editable="false"><style:columns fo:column-count="1" fo:column-gap="0cm"/></style:section-properties></style:style>',
      listStyle('LBul', 'bullet'),
      listStyle('LNum', 'number'),
      listStyle('LTask', 'task'),
      listStyle('LDone', 'done'),
    ].join('\n');
  }

  stylesXml(lang) {
    const s = this.styles;
    const { width, height } = pageDims(this.page);
    const m = this.page.margins;
    const header = hasBand(this.page.header);
    const footer = hasBand(this.page.footer);
    const band = BAND.height + BAND.gap;
    const top = header ? Math.max(0.2, m.top - band) : m.top;
    const bottom = footer ? Math.max(0.2, m.bottom - band) : m.bottom;
    const [language, country] = lang === 'fr' ? ['fr', 'FR'] : ['en', 'US'];
    const heading = (k, i) => {
      const h = s[k];
      return `<style:style style:name="Heading_20_${i}" style:display-name="Heading ${i}" style:family="paragraph" style:parent-style-name="Heading" style:next-style-name="Standard" style:default-outline-level="${i}" style:class="text"><style:paragraph-properties fo:margin-top="${pt(h.spaceBefore)}" fo:margin-bottom="${pt(h.spaceAfter)}" fo:keep-with-next="always"/><style:text-properties ${textProps({ fontFamily: h.font, fontSize: h.size, color: h.color, bold: h.bold, italic: h.italic })}${h.bold ? '' : ' fo:font-weight="normal"'}${h.italic ? '' : ' fo:font-style="normal"'}/></style:style>`;
    };
    const tabs = `<style:tab-stops><style:tab-stop style:position="${cm((width - m.left - m.right) / 2)}" style:type="center"/><style:tab-stop style:position="${cm(width - m.left - m.right)}" style:type="right"/></style:tab-stops>`;
    const bandXml = (b, tag) => {
      if (!hasBand(b)) return '';
      const fields = (t) =>
        textXml(t || '')
          .replace(/\{page\}/g, '<text:page-number text:select-page="current">1</text:page-number>')
          .replace(/\{pages\}/g, '<text:page-count>1</text:page-count>')
          .replace(/\{title\}/g, '<text:title/>')
          .replace(/\{date\}/g, '<text:date/>');
      return `<style:${tag}><text:p text:style-name="${tag === 'header' ? 'Header' : 'Footer'}">${fields(b.left)}<text:tab/>${fields(b.center)}<text:tab/>${fields(b.right)}</text:p></style:${tag}>`;
    };
    const tocLevels = Array.from(
      { length: 10 },
      (_, i) =>
        `<style:style style:name="Contents_20_${i + 1}" style:display-name="Contents ${i + 1}" style:family="paragraph" style:parent-style-name="Index" style:class="index"><style:paragraph-properties fo:margin-left="${cm(0.5 * i)}" fo:margin-top="0cm" fo:margin-bottom="${i === 0 ? '0.1cm' : '0.05cm'}"><style:tab-stops><style:tab-stop style:position="${cm(width - m.left - m.right - 0.5 * i)}" style:type="right" style:leader-style="dotted" style:leader-text="."/></style:tab-stops></style:paragraph-properties>${i === 0 ? '<style:text-properties fo:font-weight="bold"/>' : ''}</style:style>`
    ).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS_DECL} office:version="1.3">
<office:font-face-decls>
${this.fontDecls()}
</office:font-face-decls>
<office:styles>
<style:default-style style:family="paragraph"><style:paragraph-properties fo:margin-top="${pt(s.normal.spaceBefore)}" fo:margin-bottom="${pt(s.normal.spaceAfter)}" fo:line-height="${Math.round(s.normal.lineHeight * 100)}%" style:tab-stop-distance="1.25cm" style:writing-mode="page"/><style:text-properties style:font-name="${esc(s.normal.font)}" fo:font-size="${pt(s.normal.size)}" style:font-size-asian="${pt(s.normal.size)}" style:font-size-complex="${pt(s.normal.size)}" fo:color="${esc(s.normal.color)}" fo:language="${language}" fo:country="${country}" fo:hyphenate="false"/></style:default-style>
<style:default-style style:family="table"><style:table-properties table:border-model="collapsing"/></style:default-style>
<style:default-style style:family="graphic"><style:graphic-properties style:wrap="none" style:flow-with-text="false"/></style:default-style>
<style:style style:name="Standard" style:family="paragraph" style:class="text"/>
<style:style style:name="Text_20_body" style:display-name="Text body" style:family="paragraph" style:parent-style-name="Standard" style:class="text"/>
<style:style style:name="List_20_Paragraph" style:display-name="List Paragraph" style:family="paragraph" style:parent-style-name="Standard" style:class="list"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.07cm"/></style:style>
<style:style style:name="Heading" style:family="paragraph" style:parent-style-name="Standard" style:next-style-name="Standard" style:class="text"><style:paragraph-properties fo:keep-with-next="always"/></style:style>
${['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((k, i) => heading(k, i + 1)).join('\n')}
<style:style style:name="Quotations" style:family="paragraph" style:parent-style-name="Standard" style:class="html"><style:paragraph-properties fo:margin-left="0.6cm" fo:margin-right="0.6cm" fo:padding-left="0.25cm" fo:border-left="0.06cm solid #b0b7c3" fo:border-right="none" fo:border-top="none" fo:border-bottom="none"/><style:text-properties fo:color="#4a5260" fo:font-style="italic"/></style:style>
<style:style style:name="Preformatted_20_Text" style:display-name="Preformatted Text" style:family="paragraph" style:parent-style-name="Standard" style:class="html"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:line-height="100%" fo:background-color="#f2f4f7"/><style:text-properties style:font-name="Courier New" fo:font-size="10pt"/></style:style>
<style:style style:name="Table_20_Contents" style:display-name="Table Contents" style:family="paragraph" style:parent-style-name="Standard" style:class="extra"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm"/></style:style>
<style:style style:name="Table_20_Heading" style:display-name="Table Heading" style:family="paragraph" style:parent-style-name="Table_20_Contents" style:class="extra"><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="Caption" style:family="paragraph" style:parent-style-name="Standard" style:class="extra"><style:text-properties fo:font-size="9pt" fo:font-style="italic"/></style:style>
<style:style style:name="Horizontal_20_Line" style:display-name="Horizontal Line" style:family="paragraph" style:parent-style-name="Standard" style:class="html"><style:paragraph-properties fo:padding="0cm" fo:border-left="none" fo:border-right="none" fo:border-top="none" fo:border-bottom="0.03cm solid #b0b7c3" fo:margin-bottom="0.3cm"/><style:text-properties fo:font-size="6pt"/></style:style>
<style:style style:name="Header_20_and_20_Footer" style:display-name="Header and Footer" style:family="paragraph" style:parent-style-name="Standard" style:class="extra"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:line-height="100%">${tabs}</style:paragraph-properties><style:text-properties fo:font-size="9pt" fo:color="#595959"/></style:style>
<style:style style:name="Header" style:family="paragraph" style:parent-style-name="Header_20_and_20_Footer" style:class="extra"/>
<style:style style:name="Footer" style:family="paragraph" style:parent-style-name="Header_20_and_20_Footer" style:class="extra"/>
<style:style style:name="Index" style:family="paragraph" style:parent-style-name="Standard" style:class="index"/>
<style:style style:name="Contents_20_Heading" style:display-name="Contents Heading" style:family="paragraph" style:parent-style-name="Heading" style:class="index"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.3cm"/><style:text-properties fo:font-size="${pt(s.h1.size * 0.8)}" fo:font-weight="bold" fo:color="${esc(s.h1.color)}"/></style:style>
${tocLevels}
<style:style style:name="Graphics" style:family="graphic"><style:graphic-properties text:anchor-type="as-char" svg:y="0cm" style:vertical-pos="top" style:vertical-rel="baseline"/></style:style>
<style:style style:name="Internet_20_link" style:display-name="Internet link" style:family="text"><style:text-properties fo:color="#1d64c8" style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"/></style:style>
<style:style style:name="Visited_20_Internet_20_Link" style:display-name="Visited Internet Link" style:family="text"><style:text-properties fo:color="#7a3db8" style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"/></style:style>
<style:style style:name="Index_20_Link" style:display-name="Index Link" style:family="text"/>
<style:style style:name="Source_20_Text" style:display-name="Source Text" style:family="text"><style:text-properties style:font-name="Courier New" fo:background-color="#f2f4f7"/></style:style>
<style:style style:name="Bullet_20_Symbols" style:display-name="Bullet Symbols" style:family="text"/>
<style:style style:name="Numbering_20_Symbols" style:display-name="Numbering Symbols" style:family="text"/>
<text:outline-style style:name="Outline">${Array.from({ length: 10 }, (_, i) => `<text:outline-level-style text:level="${i + 1}" style:num-format=""><style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab"/></style:list-level-properties></text:outline-level-style>`).join('')}</text:outline-style>
</office:styles>
<office:automatic-styles>
<style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="${cm(width)}" fo:page-height="${cm(height)}" style:print-orientation="${width > height ? 'landscape' : 'portrait'}" fo:margin-top="${cm(top)}" fo:margin-bottom="${cm(bottom)}" fo:margin-left="${cm(m.left)}" fo:margin-right="${cm(m.right)}" style:writing-mode="lr-tb"/><style:header-style>${header ? `<style:header-footer-properties fo:min-height="${cm(BAND.height)}" fo:margin-bottom="${cm(BAND.gap)}" style:dynamic-spacing="false"/>` : ''}</style:header-style><style:footer-style>${footer ? `<style:header-footer-properties fo:min-height="${cm(BAND.height)}" fo:margin-top="${cm(BAND.gap)}" style:dynamic-spacing="false"/>` : ''}</style:footer-style></style:page-layout>
</office:automatic-styles>
<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm1">${bandXml(this.page.header, 'header')}${bandXml(this.page.footer, 'footer')}</style:master-page></office:master-styles>
</office:document-styles>`;
  }
}

/** Headings in document order (for the table of contents written in the file). */
function collectHeadings(node, out = []) {
  if (node.type === 'heading') out.push({ level: node.attrs?.level || 1, text: (node.content || []).map((t) => t.text || '').join('').trim() });
  else node.content?.forEach((c) => collectHeadings(c, out));
  return out.filter((h) => h.text);
}

/** Image sources of a document (images and map blocks). */
export function imageSources(node, out = new Set()) {
  if ((node.type === 'image' || node.type === 'eogisMap') && node.attrs?.src) out.add(node.attrs.src);
  node.content?.forEach((c) => imageSources(c, out));
  return out;
}

/**
 * @param json      TipTap document
 * @param images    Map src → { bytes, mime, ext, width, height } (see prepareImages)
 * @returns Uint8Array (the .odt file)
 */
export function writeOdt(json, { images = new Map(), title = '', lang = 'en', tocTitle = 'Contents' } = {}) {
  const w = new Writer(json, { images, tocTitle });
  w.headings = collectHeadings(json);
  const body = (json.content || []).map((n) => w.block(n)).join('\n');
  const tail = w.pendingBreak ? `<text:p text:style-name="${w.paragraphStyle('Standard', null, { breakBefore: true })}"/>` : '';
  const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS_DECL} office:version="1.3">
<office:font-face-decls/>
<office:automatic-styles>
${w.automaticStyles()}
</office:automatic-styles>
<office:body><office:text>
<text:sequence-decls><text:sequence-decl text:display-outline-level="0" text:name="Illustration"/><text:sequence-decl text:display-outline-level="0" text:name="Table"/><text:sequence-decl text:display-outline-level="0" text:name="Text"/><text:sequence-decl text:display-outline-level="0" text:name="Drawing"/><text:sequence-decl text:display-outline-level="0" text:name="Figure"/></text:sequence-decls>
${body || '<text:p text:style-name="Standard"/>'}${tail}
</office:text></office:body>
</office:document-content>`;
  const styles = w.stylesXml(lang);
  const now = new Date().toISOString().slice(0, 19);
  const meta = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta ${NS_DECL} office:version="1.3"><office:meta><meta:generator>EoGIS</meta:generator>${title ? `<dc:title>${esc(title)}</dc:title>` : ''}<meta:creation-date>${now}</meta:creation-date><dc:date>${now}</dc:date></office:meta></office:document-meta>`;
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
<manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="${ODT_MIME}"/>
<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
${w.pictures.map((p) => `<manifest:file-entry manifest:full-path="${p.path}" manifest:media-type="${p.mime}"/>`).join('\n')}
</manifest:manifest>`;
  const files = {
    mimetype: [strToU8(ODT_MIME), { level: 0 }],
    'content.xml': strToU8(content),
    'styles.xml': strToU8(styles),
    'meta.xml': strToU8(meta),
    'META-INF/manifest.xml': strToU8(manifest),
  };
  for (const p of w.pictures) files[p.path] = [p.bytes, { level: 0 }];
  return zipSync(files, { level: 6 });
}
