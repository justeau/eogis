/**
 * Text module → Word (.docx), with the `docx` library (loaded on demand).
 * Input: the editor's JSON. Page setup, document styles, character and paragraph formatting,
 * tables (spans, widths, colours, borders), columns, page breaks and the table of contents
 * all have a Word equivalent. Parts kept from an OpenDocument file (drawings…) are left out.
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  SectionType,
  ShadingType,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { rasterizeAll } from './raster';
import { PX_PER_CM, hasBand, pageDims, resolvePage, resolveStyles } from '../rich/page';

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
const MONO = 'Courier New';
const LINK_COLOR = '1D64C8';
const TWIP_PER_CM = 567;
const twip = (cm) => Math.round(cm * TWIP_PER_CM);
const hex = (c) => (c ? String(c).replace('#', '').toUpperCase() : undefined);
const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED };
const VALIGN = { middle: VerticalAlign.CENTER, bottom: VerticalAlign.BOTTOM, top: VerticalAlign.TOP };
const LINE = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

const listLevels = (kind, start = 1) =>
  Array.from({ length: 9 }, (_, level) => ({
    level,
    format: kind === 'bullet' ? LevelFormat.BULLET : [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][level % 3],
    text: kind === 'bullet' ? ['•', '◦', '▪'][level % 3] : `%${level + 1}.`,
    start: level === 0 ? start : 1,
    alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: twip(0.635 * (level + 1)), hanging: twip(0.635) } } },
  }));

/** Paragraph attributes (EoGIS) → docx paragraph options. */
function paragraphOptions(a = {}) {
  const o = {};
  if (a.textAlign && ALIGN[a.textAlign]) o.alignment = ALIGN[a.textAlign];
  const spacing = {};
  if (a.spaceBefore != null) spacing.before = Math.round(a.spaceBefore * 20);
  if (a.spaceAfter != null) spacing.after = Math.round(a.spaceAfter * 20);
  if (a.lineHeight) Object.assign(spacing, { line: Math.round(a.lineHeight * 240), lineRule: LineRuleType.AUTO });
  if (Object.keys(spacing).length) o.spacing = spacing;
  if (a.indent != null || a.firstLine != null) {
    o.indent = {};
    if (a.indent != null) o.indent.left = twip(a.indent);
    if (a.firstLine != null) {
      if (a.firstLine >= 0) o.indent.firstLine = twip(a.firstLine);
      else o.indent.hanging = twip(-a.firstLine);
    }
  }
  return o;
}

class Writer {
  constructor(images, bodyWidthCm) {
    this.images = images;
    this.bodyWidth = bodyWidthCm;
    this.listInstance = 0;
    this.lists = new Map([['bullets', listLevels('bullet')]]);
    this.breakBefore = false;
  }

  takeBreak() {
    const b = this.breakBefore;
    this.breakBefore = false;
    return b ? { pageBreakBefore: true } : {};
  }

  runs(nodes = [], base = {}) {
    const out = [];
    for (const n of nodes) {
      if (n.type === 'hardBreak') {
        out.push(new TextRun({ break: 1 }));
        continue;
      }
      if (n.type === 'odfInline') {
        if (n.attrs?.text) out.push(new TextRun({ text: n.attrs.text, superScript: true }));
        continue;
      }
      if (n.type !== 'text') continue;
      const m = {};
      for (const mark of n.marks || []) m[mark.type] = mark.attrs || true;
      const ts = m.textStyle || {};
      const opts = {
        text: n.text,
        bold: base.bold || !!m.bold || undefined,
        italics: base.italics || !!m.italic || undefined,
        underline: m.underline ? {} : undefined,
        strike: !!m.strike || undefined,
        superScript: !!m.superscript || undefined,
        subScript: !!m.subscript || undefined,
        color: hex(ts.color) || undefined,
        size: ts.fontSize ? Math.round(ts.fontSize * 2) : undefined,
        font: ts.fontFamily || base.font || undefined,
        ...(m.highlight ? { shading: { type: ShadingType.CLEAR, fill: hex(m.highlight.color || '#fff59d'), color: 'auto' } } : {}),
        ...(m.code ? { font: MONO, shading: { type: ShadingType.CLEAR, fill: 'F2F4F7', color: 'auto' } } : {}),
      };
      if (m.link?.href) out.push(new ExternalHyperlink({ link: m.link.href, children: [new TextRun({ ...opts, color: opts.color || LINK_COLOR, underline: {} })] }));
      else out.push(new TextRun(opts));
    }
    return out;
  }

  image(attrs) {
    const img = this.images.get(attrs?.src);
    if (!img) return attrs?.alt ? [new Paragraph({ children: [new TextRun({ text: `[${attrs.alt}]`, italics: true })] })] : [];
    let w = attrs.width || img.width;
    let h = attrs.width && attrs.height ? attrs.height : (w * img.height) / img.width;
    const max = this.bodyWidth * PX_PER_CM;
    if (w > max) [w, h] = [max, (h * max) / w];
    const alt = attrs.alt;
    return [
      new Paragraph({
        ...this.takeBreak(),
        alignment: ALIGN[attrs.align] || AlignmentType.LEFT,
        children: [new ImageRun({ type: img.type, data: img.bytes, transformation: { width: Math.round(w), height: Math.round(h) }, altText: alt ? { name: alt, description: alt, title: alt } : undefined })],
      }),
    ];
  }

  /** Block → array of Paragraph | Table | { columns } markers. */
  block(n, ctx = {}) {
    const para = (children, extra = {}) => new Paragraph({ children, ...(ctx.quote ? { style: 'Quote' } : {}), ...extra });
    switch (n.type) {
      case 'paragraph':
        return [para(this.runs(n.content, ctx.runBase), { ...paragraphOptions(n.attrs), ...(ctx.listPara || {}), ...this.takeBreak() })];
      case 'heading':
        return [para(this.runs(n.content), { heading: HEADINGS[(n.attrs?.level || 1) - 1], ...paragraphOptions(n.attrs), ...this.takeBreak() })];
      case 'blockquote':
        return (n.content || []).flatMap((c) => this.block(c, { ...ctx, quote: true }));
      case 'codeBlock': {
        const lines = (n.content || []).map((t) => t.text).join('').split('\n');
        return lines.map((line, i) => para([new TextRun({ text: line || ' ' })], { style: 'Code', ...(i === 0 ? this.takeBreak() : {}) }));
      }
      case 'horizontalRule':
        return [para([], { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'B0B7C3', space: 1 } }, ...this.takeBreak() })];
      case 'pageBreak':
        this.breakBefore = true;
        return [];
      case 'image':
        return this.image(n.attrs);
      case 'eogisMap':
        return [...this.image({ src: n.attrs?.src, alt: n.attrs?.alt }), ...(n.attrs?.alt ? [para([new TextRun({ text: n.attrs.alt, italics: true, size: 18 })])] : [])];
      case 'bulletList':
      case 'orderedList':
      case 'taskList': {
        const ordered = n.type === 'orderedList';
        const start = ordered ? n.attrs?.start ?? 1 : 1;
        const ref = ordered ? `num-${start}` : 'bullets';
        if (ordered && !this.lists.has(ref)) this.lists.set(ref, listLevels('number', start));
        const level = ctx.list ? ctx.list.level + 1 : 0;
        const instance = ctx.list && ctx.list.ref === ref ? ctx.list.instance : (this.listInstance += 1);
        return (n.content || []).flatMap((item) => this.listItem(item, { ...ctx, list: { ref, level, instance, task: n.type === 'taskList' } }));
      }
      case 'table':
        return [this.table(n)];
      case 'columns':
        return [{ columns: n.attrs?.count || 2, gap: n.attrs?.gap ?? 1.25, children: (n.content || []).flatMap((c) => this.block(c)) }];
      case 'tableOfContents':
        return [new TableOfContents(this.tocTitle, { hyperlink: true, headingStyleRange: `1-${n.attrs?.depth || 3}` })];
      case 'odfBlock':
        return [];
      default:
        return n.content ? n.content.flatMap((c) => this.block(c, ctx)) : [];
    }
  }

  listItem(item, ctx) {
    const { ref, level, instance, task } = ctx.list;
    const out = [];
    let first = true;
    for (const child of item.content || []) {
      if (child.type === 'paragraph' && first) {
        const prefix = task ? [new TextRun({ text: item.attrs?.checked ? '☒ ' : '☐ ' })] : [];
        out.push(
          new Paragraph({
            ...paragraphOptions(child.attrs),
            ...this.takeBreak(),
            children: [...prefix, ...this.runs(child.content)],
            spacing: { after: 40 },
            ...(task ? { indent: { left: twip(0.635 * (level + 1)) } } : { numbering: { reference: ref, level, instance } }),
          })
        );
        first = false;
      } else if (child.type === 'paragraph') {
        out.push(new Paragraph({ children: this.runs(child.content), indent: { left: twip(0.635 * (level + 1)) }, spacing: { after: 40 } }));
      } else out.push(...this.block(child, ctx));
    }
    return out;
  }

  table(n) {
    const rows = n.content || [];
    const borders = n.attrs?.borders || 'all';
    // Column count and widths from the first row (spans included).
    const first = rows[0]?.content || [];
    const widthsPx = first.flatMap((c) => c.attrs?.colwidth || Array(c.attrs?.colspan || 1).fill(null));
    const count = Math.max(1, widthsPx.length);
    const known = widthsPx.filter(Boolean).reduce((a, b) => a + b / PX_PER_CM, 0);
    const free = Math.max(1, (this.bodyWidth - known) / Math.max(1, widthsPx.filter((w) => !w).length));
    let cols = widthsPx.map((w) => (w ? w / PX_PER_CM : free));
    const total = cols.reduce((a, b) => a + b, 0);
    if (total > this.bodyWidth) cols = cols.map((w) => (w * this.bodyWidth) / total);
    const tableBorders =
      borders === 'none'
        ? { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE }
        : borders === 'horizontal'
          ? { top: LINE, bottom: LINE, left: NONE, right: NONE, insideHorizontal: LINE, insideVertical: NONE }
          : borders === 'outer'
            ? { top: LINE, bottom: LINE, left: LINE, right: LINE, insideHorizontal: NONE, insideVertical: NONE }
            : { top: LINE, bottom: LINE, left: LINE, right: LINE, insideHorizontal: LINE, insideVertical: LINE };
    const brk = this.takeBreak();
    const table = new Table({
      columnWidths: cols.map(twip),
      width: { size: twip(cols.reduce((a, b) => a + b, 0)), type: WidthType.DXA },
      borders: tableBorders,
      rows: rows.map((r, i) => {
        const header = (r.content || []).every((c) => c.type === 'tableHeader');
        return new TableRow({
          tableHeader: header && i === 0,
          children: (r.content || []).map((cell) => {
            const isHead = cell.type === 'tableHeader';
            const paras = (cell.content || [{ type: 'paragraph' }]).flatMap((p) => this.block(p, { runBase: { bold: isHead } }));
            return new TableCell({
              children: paras.length ? paras : [new Paragraph('')],
              columnSpan: cell.attrs?.colspan > 1 ? cell.attrs.colspan : undefined,
              rowSpan: cell.attrs?.rowspan > 1 ? cell.attrs.rowspan : undefined,
              verticalAlign: VALIGN[cell.attrs?.valign] || undefined,
              margins: { top: 57, bottom: 57, left: 57, right: 57 },
              ...(cell.attrs?.background ? { shading: { type: ShadingType.CLEAR, fill: hex(cell.attrs.background), color: 'auto' } } : {}),
            });
          }),
        });
      }),
    });
    void count;
    return brk.pageBreakBefore ? [new Paragraph({ children: [new PageBreak()] }), table] : table;
  }
}

function band(b, kind, width) {
  if (!hasBand(b)) return undefined;
  const runs = (text) =>
    String(text || '')
      .split(/(\{page\}|\{pages\}|\{title\}|\{date\})/)
      .filter(Boolean)
      .map((part) => {
        if (part === '{page}') return new TextRun({ children: [PageNumber.CURRENT], size: 18, color: '595959' });
        if (part === '{pages}') return new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: '595959' });
        if (part === '{title}') return new TextRun({ text: band.title || '', size: 18, color: '595959' });
        if (part === '{date}') return new TextRun({ text: new Date().toLocaleDateString(), size: 18, color: '595959' });
        return new TextRun({ text: part, size: 18, color: '595959' });
      });
  const p = new Paragraph({
    tabStops: [
      { type: TabStopType.CENTER, position: twip(width / 2) },
      { type: TabStopType.RIGHT, position: twip(width) },
    ],
    children: [...runs(b.left), new TextRun({ text: '\t' }), ...runs(b.center), new TextRun({ text: '\t' }), ...runs(b.right)],
  });
  return kind === 'header' ? new Header({ children: [p] }) : new Footer({ children: [p] });
}

/** @returns Promise<Blob> */
export async function toDocx(json, { title = '', tocTitle = 'Contents', images: given = null } = {}) {
  const page = resolvePage(json.attrs?.page);
  const styles = resolveStyles(json.attrs?.styles);
  const { width, height } = pageDims(page);
  const m = page.margins;
  const bodyWidth = width - m.left - m.right;
  const images = given || (await rasterizeAll(json));
  const w = new Writer(images, bodyWidth);
  w.tocTitle = tocTitle;
  band.title = title;
  const blocks = (json.content || []).flatMap((n) => w.block(n)).flat();
  if (w.breakBefore) blocks.push(new Paragraph({ children: [new PageBreak()] }));

  // Columns become continuous sections.
  const pageProps = {
    page: {
      // docx swaps width and height itself for landscape pages.
      size: { width: twip(Math.min(width, height)), height: twip(Math.max(width, height)), orientation: width > height ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
      margin: { top: twip(m.top), right: twip(m.right), bottom: twip(m.bottom), left: twip(m.left), header: twip(Math.max(0.5, m.top - 1.2)), footer: twip(Math.max(0.5, m.bottom - 1.2)) },
    },
  };
  const headers = hasBand(page.header) ? { default: band(page.header, 'header', bodyWidth) } : undefined;
  const footers = hasBand(page.footer) ? { default: band(page.footer, 'footer', bodyWidth) } : undefined;
  const sections = [];
  let current = [];
  const flush = (extra = {}) => {
    if (!current.length && sections.length) return;
    sections.push({ properties: { ...pageProps, ...(sections.length ? { type: SectionType.CONTINUOUS } : {}), ...extra.properties }, headers, footers, children: current.length ? current : [new Paragraph('')] });
    current = [];
  };
  for (const b of blocks) {
    if (b && b.columns) {
      flush();
      current = b.children;
      flush({ properties: { column: { count: b.columns, space: twip(b.gap), equalWidth: true } } });
    } else current.push(b);
  }
  flush();

  const n = styles.normal;
  const headingStyle = (i) => {
    const h = styles[`h${i}`];
    return {
      id: `Heading${i}`,
      name: `heading ${i}`,
      basedOn: 'Normal',
      next: 'Normal',
      quickFormat: true,
      run: { font: h.font || n.font, size: Math.round(h.size * 2), color: hex(h.color), bold: !!h.bold, italics: !!h.italic },
      paragraph: { spacing: { before: Math.round(h.spaceBefore * 20), after: Math.round(h.spaceAfter * 20), line: 240 }, keepNext: true, outlineLevel: i - 1 },
    };
  };
  const doc = new Document({
    creator: 'EoGIS',
    title,
    features: { updateFields: blocks.some((b) => b instanceof TableOfContents) },
    styles: {
      default: {
        document: {
          run: { font: n.font, size: Math.round(n.size * 2), color: hex(n.color) },
          paragraph: { spacing: { before: Math.round(n.spaceBefore * 20), after: Math.round(n.spaceAfter * 20), line: Math.round(n.lineHeight * 240), lineRule: LineRuleType.AUTO } },
        },
      },
      paragraphStyles: [
        ...[1, 2, 3, 4, 5, 6].map(headingStyle),
        {
          id: 'Quote',
          name: 'Quote',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          run: { italics: true, color: '4A5260' },
          paragraph: { indent: { left: 340, right: 340 }, border: { left: { style: BorderStyle.SINGLE, size: 18, color: 'B0B7C3', space: 8 } } },
        },
        {
          id: 'Code',
          name: 'Code',
          basedOn: 'Normal',
          quickFormat: true,
          run: { font: MONO, size: 20 },
          paragraph: { spacing: { before: 0, after: 0, line: 240 }, shading: { type: ShadingType.CLEAR, fill: 'F2F4F7', color: 'auto' } },
        },
      ],
    },
    numbering: { config: [...w.lists].map(([reference, levels]) => ({ reference, levels })) },
    sections,
  });
  return Packer.toBlob(doc);
}
