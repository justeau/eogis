/**
 * GeoJSON documents. The file stays the source of truth: features the user does not touch
 * are written back exactly as read (same members, same coordinates, same order).
 */

export const EOGIS_VERSION = 1;
const PRECISION = 7; // ~1 cm: coordinates written for drawn or edited geometries

export class GeoJsonError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // 'invalid-json' | 'not-geojson'
  }
}

let seq = 0;
export const newUid = () => `f${++seq}`;

/** Wrap a feature for the store: stable uid + the plain GeoJSON object. */
export const item = (feature) => ({ uid: newUid(), feature });

const GEOMETRY_TYPES = ['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon', 'GeometryCollection'];

/**
 * Parse text into { root, items, eogis, compact }.
 * `root` keeps every top-level member except `features` and `eogis` (written back as is).
 */
export function parseGeoJson(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return { root: { type: 'FeatureCollection' }, items: [], eogis: null, compact: false };
  let data;
  try {
    data = JSON.parse(trimmed);
  } catch {
    throw new GeoJsonError('invalid-json');
  }
  let root;
  let features;
  if (data?.type === 'FeatureCollection' && Array.isArray(data.features)) {
    ({ features, ...root } = data);
  } else if (data?.type === 'Feature') {
    root = { type: 'FeatureCollection' };
    features = [data];
  } else if (GEOMETRY_TYPES.includes(data?.type)) {
    root = { type: 'FeatureCollection' };
    features = [{ type: 'Feature', properties: {}, geometry: data }];
  } else throw new GeoJsonError('not-geojson');
  const { eogis = null, ...rest } = root;
  // A file written on one line stays on one line.
  const compact = !/^\{\s*\n/.test(trimmed) && trimmed.length > 2000;
  return { root: rest, items: features.filter((f) => f && f.type === 'Feature').map(item), eogis, compact };
}

/** Serialize the document. `eogis` (map state) goes last so other tools show the data first. */
export function serializeGeoJson({ root, items, eogis, compact }) {
  const out = { ...root, type: 'FeatureCollection', features: items.map((i) => i.feature) };
  if (eogis) out.eogis = { version: EOGIS_VERSION, ...eogis };
  return `${JSON.stringify(out, null, compact ? undefined : 2)}\n`;
}

/** Round coordinates of a geometry written by EoGIS. */
export function roundGeometry(geometry) {
  const f = 10 ** PRECISION;
  const round = (c) => (typeof c[0] === 'number' ? c.map((v) => Math.round(v * f) / f) : c.map(round));
  if (!geometry) return geometry;
  if (geometry.type === 'GeometryCollection') return { ...geometry, geometries: geometry.geometries.map(roundGeometry) };
  return { ...geometry, coordinates: round(geometry.coordinates) };
}

/** Property names used across features (style members excluded), in order of first appearance. */
export const STYLE_KEYS = new Set([
  'marker-color',
  'marker-size',
  'marker-symbol',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'fill',
  'fill-opacity',
]);

const HIDDEN_KEYS = new Set(['eogis-label', 'eogis-text', 'eogis-icon', 'eogis-icon-name', 'eogis-photo', 'eogis-photo-credit', 'eogis-photo-link', 'eogis-photo-show']);

export function attributeNames(items, { withStyle = false } = {}) {
  const names = new Set();
  for (const { feature } of items) {
    for (const k of Object.keys(feature.properties || {})) if ((withStyle || !STYLE_KEYS.has(k)) && !HIDDEN_KEYS.has(k)) names.add(k);
  }
  return [...names];
}

/** Attributes whose non-empty values are all numbers (or numeric strings). */
export function numericAttributes(items) {
  return attributeNames(items).filter((name) => {
    let seen = 0;
    for (const { feature } of items) {
      const v = feature.properties?.[name];
      if (v == null || v === '') continue;
      if (toNumber(v) == null) return false;
      seen += 1;
    }
    return seen > 0;
  });
}

export function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/\s/g, '');
  if (!/^[+-]?(\d+([.,]\d*)?|[.,]\d+)([eE][+-]?\d+)?$/.test(s)) return null;
  return Number(s.replace(',', '.'));
}

export const geometryKind = (geometry) => {
  const t = geometry?.type || '';
  if (t.includes('Point')) return 'point';
  if (t.includes('LineString')) return 'line';
  if (t.includes('Polygon')) return 'polygon';
  return 'other';
};
