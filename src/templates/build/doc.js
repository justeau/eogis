/**
 * Text templates: a few helpers that build the editor's document (TipTap JSON with page and
 * style settings), written as .odt when the template is used.
 *
 * Inline text: **bold**, *italic*, __underline__; "\n" is a line break.
 */

/** Paragraph styles per look (fonts are among those EoGIS serves). */
const LOOKS = {
  classic: { body: 'Cambria', heading: 'Cambria', size: 11.5, color: '#1f2a44' },
  modern: { body: 'Calibri', heading: 'Montserrat', size: 11, color: '#0f766e' },
  clean: { body: 'Inter', heading: 'Inter', size: 10.5, color: '#1f2328' },
  elegant: { body: 'EB Garamond', heading: 'Playfair Display', size: 12, color: '#7a2e3a' },
  report: { body: 'Source Serif 4', heading: 'Open Sans', size: 11, color: '#1d4e89' },
  friendly: { body: 'Lato', heading: 'Lato', size: 11, color: '#c2410c' },
  formal: { body: 'Times New Roman', heading: 'Times New Roman', size: 12, color: '#000000' },
  academic: { body: 'Merriweather', heading: 'Merriweather', size: 10.5, color: '#3b3b3b' },
};

export const DOC_LOOKS = Object.keys(LOOKS);

function styles(look, accent) {
  const L = LOOKS[look] || LOOKS.classic;
  const c = accent || L.color;
  const muted = look === 'formal' ? '#000000' : '#404040';
  return {
    normal: { font: L.body, size: L.size, color: '#1a1a1a', lineHeight: look === 'formal' ? 1.3 : 1.2, spaceBefore: 0, spaceAfter: 6 },
    h1: { font: L.heading, size: look === 'formal' ? 16 : 22, color: c, bold: true, italic: false, spaceBefore: 6, spaceAfter: 10 },
    h2: { font: L.heading, size: look === 'formal' ? 13 : 14.5, color: c, bold: true, italic: false, spaceBefore: 14, spaceAfter: 4 },
    h3: { font: L.heading, size: 12, color: muted, bold: true, italic: false, spaceBefore: 10, spaceAfter: 3 },
    h4: { font: L.heading, size: 11, color: muted, bold: true, italic: true, spaceBefore: 8, spaceAfter: 2 },
  };
}

// ---- Inline ----

const INLINE = /(\*\*[^*]+\*\*|\*[^*]+\*|__[^_]+__|\n)/g;

/** "Text with **bold**" → inline nodes. Extra marks apply to every run. */
export function inline(text, marks = []) {
  if (text == null || text === '') return [];
  const out = [];
  for (const part of String(text).split(INLINE)) {
    if (!part) continue;
    if (part === '\n') out.push({ type: 'hardBreak' });
    else if (part.startsWith('**')) out.push(run(part.slice(2, -2), [...marks, { type: 'bold' }]));
    else if (part.startsWith('__')) out.push(run(part.slice(2, -2), [...marks, { type: 'underline' }]));
    else if (part.startsWith('*')) out.push(run(part.slice(1, -1), [...marks, { type: 'italic' }]));
    else out.push(run(part, marks));
  }
  return out;
}
const run = (text, marks) => (marks.length ? { type: 'text', text, marks } : { type: 'text', text });

const textStyle = (o) => {
  const attrs = {};
  if (o.color) attrs.color = o.color;
  if (o.size) attrs.fontSize = o.size;
  if (o.font) attrs.fontFamily = o.font;
  return Object.keys(attrs).length ? [{ type: 'textStyle', attrs }] : [];
};

// ---- Blocks ----

/** Paragraph. opts: { align, size, color, font, bold, italic, before, after, indent } */
export function p(text = '', o = {}) {
  const marks = [...textStyle(o), ...(o.bold ? [{ type: 'bold' }] : []), ...(o.italic ? [{ type: 'italic' }] : [])];
  const attrs = {};
  if (o.align) attrs.textAlign = o.align;
  if (o.before != null) attrs.spaceBefore = o.before;
  if (o.after != null) attrs.spaceAfter = o.after;
  if (o.indent) attrs.indent = o.indent;
  const content = inline(text, marks);
  return { type: 'paragraph', ...(Object.keys(attrs).length ? { attrs } : {}), ...(content.length ? { content } : {}) };
}

const heading = (level) => (text, o = {}) => {
  const attrs = { level };
  if (o.align) attrs.textAlign = o.align;
  const content = inline(text, textStyle(o));
  return { type: 'heading', attrs, ...(content.length ? { content } : {}) };
};
export const h1 = heading(1);
export const h2 = heading(2);
export const h3 = heading(3);
export const h4 = heading(4);

/** A heading-looking paragraph for places headings are not kept (table cells). */
export const strong = (text, o = {}) => p(text, { bold: true, size: o.size || 13, color: o.color, after: o.after ?? 4, before: o.before ?? 6, align: o.align });

/** Empty line. */
export const sp = () => ({ type: 'paragraph' });

const item = (x) => ({ type: 'listItem', content: Array.isArray(x) ? [p(x[0]), list('bulletList', x[1])] : [p(x)] });
function list(type, items) {
  return { type, content: items.map(item) };
}
/** Bullet list; an item can be [text, [sub-items]]. */
export const ul = (items) => list('bulletList', items);
export const ol = (items) => list('orderedList', items);
/** Checklist: items are text, or [text, true] when ticked. */
export const tasks = (items) => ({
  type: 'taskList',
  content: items.map((x) => ({ type: 'taskItem', attrs: { checked: Array.isArray(x) ? !!x[1] : false }, content: [p(Array.isArray(x) ? x[0] : x)] })),
});

export const hr = () => ({ type: 'horizontalRule' });
export const pageBreak = () => ({ type: 'pageBreak' });
export const toc = (depth = 2) => ({ type: 'tableOfContents', attrs: { depth } });
export const quote = (text) => ({ type: 'blockquote', content: [p(text)] });
export const cols = (count, blocks) => ({ type: 'columns', attrs: { count, gap: 1 }, content: blocks });

/**
 * Table. rows: arrays of cell text (or { text, bg, bold, align, colspan }).
 * opts: { header: true, widths: [cm…] (relative), borders: 'all'|'none'|'horizontal'|'outer', headBg, headColor, size, zebra }
 */
export function table(rows, o = {}) {
  const { header = true, borders = 'all', headBg = '#e8eef7', headColor = null, widths = null, zebra = null, size = null } = o;
  const n = Math.max(...rows.map((r) => r.reduce((s, c) => s + (c?.colspan || 1), 0)));
  const total = widths ? widths.reduce((a, b) => a + b, 0) : n;
  const px = widths ? widths.map((w) => Math.round((w / total) * 620)) : null;
  let col = 0;
  return {
    type: 'table',
    attrs: { borders },
    content: rows.map((row, r) => {
      col = 0;
      const head = header && r === 0;
      return {
        type: 'tableRow',
        content: row.map((cell) => {
          const c = typeof cell === 'object' && cell !== null ? cell : { text: cell };
          const span = c.colspan || 1;
          const attrs = { colspan: span, rowspan: 1 };
          if (px) attrs.colwidth = px.slice(col, col + span);
          col += span;
          const bg = c.bg || (head ? headBg : zebra && r % 2 === 0 ? zebra : null);
          if (bg) attrs.background = bg;
          if (c.valign) attrs.valign = c.valign;
          const lines = String(c.text ?? '').split('\n');
          return {
            type: head ? 'tableHeader' : 'tableCell',
            attrs,
            // A cell holds text lines, or any blocks ({ blocks: [...] }).
            content: c.blocks ? c.blocks.flat(3).filter(Boolean) : lines.map((line) => p(line, { bold: head || c.bold, align: c.align, color: head ? headColor : c.color, size: size || c.size, after: 0 })),
          };
        }),
      };
    }),
  };
}

/** Label/value pairs as a borderless table (forms, headers of letters…). */
export const fields = (pairs, o = {}) =>
  table(
    pairs.map(([k, v]) => [{ text: k, bold: true, color: o.labelColor }, v ?? '']),
    { header: false, borders: o.borders || 'none', widths: o.widths || [1, 2.4] }
  );

/** Signature block(s): one per name, side by side. */
export const signatures = (names, o = {}) =>
  table([names.map((n) => ({ text: `${n}\n\n\n${o.line || '______________________'}` }))], { header: false, borders: 'none' });

// ---- Document ----

/**
 * @param o { look, accent, size: 'A4'|'Letter'…, landscape, margins (cm), header, footer, font, fontSize }
 * @param blocks block nodes (nested arrays flattened, falsy skipped)
 */
export function doc(o, blocks) {
  const st = styles(o.look, o.accent);
  if (o.font) st.normal.font = o.font;
  if (o.fontSize) st.normal.size = o.fontSize;
  const m = o.margins ?? 2.2;
  const margins = typeof m === 'number' ? { top: m, right: m, bottom: m, left: m } : m;
  const page = { size: o.size || 'A4', orientation: o.landscape ? 'landscape' : 'portrait', width: null, height: null, margins, header: o.header || null, footer: o.footer || null };
  return { type: 'doc', attrs: { page, styles: st }, content: blocks.flat(3).filter(Boolean) };
}
