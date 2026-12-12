/**
 * Presentation templates: slides described by kind (title, bullets, figures, steps,
 * timeline…), laid out with the presentation model's objects, written as .odp when used.
 */
import { THEMES, chartObject, lineObject, masterFor, newId, paragraph, shapeObject, tableObject, textObject, mixColor } from '../../modules/slides/model/deck';

const W = 1280;
const H = 720;
const MX = 77;
const CW = W - 2 * MX;

const doc = (...paras) => ({ type: 'doc', content: paras.length ? paras : [paragraph()] });
const para = (text, o = {}) => {
  const content = [];
  for (const part of String(text ?? '').split(/(\*\*[^*]+\*\*)/)) {
    if (!part) continue;
    if (part.startsWith('**')) content.push({ type: 'text', text: part.slice(2, -2), marks: [{ type: 'bold' }] });
    else content.push({ type: 'text', text: part });
  }
  return { type: 'paragraph', ...(o.align ? { attrs: { textAlign: o.align } } : {}), ...(content.length ? { content } : {}) };
};
const lines = (text, o) => doc(...String(text ?? '').split('\n').map((l) => para(l, o)));
const bullets = (items) => ({
  type: 'doc',
  content: [
    {
      type: 'bulletList',
      content: items.map((x) =>
        Array.isArray(x)
          ? { type: 'listItem', content: [para(x[0]), { type: 'bulletList', content: x[1].map((s) => ({ type: 'listItem', content: [para(s)] })) }] }
          : { type: 'listItem', content: [para(x)] }
      ),
    },
  ],
});

const text = (x, y, w, h, d, style = {}, role = null) => textObject(x, y, w, h, { role, doc: typeof d === 'string' ? lines(d, { align: style.align }) : d, style });
const titleBox = (t, o = {}) => text(MX, 43, CW, 108, t, { size: o.size || 36, valign: 'middle', bold: true }, 'title');
const shape = (kind, x, y, w, h, theme, o = {}) => {
  const s = shapeObject(kind, x, y, w, h, theme);
  if (o.fill !== undefined) s.fill = o.fill;
  if (o.stroke) s.stroke = o.stroke;
  if (o.text != null) s.doc = lines(o.text, { align: 'center' });
  s.style = { ...s.style, ...(o.style || {}) };
  return s;
};

/** Slide kinds. Each returns the objects of one slide. */
const KINDS = {
  title: (s, th) => [
    text(MX, 216, CW, 158, s.title, { size: 54, align: 'center', valign: 'bottom', bold: true }, 'title'),
    text(MX, 396, CW, 101, s.subtitle || '', { size: 26, align: 'center' }, 'subtitle'),
    shape('rect', W / 2 - 60, 385, 120, 6, th, { fill: th.colors.accent }),
  ],
  section: (s, th) => [
    shape('rect', 0, 302, 15, 115, th),
    text(MX, 259, CW, 202, s.title, { size: 48, valign: 'middle', bold: true }, 'title'),
    ...(s.subtitle ? [text(MX, 450, CW, 60, s.subtitle, { size: 22, color: th.colors.muted })] : []),
  ],
  bullets: (s) => [titleBox(s.title), text(MX, 187, CW, 475, bullets(s.items || []), { size: s.size || 24 }, 'body')],
  text: (s) => [titleBox(s.title), text(MX, 187, CW, 475, s.body, { size: s.size || 22 }, 'body')],
  two: (s, th) => {
    const col = (CW - 51) / 2;
    const side = (x, head, items) => [
      ...(head ? [text(x, 180, col, 50, head, { size: 24, bold: true, color: th.colors.accent })] : []),
      text(x, head ? 236 : 187, col, head ? 426 : 475, bullets(items || []), { size: 22 }, 'body'),
    ];
    return [titleBox(s.title), ...side(MX, s.left?.[0], s.left?.[1]), ...side(MX + col + 51, s.right?.[0], s.right?.[1])];
  },
  quote: (s, th) => [
    text(MX + 60, 60, 120, 140, '“', { size: 120, color: th.colors.accent, font: 'Playfair Display' }),
    text(MX + 60, 180, CW - 120, 300, s.text, { size: 34, italic: true, valign: 'middle' }),
    text(MX + 60, 500, CW - 120, 50, s.author ? `— ${s.author}` : '', { size: 20, color: th.colors.muted, align: 'right' }),
  ],
  /** Big figures: items [[value, label]…] (up to 4). */
  stats: (s, th) => {
    const n = s.items.length;
    const gap = 32;
    const w = (CW - gap * (n - 1)) / n;
    // The longest value fits on one line (bold digits are about 0.62 em wide).
    const longest = Math.max(...s.items.map(([v]) => String(v).length));
    const size = Math.max(28, Math.min(60, Math.floor((w - 24) / (longest * 0.62))));
    return [
      titleBox(s.title),
      ...s.items.flatMap(([v, label], i) => {
        const x = MX + i * (w + gap);
        return [
          shape('round-rect', x, 230, w, 300, th, { fill: mixColor(th.colors.accent, th.colors.bg, 0.86) }),
          text(x, 260, w, 120, v, { size, bold: true, align: 'center', valign: 'middle', color: th.colors.accent }),
          text(x + 16, 390, w - 32, 120, label, { size: 20, align: 'center' }),
        ];
      }),
    ];
  },
  /** Process: chevrons with a caption under each. items [[step, caption]…] */
  steps: (s, th) => {
    const n = s.items.length;
    const w = CW / n;
    return [
      titleBox(s.title),
      ...s.items.flatMap(([step, caption], i) => [
        shape(i === 0 ? 'pentagon' : 'chevron', MX + i * w, 250, w + (i < n - 1 ? 18 : 0), 110, th, {
          fill: mixColor(th.colors.accent, th.colors.bg, i * (0.5 / Math.max(1, n - 1))),
          text: step,
          style: { size: n > 4 ? 16 : 20, bold: true },
        }),
        text(MX + i * w + 8, 390, w - 16, 250, caption || '', { size: 17, align: 'center' }),
      ]),
    ];
  },
  /** Timeline: items [[date, label]…] on a horizontal line. */
  timeline: (s, th) => {
    const n = s.items.length;
    const step = CW / n;
    const y = 360;
    return [
      titleBox(s.title),
      { ...lineObject(MX, y, W - MX, y, th, 'arrow'), stroke: { color: th.colors.muted, width: 4, dash: 'solid' } },
      ...s.items.flatMap(([date, label], i) => {
        const cx = MX + step * i + step / 2;
        const up = i % 2 === 0;
        return [
          shape('ellipse', cx - 14, y - 14, 28, 28, th, { stroke: { color: th.colors.bg, width: 4, dash: 'solid' } }),
          text(cx - step / 2 + 6, up ? y - 140 : y + 30, step - 12, 50, date, { size: 22, bold: true, align: 'center', color: th.colors.accent, valign: up ? 'bottom' : 'top' }),
          text(cx - step / 2 + 6, up ? y - 90 : y + 80, step - 12, 70, label, { size: 16, align: 'center', valign: up ? 'bottom' : 'top' }),
        ];
      }),
    ];
  },
  /** Agenda: numbered items. */
  agenda: (s, th) => {
    const items = s.items;
    const rowH = Math.min(82, 460 / items.length);
    return [
      titleBox(s.title),
      ...items.flatMap((it, i) => {
        const y = 190 + i * rowH;
        return [
          shape('ellipse', MX, y + (rowH - 52) / 2, 52, 52, th, { text: String(i + 1), style: { size: 20, bold: true } }),
          text(MX + 76, y, CW - 76, rowH, it, { size: 24, valign: 'middle' }),
        ];
      }),
    ];
  },
  /** Cards: items [[heading, text]…] (2 to 4). */
  cards: (s, th) => {
    const n = s.items.length;
    const gap = 28;
    const w = (CW - gap * (n - 1)) / n;
    return [
      titleBox(s.title),
      ...s.items.flatMap(([head, body], i) => {
        const x = MX + i * (w + gap);
        return [
          shape('rect', x, 190, w, 8, th, { fill: i % 2 ? th.colors.accent2 : th.colors.accent }),
          shape('rect', x, 198, w, 440, th, { fill: mixColor(th.colors.text, th.colors.bg, 0.95) }),
          text(x + 12, 214, w - 24, 70, head, { size: 22, bold: true }),
          text(x + 12, 290, w - 24, 330, body, { size: 17 }),
        ];
      }),
    ];
  },
  /** Team / people: items [[name, role]…]. */
  team: (s, th) => {
    const n = s.items.length;
    const w = CW / n;
    return [
      titleBox(s.title),
      ...s.items.flatMap(([name, role], i) => {
        const cx = MX + w * i + w / 2;
        const initials = name
          .replace(/[[\]]/g, '')
          .split(/\s+/)
          .map((x) => x[0] || '')
          .join('')
          .slice(0, 2)
          .toUpperCase();
        return [
          shape('ellipse', cx - 75, 210, 150, 150, th, { fill: i % 2 ? th.colors.accent2 : th.colors.accent, text: initials, style: { size: 40, bold: true } }),
          text(cx - w / 2 + 8, 385, w - 16, 50, name, { size: 22, bold: true, align: 'center' }),
          text(cx - w / 2 + 8, 435, w - 16, 90, role, { size: 17, align: 'center', color: th.colors.muted }),
        ];
      }),
    ];
  },
  table: (s, th) => {
    const rows = s.rows;
    const t = tableObject(MX, 190, CW, rows.length, rows[0].length, th);
    t.rows = rows.map((r) => r.map((c) => ({ text: String(c) })));
    t.h = Math.min(rows.length * 52, 470);
    t.style = { size: rows.length > 7 ? 15 : 18 };
    return [titleBox(s.title), t];
  },
  chart: (s, th) => {
    const c = chartObject(MX + 40, 180, CW - 80, 480, { labels: s.labels, series: s.series, title: s.chartTitle || '' });
    c.chart = { kind: s.chart || 'bar', title: s.chartTitle || '', legend: s.series.length > 1 || s.chart === 'pie' };
    return [titleBox(s.title), c];
  },
  /** Comparison: two columns with a heading band each. */
  compare: (s, th) => {
    const col = (CW - 40) / 2;
    const side = (x, [head, items], color) => [
      shape('rect', x, 185, col, 64, th, { fill: color, text: head, style: { size: 24, bold: true } }),
      text(x + 10, 265, col - 20, 380, bullets(items), { size: 21 }),
    ];
    return [titleBox(s.title), ...side(MX, s.left, th.colors.accent), ...side(MX + col + 40, s.right, th.colors.accent2)];
  },
  /** SWOT-like 2×2 grid: items [[head, text]×4]. */
  grid: (s, th) => {
    const gw = (CW - 24) / 2;
    const gh = 225;
    const colors = [th.colors.accent, th.colors.accent2, mixColor(th.colors.accent, th.colors.text, 0.35), mixColor(th.colors.accent2, th.colors.text, 0.35)];
    return [
      titleBox(s.title),
      ...s.items.flatMap(([head, body], i) => {
        const x = MX + (i % 2) * (gw + 24);
        const y = 175 + Math.floor(i / 2) * (gh + 18);
        return [
          shape('rect', x, y, gw, gh, th, { fill: mixColor(colors[i], th.colors.bg, 0.85) }),
          shape('rect', x, y, 10, gh, th, { fill: colors[i] }),
          text(x + 24, y + 8, gw - 36, 46, head, { size: 22, bold: true }),
          text(x + 24, y + 56, gw - 36, gh - 64, body, { size: 16 }),
        ];
      }),
    ];
  },
  closing: (s, th) => [
    text(MX, 220, CW, 140, s.title, { size: 54, align: 'center', valign: 'bottom', bold: true }, 'title'),
    shape('rect', W / 2 - 60, 375, 120, 6, th, { fill: th.colors.accent }),
    text(MX, 400, CW, 160, s.subtitle || '', { size: 24, align: 'center', color: th.colors.muted }, 'subtitle'),
  ],
};

export const SLIDE_KINDS = Object.keys(KINDS);

/**
 * @param o { theme: preset name, transition: 'fade'|…, numbers }
 * @param slides [{ kind, …, notes }]
 */
export function deck(o, slides) {
  const name = o.theme || 'light';
  const preset = THEMES[name] || THEMES.light;
  const master = masterFor(name);
  const d = { size: '16:9', theme: { name, colors: { ...preset.colors }, fonts: { ...preset.fonts } }, masters: [master], slides: [], numbers: o.numbers ?? true, kept: null };
  const th = { name, colors: d.theme.colors, fonts: d.theme.fonts };
  d.slides = slides.map((s) => ({
    id: newId('s'),
    master: master.id,
    background: null,
    objects: KINDS[s.kind](s, th),
    transition: o.transition ? { type: o.transition, duration: 0.6 } : null,
    notes: s.notes || '',
  }));
  return d;
}
