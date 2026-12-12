import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EditorContent } from '@tiptap/react';
import { fontCss } from './fonts';
import { PX_PER_CM, PX_PER_PT, fillFields, hasBand, pageDims, resolvePage, resolveStyles } from './page';
import { BAND } from './odt/write';

export const PAGE_GAP = 24; // px between sheets on screen

/** Page geometry in px. */
export function pageLayout(page) {
  const p = resolvePage(page);
  const { width, height } = pageDims(p);
  const m = p.margins;
  return {
    width: width * PX_PER_CM,
    pageHeight: height * PX_PER_CM,
    gap: PAGE_GAP,
    marginTop: m.top * PX_PER_CM,
    marginBottom: m.bottom * PX_PER_CM,
    marginLeft: m.left * PX_PER_CM,
    marginRight: m.right * PX_PER_CM,
    contentHeight: (height - m.top - m.bottom) * PX_PER_CM,
  };
}

/** CSS custom properties carrying the document's styles. */
export function styleVars(styles) {
  const s = resolveStyles(styles);
  const n = s.normal;
  const vars = {
    '--n-font': fontCss(n.font),
    '--n-size': `${n.size}pt`,
    '--n-color': n.color,
    '--n-lh': n.lineHeight,
    '--n-before': `${n.spaceBefore * PX_PER_PT}px`,
    '--n-after': `${n.spaceAfter * PX_PER_PT}px`,
  };
  for (let i = 1; i <= 6; i += 1) {
    const h = s[`h${i}`];
    vars[`--h${i}-font`] = fontCss(h.font || n.font);
    vars[`--h${i}-size`] = `${h.size}pt`;
    vars[`--h${i}-color`] = h.color;
    vars[`--h${i}-weight`] = h.bold ? 700 : 400;
    vars[`--h${i}-style`] = h.italic ? 'italic' : 'normal';
    vars[`--h${i}-before`] = `${h.spaceBefore * PX_PER_PT}px`;
    vars[`--h${i}-after`] = `${h.spaceAfter * PX_PER_PT}px`;
  }
  return vars;
}

// ---- Print: @page from the document (size, margins, header and footer in margin boxes). ----
const sheet = typeof CSSStyleSheet !== 'undefined' && 'replaceSync' in CSSStyleSheet.prototype ? new CSSStyleSheet() : null;
const cssString = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`;
function bandContent(text, { title, date }) {
  const parts = String(text || '').split(/(\{page\}|\{pages\})/);
  const out = parts
    .filter(Boolean)
    .map((part) => (part === '{page}' ? 'counter(page)' : part === '{pages}' ? 'counter(pages)' : cssString(fillFields(part, { title, date }))))
    .join(' ');
  return out || '""';
}

export function setPrintPage(page, { title = '', date = '', font = 'sans-serif' } = {}) {
  if (!sheet) return;
  const p = resolvePage(page);
  const { width, height } = pageDims(p);
  const m = p.margins;
  const boxes = [];
  const style = `font-family: ${font}; font-size: 9pt; color: #595959;`;
  const band = (b, where) =>
    hasBand(b) &&
    ['left', 'center', 'right'].forEach((k) => {
      if (b[k]) boxes.push(`@${where}-${k} { content: ${bandContent(b[k], { title, date })}; ${style} vertical-align: ${where === 'top' ? 'bottom' : 'top'}; padding-${where === 'top' ? 'bottom' : 'top'}: ${BAND.gap}cm; }`);
    });
  band(p.header, 'top');
  band(p.footer, 'bottom');
  sheet.replaceSync(`@media print { @page { size: ${width}cm ${height}cm; margin: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm; ${boxes.join(' ')} } }`);
  if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

export function clearPrintPage() {
  if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
}

/**
 * The editor on page sheets. zoom: number, or 'fit' (page width fits the window, at most 100 %).
 * reading (phones): one column as wide as the screen, without sheets, at 100 %.
 */
export function PageView({ editor, page, styles, pages, zoom, title, date, onZoomChange, reading = false }) {
  const area = useRef(null);
  const L = useMemo(() => pageLayout(page), [page]);
  const p = resolvePage(page);
  const vars = useMemo(() => styleVars(styles), [styles]);
  const [fit, setFit] = useState(1);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return undefined;
    const measure = () => setFit(Math.min(1, Math.max(0.3, (el.clientWidth - 32) / L.width)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [L.width]);
  const scale = reading ? 1 : zoom === 'fit' ? fit : zoom;
  useEffect(() => onZoomChange?.(scale), [scale, onZoomChange]);

  const sheets = Array.from({ length: Math.max(1, pages) }, (_, k) => k);
  const stride = L.pageHeight + L.gap;
  const fields = (k) => ({ page: k + 1, pages, title, date });
  const bandEl = (b, k, top) =>
    hasBand(b) && (
      <div className="doc-band" style={{ top, left: L.marginLeft, right: L.marginRight }}>
        <span>{fillFields(b.left, fields(k))}</span>
        <span>{fillFields(b.center, fields(k))}</span>
        <span>{fillFields(b.right, fields(k))}</span>
      </div>
    );

  if (reading)
    return (
      <div ref={area} className="doc-area doc-reading doc-scroll min-h-0 flex-1 overflow-auto" onClick={(e) => e.target === e.currentTarget && editor?.commands.focus('end')}>
        <div className="doc-sheets" style={{ ...vars, '--page-h': 'auto', '--m-top': '20px', '--m-right': '18px', '--m-bottom': '112px', '--m-left': '18px' }}>
          <EditorContent editor={editor} />
        </div>
      </div>
    );

  return (
    <div ref={area} className="doc-area doc-scroll min-h-0 flex-1 overflow-auto" onClick={(e) => e.target === e.currentTarget && editor?.commands.focus('end')}>
      <div className="doc-zoom py-6" style={{ zoom: scale }}>
        <div
          className="doc-sheets"
          style={{
            ...vars,
            width: L.width,
            minHeight: sheets.length * stride - L.gap,
            '--page-h': `${L.pageHeight}px`,
            '--m-top': `${L.marginTop}px`,
            '--m-right': `${L.marginRight}px`,
            '--m-bottom': `${L.marginBottom}px`,
            '--m-left': `${L.marginLeft}px`,
          }}
        >
          <div aria-hidden="true">
            {sheets.map((k) => (
              <div key={k} className="doc-sheet" style={{ top: k * stride, height: L.pageHeight }}>
                {bandEl(p.header, k, Math.max(4, L.marginTop - (BAND.height + BAND.gap) * PX_PER_CM))}
                {bandEl(p.footer, k, L.pageHeight - L.marginBottom + BAND.gap * PX_PER_CM)}
              </div>
            ))}
          </div>
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
