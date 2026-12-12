/**
 * KML, GPX and CSV ↔ GeoJSON items. OpenLayers formats are loaded on demand.
 */
import GeoJSON from 'ol/format/GeoJSON';
import { attributeNames, geometryKind, item, roundGeometry, toNumber } from './geojson';
import { parseCsv } from '../../sheet/model/csv';
import { buildKmz, openKmz, styleGpx, styleKml } from './kml';

const loadOl = () =>
  Promise.all([import('ol/format/KML'), import('ol/format/GPX')]).then(([k, x]) => ({
    GeoJSON,
    KML: k.default,
    GPX: x.default,
  }));

const toHex = (c) => {
  if (!c) return null;
  if (typeof c === 'string') return c.startsWith('#') ? c.slice(0, 7) : null;
  const [r, g, b] = c;
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
};

const isDefaultWhite = (c) => Array.isArray(c) && c[0] === 255 && c[1] === 255 && c[2] === 255 && (c[3] == null || c[3] === 1);

/** simplestyle members from an OpenLayers style read from KML (OpenLayers' white defaults ignored). */
function styleProps(olFeature) {
  const kind = olFeature.getGeometry()?.getType() || '';
  if (kind.includes('Point')) return {};
  let style = olFeature.getStyle();
  if (typeof style === 'function') style = style(olFeature, 1);
  if (Array.isArray(style)) style = style[0];
  if (!style) return {};
  const out = {};
  const stroke = style.getStroke?.();
  const fill = style.getFill?.();
  if (stroke?.getColor() && !(isDefaultWhite(stroke.getColor()) && (stroke.getWidth() ?? 1) === 1)) {
    out.stroke = toHex(stroke.getColor());
    const c = stroke.getColor();
    if (Array.isArray(c) && c[3] != null && c[3] < 1) out['stroke-opacity'] = c[3];
    if (stroke.getWidth()) out['stroke-width'] = stroke.getWidth();
  }
  if (kind.includes('Polygon') && fill?.getColor() && !isDefaultWhite(fill.getColor())) {
    out.fill = toHex(fill.getColor());
    const c = fill.getColor();
    if (Array.isArray(c) && c[3] != null) out['fill-opacity'] = c[3];
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v != null));
}

const BOOLEAN_KEYS = ['eogis-label', 'eogis-text', 'eogis-photo-show'];

function fromOl(olFeatures, GeoJSON, { styles = false } = {}) {
  const fmt = new GeoJSON();
  return olFeatures
    .filter((f) => f.getGeometry())
    .map((f) => {
      const obj = fmt.writeFeatureObject(f);
      const props = { ...(obj.properties || {}) };
      for (const k of Object.keys(props)) if (props[k] == null || typeof props[k] === 'object' || k === 'styleUrl') delete props[k];
      if (props.name != null && props.title == null) props.title = String(props.name);
      // ExtendedData values are text: the EoGIS switches become booleans again.
      for (const k of BOOLEAN_KEYS) if (props[k] === 'true' || props[k] === 'false') props[k] = props[k] === 'true';
      if (styles) Object.assign(props, styleProps(f));
      return item({ type: 'Feature', properties: props, geometry: roundGeometry(obj.geometry) });
    });
}

export async function readKml(text) {
  const { GeoJSON, KML } = await loadOl();
  return fromOl(new KML({ extractStyles: true, showPointNames: false }).readFeatures(text), GeoJSON, { styles: true });
}

/** KMZ (zipped KML with its pictures): photos of points written by EoGIS come back. */
export async function readKmz(bytes) {
  const { kml, photo } = openKmz(bytes);
  const items = await readKml(kml);
  for (const it of items) {
    const p = it.feature.properties;
    const path = p['eogis-photo-file'];
    if (typeof path !== 'string') continue;
    const url = photo(path);
    if (url) p['eogis-photo'] = url;
    delete p['eogis-photo-file'];
  }
  return items;
}

export async function readGpx(text) {
  const { GeoJSON, GPX } = await loadOl();
  return fromOl(new GPX().readFeatures(text), GeoJSON);
}

const LAT = /^(lat|latitude|y|lat_dd|ylat)$/i;
const LON = /^(lon|lng|long|longitude|x|lon_dd|xlon)$/i;
const ADDRESS = /^(adresse|address|addr|adr|full_address|adresse_complete|lieu|location)$/i;

/** Columns of a CSV: { header, rows, lat, lon, address } (indices or -1). */
export function analyzeCsv(text) {
  const { rows } = parseCsv(text);
  const header = (rows[0] || []).map((h) => String(h).trim());
  const find = (re) => header.findIndex((h) => re.test(h));
  return { header, rows: rows.slice(1).filter((r) => r.some((v) => v !== '')), lat: find(LAT), lon: find(LON), address: find(ADDRESS) };
}

const propsOf = (header, row, skip) => {
  const props = {};
  header.forEach((h, i) => {
    if (skip.includes(i) || !h) return;
    const v = row[i] ?? '';
    const n = toNumber(v);
    props[h] = n != null && !/^0\d/.test(v.trim()) ? n : v;
  });
  return props;
};

/** CSV with coordinate columns → points. Rows without valid coordinates are counted, not imported. */
export function readCsvPoints({ header, rows, lat, lon }) {
  const items = [];
  let skipped = 0;
  for (const row of rows) {
    const y = toNumber(row[lat]);
    const x = toNumber(row[lon]);
    if (y == null || x == null || Math.abs(y) > 90 || Math.abs(x) > 180) {
      skipped += 1;
      continue;
    }
    items.push(item({ type: 'Feature', properties: propsOf(header, row, [lat, lon]), geometry: { type: 'Point', coordinates: [x, y] } }));
  }
  return { items, skipped };
}

/** CSV rows with an address column → points, geocoded one by one (Nominatim: 1 request/s). */
export async function geocodeCsv({ header, rows, address }, geocode, { onProgress, signal } = {}) {
  const items = [];
  let skipped = 0;
  for (let i = 0; i < rows.length; i += 1) {
    if (signal?.aborted) break;
    const q = String(rows[i][address] || '').trim();
    const hit = q ? (await geocode(q, { limit: 1, signal }))[0] : null;
    if (hit) items.push(item({ type: 'Feature', properties: propsOf(header, rows[i], []), geometry: { type: 'Point', coordinates: [hit.lon, hit.lat] } }));
    else skipped += 1;
    onProgress?.(i + 1, rows.length);
  }
  return { items, skipped };
}

async function olFeatures(items) {
  const ol = await loadOl();
  const features = new ol.GeoJSON().readFeatures({ type: 'FeatureCollection', features: items.map((i) => i.feature) });
  for (const f of features) if (f.get('title') != null && f.get('name') == null) f.set('name', f.get('title'));
  return { ol, features };
}

/**
 * GeoJSON items → KML or GPX text, with the map's styles (export, and files opened in those formats).
 * @param opts.themeColorOf (uid) → colour of the thematic map, or null
 */
export async function writeFormat(ext, items, { themeColorOf = null, iconHref = null, photoHref = null } = {}) {
  const { ol, features } = await olFeatures(items);
  if (ext === 'kml') return styleKml(new ol.KML().writeFeatures(features), items, { themeColorOf, iconHref, photoHref });
  const keep = features.map((f) => /^(Point|LineString|MultiLineString)$/.test(f.getGeometry()?.getType() || ''));
  return styleGpx(
    new ol.GPX().writeFeatures(features.filter((f, i) => keep[i])),
    items
  );
}

/**
 * GeoJSON items → KMZ bytes: the KML, each point drawn as on the map, and the photos.
 * @param renderPoint async (style, colour) → PNG bytes (drawn in the browser)
 */
export function writeKmz(items, { renderPoint, themeColorOf = null }) {
  return buildKmz(items, { renderPoint, themeColorOf, writeKml: (opts) => writeFormat('kml', items, opts) });
}

/** A point representing a geometry: itself, the middle of a line, a point inside a polygon. */
function representativePoint(geom) {
  const type = geom.getType();
  if (type === 'Point') return geom.getCoordinates();
  if (type === 'MultiPoint') return geom.getPoint(0).getCoordinates();
  if (type === 'LineString') return geom.getCoordinateAt(0.5);
  if (type === 'MultiLineString') return geom.getLineString(0).getCoordinateAt(0.5);
  if (type === 'Polygon') return geom.getInteriorPoint().getCoordinates().slice(0, 2);
  if (type === 'MultiPolygon') {
    // the largest polygon
    const polys = geom.getPolygons();
    const big = polys.reduce((a, b) => (b.getArea() > a.getArea() ? b : a), polys[0]);
    return big.getInteriorPoint().getCoordinates().slice(0, 2);
  }
  const e = geom.getExtent();
  return [(e[0] + e[2]) / 2, (e[1] + e[3]) / 2];
}

/**
 * CSV for spreadsheets: one row per object, its attributes, its geometry type and
 * longitude/latitude (the point itself, or a representative point for lines and areas).
 */
export async function writeCsv(items, { typeLabels = {} } = {}) {
  const [{ GeoJSON }, { default: Papa }] = await Promise.all([loadOl(), import('papaparse')]);
  const fmt = new GeoJSON();
  const names = attributeNames(items);
  const header = [...names, 'geometry', 'longitude', 'latitude'];
  const rows = items.map(({ feature }) => {
    const props = feature.properties || {};
    let lon = '';
    let lat = '';
    if (feature.geometry) {
      const [x, y] = representativePoint(fmt.readGeometry(feature.geometry));
      lon = Math.round(x * 1e7) / 1e7;
      lat = Math.round(y * 1e7) / 1e7;
    }
    const kind = geometryKind(feature.geometry);
    return [...names.map((n) => (props[n] == null ? '' : typeof props[n] === 'object' ? JSON.stringify(props[n]) : props[n])), typeLabels[kind] || kind, lon, lat];
  });
  return Papa.unparse([header, ...rows], { newline: '\r\n' });
}
