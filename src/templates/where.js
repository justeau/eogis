/**
 * Where a map template opens: a continent, a country, and a spot in it for the local scales.
 * The visitor's country is guessed without any request: from the browser's time zone
 * ("Africa/Abidjan" → Côte d'Ivoire, at Abidjan), else from its language ("en-AU" → Australia).
 * Data: src/templates/data/places.json (Natural Earth and the IANA time zone database,
 * both public domain; scripts/build-boundaries.py).
 */

export const CONTINENTS = ['africa', 'americas', 'asia', 'europe', 'oceania'];

/** Default view of each continent (Web Mercator: high latitudes look larger). */
export const CONTINENT_VIEWS = {
  africa: { center: [18, 2], zoom: 3.2 },
  americas: { center: [-80, 12], zoom: 2.4 },
  asia: { center: [90, 32], zoom: 2.9 },
  europe: { center: [12, 52], zoom: 3.8 },
  oceania: { center: [150, -22], zoom: 3.1 },
};

// Natural Earth continents → ours; its "Seven seas" and unnamed territories by code.
const NE_CONTINENT = { Africa: 'africa', Europe: 'europe', Asia: 'asia', Oceania: 'oceania', 'North America': 'americas', 'South America': 'americas' };

let places = null;
/** { countries: { ISO2: { fr, en, continent, bbox, capital?, regions? } }, zones: { tz: [ISO2, lon, lat] } } */
export function loadPlaces() {
  places ??= import('./data/places.json').then((m) => m.default);
  return places;
}

/** The continent of a feature of countries.json. */
export function continentOf(props, data) {
  return data?.countries[props.iso2]?.continent || NE_CONTINENT[props.continent] || null;
}

/**
 * The visitor's country, or null.
 * @param data places.json
 * @param env { timeZone, languages } (the browser's by default)
 */
export function guessCountry(data, env = browserEnv()) {
  const zone = data.zones[env.timeZone];
  if (zone) return zone[0];
  for (const tag of env.languages || []) {
    const region = /^[a-z]{2,3}-([A-Z]{2})\b/i.exec(tag)?.[1]?.toUpperCase();
    if (region && data.countries[region]) return region;
  }
  return null;
}

function browserEnv() {
  let timeZone = '';
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {}
  return { timeZone, languages: typeof navigator !== 'undefined' ? navigator.languages : [] };
}

/** The spot of a country for the local scales: the visitor's time zone city if it is there, else the capital. */
export function spotOf(data, iso, env = browserEnv()) {
  const zone = data.zones[env.timeZone];
  if (zone && zone[0] === iso) return [zone[1], zone[2]];
  const c = data.countries[iso];
  if (!c) return null;
  if (c.capital) return c.capital;
  return [(c.bbox[0] + c.bbox[2]) / 2, (c.bbox[1] + c.bbox[3]) / 2];
}

const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));

/** Centre and zoom that fit an extent [w, s, e, n] in a map of about 1100 × 650 pixels. */
export function fitView([w, s, e, n], width = 1100, height = 650) {
  const fx = Math.max((e - w) / 360, 1e-6);
  const fy = Math.max((mercY(n) - mercY(s)) / (2 * Math.PI), 1e-6);
  const zoom = Math.log2(Math.min(width / (256 * fx), height / (256 * fy))) - 0.15;
  const cy = (Math.atan(Math.exp((mercY(n) + mercY(s)) / 2)) * 360) / Math.PI - 90;
  return { center: [Math.round(((w + e) / 2) * 1000) / 1000, Math.round(cy * 1000) / 1000], zoom: Math.round(Math.min(zoom, 12) * 10) / 10 };
}

/** Countries of a continent (or all), sorted by name in the language. */
export function countryList(data, lang, continent = null) {
  return Object.entries(data.countries)
    .filter(([, c]) => !continent || c.continent === continent)
    .map(([iso, c]) => ({ iso, name: c[lang === 'fr' ? 'fr' : 'en'], continent: c.continent, regions: c.regions || 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
}

// ---- The choice made in the gallery, kept in this browser ----

const KEY = 'eogis.map-place';

export function savedPlace() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && typeof v === 'object') return { continent: v.continent || null, country: v.country || null };
  } catch {}
  return null;
}

export function savePlace(place) {
  try {
    localStorage.setItem(KEY, JSON.stringify(place));
  } catch {}
}
