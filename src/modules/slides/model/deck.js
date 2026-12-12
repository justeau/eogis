/**
 * Presentation model: slides made of freely positioned objects (OpenDocument presentation).
 *
 * Geometry is in CSS px of the slide (96 per inch): 16:9 is 1280×720 (13.333×7.5 in, the
 * PowerPoint widescreen size), 4:3 is 960×720 (10×7.5 in). Font sizes are in pt.
 *
 *   deck   { size, theme, masters: [master], slides: [slide], numbers, kept }
 *   master { id, name, background, objects }
 *   slide  { id, master, background | null, objects, transition | null, notes }
 *   object { id, type, x, y, w, h, rot, … } (see the factories below)
 *
 * A text object with a `role` (title, subtitle, body) takes its font and colour from the
 * theme unless the text says otherwise, so changing the theme restyles the deck.
 */

export const SIZES = { '16:9': { w: 1280, h: 720 }, '4:3': { w: 960, h: 720 } };
export const sizeOf = (deck) => SIZES[deck?.size] || SIZES['16:9'];

/** Theme presets: colours, fonts and the master background. */
export const THEMES = {
  light: { colors: { bg: '#ffffff', text: '#1f2328', muted: '#5b6470', accent: '#1d64c8', accent2: '#e8743b' }, fonts: { heading: 'Inter', body: 'Inter' } },
  dark: { colors: { bg: '#17191e', text: '#e9ebee', muted: '#a3abb6', accent: '#5aa2f5', accent2: '#f4a261' }, fonts: { heading: 'Inter', body: 'Inter' } },
  contrast: { colors: { bg: '#000000', text: '#ffffff', muted: '#ffffff', accent: '#ffd400', accent2: '#00e5ff' }, fonts: { heading: 'Arial', body: 'Arial' } },
  ocean: { colors: { bg: '#f3f8fb', text: '#0f2a3d', muted: '#4b6577', accent: '#0f7ea8', accent2: '#13a89e' }, fonts: { heading: 'Montserrat', body: 'Open Sans' }, background: { type: 'gradient', from: '#ffffff', to: '#dcecf5', angle: 180 } },
  forest: { colors: { bg: '#f6f8f1', text: '#1f2a1c', muted: '#5a6852', accent: '#3d7a2a', accent2: '#c08a2e' }, fonts: { heading: 'Merriweather', body: 'Lato' } },
  terracotta: { colors: { bg: '#fbf5ef', text: '#3a2418', muted: '#7a5b48', accent: '#c4552d', accent2: '#2f6f73' }, fonts: { heading: 'Playfair Display', body: 'Source Serif 4' } },
  slate: { colors: { bg: '#24303f', text: '#f1f4f8', muted: '#b4bfcc', accent: '#ffb547', accent2: '#5cc8ff' }, fonts: { heading: 'Montserrat', body: 'Roboto' }, background: { type: 'gradient', from: '#2c3a4d', to: '#18212c', angle: 160 } },
  classic: { colors: { bg: '#ffffff', text: '#222222', muted: '#666666', accent: '#8b1e2d', accent2: '#1e4b8b' }, fonts: { heading: 'Cambria', body: 'Calibri' } },
};
export const THEME_NAMES = Object.keys(THEMES);

export const LAYOUTS = ['title', 'content', 'two-columns', 'section', 'title-only', 'blank'];
export const TRANSITIONS = ['none', 'fade', 'push', 'wipe', 'cover'];
export const ROLES = ['title', 'subtitle', 'body'];
export const ROLE_SIZE = { title: 40, subtitle: 24, body: 24 };

let seq = 0;
export const newId = (p = 'o') => `${p}${Date.now().toString(36)}${(seq += 1).toString(36)}`;
export const slideId = () => newId('s');

// ---- Rich text (TipTap JSON) ----

export const paragraph = (text = '', attrs = {}) => ({ type: 'paragraph', ...(Object.keys(attrs).length ? { attrs } : {}), ...(text ? { content: [{ type: 'text', text }] } : {}) });
export const textDoc = (...paras) => ({ type: 'doc', content: paras.length ? paras.map((p) => (typeof p === 'string' ? paragraph(p) : p)) : [paragraph()] });
export const bulletDoc = (items) => ({ type: 'doc', content: [{ type: 'bulletList', content: items.map((s) => ({ type: 'listItem', content: [paragraph(s)] })) }] });

/** Plain text of a text document (paragraphs separated by new lines). */
export function plainText(doc) {
  const out = [];
  const walk = (n) => {
    if (n.type === 'paragraph' || n.type === 'heading') out.push((n.content || []).map((c) => (c.type === 'text' ? c.text : c.type === 'hardBreak' ? '\n' : '')).join(''));
    else n.content?.forEach(walk);
  };
  if (doc) walk(doc);
  return out.join('\n');
}
export const isEmptyText = (doc) => !plainText(doc).trim();

// ---- Objects ----

const base = (type, x, y, w, h, extra) => ({ id: newId(), type, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), rot: 0, ...extra });

export const textObject = (x, y, w, h, { role = null, doc = textDoc(), style = {} } = {}) =>
  base('text', x, y, w, h, { role, doc, style: { size: role ? ROLE_SIZE[role] : 20, valign: 'top', ...style }, fill: null, stroke: null });

export const shapeObject = (kind, x, y, w, h, theme) =>
  base('shape', x, y, w, h, { kind, fill: theme?.colors.accent || '#1d64c8', stroke: null, doc: textDoc(), style: { size: 20, color: '#ffffff', align: 'center', valign: 'middle' } });

export const lineObject = (x1, y1, x2, y2, theme, end = 'arrow') => ({
  id: newId(),
  type: 'line',
  x1: Math.round(x1),
  y1: Math.round(y1),
  x2: Math.round(x2),
  y2: Math.round(y2),
  stroke: { color: theme?.colors.text || '#1f2328', width: 3, dash: 'solid' },
  start: 'none',
  end,
});

export const imageObject = (src, x, y, w, h, alt = '') => base('image', x, y, w, h, { src, alt });
export const mapObject = (src, x, y, w, h, alt = '', data = null) => base('map', x, y, w, h, { src, alt, data });

export const tableObject = (x, y, w, nRows = 3, nCols = 3, theme) =>
  base('table', x, y, w, nRows * 48, {
    rows: Array.from({ length: nRows }, () => Array.from({ length: nCols }, () => ({ text: '' }))),
    cols: Array.from({ length: nCols }, () => Math.round(w / nCols)),
    header: true,
    accent: theme?.colors.accent || '#1d64c8',
    style: { size: 16 },
  });

export const chartObject = (x, y, w, h, { labels, series, title = '' } = {}) =>
  base('chart', x, y, w, h, {
    chart: { kind: 'bar', title, legend: true },
    labels: labels || ['A', 'B', 'C', 'D'],
    series: series || [{ name: 'Series 1', values: [4, 7, 5, 9] }],
  });

export const groupObject = (children) => {
  const b = unionBounds(children);
  return { id: newId(), type: 'group', x: b.x, y: b.y, w: b.w, h: b.h, rot: 0, children };
};

/** Bounding box of an object (lines: from their two ends; groups: their children). */
export function bounds(o) {
  if (o.type === 'line') {
    const x = Math.min(o.x1, o.x2);
    const y = Math.min(o.y1, o.y2);
    return { x, y, w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) };
  }
  if (o.type === 'group') return unionBounds(o.children);
  return { x: o.x, y: o.y, w: o.w, h: o.h };
}

export function unionBounds(list) {
  if (!list.length) return { x: 0, y: 0, w: 0, h: 0 };
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const o of list) {
    const b = bounds(o);
    x1 = Math.min(x1, b.x);
    y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.w);
    y2 = Math.max(y2, b.y + b.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** The object moved by (dx, dy). */
export function moveObject(o, dx, dy) {
  if (o.type === 'line') return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy };
  if (o.type === 'group') {
    const children = o.children.map((c) => moveObject(c, dx, dy));
    return { ...o, children, ...unionBounds(children) };
  }
  return { ...o, x: o.x + dx, y: o.y + dy };
}

/** The object fitted from its box `from` into the box `to` (resizing; groups scale their children). */
export function resizeObject(o, from, to) {
  const sx = from.w ? to.w / from.w : 1;
  const sy = from.h ? to.h / from.h : 1;
  const px = (x) => to.x + (x - from.x) * sx;
  const py = (y) => to.y + (y - from.y) * sy;
  if (o.type === 'line') return { ...o, x1: px(o.x1), y1: py(o.y1), x2: px(o.x2), y2: py(o.y2) };
  if (o.type === 'group') {
    const children = o.children.map((c) => resizeObject(c, from, to));
    return { ...o, children, ...unionBounds(children) };
  }
  const out = { ...o, x: px(o.x), y: py(o.y), w: Math.max(4, o.w * sx), h: Math.max(4, o.h * sy) };
  if (o.type === 'table') out.cols = o.cols.map((c) => c * sx);
  return out;
}

/** Deep copy with new ids (paste, duplicate). */
export function cloneObject(o) {
  const c = structuredClone(o);
  const renew = (x) => {
    x.id = newId();
    x.children?.forEach(renew);
  };
  renew(c);
  return c;
}

/** Objects of a list, groups opened (in drawing order). */
export function flatObjects(list) {
  return list.flatMap((o) => (o.type === 'group' ? flatObjects(o.children) : [o]));
}

/** Colour between a and b (t = 0: a, 1: b), as #rrggbb. */
export function mixColor(a, b, t) {
  const p = (c) => {
    const h = String(c || '#000000').replace('#', '');
    const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.padEnd(6, '0');
    return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) || 0);
  };
  const x = p(a);
  const y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

// ---- Theme ----

export function themeOf(deck) {
  const t = deck?.theme || {};
  const preset = THEMES[t.name] || THEMES.light;
  return { name: t.name || 'light', colors: { ...preset.colors, ...t.colors }, fonts: { ...preset.fonts, ...t.fonts } };
}

/** Background shown on a slide: its own, else its master's, else the theme colour. */
export function backgroundOf(deck, slide) {
  if (slide?.background) return slide.background;
  const master = masterOf(deck, slide);
  return master?.background || { type: 'color', color: themeOf(deck).colors.bg };
}

export const masterOf = (deck, slide) => deck.masters.find((m) => m.id === slide?.master) || deck.masters[0];

/** Master for a theme preset. */
export function masterFor(name, id = newId('m')) {
  const preset = THEMES[name] || THEMES.light;
  return { id, name: 'Default', background: preset.background || { type: 'color', color: preset.colors.bg }, objects: [] };
}

/** Deck with another theme preset: colours, fonts and the master background follow. */
export function applyTheme(deck, name) {
  const preset = THEMES[name] || THEMES.light;
  const masters = deck.masters.map((m, i) => (i === 0 ? { ...m, background: preset.background || { type: 'color', color: preset.colors.bg } } : m));
  return { ...deck, theme: { name, colors: { ...preset.colors }, fonts: { ...preset.fonts } }, masters };
}

// ---- Layouts ----

/** Objects of a new slide with the given layout. */
export function layoutObjects(layout, deck) {
  const { w, h } = sizeOf(deck);
  const mx = Math.round(w * 0.06);
  const cw = w - 2 * mx;
  const theme = themeOf(deck);
  const title = (y, hh, extra = {}) => textObject(mx, y, cw, hh, { role: 'title', ...extra });
  switch (layout) {
    case 'title':
      return [
        title(h * 0.3, h * 0.22, { style: { size: 54, align: 'center', valign: 'bottom', bold: true } }),
        textObject(mx, h * 0.55, cw, h * 0.14, { role: 'subtitle', style: { size: 26, align: 'center' } }),
      ];
    case 'section':
      return [
        shapeObject('rect', 0, h * 0.42, Math.round(w * 0.012), h * 0.16, theme),
        title(h * 0.36, h * 0.28, { style: { size: 48, valign: 'middle', bold: true } }),
      ];
    case 'title-only':
      return [title(h * 0.06, h * 0.15, { style: { size: 36, valign: 'middle', bold: true } })];
    case 'two-columns': {
      const gap = Math.round(w * 0.04);
      const col = (cw - gap) / 2;
      return [
        title(h * 0.06, h * 0.15, { style: { size: 36, valign: 'middle', bold: true } }),
        textObject(mx, h * 0.26, col, h * 0.66, { role: 'body', doc: bulletDoc(['']) }),
        textObject(mx + col + gap, h * 0.26, col, h * 0.66, { role: 'body', doc: bulletDoc(['']) }),
      ];
    }
    case 'blank':
      return [];
    default:
      return [title(h * 0.06, h * 0.15, { style: { size: 36, valign: 'middle', bold: true } }), textObject(mx, h * 0.26, cw, h * 0.66, { role: 'body', doc: bulletDoc(['']) })];
  }
}

export function newSlide(deck, layout = 'content', master = deck.masters[0]?.id) {
  return { id: slideId(), master, background: null, objects: layoutObjects(layout, deck), transition: null, notes: '' };
}

/** A new presentation (titles in the UI language). */
export function newDeck(title, subtitle, { size = '16:9', theme = 'light' } = {}) {
  const preset = THEMES[theme] || THEMES.light;
  const deck = { size, theme: { name: theme, colors: { ...preset.colors }, fonts: { ...preset.fonts } }, masters: [masterFor(theme)], slides: [], numbers: true, kept: null };
  const first = newSlide(deck, 'title');
  first.objects[0].doc = textDoc(paragraph(title));
  first.objects[1].doc = textDoc(paragraph(subtitle));
  deck.slides.push(first);
  return deck;
}

/** Deck resized to another format: contents are scaled uniformly and centred. */
export function resizeDeck(deck, size) {
  if (deck.size === size || !SIZES[size]) return deck;
  const a = sizeOf(deck);
  const b = SIZES[size];
  const k = Math.min(b.w / a.w, b.h / a.h);
  const from = { x: 0, y: 0, w: a.w, h: a.h };
  const to = { x: (b.w - a.w * k) / 2, y: (b.h - a.h * k) / 2, w: a.w * k, h: a.h * k };
  const fit = (objects) =>
    objects.map((o) => {
      const r = resizeObject(o, from, to);
      if (r.style?.size && k !== 1) r.style = { ...r.style, size: Math.round(r.style.size * k * 2) / 2 };
      return r;
    });
  return {
    ...deck,
    size,
    masters: deck.masters.map((m) => ({ ...m, objects: fit(m.objects) })),
    slides: deck.slides.map((s) => ({ ...s, objects: fit(s.objects) })),
  };
}
