/**
 * Text module → OpenDocument text (.odt), written by hand: a zip (fflate) of XML files.
 * Styles use LibreOffice's standard names (Heading 1…, Quotations, Preformatted Text…),
 * so the document behaves like a native one (outline, navigator, table of contents).
 */
import { zipSync, strToU8 } from 'fflate';
import { fit, rasterizeAll } from './raster';

const MAX_WIDTH_CM = 16;
const PX_PER_CM = 96 / 2.54;

const NS = [
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"',
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"',
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"',
  'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"',
  'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"',
  'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"',
  'xmlns:xlink="http://www.w3.org/1999/xlink"',
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
  'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"',
  'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"',
  'xmlns:loext="urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0"',
].join(' ');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Text with ODF whitespace: runs of spaces → <text:s/>, tabs → <text:tab/>. */
function textXml(s) {
  return esc(s)
    .replace(/\t/g, '<text:tab/>')
    .replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`)
    .replace(/^ /, '<text:s/>');
}

const HEADING_SIZES = ['20pt', '16pt', '14pt', '13pt', '12pt', '11pt'];

const stylesXml = () => `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS} office:version="1.3">
<office:font-face-decls>
<style:font-face style:name="Liberation Sans" svg:font-family="'Liberation Sans'" style:font-family-generic="swiss"/>
<style:font-face style:name="Liberation Mono" svg:font-family="'Liberation Mono'" style:font-family-generic="modern" style:font-pitch="fixed"/>
</office:font-face-decls>
<office:styles>
<style:default-style style:family="paragraph"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.212cm" fo:line-height="115%"/><style:text-properties style:font-name="Liberation Sans" fo:font-size="11pt"/></style:default-style>
<style:style style:name="Standard" style:family="paragraph" style:class="text"/>
<style:style style:name="Text_20_body" style:display-name="Text body" style:family="paragraph" style:parent-style-name="Standard" style:class="text"/>
<style:style style:name="Heading" style:family="paragraph" style:parent-style-name="Standard" style:next-style-name="Text_20_body" style:class="text"><style:paragraph-properties fo:margin-top="0.423cm" fo:margin-bottom="0.212cm" fo:keep-with-next="always"/><style:text-properties fo:font-weight="bold"/></style:style>
${HEADING_SIZES.map((size, i) => `<style:style style:name="Heading_20_${i + 1}" style:display-name="Heading ${i + 1}" style:family="paragraph" style:parent-style-name="Heading" style:next-style-name="Text_20_body" style:default-outline-level="${i + 1}" style:class="text"><style:text-properties fo:font-size="${size}" fo:font-weight="bold"/></style:style>`).join('\n')}
<style:style style:name="Quotations" style:family="paragraph" style:parent-style-name="Standard" style:class="html"><style:paragraph-properties fo:margin-left="0.6cm" fo:padding-left="0.25cm" fo:border-left="0.06cm solid #b0b7c3"/><style:text-properties fo:color="#4a5260"/></style:style>
<style:style style:name="Preformatted_20_Text" style:display-name="Preformatted Text" style:family="paragraph" style:parent-style-name="Standard" style:class="html"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:background-color="#f2f4f7"/><style:text-properties style:font-name="Liberation Mono" fo:font-size="10pt"/></style:style>
<style:style style:name="Table_20_Contents" style:display-name="Table Contents" style:family="paragraph" style:parent-style-name="Standard" style:class="extra"/>
<style:style style:name="Table_20_Heading" style:display-name="Table Heading" style:family="paragraph" style:parent-style-name="Table_20_Contents" style:class="extra"><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="Caption" style:family="paragraph" style:parent-style-name="Standard" style:class="extra"><style:text-properties fo:font-size="10pt" fo:font-style="italic"/></style:style>
<style:style style:name="Horizontal_20_Line" style:display-name="Horizontal Line" style:family="paragraph" style:parent-style-name="Standard" style:class="html"><style:paragraph-properties fo:padding="0cm" fo:border-bottom="0.03cm solid #b0b7c3" fo:margin-bottom="0.3cm"/></style:style>
<style:style style:name="Internet_20_link" style:display-name="Internet link" style:family="text"><style:text-properties fo:color="#1d64c8" style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"/></style:style>
<style:style style:name="Source_20_Text" style:display-name="Source Text" style:family="text"><style:text-properties style:font-name="Liberation Mono" fo:background-color="#f2f4f7"/></style:style>
</office:styles>
<office:automatic-styles><style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="2cm" fo:margin-bottom="2cm" fo:margin-left="2.5cm" fo:margin-right="2.5cm"/></style:page-layout></office:automatic-styles>
<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm1"/></office:master-styles>
</office:document-styles>`;

const listStyle = (name, ordered) => `<text:list-style style:name="${name}">${Array.from({ length: 10 }, (_, i) => {
  const props = `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="${(0.635 * (i + 1)).toFixed(3)}cm" fo:text-indent="-0.635cm" fo:margin-left="${(0.635 * (i + 1)).toFixed(3)}cm"/></style:list-level-properties>`;
  return ordered
    ? `<text:list-level-style-number text:level="${i + 1}" style:num-suffix="." style:num-format="${['1', 'a', 'i'][i % 3]}">${props}</text:list-level-style-number>`
    : `<text:list-level-style-bullet text:level="${i + 1}" text:bullet-char="${['•', '◦', '▪'][i % 3]}">${props}</text:list-level-style-bullet>`;
}).join('')}</text:list-style>`;

class Writer {
  constructor(images) {
    this.images = images;
    this.pictures = []; // { path, bytes, mime }
    this.pictureBySrc = new Map();
    this.spanStyles = new Map(); // "b,i,s" → name
    this.listId = 0;
  }

  span(marks) {
    const key = ['bold', 'italic', 'strike'].filter((m) => marks[m]).join(',');
    if (!key) return null;
    if (!this.spanStyles.has(key)) this.spanStyles.set(key, `T${this.spanStyles.size + 1}`);
    return this.spanStyles.get(key);
  }

  inline(nodes = []) {
    return nodes
      .map((n) => {
        if (n.type === 'hardBreak') return '<text:line-break/>';
        if (n.type !== 'text') return '';
        const marks = Object.fromEntries((n.marks || []).map((m) => [m.type, m.attrs || true]));
        let x = textXml(n.text);
        if (marks.code) x = `<text:span text:style-name="Source_20_Text">${x}</text:span>`;
        const style = this.span(marks);
        if (style) x = `<text:span text:style-name="${style}">${x}</text:span>`;
        if (marks.link?.href) x = `<text:a xlink:type="simple" xlink:href="${esc(marks.link.href)}" text:style-name="Internet_20_link">${x}</text:a>`;
        return x;
      })
      .join('');
  }

  picture(src, alt) {
    const img = this.images.get(src);
    if (!img) return alt ? `<text:p text:style-name="Caption">[${textXml(alt)}]</text:p>` : '';
    let path = this.pictureBySrc.get(src);
    if (!path) {
      path = `Pictures/image${this.pictures.length + 1}.${img.type === 'png' ? 'png' : 'jpg'}`;
      this.pictures.push({ path, bytes: img.bytes, mime: img.mime });
      this.pictureBySrc.set(src, path);
    }
    const { width, height } = fit(img.width, img.height, MAX_WIDTH_CM * PX_PER_CM, 22 * PX_PER_CM);
    const n = this.pictures.indexOf(this.pictures.find((p) => p.path === path)) + 1;
    return `<text:p text:style-name="Standard"><draw:frame draw:style-name="fr1" draw:name="Image${n}" text:anchor-type="as-char" svg:width="${(width / PX_PER_CM).toFixed(3)}cm" svg:height="${(height / PX_PER_CM).toFixed(3)}cm" draw:z-index="0"><draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${img.mime}"/>${alt ? `<svg:title>${esc(alt)}</svg:title>` : ''}</draw:frame></text:p>`;
  }

  block(n, ctx = {}) {
    const p = (style, inner) => `<text:p text:style-name="${ctx.quote ? 'Quotations' : style}">${inner}</text:p>`;
    switch (n.type) {
      case 'paragraph':
        return p(ctx.cell || 'Text_20_body', this.inline(n.content));
      case 'heading': {
        const level = n.attrs?.level || 1;
        return `<text:h text:style-name="Heading_20_${level}" text:outline-level="${level}">${this.inline(n.content)}</text:h>`;
      }
      case 'blockquote':
        return (n.content || []).map((c) => this.block(c, { ...ctx, quote: true })).join('');
      case 'codeBlock':
        return (n.content || [])
          .map((t) => t.text)
          .join('')
          .split('\n')
          .map((line) => `<text:p text:style-name="Preformatted_20_Text">${textXml(line)}</text:p>`)
          .join('');
      case 'horizontalRule':
        return '<text:p text:style-name="Horizontal_20_Line"/>';
      case 'image':
        return this.picture(n.attrs?.src, n.attrs?.alt);
      case 'eogisMap':
        return this.picture(n.attrs?.src, n.attrs?.alt) + (n.attrs?.alt ? `<text:p text:style-name="Caption">${textXml(n.attrs.alt)}</text:p>` : '');
      case 'taskList':
        // Checkboxes: indented paragraphs (a bullet before ☐ would be one marker too many).
        return (n.content || [])
          .map((item) =>
            (item.content || [])
              .map((c, k) => (c.type === 'paragraph' ? `<text:p text:style-name="Task">${k === 0 ? (item.attrs?.checked ? '☒ ' : '☐ ') : ''}${this.inline(c.content)}</text:p>` : this.block(c, ctx)))
              .join('')
          )
          .join('');
      case 'bulletList':
      case 'orderedList': {
        const style = n.type === 'orderedList' ? 'LNum' : 'LBul';
        const start = n.type === 'orderedList' && (n.attrs?.start ?? 1) !== 1 ? n.attrs.start : null;
        const id = `list${(this.listId += 1)}`;
        const items = (n.content || [])
          .map((item, i) => {
            const task = '';
            const inner = (item.content || [])
              .map((c, k) => (c.type === 'paragraph' ? `<text:p text:style-name="Standard">${k === 0 ? esc(task) : ''}${this.inline(c.content)}</text:p>` : this.block(c, ctx)))
              .join('');
            return `<text:list-item${start && i === 0 ? ` text:start-value="${start}"` : ''}>${inner || '<text:p/>'}</text:list-item>`;
          })
          .join('');
        return `<text:list xml:id="${id}" text:style-name="${style}">${items}</text:list>`;
      }
      case 'table':
        return this.table(n);
      default:
        return (n.content || []).map((c) => this.block(c, ctx)).join('');
    }
  }

  table(n) {
    const rows = n.content || [];
    const width = Math.max(1, ...rows.map((r) => (r.content || []).length));
    this.tables = (this.tables || 0) + 1;
    const name = `Table${this.tables}`;
    const row = (r) =>
      `<table:table-row>${Array.from({ length: width }, (_, c) => {
        const cell = r.content?.[c];
        const style = cell?.type === 'tableHeader' ? 'Table_20_Heading' : 'Table_20_Contents';
        const inner = (cell?.content || []).map((b) => this.block(b, { cell: style })).join('') || `<text:p text:style-name="${style}"/>`;
        return `<table:table-cell table:style-name="${name}.A1" office:value-type="string">${inner}</table:table-cell>`;
      }).join('')}</table:table-row>`;
    const header = rows[0]?.content?.[0]?.type === 'tableHeader';
    return `<table:table table:name="${name}" table:style-name="${name}"><table:table-column table:number-columns-repeated="${width}"/>${
      header ? `<table:table-header-rows>${row(rows[0])}</table:table-header-rows>${rows.slice(1).map(row).join('')}` : rows.map(row).join('')
    }</table:table>`;
  }

  automaticStyles() {
    const spans = [...this.spanStyles].map(([key, name]) => {
      const k = key.split(',');
      return `<style:style style:name="${name}" style:family="text"><style:text-properties${k.includes('bold') ? ' fo:font-weight="bold"' : ''}${k.includes('italic') ? ' fo:font-style="italic"' : ''}${k.includes('strike') ? ' style:text-line-through-style="solid" style:text-line-through-type="single"' : ''}/></style:style>`;
    });
    const tables = Array.from({ length: this.tables || 0 }, (_, i) => {
      const name = `Table${i + 1}`;
      return `<style:style style:name="${name}" style:family="table"><style:table-properties style:width="16cm" table:align="margins" fo:margin-top="0.2cm" fo:margin-bottom="0.3cm"/></style:style><style:style style:name="${name}.A1" style:family="table-cell"><style:table-cell-properties fo:padding="0.1cm" fo:border="0.03cm solid #b0b7c3"/></style:style>`;
    });
    return [
      ...spans,
      ...tables,
      '<style:style style:name="Task" style:family="paragraph" style:parent-style-name="Text_20_body"><style:paragraph-properties fo:margin-left="0.635cm" fo:margin-bottom="0.1cm"/></style:style>',
      '<style:style style:name="fr1" style:family="graphic"><style:graphic-properties style:vertical-pos="top" style:vertical-rel="baseline"/></style:style>',
      listStyle('LBul', false),
      listStyle('LNum', true),
    ].join('\n');
  }
}

/** @returns Promise<Blob> */
export async function toOdt(json, { title = '' } = {}) {
  const images = await rasterizeAll(json);
  const w = new Writer(images);
  const body = (json.content || []).map((n) => w.block(n)).join('\n') || '<text:p/>';
  const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS} office:version="1.3">
<office:automatic-styles>
${w.automaticStyles()}
</office:automatic-styles>
<office:body><office:text>
${body}
</office:text></office:body>
</office:document-content>`;
  const meta = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta ${NS} office:version="1.3"><office:meta><meta:generator>EoGIS</meta:generator>${title ? `<dc:title>${esc(title)}</dc:title>` : ''}<meta:creation-date>${new Date().toISOString().slice(0, 19)}</meta:creation-date></office:meta></office:document-meta>`;
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
<manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.text"/>
<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
${w.pictures.map((p) => `<manifest:file-entry manifest:full-path="${p.path}" manifest:media-type="${p.mime}"/>`).join('\n')}
</manifest:manifest>`;
  const files = {
    mimetype: [strToU8('application/vnd.oasis.opendocument.text'), { level: 0 }],
    'content.xml': strToU8(content),
    'styles.xml': strToU8(stylesXml()),
    'meta.xml': strToU8(meta),
    'META-INF/manifest.xml': strToU8(manifest),
  };
  for (const p of w.pictures) files[p.path] = [p.bytes, { level: 0 }];
  return new Blob([zipSync(files)], { type: 'application/vnd.oasis.opendocument.text' });
}
