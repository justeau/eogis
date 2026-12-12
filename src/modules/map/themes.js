/**
 * Thematic basemaps: our own styles over the OpenFreeMap vector tiles (OpenMapTiles schema)
 * the plain basemaps already use. Each one starts from an OpenFreeMap style (downloaded from
 * the same server) and keeps, removes, recolours or adds layers. No other source is contacted.
 *
 * Tile layers: boundary (admin_level 2 country … 8 municipality), transportation (class,
 * subclass, bicycle…), poi, mountain_peak, landcover, park, water, place, building…
 */

const SRC = 'openmaptiles';
const LINE = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
const NOT_MARITIME = ['!=', ['get', 'maritime'], 1];

/** Place names in the reader's language when the tiles have it. */
const nameIn = (lang) => (lang === 'fr' ? ['coalesce', ['get', 'name:fr'], ['get', 'name']] : ['coalesce', ['get', 'name_en'], ['get', 'name']]);

function relabel(layers, lang) {
  const name = nameIn(lang);
  return layers.map((l) => (l.type === 'symbol' && l.layout?.['text-field'] && l['source-layer'] !== 'transportation_name' ? { ...l, layout: { ...l.layout, 'text-field': name } } : l));
}

const byId = (style) => Object.fromEntries(style.layers.map((l) => [l.id, l]));
const paint = (layer, p) => (layer ? { ...layer, paint: { ...layer.paint, ...p } } : null);

/** Administrative boundaries, from countries to municipalities depending on the zoom. */
function boundaryLayers({ country = '#3e4c59', region = '#616e7c', county = '#7b8794', town = '#9aa5b1' } = {}) {
  const level = (min, max) => ['all', ['==', ['typeof', ['get', 'admin_level']], 'number'], ['>=', ['get', 'admin_level'], min], ['<=', ['get', 'admin_level'], max], NOT_MARITIME];
  return [
    { id: 'eogis_boundary_8', type: 'line', source: SRC, 'source-layer': 'boundary', minzoom: 9, filter: level(7, 8), layout: { 'line-join': 'round' }, paint: { 'line-color': town, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.5, 14, 1.2], 'line-dasharray': [3, 2] } },
    { id: 'eogis_boundary_6', type: 'line', source: SRC, 'source-layer': 'boundary', minzoom: 6, filter: level(5, 6), layout: { 'line-join': 'round' }, paint: { 'line-color': county, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.6, 10, 1.4], 'line-dasharray': [5, 2] } },
    { id: 'eogis_boundary_4', type: 'line', source: SRC, 'source-layer': 'boundary', minzoom: 3, filter: level(3, 4), layout: { 'line-join': 'round' }, paint: { 'line-color': region, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 8, 1.6, 12, 2.2] } },
    { id: 'eogis_boundary_2', type: 'line', source: SRC, 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], NOT_MARITIME, ['!=', ['get', 'disputed'], 1]], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': country, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 5, 1.6, 12, 3.2] } },
  ];
}

/** Limites administratives: water, boundaries and place names only. */
function admin(base, lang) {
  const L = byId(base);
  const keep = ['background', 'water', 'waterway', 'waterway_line_label', 'water_name_point_label', 'water_name_line_label', 'label_other', 'label_village', 'label_town', 'label_state', 'label_city', 'label_city_capital', 'label_country_3', 'label_country_2', 'label_country_1'];
  const layers = [];
  for (const id of keep) {
    let l = L[id];
    if (!l) continue;
    if (id === 'background') l = paint(l, { 'background-color': '#f8f8f6' });
    if (id === 'water') l = paint(l, { 'fill-color': '#d3e3ec' });
    if (id === 'waterway') l = paint(l, { 'line-color': '#c3d6e2' });
    if (id === 'waterway_line_label') layers.push(...boundaryLayers());
    layers.push(l);
  }
  return { ...base, layers: relabel(layers, lang) };
}

/** Hiking and nature: paths and tracks stand out, woods, parks and summits. */
function outdoors(base, lang) {
  const drop = new Set(['building-3d', 'poi_r20', 'poi_r7', 'poi_r1', 'road_one_way_arrow', 'road_one_way_arrow_opposite']);
  const name = nameIn(lang);
  const layers = [];
  for (const l of base.layers) {
    if (drop.has(l.id)) continue;
    if (l.id === 'landcover_wood') layers.push(paint(l, { 'fill-color': '#9fcf8a', 'fill-opacity': 0.55 }));
    else if (l.id === 'park') layers.push(paint(l, { 'fill-color': '#d4ecc4', 'fill-opacity': 0.6 }));
    else if (l.id === 'road_path_pedestrian' || l.id === 'bridge_path_pedestrian' || l.id === 'tunnel_path_pedestrian') {
      layers.push({ ...paint(l, { 'line-color': '#c2410c', 'line-dasharray': [2, 1.2], 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 15, 2, 20, 6] }), minzoom: 12 });
    } else if (l.id === 'road_service_track') {
      layers.push(l);
      layers.push({ id: 'eogis_track', type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: 11, filter: ['all', LINE, ['==', ['get', 'class'], 'track']], layout: { 'line-join': 'round' }, paint: { 'line-color': '#92400e', 'line-dasharray': [3, 1.5], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 15, 1.8, 20, 5] } });
    } else layers.push(l);
    if (l.id === 'water_name_line_label') {
      layers.push({
        id: 'eogis_peak',
        type: 'symbol',
        source: SRC,
        'source-layer': 'mountain_peak',
        minzoom: 9,
        filter: ['match', ['get', 'class'], ['peak', 'volcano'], true, false],
        layout: { 'text-field': ['concat', '▲ ', ['coalesce', name, ''], ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], '']], 'text-font': ['Noto Sans Italic'], 'text-size': 11, 'text-anchor': 'top', 'text-max-width': 8 },
        paint: { 'text-color': '#5b3a1a', 'text-halo-color': '#ffffff', 'text-halo-width': 1.2 },
      });
    }
  }
  return { ...base, layers: relabel(layers, lang) };
}

/** Shops and business: shops, restaurants and services, buildings and street names. */
function business(base, lang, extra) {
  const pois = ['poi_r1', 'poi_r7', 'poi_r20', 'poi_transit'].map((id) => extra[id]).filter(Boolean);
  const minzoom = { poi_r1: 13.5, poi_r7: 14.5, poi_r20: 15.5, poi_transit: 13 };
  const layers = [];
  for (const l of base.layers) {
    if (l.id === 'building') layers.push(paint(l, { 'fill-color': '#e4dfd6', 'fill-outline-color': '#cfc7ba' }));
    else layers.push(l);
    if (l.id === 'highway-shield-non-us') {
      for (const p of pois) layers.push({ ...p, minzoom: minzoom[p.id], paint: { ...p.paint, 'text-color': p.id === 'poi_transit' ? '#2e5a80' : '#7c2d12' } });
    }
  }
  return { ...base, layers: relabel(layers, lang) };
}

/** Mobility: road hierarchy, railways, cycle paths, stations and stops. */
function mobility(base, lang, extra) {
  const L = byId(base);
  const recolor = {
    highway_motorway_inner: { 'line-color': '#e8590c' },
    highway_motorway_bridge_inner: { 'line-color': '#e8590c' },
    highway_motorway_subtle: { 'line-color': '#f4a261' },
    highway_major_inner: { 'line-color': '#f6c453' },
    highway_major_subtle: { 'line-color': '#f6d58a' },
    railway: { 'line-color': '#6741d9' },
    railway_transit: { 'line-color': '#9775fa' },
  };
  const layers = [];
  for (const l of base.layers) {
    layers.push(recolor[l.id] ? paint(l, recolor[l.id]) : l);
    if (l.id === 'railway_dashline') {
      layers.push({
        id: 'eogis_cycleway',
        type: 'line',
        source: SRC,
        'source-layer': 'transportation',
        minzoom: 11,
        filter: ['all', LINE, ['any', ['==', ['get', 'subclass'], 'cycleway'], ['==', ['get', 'bicycle'], 'designated']]],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#2b8a3e', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 15, 2.5, 20, 6] },
      });
      layers.push({ id: 'eogis_rail_low', type: 'line', source: SRC, 'source-layer': 'transportation', minzoom: 6, maxzoom: 13, filter: ['all', LINE, ['==', ['get', 'class'], 'rail'], ['!', ['has', 'service']]], paint: { 'line-color': '#6741d9', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 12, 1.6] } });
    }
  }
  if (extra.poi_transit && L['label_other']) {
    const i = layers.findIndex((l) => l.id === 'label_other');
    layers.splice(i, 0, { ...extra.poi_transit, minzoom: 12 });
  }
  return { ...base, layers: relabel(layers, lang) };
}

/** Theme → [OpenFreeMap style it starts from, transform]. `extra`: layers borrowed from Liberty. */
export const THEMES = {
  admin: { base: 'positron', build: admin },
  outdoors: { base: 'liberty', build: outdoors },
  business: { base: 'positron', build: business, borrow: true },
  mobility: { base: 'positron', build: mobility, borrow: true },
};

/**
 * @param theme key of THEMES
 * @param base the OpenFreeMap style JSON
 * @param o { lang, liberty } liberty: the Liberty style JSON when the theme borrows its POI layers
 */
export function themedStyle(theme, base, { lang = 'en', liberty = null } = {}) {
  const def = THEMES[theme];
  if (!def) throw new Error(`unknown map theme ${theme}`);
  const extra = liberty ? byId(liberty) : {};
  const out = def.build(structuredClone(base), lang, extra);
  return { ...out, name: `EoGIS ${theme}` };
}
