/**
 * Markdown presentation (Marp) → presentation model. Each slide's first heading
 * becomes its title; lists and paragraphs its body; images, tables and map blocks become
 * objects. The layout of the slide (title, two columns, background image, map) is kept.
 */
import { Editor } from '@tiptap/core';
import { docExtensions } from '../../doc/extensions';
import { parseDeck } from './marp';
import { imageSize } from './imageSize';
import { THEMES, bulletDoc, imageObject, layoutObjects, mapObject, masterFor, sizeOf, tableObject, textDoc } from './deck';

let parser = null;
function toJson(md) {
  parser ??= new Editor({ extensions: docExtensions(), injectCSS: false, editable: false });
  parser.commands.setContent(md || '', { contentType: 'markdown', emitUpdate: false });
  return parser.getJSON();
}

const KEEP_MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'link', 'textStyle', 'highlight', 'superscript', 'subscript']);

/** Inline content with only the marks a slide text box knows (code becomes plain). */
const cleanInline = (nodes = []) =>
  nodes
    .filter((n) => n.type === 'text' || n.type === 'hardBreak')
    .map((n) => (n.marks ? { ...n, marks: n.marks.filter((m) => KEEP_MARKS.has(m.type)) } : n))
    .map((n) => (n.marks && !n.marks.length ? { type: n.type, text: n.text } : n));

const plain = (n) => (n.content || []).map((c) => (c.type === 'text' ? c.text : c.content ? plain(c) : '')).join('');

/** Body blocks → text box blocks (paragraphs and lists). */
function bodyBlocks(nodes) {
  const out = [];
  for (const n of nodes) {
    if (n.type === 'paragraph' || n.type === 'heading') out.push({ type: 'paragraph', ...(n.attrs?.textAlign && n.attrs.textAlign !== 'left' ? { attrs: { textAlign: n.attrs.textAlign } } : {}), ...(cleanInline(n.content).length ? { content: cleanInline(n.content) } : {}) });
    else if (n.type === 'bulletList' || n.type === 'orderedList' || n.type === 'taskList') out.push({ type: n.type === 'orderedList' ? 'orderedList' : 'bulletList', content: (n.content || []).map((li) => ({ type: 'listItem', content: bodyBlocks(li.content || []) })) });
    else if (n.type === 'blockquote') out.push(...bodyBlocks(n.content || []));
    else if (n.type === 'codeBlock') for (const line of plain(n).split('\n')) out.push({ type: 'paragraph', ...(line ? { content: [{ type: 'text', text: line }] } : {}) });
  }
  return out;
}

function tableFrom(n, x, y, w, theme) {
  const rows = (n.content || []).map((row) => (row.content || []).map((cell) => ({ text: (cell.content || []).map(plain).join('\n') })));
  const cols = Math.max(1, ...rows.map((r) => r.length));
  rows.forEach((r) => {
    while (r.length < cols) r.push({ text: '' });
  });
  const t = tableObject(x, y, w, rows.length, cols, theme);
  t.rows = rows;
  t.header = (n.content?.[0]?.content || []).some((c) => c.type === 'tableHeader');
  t.h = Math.min(rows.length * 48, 720);
  return t;
}

/** @returns presentation model */
export function deckFromMarp(text) {
  const m = parseDeck(text);
  const name = m.theme === 'dark' ? 'dark' : m.theme === 'contrast' ? 'contrast' : 'light';
  const preset = THEMES[name];
  const deck = { size: '16:9', theme: { name, colors: { ...preset.colors, accent: m.accent || preset.colors.accent }, fonts: { ...preset.fonts } }, masters: [masterFor(name)], slides: [], numbers: m.paginate, kept: null };
  const { w, h } = sizeOf(deck);
  const theme = { colors: deck.theme.colors, fonts: deck.theme.fonts };
  for (const s of m.slides) {
    const json = toJson(s.md);
    const nodes = json.content || [];
    const layout = s.layout === 'title' ? 'title' : s.layout === 'two-columns' ? 'two-columns' : 'content';
    const objects = layoutObjects(layout, deck);
    const headIdx = nodes.findIndex((n) => n.type === 'heading');
    const title = headIdx >= 0 ? nodes[headIdx] : null;
    const rest = nodes.filter((_, i) => i !== headIdx);
    const extra = [];
    let background = null;
    const body = [];
    for (const n of rest) {
      if (n.type === 'image' || (n.type === 'paragraph' && n.content?.length === 1 && n.content[0].type === 'image')) {
        const img = n.type === 'image' ? n : n.content[0];
        if (/^bg\b/.test(img.attrs?.alt || '') || s.layout === 'image') background = { type: 'image', src: img.attrs.src };
        else extra.push(img);
      } else if (n.type === 'table' || n.type === 'eogisMap') extra.push(n);
      else body.push(n);
    }
    if (title) objects[0].doc = textDoc({ type: 'paragraph', content: cleanInline(title.content) });
    const blocks = bodyBlocks(body);
    if (layout === 'title') {
      if (blocks.length) objects[1].doc = { type: 'doc', content: blocks };
      else objects.pop();
    } else if (layout === 'two-columns') {
      const half = Math.ceil(blocks.length / 2);
      objects[1].doc = blocks.length ? { type: 'doc', content: blocks.slice(0, half) } : bulletDoc(['']);
      objects[2].doc = blocks.length > half ? { type: 'doc', content: blocks.slice(half) } : bulletDoc(['']);
    } else if (blocks.length) objects[1].doc = { type: 'doc', content: blocks };
    else if (extra.length) objects.pop();
    // Pictures, tables and maps go under the text, side by side.
    if (extra.length) {
      const top = blocks.length && layout !== 'title' ? h * 0.55 : h * 0.26;
      const area = { x: w * 0.06, y: top, w: w * 0.88, h: h * 0.94 - top };
      if (blocks.length && layout !== 'title') objects[1].h = Math.max(60, top - objects[1].y - 10);
      const cw = (area.w - (extra.length - 1) * 20) / extra.length;
      extra.forEach((n, i) => {
        const x = area.x + i * (cw + 20);
        if (n.type === 'table') objects.push(tableFrom(n, x, area.y, cw, theme));
        else if (n.type === 'eogisMap') objects.push(mapObject(n.attrs.src, x, area.y, cw, area.h, n.attrs.alt || '', n.attrs.data || null));
        else objects.push(imageObject(n.attrs.src, x, area.y, cw, area.h, n.attrs.alt || ''));
      });
    }
    if (s.layout === 'image' && !background) background = null;
    deck.slides.push({ id: s.id, master: deck.masters[0].id, background, objects, transition: null, notes: s.notes || '' });
  }
  return deck;
}

export { imageSize };

/** Pictures and maps shrunk to their proportions inside their box (centred). */
export async function fitPictures(deck) {
  const fit = async (o) => {
    if (o.type !== 'image' && o.type !== 'map') return o;
    const n = await imageSize(o.src);
    if (!n?.w || !n?.h) return o;
    const k = Math.min(o.w / n.w, o.h / n.h);
    const w = Math.round(n.w * k);
    const h = Math.round(n.h * k);
    return { ...o, x: Math.round(o.x + (o.w - w) / 2), y: Math.round(o.y + (o.h - h) / 2), w, h };
  };
  const slides = await Promise.all(deck.slides.map(async (s) => ({ ...s, objects: await Promise.all(s.objects.map(fit)) })));
  return { ...deck, slides };
}
