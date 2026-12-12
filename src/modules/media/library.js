/**
 * Media library (icons, emojis, colour icons, shapes): catalogue files built by
 * vite/mediaLibrary.js, downloaded from this site only when the panel opens.
 */

/* global __EOGIS_MEDIA__ */
export const MEDIA_BASE = typeof __EOGIS_MEDIA__ !== 'undefined' ? __EOGIS_MEDIA__ : '/assets/media-dev/';

/** Tabs of the panel, in order. `mono`: drawn in one colour the user picks. */
export const MEDIA_SETS = [
  { id: 'icons', mono: true },
  { id: 'emoji', mono: false },
  { id: 'color', mono: false },
  { id: 'shapes', mono: true },
  { id: 'photos', mono: false, remote: true }, // Wikimedia Commons, searched on request (photos.js)
];

const cache = new Map();
function getJson(path) {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(MEDIA_BASE + path).then((r) => {
        if (!r.ok) throw new Error(`media ${path}: ${r.status}`);
        return r.json();
      })
    );
    cache.get(path).catch(() => cache.delete(path));
  }
  return cache.get(path);
}

/** Lower case, no accents, single spaces (same folding as the build). */
export const fold = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const humanize = (name) => name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * Index of a set, with its items expanded.
 * @returns {Promise<{ id, w, h, mono, cats: {id, en, fr}[], items: MediaItem[] }>}
 * MediaItem: { set, name, chunk, cat, en, fr, text } (`text`: folded words searched)
 */
export async function loadSet(id) {
  const key = `set:${id}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      getJson(`${id}/index.json`).then((raw) => ({
        id,
        w: raw.w,
        h: raw.h,
        mono: raw.mono,
        cats: raw.cats.map(([cid, en, fr]) => ({ id: cid, en, fr })),
        items: raw.items.map(([name, chunk, cat, en, fr, k]) => {
          const label = en || humanize(name);
          return { set: id, name, chunk, cat, en: label, fr: fr || label, text: ` ${fold(`${name.replace(/-/g, ' ')} ${label} ${fr} ${k}`)} ` };
        }),
      }))
    );
    cache.get(key).catch(() => cache.delete(key));
  }
  return cache.get(key);
}

/** SVG bodies of one chunk of a set: { name: body }. */
export const loadChunk = (id, n) => getJson(`${id}/${n}.json`);

/** Body of one item (downloads its chunk if needed). */
export async function loadBody(item) {
  return (await loadChunk(item.set, item.chunk))[item.name] ?? null;
}

/**
 * Items matching a query (every word must start a word of the item's text) and a category.
 * Ranking: name or label starting with the query first.
 */
export function searchItems(items, query, cat = null) {
  const words = fold(query).split(' ').filter(Boolean);
  let list = cat == null ? items : items.filter((i) => i.cat === cat);
  if (!words.length) return list;
  list = list.filter((i) => words.every((w) => i.text.includes(` ${w}`)));
  const first = ` ${words[0]}`;
  const score = (i) => (` ${fold(i.name.replace(/-/g, ' '))}`.startsWith(first) || ` ${fold(i.fr)}`.startsWith(first) || ` ${fold(i.en)}`.startsWith(first) ? 0 : 1);
  return list.map((i, n) => [score(i), n, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}

/**
 * Standalone SVG document of an item.
 * Mono sets use currentColor: it is replaced by the chosen colour (office suites do not all
 * understand currentColor). `size`: largest side in px.
 */
export function buildSvg(set, item, body, { color = '#1f2937', size = 128 } = {}) {
  const k = size / Math.max(set.w, set.h);
  const w = Math.round(set.w * k);
  const h = Math.round(set.h * k);
  const inner = set.mono ? body.replace(/currentColor/g, color) : body;
  const tag = set.mono ? ` data-eogis-color="${color}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${set.w} ${set.h}" data-eogis-media="${item.set}/${item.name}"${tag}>${inner}</svg>`;
}

/**
 * Draws the PNG copy of a media item ahead of time (cached by src): saving then finds it ready,
 * even when the draft is flushed while the page is being left (no image can load then).
 */
export function warmMedia(src) {
  if (typeof document === 'undefined' || !src) return;
  import('../doc/convert/raster').then((m) => m.rasterize(src)).catch(() => {});
}

/** Decoded SVG text of a data URL (null when it is not an SVG). */
export function svgFromDataUrl(src) {
  const m = /^data:image\/svg\+xml(;charset=[^;,]+)?(;base64)?,(.*)$/s.exec(src || '');
  if (!m) return null;
  if (!m[2]) return decodeURIComponent(m[3]);
  const bin = atob(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Colour of a single-colour library item (from its data URL), else null. */
export function mediaColor(src) {
  if (!/^data:image\/svg\+xml/.test(src || '')) return null;
  const m = /data-eogis-color="(#[0-9a-fA-F]{3,8})"/.exec(svgFromDataUrl(src) || '');
  return m ? m[1] : null;
}

/** Same item in another colour (single-colour library items only; null otherwise). */
export function recolorMedia(src, color) {
  const old = mediaColor(src);
  if (!old || !/^#[0-9a-fA-F]{3,8}$/.test(color)) return null;
  const svg = svgFromDataUrl(src).split(old).join(color);
  const next = svgDataUrl(svg);
  warmMedia(next);
  return next;
}

/** UTF-8 safe base64 data URL of an SVG document. */
export function svgDataUrl(svg) {
  const bytes = new TextEncoder().encode(svg);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}

/** Thumbnail of an item for the panel (currentColor kept: the panel styles it). */
export function thumbDataUrl(set, body, color) {
  const inner = set.mono ? body.replace(/currentColor/g, color) : body;
  return svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${set.w} ${set.h}">${inner}</svg>`);
}

// ---- Recently used (kept in this browser only) ----
const RECENT_KEY = 'eogis.media-recent';
const RECENT_MAX = 24;

export function recentMedia() {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(v) ? v.filter((r) => typeof r === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberMedia(item) {
  const id = `${item.set}/${item.name}`;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentMedia().filter((r) => r !== id)].slice(0, RECENT_MAX)));
  } catch {
    // Private mode or full storage: no recent list.
  }
}
