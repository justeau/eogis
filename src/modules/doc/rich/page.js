/**
 * Page and document styles of a rich text (stored as attributes of the document node,
 * so they are undoable and travel with the content).
 */
export const PX_PER_CM = 96 / 2.54;
export const PT_PER_CM = 72 / 2.54;
export const PX_PER_PT = 96 / 72;

export const PAGE_SIZES = {
  A4: [21, 29.7],
  A5: [14.8, 21],
  A3: [29.7, 42],
  Letter: [21.59, 27.94],
  Legal: [21.59, 35.56],
};

export const DEFAULT_PAGE = {
  size: 'A4',
  orientation: 'portrait',
  width: null, // cm, only for size 'custom'
  height: null,
  margins: { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 },
  header: null, // { left, center, right } — text with {page} {pages} {title} {date}
  footer: null,
};

/** Paragraph styles of the document (fonts by name, sizes and spacing in pt). */
export const DEFAULT_STYLES = {
  normal: { font: 'Calibri', size: 11, color: '#000000', lineHeight: 1.15, spaceBefore: 0, spaceAfter: 8 },
  h1: { font: null, size: 20, color: '#1f3864', bold: true, italic: false, spaceBefore: 18, spaceAfter: 6 },
  h2: { font: null, size: 16, color: '#2f5496', bold: true, italic: false, spaceBefore: 14, spaceAfter: 4 },
  h3: { font: null, size: 13, color: '#2f5496', bold: true, italic: false, spaceBefore: 12, spaceAfter: 4 },
  h4: { font: null, size: 11.5, color: '#2f5496', bold: true, italic: true, spaceBefore: 10, spaceAfter: 2 },
  h5: { font: null, size: 11, color: '#2f5496', bold: true, italic: false, spaceBefore: 8, spaceAfter: 2 },
  h6: { font: null, size: 11, color: '#404040', bold: true, italic: false, spaceBefore: 8, spaceAfter: 2 },
};

export const STYLE_KEYS = ['normal', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

/** Page settings with every field filled. */
export function resolvePage(page) {
  const p = { ...DEFAULT_PAGE, ...(page || {}) };
  p.margins = { ...DEFAULT_PAGE.margins, ...(page?.margins || {}) };
  return p;
}

export function resolveStyles(styles) {
  const out = {};
  for (const k of STYLE_KEYS) out[k] = { ...DEFAULT_STYLES[k], ...(styles?.[k] || {}) };
  return out;
}

/** Page width/height in cm, orientation applied. */
export function pageDims(page) {
  const p = resolvePage(page);
  let [w, h] = p.size === 'custom' && p.width && p.height ? [p.width, p.height] : PAGE_SIZES[p.size] || PAGE_SIZES.A4;
  if (p.size !== 'custom' && p.orientation === 'landscape') [w, h] = [h, w];
  return { width: w, height: h };
}

/** Named size and orientation matching a width × height in cm (0.1 cm tolerance). */
export function sizeFromDims(width, height) {
  const close = (a, b) => Math.abs(a - b) < 0.1;
  for (const [size, [w, h]] of Object.entries(PAGE_SIZES)) {
    if (close(w, width) && close(h, height)) return { size, orientation: 'portrait', width: null, height: null };
    if (close(h, width) && close(w, height)) return { size, orientation: 'landscape', width: null, height: null };
  }
  return { size: 'custom', orientation: width > height ? 'landscape' : 'portrait', width: round(width), height: round(height) };
}

export const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** "2cm", "20mm", "1in", "12pt", "16px", "1pc" → cm (null when not a length). */
export function toCm(len) {
  const m = /^\s*(-?[\d.]+)\s*(cm|mm|in|pt|px|pc)?\s*$/.exec(String(len ?? ''));
  if (!m) return null;
  const n = parseFloat(m[1]);
  switch (m[2]) {
    case 'mm':
      return n / 10;
    case 'in':
      return n * 2.54;
    case 'pt':
      return n / PT_PER_CM;
    case 'pc':
      return (n * 12) / PT_PER_CM;
    case 'px':
      return n / PX_PER_CM;
    default:
      return n;
  }
}

export const toPt = (len) => {
  const cm = toCm(len);
  return cm == null ? null : round(cm * PT_PER_CM, 1);
};

/** Header/footer text with its fields filled in. */
export function fillFields(text, { page, pages, title, date }) {
  return String(text || '')
    .replace(/\{page\}/g, page ?? '')
    .replace(/\{pages\}/g, pages ?? '')
    .replace(/\{title\}/g, title ?? '')
    .replace(/\{date\}/g, date ?? '');
}

export const hasBand = (band) => !!band && ['left', 'center', 'right'].some((k) => band[k]);
