/**
 * Read-only rendering of slide objects (thumbnails, editor canvas, presenting, printing,
 * HTML export). Everything is drawn from the model with inline styles; text comes from the
 * TipTap JSON as React elements, so nothing is injected as HTML.
 */
import { Fragment, memo, useEffect, useState } from 'react';
import { fontCss } from '../../doc/rich/fonts';
import { shapePath } from '../model/shapes';
import { mixColor, themeOf } from '../model/deck';
import { chartPng, chartsLoaded, loadCharts } from './chartImage';

const SAFE_HREF = /^(https?:|mailto:)/i;
export const PAD = { x: 9.45, y: 4.91 }; // 0.25 cm, 0.13 cm (as written in the file)

/** CSS background of a fill (colour string, gradient or image). */
export function fillCss(fill) {
  if (!fill) return undefined;
  if (typeof fill === 'string') return fill;
  if (fill.type === 'color') return fill.color;
  if (fill.type === 'gradient') return `linear-gradient(${fill.angle ?? 180}deg, ${fill.from}, ${fill.to})`;
  if (fill.type === 'image') return `center / cover no-repeat url("${String(fill.src).replace(/"/g, '%22')}")`;
  return undefined;
}

const dashArray = (stroke) => (stroke?.dash === 'dash' ? `${stroke.width * 4} ${stroke.width * 3}` : stroke?.dash === 'dot' ? `${stroke.width} ${stroke.width * 2}` : undefined);

/** Text defaults of an object (theme font and colour for its role). */
export function textBase(o, theme) {
  const st = o.style || {};
  const font = st.font || (o.role === 'title' ? theme.fonts.heading : theme.fonts.body);
  const color = st.color || (o.role === 'subtitle' ? theme.colors.muted : theme.colors.text);
  return {
    fontFamily: fontCss(font),
    fontSize: `${st.size || 18}pt`,
    color,
    fontWeight: st.bold ? 700 : 400,
    fontStyle: st.italic ? 'italic' : 'normal',
    textAlign: st.align || 'left',
    justifyContent: { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[st.valign || 'top'],
  };
}

// ---- Rich text ----

function marksWrap(node, key) {
  let el = node.text;
  const marks = node.marks || [];
  const ts = marks.find((m) => m.type === 'textStyle')?.attrs;
  const hl = marks.find((m) => m.type === 'highlight')?.attrs;
  const style = {};
  if (ts?.fontFamily) style.fontFamily = fontCss(ts.fontFamily);
  if (ts?.fontSize) style.fontSize = `${ts.fontSize}pt`;
  if (ts?.color) style.color = ts.color;
  if (hl) style.backgroundColor = hl.color || '#fff59d';
  for (const m of marks) {
    if (m.type === 'bold') el = <strong>{el}</strong>;
    else if (m.type === 'italic') el = <em>{el}</em>;
    else if (m.type === 'underline') el = <u>{el}</u>;
    else if (m.type === 'strike') el = <s>{el}</s>;
    else if (m.type === 'superscript') el = <sup>{el}</sup>;
    else if (m.type === 'subscript') el = <sub>{el}</sub>;
  }
  if (Object.keys(style).length) el = <span style={style}>{el}</span>;
  const link = marks.find((m) => m.type === 'link')?.attrs?.href;
  if (link) el = SAFE_HREF.test(link) ? <a href={link} target="_blank" rel="noopener noreferrer">{el}</a> : <u>{el}</u>;
  return <Fragment key={key}>{el}</Fragment>;
}

function inline(nodes = []) {
  return nodes.map((n, i) => (n.type === 'hardBreak' ? <br key={i} /> : n.type === 'text' ? marksWrap(n, i) : null));
}

function blocks(nodes = []) {
  return nodes.map((n, i) => {
    if (n.type === 'paragraph' || n.type === 'heading') {
      const align = n.attrs?.textAlign;
      return (
        <p key={i} style={align ? { textAlign: align } : undefined}>
          {n.content?.length ? inline(n.content) : <br />}
        </p>
      );
    }
    if (n.type === 'bulletList') return <ul key={i}>{blocks(n.content)}</ul>;
    if (n.type === 'orderedList') return <ol key={i}>{blocks(n.content)}</ol>;
    if (n.type === 'listItem') return <li key={i}>{blocks(n.content)}</li>;
    return null;
  });
}

const isEmpty = (doc) => !doc?.content?.some((n) => JSON.stringify(n).includes('"text":'));

export function RichText({ doc, placeholder }) {
  // Empty boxes: their hint in the editor, nothing elsewhere (not even a bullet).
  if (isEmpty(doc)) return placeholder ? <p className="so-placeholder">{placeholder}</p> : null;
  return <>{blocks(doc?.content)}</>;
}

// ---- Objects ----

const box = (o) => ({ left: o.x, top: o.y, width: o.w, height: o.h, transform: o.rot ? `rotate(${o.rot}deg)` : undefined });

function TextBox({ o, theme, placeholder }) {
  const base = textBase(o, theme);
  const stroke = o.stroke?.width ? `${o.stroke.width}px ${o.stroke.dash === 'dash' ? 'dashed' : o.stroke.dash === 'dot' ? 'dotted' : 'solid'} ${o.stroke.color}` : undefined;
  return (
    <div className="so so-text" style={{ ...box(o), ...base, background: fillCss(o.fill), border: stroke, padding: `${PAD.y}px ${PAD.x}px` }}>
      <RichText doc={o.doc} placeholder={placeholder} />
    </div>
  );
}

function ShapeBox({ o, theme, placeholder }) {
  const grad = o.fill && typeof o.fill === 'object' && o.fill.type === 'gradient' ? o.fill : null;
  const gid = `g-${o.id}`;
  const a = (((grad?.angle ?? 180) - 90) * Math.PI) / 180;
  const sw = o.stroke?.width || 0;
  return (
    <div className="so so-shape" style={box(o)}>
      <svg width={o.w} height={o.h} viewBox={`0 0 ${o.w} ${o.h}`} overflow="visible" aria-hidden="true">
        {grad && (
          <defs>
            <linearGradient id={gid} x1={0.5 - Math.cos(a) / 2} y1={0.5 - Math.sin(a) / 2} x2={0.5 + Math.cos(a) / 2} y2={0.5 + Math.sin(a) / 2}>
              <stop offset="0" stopColor={grad.from} />
              <stop offset="1" stopColor={grad.to} />
            </linearGradient>
          </defs>
        )}
        <path d={shapePath(o.kind, o.w, o.h)} fill={grad ? `url(#${gid})` : typeof o.fill === 'string' ? o.fill : o.fill?.color || 'none'} stroke={sw ? o.stroke.color : 'none'} strokeWidth={sw} strokeDasharray={dashArray(o.stroke)} strokeLinejoin="round" />
      </svg>
      <div className="so-shape-text" style={{ ...textBase(o, theme), padding: `${PAD.y}px ${PAD.x}px` }}>
        <RichText doc={o.doc} placeholder={placeholder} />
      </div>
    </div>
  );
}

/** Arrow head at (x2, y2) coming from (x1, y1): triangle points, and where the line stops. */
export function arrowHead(x1, y1, x2, y2, width) {
  const size = Math.max(10, width * 4);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const l = size * 1.5;
  const bx = x2 - ux * l;
  const by = y2 - uy * l;
  return { points: `${x2},${y2} ${bx - (uy * size) / 2},${by + (ux * size) / 2} ${bx + (uy * size) / 2},${by - (ux * size) / 2}`, stop: [bx + ux * 1, by + uy * 1] };
}

function LineBox({ o }) {
  const w = o.stroke?.width || 1;
  const pad = Math.max(10, w * 4) + 4;
  const x0 = Math.min(o.x1, o.x2) - pad;
  const y0 = Math.min(o.y1, o.y2) - pad;
  let [ax, ay, bx, by] = [o.x1 - x0, o.y1 - y0, o.x2 - x0, o.y2 - y0];
  const heads = [];
  if (o.end === 'arrow') {
    const h = arrowHead(ax, ay, bx, by, w);
    heads.push(h.points);
    [bx, by] = h.stop;
  }
  if (o.start === 'arrow') {
    const h = arrowHead(o.x2 - x0, o.y2 - y0, ax, ay, w);
    heads.push(h.points);
    [ax, ay] = h.stop;
  }
  const W = Math.abs(o.x2 - o.x1) + 2 * pad;
  const H = Math.abs(o.y2 - o.y1) + 2 * pad;
  return (
    <svg className="so so-line" style={{ left: x0, top: y0 }} width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <line x1={ax} y1={ay} x2={bx} y2={by} stroke={o.stroke?.color || '#000'} strokeWidth={w} strokeDasharray={dashArray(o.stroke)} strokeLinecap={o.stroke?.dash === 'dot' ? 'round' : 'butt'} />
      {heads.map((p) => (
        <polygon key={p} points={p} fill={o.stroke?.color || '#000'} />
      ))}
    </svg>
  );
}

function ImageBox({ o }) {
  return <img className="so so-image" style={box(o)} src={o.src} alt={o.alt || ''} draggable={false} />;
}

function TableBox({ o, theme }) {
  const rowH = o.h / Math.max(1, o.rows.length);
  const font = fontCss(o.style?.font || theme.fonts.body);
  const band = mixColor(o.accent, theme.colors.bg, 0.86);
  return (
    <div className="so so-table" style={box(o)}>
      <table style={{ fontFamily: font, fontSize: `${o.style?.size || 16}pt`, color: theme.colors.text }}>
        <colgroup>
          {o.cols.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <tbody>
          {o.rows.map((row, r) => {
            const head = o.header && r === 0;
            const odd = (r - (o.header ? 1 : 0)) % 2 === 1;
            return (
              <tr key={r} style={{ height: rowH }}>
                {row.map((cell, c) => (
                  <td key={c} style={{ background: cell.fill || (head ? o.accent : odd ? band : undefined), color: cell.color || (head ? '#ffffff' : undefined), fontWeight: head || cell.bold ? 700 : undefined, textAlign: cell.align || undefined, borderColor: theme.colors.muted }}>
                    {String(cell.text || '')
                      .split('\n')
                      .map((line, i) => (
                        <div key={i}>{line || ' '}</div>
                      ))}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** True once Chart.js has been downloaded (re-renders the chart when it arrives). */
function useChartsReady() {
  const [ready, setReady] = useState(chartsLoaded);
  useEffect(() => {
    if (ready) return;
    let live = true;
    loadCharts().then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [ready]);
  return ready;
}

function ChartBox({ o, theme }) {
  const ready = useChartsReady();
  const src = ready ? chartPng(o, theme) : null;
  return src ? <img className="so so-image" style={box(o)} src={src} alt={o.chart?.title || ''} draggable={false} /> : <div className="so so-kept" style={box(o)} />;
}

function KeptBox({ o }) {
  if (o.preview) return <img className="so so-image" style={box(o)} src={o.preview} alt="" draggable={false} />;
  return (
    <div className="so so-kept" style={{ ...box(o), background: o.fill || undefined }} title={o.element}>
      <span>{o.label}</span>
    </div>
  );
}

/** One object (groups: their children). `placeholders`: role → text shown in empty boxes (editor only). */
export function ObjectView({ o, theme, placeholders, hide }) {
  // Being edited in place: the editor draws the text (a shape keeps its outline).
  if (hide?.has(o.id)) return o.type === 'shape' ? <ShapeBox o={{ ...o, doc: null }} theme={theme} /> : null;
  switch (o.type) {
    case 'text':
      return <TextBox o={o} theme={theme} placeholder={placeholders?.[o.role || 'text']} />;
    case 'shape':
      return <ShapeBox o={o} theme={theme} />;
    case 'line':
      return <LineBox o={o} />;
    case 'image':
    case 'map':
      return <ImageBox o={o} />;
    case 'table':
      return <TableBox o={o} theme={theme} />;
    case 'chart':
      return <ChartBox o={o} theme={theme} />;
    case 'group':
      return (
        <>
          {o.children.map((c) => (
            <ObjectView key={c.id} o={c} theme={theme} placeholders={placeholders} hide={hide} />
          ))}
        </>
      );
    case 'kept':
      return <KeptBox o={o} />;
    default:
      return null;
  }
}

export const Objects = memo(function Objects({ objects, deck, placeholders, hide }) {
  const theme = themeOf(deck);
  return objects.map((o) => <ObjectView key={o.id} o={o} theme={theme} placeholders={placeholders} hide={hide} />);
});
