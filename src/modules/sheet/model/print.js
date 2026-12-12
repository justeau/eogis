/** Print settings of a sheet (page, margins in cm, scaling, header and footer). */
import { PAGE_SIZES } from '../../doc/rich/page';

export { PAGE_SIZES };

export const DEFAULT_PRINT = {
  paper: 'A4',
  orientation: 'portrait',
  margins: { top: 1.9, right: 1.8, bottom: 1.9, left: 1.8 },
  fit: 'width', // 'none' | 'width' | 'page'
  gridlines: false,
  headings: false,
  center: false,
  repeatRows: 0,
  header: null, // { left, center, right } — text with {page} {pages} {sheet} {title} {date}
  footer: null,
};

export function resolvePrint(p) {
  return { ...DEFAULT_PRINT, ...(p || {}), margins: { ...DEFAULT_PRINT.margins, ...(p?.margins || {}) } };
}

/** Page size in cm, orientation applied. */
export function paperDims(p) {
  const [w, h] = PAGE_SIZES[p.paper] || PAGE_SIZES.A4;
  return p.orientation === 'landscape' ? { width: h, height: w } : { width: w, height: h };
}

export const hasBand = (b) => !!b && !!(b.left || b.center || b.right);
