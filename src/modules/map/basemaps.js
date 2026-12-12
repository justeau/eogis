/**
 * Basemaps. Only free sources without account, key or contractual quota.
 * No Esri, no CARTO. Each domain is listed on /privacy and allowed in the CSP.
 */
import TileLayer from 'ol/layer/Tile';
import XYZ from 'ol/source/XYZ';
import OSM from 'ol/source/OSM';
import LayerGroup from 'ol/layer/Group';

const OFM = 'https://tiles.openfreemap.org/styles/';
const OSM_ATTR = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">contributeurs OpenStreetMap</a>';
const OFM_ATTR = `<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> ${OSM_ATTR}`;
const IGN_ATTR = '© <a href="https://geoservices.ign.fr/" target="_blank" rel="noopener">IGN – Géoplateforme</a>';
const EOX_ATTR = '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)';
const GIBS_ATTR = 'NASA Blue Marble, <a href="https://www.earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a>';

const ign = (layer, format) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&FORMAT=${format}&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;

/** id → definition. `group` orders the picker. */
export const BASEMAPS = {
  auto: { group: 'plan', vector: true, auto: true },
  positron: { group: 'plan', vector: true, style: `${OFM}positron`, attribution: OFM_ATTR },
  dark: { group: 'plan', vector: true, style: `${OFM}dark`, attribution: OFM_ATTR, dark: true },
  liberty: { group: 'plan', vector: true, style: `${OFM}liberty`, attribution: OFM_ATTR },
  osm: { group: 'plan', attribution: OSM_ATTR },
  // Thematic styles of ours over the same OpenFreeMap tiles (themes.js).
  admin: { group: 'themes', vector: true, theme: 'admin', attribution: OFM_ATTR },
  outdoors: { group: 'themes', vector: true, theme: 'outdoors', attribution: OFM_ATTR },
  business: { group: 'themes', vector: true, theme: 'business', attribution: OFM_ATTR },
  mobility: { group: 'themes', vector: true, theme: 'mobility', attribution: OFM_ATTR },
  'ign-plan': { group: 'france', url: ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'), attribution: IGN_ATTR, maxZoom: 19 },
  'ign-ortho': { group: 'imagery', url: ign('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'), attribution: IGN_ATTR, maxZoom: 19, imagery: true },
  // Worldwide, 10 m per pixel; free for non-commercial use with this credit (s2maps.eu, CC BY-NC-SA 4.0).
  s2cloudless: {
    group: 'imagery',
    url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg',
    attribution: EOX_ATTR,
    maxZoom: 14,
    imagery: true,
  },
  'blue-marble': {
    group: 'imagery',
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
    attribution: GIBS_ATTR,
    maxZoom: 8,
    imagery: true,
  },
  none: { group: 'none' },
};

export const BASEMAP_ORDER = ['auto', 'positron', 'dark', 'liberty', 'osm', 'admin', 'outdoors', 'business', 'mobility', 'ign-plan', 's2cloudless', 'ign-ortho', 'blue-marble', 'none'];

const ofmStyles = {};
const ofmStyle = (name) => (ofmStyles[name] ??= fetch(`${OFM}${name}`, { credentials: 'omit' }).then((r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}));

/** A thematic style object (themes.js), with place names in the page's language. */
async function themedStyleFor(theme) {
  const { THEMES, themedStyle } = await import('./themes');
  const def = THEMES[theme];
  const [base, liberty] = await Promise.all([ofmStyle(def.base), def.borrow ? ofmStyle('liberty') : null]);
  return themedStyle(theme, base, { lang: document.documentElement.lang || 'en', liberty });
}

/** "auto" follows the UI theme. */
export const resolveBasemap = (id, dark) => {
  if (!BASEMAPS[id]) return dark ? 'dark' : 'positron';
  if (id === 'auto') return dark ? 'dark' : 'positron';
  return id;
};

/**
 * Create the layer of a basemap. Vector styles are applied asynchronously with
 * ol-mapbox-style; `webfonts: false` keeps it from fetching fonts from a CDN.
 */
export function createBasemapLayer(id) {
  const def = BASEMAPS[id];
  if (!def || id === 'none') return null;
  if (def.vector) {
    const group = new LayerGroup({ properties: { basemap: id } });
    const style = def.theme ? themedStyleFor(def.theme) : Promise.resolve(def.style);
    Promise.all([import('ol-mapbox-style'), style])
      .then(([{ apply }, s]) => apply(group, s, { webfonts: false }))
      .then(() => group.getLayers().forEach((l) => l.getSource()?.setAttributions(def.attribution)))
      .catch((e) => console.warn('basemap', id, e));
    return group;
  }
  if (id === 'osm') {
    // OSMF tile usage policy: send the origin as Referer.
    return new TileLayer({ source: new OSM({ attributions: def.attribution, crossOrigin: 'anonymous', referrerPolicy: 'strict-origin' }), properties: { basemap: id } });
  }
  return new TileLayer({
    source: new XYZ({ url: def.url, attributions: def.attribution, crossOrigin: 'anonymous', maxZoom: def.maxZoom }),
    properties: { basemap: id },
  });
}

/** Domains contacted by the map, for the CSP and /privacy. */
export const MAP_DOMAINS = ['tiles.openfreemap.org', 'tile.openstreetmap.org', 'data.geopf.fr', 'tiles.maps.eox.at', 'gibs.earthdata.nasa.gov', 'nominatim.openstreetmap.org'];
