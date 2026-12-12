/**
 * Template previews, drawn from the template's model (no file is written):
 * the first page of a text, the top of the first sheet, the first slide; maps show a picture.
 * Everything is laid out at full size, then scaled to the box width.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buildModel } from './index';
import { previewName } from './build/map';
import { fontCss } from '../modules/doc/rich/fonts';
import { PAGE_SIZES } from '../modules/doc/rich/page';
import { Sheet } from '../modules/sheet/model/engine';
import { displayValue } from '../modules/sheet/model/values';
import { SlideContent } from '../modules/slides/components/SlideView';
import { sizeOf } from '../modules/slides/model/deck';
import '../modules/doc/rich/fonts.css';
import '../modules/slides/slides.css';

const CM = 37.8; // px per cm
export const PREVIEW_RATIO = { doc: 1.414, sheet: 0.72, slides: 0.5625, map: 0.72 };

/** Scales a w×h block to the width of its box. */
function Scaled({ w, h, ratio, children }) {
  const ref = useRef(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    const update = () => setScale(el.clientWidth / w);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  return (
    <div ref={ref} className="relative w-full overflow-hidden" style={{ aspectRatio: `1 / ${ratio}` }}>
      {scale > 0 && (
        <div aria-hidden style={{ width: w, height: h, transform: `scale(${scale})`, transformOrigin: '0 0', position: 'absolute', inset: 0 }}>
          {children}
        </div>
      )}
    </div>
  );
}

export function TemplatePreview({ tpl, lang, continent }) {
  const model = useMemo(() => {
    try {
      return buildModel(tpl, lang);
    } catch (e) {
      console.error(tpl.id, e);
      return null;
    }
  }, [tpl, lang]);
  if (!model) return <div className="w-full bg-neutral-100 dark:bg-neutral-800" style={{ aspectRatio: `1 / ${PREVIEW_RATIO[tpl.module]}` }} />;
  if (tpl.module === 'doc') return <DocPreview doc={model} />;
  if (tpl.module === 'sheet') return <SheetPreview book={model} lang={lang} />;
  if (tpl.module === 'slides') return <SlidePreview deck={model} />;
  return <MapPreview tpl={tpl} lang={lang} continent={continent} />;
}

// ---- Text ----

const pt = (n) => (n == null ? undefined : `${n}pt`);

function styleOf(s) {
  if (!s) return {};
  return { fontFamily: fontCss(s.font) || undefined, fontSize: pt(s.size), color: s.color, fontWeight: s.bold ? 700 : undefined, fontStyle: s.italic ? 'italic' : undefined, marginTop: pt(s.spaceBefore), marginBottom: pt(s.spaceAfter), lineHeight: s.lineHeight };
}

function Inline({ nodes }) {
  return (nodes || []).map((n, i) => {
    if (n.type === 'hardBreak') return <br key={i} />;
    if (n.type !== 'text') return null;
    const st = {};
    for (const m of n.marks || []) {
      if (m.type === 'bold') st.fontWeight = 700;
      else if (m.type === 'italic') st.fontStyle = 'italic';
      else if (m.type === 'underline') st.textDecoration = 'underline';
      else if (m.type === 'textStyle') Object.assign(st, { color: m.attrs.color, fontSize: pt(m.attrs.fontSize), fontFamily: fontCss(m.attrs.fontFamily) || undefined });
      else if (m.type === 'highlight') st.background = m.attrs?.color || '#fff59d';
    }
    return (
      <span key={i} style={st}>
        {n.text}
      </span>
    );
  });
}

function Blocks({ nodes, styles }) {
  const out = [];
  for (const [i, n] of (nodes || []).entries()) {
    if (n.type === 'pageBreak') break;
    out.push(<Block key={i} n={n} styles={styles} />);
  }
  return out;
}

function Block({ n, styles }) {
  const a = n.attrs || {};
  const para = { textAlign: a.textAlign || undefined, marginLeft: a.indent ? `${a.indent}cm` : undefined, marginTop: pt(a.spaceBefore), marginBottom: pt(a.spaceAfter) };
  switch (n.type) {
    case 'paragraph':
      return (
        <p style={{ ...styleOf({ spaceAfter: styles.normal?.spaceAfter }), ...Object.fromEntries(Object.entries(para).filter(([, v]) => v !== undefined)), minHeight: '1em' }}>
          <Inline nodes={n.content} />
        </p>
      );
    case 'heading':
      return (
        <div style={{ ...styleOf(styles[`h${a.level}`]), textAlign: a.textAlign || undefined }}>
          <Inline nodes={n.content} />
        </div>
      );
    case 'bulletList':
    case 'orderedList': {
      const L = n.type === 'bulletList' ? 'ul' : 'ol';
      return (
        <L style={{ paddingLeft: '1.4em', listStyle: n.type === 'bulletList' ? 'disc' : 'decimal', margin: '0 0 6pt' }}>
          {(n.content || []).map((li, i) => (
            <li key={i}>
              <Blocks nodes={li.content} styles={{ ...styles, normal: { ...styles.normal, spaceAfter: 1 } }} />
            </li>
          ))}
        </L>
      );
    }
    case 'taskList':
      return (
        <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 6pt' }}>
          {(n.content || []).map((li, i) => (
            <li key={i} style={{ display: 'flex', gap: '0.4em' }}>
              <span>☐</span>
              <div>
                <Blocks nodes={li.content} styles={{ ...styles, normal: { ...styles.normal, spaceAfter: 1 } }} />
              </div>
            </li>
          ))}
        </ul>
      );
    case 'blockquote':
      return (
        <blockquote style={{ borderLeft: '3px solid #c0c6cf', paddingLeft: '0.8em', margin: '0 0 6pt', fontStyle: 'italic' }}>
          <Blocks nodes={n.content} styles={styles} />
        </blockquote>
      );
    case 'horizontalRule':
      return <hr style={{ border: 0, borderTop: '1px solid #c0c6cf', margin: '8pt 0' }} />;
    case 'tableOfContents':
      return (
        <div style={{ margin: '0 0 10pt' }}>
          {[0.9, 0.7, 0.8, 0.6].map((w, i) => (
            <div key={i} style={{ borderBottom: '1px dotted #9ca3af', width: `${w * 100}%`, height: '1.3em' }} />
          ))}
        </div>
      );
    case 'columns':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${a.count || 2}, 1fr)`, columnGap: `${a.gap || 1}cm` }}>
          {(n.content || []).map((c, i) => (
            <div key={i}>
              <Blocks nodes={c.content} styles={styles} />
            </div>
          ))}
        </div>
      );
    case 'table': {
      const borders = a.borders || 'all';
      const line = '1px solid #9ca3af';
      return (
        <table style={{ width: '100%', borderCollapse: 'collapse', margin: '0 0 8pt', border: borders === 'outer' ? line : undefined }}>
          <tbody>
            {(n.content || []).map((row, r) => (
              <tr key={r} style={{ borderBottom: borders === 'horizontal' ? line : undefined }}>
                {(row.content || []).map((cell, c) => {
                  const ca = cell.attrs || {};
                  return (
                    <td key={c} colSpan={ca.colspan || 1} style={{ background: ca.background || undefined, border: borders === 'all' ? line : undefined, padding: '2pt 4pt', verticalAlign: ca.valign || 'top' }}>
                      <Blocks nodes={cell.content} styles={{ ...styles, normal: { ...styles.normal, spaceAfter: 0 } }} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    default:
      return n.content ? <Blocks nodes={n.content} styles={styles} /> : null;
  }
}

function DocPreview({ doc }) {
  const { page = {}, styles = {} } = doc.attrs || {};
  let [w, h] = PAGE_SIZES[page.size] || PAGE_SIZES.A4;
  if (page.orientation === 'landscape') [w, h] = [h, w];
  const m = page.margins || { top: 2, right: 2, bottom: 2, left: 2 };
  const W = w * CM;
  const H = W * PREVIEW_RATIO.doc;
  return (
    <Scaled w={W} h={H} ratio={PREVIEW_RATIO.doc}>
      <div
        className="overflow-hidden bg-white text-black"
        style={{ width: W, height: H, padding: `${m.top * CM}px ${m.right * CM}px 0 ${m.left * CM}px`, ...styleOf({ ...styles.normal, spaceAfter: undefined, spaceBefore: undefined }) }}
      >
        <Blocks nodes={doc.content} styles={styles} />
      </div>
    </Scaled>
  );
}

// ---- Spreadsheet ----

const ROWS = 24;
const WIDTH = 960;

function SheetPreview({ book, lang }) {
  const spec = book.sheets ? book.sheets[0] : book.spec ? book.spec() : book;
  const sheet = useMemo(() => new Sheet({ ...(typeof spec.spec === 'function' ? spec.spec() : spec), lang }), [spec, lang]);
  const cols = [];
  for (let c = 0, x = 0; x < WIDTH && c < 40; c += 1) {
    const cw = sheet.colWidths?.[c] || 100;
    cols.push(cw);
    x += cw;
  }
  const covered = new Set();
  const spans = new Map();
  for (const g of sheet.merges || []) {
    spans.set(`${g.r1},${g.c1}`, { rows: g.r2 - g.r1 + 1, cols: g.c2 - g.c1 + 1 });
    for (let r = g.r1; r <= g.r2; r += 1) for (let c = g.c1; c <= g.c2; c += 1) if (r !== g.r1 || c !== g.c1) covered.add(`${r},${c}`);
  }
  const H = WIDTH * PREVIEW_RATIO.sheet;
  return (
    <Scaled w={WIDTH} h={H} ratio={PREVIEW_RATIO.sheet}>
      <div className="overflow-hidden bg-white text-black" style={{ width: WIDTH, height: H, fontFamily: fontCss('Calibri'), fontSize: 13 }}>
        <table style={{ borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <colgroup>
            {cols.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <tbody>
            {Array.from({ length: Math.min(ROWS, Math.max(sheet.rows.length, 1)) }, (_, r) => (
              <tr key={r} style={{ height: sheet.rowHeights?.[r] || 22 }}>
                {cols.map((_, c) => {
                  if (covered.has(`${r},${c}`)) return null;
                  const span = spans.get(`${r},${c}`);
                  const st = { ...(sheet.style(r, c) || {}), ...(sheet.condStyle(r, c) || {}) };
                  const cell = sheet.cell(r, c);
                  const text = displayValue(cell, sheet.numFmt(r, c), lang, st.dec);
                  const right = st.align ? st.align === 'right' : typeof cell.value === 'number';
                  return (
                    <td
                      key={c}
                      colSpan={span?.cols}
                      rowSpan={span?.rows}
                      style={{
                        background: st.bg || undefined,
                        color: st.color || undefined,
                        fontWeight: st.bold ? 700 : undefined,
                        fontStyle: st.italic ? 'italic' : undefined,
                        textDecoration: st.strike ? 'line-through' : undefined,
                        fontSize: st.size ? `${st.size}pt` : undefined,
                        textAlign: st.align === 'center' ? 'center' : right ? 'right' : 'left',
                        borderTop: st.bt,
                        borderRight: st.br,
                        borderBottom: st.bb,
                        borderLeft: st.bl,
                        padding: '0 4px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'clip',
                      }}
                    >
                      {text}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Scaled>
  );
}

// ---- Slides ----

function SlidePreview({ deck }) {
  const { w, h } = sizeOf(deck);
  return (
    <Scaled w={w} h={h} ratio={h / w}>
      <SlideContent deck={deck} slide={deck.slides[0]} index={0} />
    </Scaled>
  );
}

// ---- Map ----

/**
 * Map templates are basemaps, which only tiles can show: their preview is a picture taken
 * from the real map (scripts/map-previews.mjs), not a request to a tile server.
 */
function MapPreview({ tpl, lang, continent }) {
  const [failed, setFailed] = useState(false);
  const src = `/templates/maps/${previewName(tpl, lang, continent || undefined)}.webp`;
  useEffect(() => setFailed(false), [src]);
  return (
    <div className="w-full overflow-hidden bg-neutral-200 dark:bg-neutral-700" style={{ aspectRatio: `1 / ${PREVIEW_RATIO.map}` }}>
      {!failed && <img src={src} alt="" loading="lazy" decoding="async" className="block h-full w-full object-cover" onError={() => setFailed(true)} />}
    </div>
  );
}
