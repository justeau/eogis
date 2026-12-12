/**
 * Address search with Nominatim (OpenStreetMap Foundation).
 * Usage policy: at most 1 request per second, no autocomplete, identify the app (Referer).
 * Requests are queued, and results cached for the session.
 */
const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const MIN_INTERVAL = 1100;

const cache = new Map();
let last = 0;
let queue = Promise.resolve();

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

/** @returns {Promise<Array<{ name, lat, lon, bbox: [w, s, e, n] | null, type }>>} */
export function geocode(query, { lang = 'fr', limit = 5, signal } = {}) {
  const q = query.trim();
  const key = `${lang}|${limit}|${q.toLowerCase()}`;
  if (!q) return Promise.resolve([]);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  const run = async () => {
    const delay = last + MIN_INTERVAL - Date.now();
    if (delay > 0) await wait(delay, signal);
    last = Date.now();
    const url = `${ENDPOINT}?${new URLSearchParams({ q, format: 'jsonv2', limit: String(limit), 'accept-language': lang })}`;
    const res = await fetch(url, { signal, referrerPolicy: 'strict-origin', credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const out = data.map((r) => ({
      name: r.display_name,
      lat: Number(r.lat),
      lon: Number(r.lon),
      type: r.type,
      bbox: r.boundingbox ? [Number(r.boundingbox[2]), Number(r.boundingbox[0]), Number(r.boundingbox[3]), Number(r.boundingbox[1])] : null,
    }));
    cache.set(key, out);
    return out;
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}
