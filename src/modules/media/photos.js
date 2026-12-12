/**
 * Photos from Wikimedia Commons, searched only when the user asks (privacy page, CSP).
 * Only files under a free licence that allows reuse are offered: public domain, CC0, CC BY,
 * CC BY-SA. The credit (author, licence, link to the file page) travels with the image.
 */
import { MEDIA_BASE, fold } from './library';

export const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
export const COMMONS_HOSTS = ['commons.wikimedia.org', 'thumb.wikimedia.org', 'upload.wikimedia.org'];
const CONSENT_KEY = 'eogis.photos-consent';
const PAGE = 40;
const THUMB = 330; // a standard Wikimedia thumbnail width
const INSERT_WIDTH = 1280; // standard width of the copy put in the document
const DISPLAY_MAX = 640; // width of the image in a text document, in px
// Wikimedia asks automated clients to name themselves; this names the site, not the user.
const HEADERS = { 'Api-User-Agent': 'EoGIS (https://eogis.com; support@eogis.com)' };

export const photosAllowed = () => {
  try {
    return localStorage.getItem(CONSENT_KEY) === '1';
  } catch {
    return false;
  }
};
export const allowPhotos = () => {
  try {
    localStorage.setItem(CONSENT_KEY, '1');
  } catch {
    // private browsing: asked again next time
  }
};

let words = null;
const photoWords = () => (words ??= fetch(`${MEDIA_BASE}photo-words.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

/**
 * Commons search text. French words with a known English word also search in English:
 * "chat noir" → "filetype:bitmap cat noir OR chat noir".
 */
export function photoQuery(query, dict = {}) {
  const typed = query.trim().replace(/\s+/g, ' ');
  if (!typed) return '';
  const english = typed
    .split(' ')
    .map((w) => dict[fold(w)] || w)
    .join(' ');
  return `filetype:bitmap ${english === typed ? typed : `${english} OR ${typed}`}`;
}

const FREE = /^(cc0|pd|public domain|cc[- ]by(-sa)?[- ][\d.]+|cc[- ]by(-sa)?$)/i;
export const isFreeLicence = (code = '', name = '') => FREE.test(code) || FREE.test(name);

/** Text content of the small HTML snippets Commons returns (author, description). */
export function plainText(html = '') {
  const text =
    typeof DOMParser !== 'undefined'
      ? new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body.textContent
      : html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  return text.replace(/\s+/g, ' ').trim();
}

const noTracking = (url) => (url ? url.split('?')[0] : url);

/** API pages → photos with a free licence, in the search order. */
export function parsePhotos(pages = []) {
  return [...pages]
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap((p) => {
      const ii = p.imageinfo?.[0];
      const m = ii?.extmetadata || {};
      const code = m.License?.value || '';
      const licence = m.LicenseShortName?.value || '';
      if (!ii || !/^image\/(jpeg|png|webp|gif)$/.test(ii.mime) || !isFreeLicence(code, licence)) return [];
      const name = p.title.replace(/^File:/, '');
      const title = plainText(m.ObjectName?.value) || name.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
      const author = plainText(m.Artist?.value).slice(0, 120);
      const pd = /^(cc0|pd|public domain)/i.test(code) || /^(cc0|public domain)/i.test(licence);
      return [
        {
          id: p.pageid,
          file: p.title,
          title: title.slice(0, 160),
          author,
          licence: licence || code.toUpperCase(),
          pd,
          width: ii.width,
          height: ii.height,
          thumb: noTracking(ii.thumburl || ii.url),
          page: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`,
        },
      ];
    });
}

/** "Title — Author, CC BY-SA 4.0, Wikimedia Commons" (no author named for public domain works without one). */
export function photoCredit(p) {
  return [p.title, [p.author, p.licence, 'Wikimedia Commons'].filter(Boolean).join(', ')].join(' — ');
}

const api = async (params, signal) => {
  const url = `${COMMONS_API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...params })}`;
  const res = await fetch(url, { signal, headers: HEADERS, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`Commons ${res.status}`);
  return res.json();
};

const INFO = {
  prop: 'imageinfo',
  iiprop: 'url|size|mime|extmetadata',
  iiextmetadatafilter: 'License|LicenseShortName|Artist|ObjectName',
};

/** One page of results: { photos, next } where next is the offset of the following page or null. */
export async function searchPhotos(query, { offset = 0, signal, lang = 'en' } = {}) {
  const gsrsearch = photoQuery(query, lang === 'fr' ? await photoWords() : {});
  if (!gsrsearch) return { photos: [], next: null };
  const data = await api({ generator: 'search', gsrsearch, gsrnamespace: '6', gsrlimit: String(PAGE), gsroffset: String(offset), iiurlwidth: String(THUMB), iiextmetadatalanguage: lang, ...INFO }, signal);
  return { photos: parsePhotos(data.query?.pages), next: data.continue?.gsroffset ?? null };
}

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/**
 * Downloads a copy of the photo (1280 px wide at most) into a data URL, as every image of a
 * document is stored. Returns the media object the editors insert.
 */
export async function photoMedia(p, { signal } = {}) {
  let url = p.thumb;
  if (p.width > THUMB) {
    const data = await api({ titles: p.file, prop: 'imageinfo', iiprop: 'url', iiurlwidth: String(Math.min(INSERT_WIDTH, p.width)) }, signal);
    const ii = data.query?.pages?.[0]?.imageinfo?.[0];
    url = noTracking(p.width > INSERT_WIDTH ? ii?.thumburl : ii?.url || ii?.thumburl) || url;
  }
  const res = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`Commons ${res.status}`);
  const blob = await res.blob();
  if (!/^image\/(jpeg|png|webp|gif)$/.test(blob.type)) throw new Error(`Unexpected ${blob.type}`);
  const k = Math.min(1, DISPLAY_MAX / p.width);
  const credit = photoCredit(p);
  return { photo: p, src: await toDataUrl(blob), width: Math.round(p.width * k), height: Math.round(p.height * k), label: credit, credit, link: p.page, color: null };
}

/**
 * Small JPEG copy of a photo with a white frame, for a map point (kept in the GeoJSON, so it
 * stays light: ≈ 20–50 KB).
 */
export async function framedThumbnail(src, { width = 360, frame = 8 } = {}) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const k = Math.min(1, width / img.naturalWidth);
  const w = Math.round(img.naturalWidth * k);
  const h = Math.round(img.naturalHeight * k);
  const canvas = document.createElement('canvas');
  canvas.width = w + 2 * frame;
  canvas.height = h + 2 * frame;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, frame, frame, w, h);
  return canvas.toDataURL('image/jpeg', 0.8);
}
