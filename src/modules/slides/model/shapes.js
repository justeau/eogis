/**
 * Preset shapes. Each is a path in a 21600×21600 box (the unit of OpenDocument enhanced
 * geometry), made only of M, L, C and Z so the same string is valid SVG and ODF.
 * `odf`: draw:type LibreOffice and PowerPoint know (they map it to their own presets).
 */
const S = 21600;
const H = S / 2;
const K = 0.5523; // cubic approximation of a quarter circle

const poly = (pts) => `M ${pts.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join(' L ')} Z`;

function ellipse(cx = H, cy = H, rx = H, ry = H) {
  const ox = rx * K;
  const oy = ry * K;
  const r = (v) => Math.round(v);
  return `M ${r(cx - rx)} ${r(cy)} C ${r(cx - rx)} ${r(cy - oy)} ${r(cx - ox)} ${r(cy - ry)} ${r(cx)} ${r(cy - ry)} C ${r(cx + ox)} ${r(cy - ry)} ${r(cx + rx)} ${r(cy - oy)} ${r(cx + rx)} ${r(cy)} C ${r(cx + rx)} ${r(cy + oy)} ${r(cx + ox)} ${r(cy + ry)} ${r(cx)} ${r(cy + ry)} C ${r(cx - ox)} ${r(cy + ry)} ${r(cx - rx)} ${r(cy + oy)} ${r(cx - rx)} ${r(cy)} Z`;
}

function roundRect(rad = 3600) {
  const a = rad;
  const o = Math.round(a * (1 - K));
  return `M ${a} 0 L ${S - a} 0 C ${S - o} 0 ${S} ${o} ${S} ${a} L ${S} ${S - a} C ${S} ${S - o} ${S - o} ${S} ${S - a} ${S} L ${a} ${S} C ${o} ${S} 0 ${S - o} 0 ${S - a} L 0 ${a} C 0 ${o} ${o} 0 ${a} 0 Z`;
}

function regular(n, rot = -90, inner = null) {
  const pts = [];
  const count = inner ? n * 2 : n;
  for (let i = 0; i < count; i += 1) {
    const r = inner && i % 2 ? inner : 1;
    const a = ((rot + (360 / count) * i) * Math.PI) / 180;
    pts.push([H + H * r * Math.cos(a), H + H * r * Math.sin(a)]);
  }
  return poly(pts);
}

export const SHAPES = {
  rect: { odf: 'rectangle', path: poly([[0, 0], [S, 0], [S, S], [0, S]]) },
  'round-rect': { odf: 'round-rectangle', path: roundRect() },
  ellipse: { odf: 'ellipse', path: ellipse() },
  triangle: { odf: 'isosceles-triangle', path: poly([[H, 0], [S, S], [0, S]]) },
  'right-triangle': { odf: 'right-triangle', path: poly([[0, 0], [S, S], [0, S]]) },
  diamond: { odf: 'diamond', path: poly([[H, 0], [S, H], [H, S], [0, H]]) },
  pentagon: { odf: 'pentagon', path: regular(5) },
  hexagon: { odf: 'hexagon', path: poly([[S * 0.25, 0], [S * 0.75, 0], [S, H], [S * 0.75, S], [S * 0.25, S], [0, H]]) },
  octagon: { odf: 'octagon', path: poly([[S * 0.29, 0], [S * 0.71, 0], [S, S * 0.29], [S, S * 0.71], [S * 0.71, S], [S * 0.29, S], [0, S * 0.71], [0, S * 0.29]]) },
  star5: { odf: 'star5', path: regular(5, -90, 0.4) },
  'arrow-right': { odf: 'right-arrow', path: poly([[0, S * 0.25], [S * 0.6, S * 0.25], [S * 0.6, 0], [S, H], [S * 0.6, S], [S * 0.6, S * 0.75], [0, S * 0.75]]) },
  'arrow-left': { odf: 'left-arrow', path: poly([[S, S * 0.25], [S * 0.4, S * 0.25], [S * 0.4, 0], [0, H], [S * 0.4, S], [S * 0.4, S * 0.75], [S, S * 0.75]]) },
  'arrow-up': { odf: 'up-arrow', path: poly([[S * 0.25, S], [S * 0.25, S * 0.4], [0, S * 0.4], [H, 0], [S, S * 0.4], [S * 0.75, S * 0.4], [S * 0.75, S]]) },
  'arrow-down': { odf: 'down-arrow', path: poly([[S * 0.25, 0], [S * 0.75, 0], [S * 0.75, S * 0.6], [S, S * 0.6], [H, S], [0, S * 0.6], [S * 0.25, S * 0.6]]) },
  chevron: { odf: 'chevron', path: poly([[0, 0], [S * 0.75, 0], [S, H], [S * 0.75, S], [0, S], [S * 0.25, H]]) },
  parallelogram: { odf: 'parallelogram', path: poly([[S * 0.25, 0], [S, 0], [S * 0.75, S], [0, S]]) },
  trapezoid: { odf: 'trapezoid', path: poly([[S * 0.2, 0], [S * 0.8, 0], [S, S], [0, S]]) },
  callout: { odf: 'round-rectangular-callout', path: poly([[0, 0], [S, 0], [S, S * 0.75], [S * 0.45, S * 0.75], [S * 0.25, S], [S * 0.28, S * 0.75], [0, S * 0.75]]) },
  plus: { odf: 'cross', path: poly([[S / 3, 0], [(2 * S) / 3, 0], [(2 * S) / 3, S / 3], [S, S / 3], [S, (2 * S) / 3], [(2 * S) / 3, (2 * S) / 3], [(2 * S) / 3, S], [S / 3, S], [S / 3, (2 * S) / 3], [0, (2 * S) / 3], [0, S / 3], [S / 3, S / 3]]) },
};

export const SHAPE_KINDS = Object.keys(SHAPES);
export const SHAPE_BOX = S;

/** Shape kind of an ODF draw:type (null when unknown). */
export function shapeFromOdf(type) {
  const t = String(type || '').replace(/^ooxml-/, '');
  const alias = { rect: 'rect', roundRect: 'round-rect', ellipse: 'ellipse', triangle: 'triangle', rtTriangle: 'right-triangle', diamond: 'diamond', pentagon: 'pentagon', hexagon: 'hexagon', octagon: 'octagon', star5: 'star5', rightArrow: 'arrow-right', leftArrow: 'arrow-left', upArrow: 'arrow-up', downArrow: 'arrow-down', chevron: 'chevron', parallelogram: 'parallelogram', trapezoid: 'trapezoid', wedgeRectCallout: 'callout', plus: 'plus', 'rectangular-callout': 'callout', 'round-rectangular-callout': 'callout', cross: 'plus', circle: 'ellipse', 'flowchart-process': 'rect' };
  if (alias[t]) return alias[t];
  return Object.entries(SHAPES).find(([, v]) => v.odf === t)?.[0] || null;
}

/** Path scaled to a w×h box (SVG, in px). */
export function shapePath(kind, w, h) {
  const p = SHAPES[kind]?.path || SHAPES.rect.path;
  let i = 0;
  return p.replace(/-?\d+(\.\d+)?/g, (n) => {
    const v = Number(n) / S;
    const out = (i % 2 === 0 ? v * w : v * h).toFixed(2);
    i += 1;
    return out;
  });
}
