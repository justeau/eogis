/**
 * Map templates → GeoJSON: an empty map (or boundaries to colour) with its basemap and view.
 * The `eogis` member holds the map state the Map module restores (basemap, centre, zoom).
 */

import { CONTINENT_VIEWS, continentOf, fitView, spotOf } from '../where';

/** Default centre and zoom of each scale. The others follow the chosen continent, country or place. */
export const SCALE_VIEWS = {
  world: { center: [10, 25], zoom: 2 },
  region: { zoom: 8 },
  city: { zoom: 12.5 },
  district: { zoom: 16 },
};

/** Basemaps whose place names follow the language (our themes), so their previews exist in both. */
const LOCALIZED_BASEMAPS = new Set(['admin', 'outdoors', 'business', 'mobility']);

/** Scales whose view depends on the chosen continent or country (their previews show an example). */
export const needsContinent = (spec) => spec.scale === 'continent' || spec.data?.filter === 'continent';
export const needsCountry = (spec) => !spec.only && (['country', 'region', 'city', 'district'].includes(spec.scale) || spec.data?.set === 'regions');

/** File name (without extension) of a map template's preview picture, in public/templates/maps/. */
export function previewName(tpl, lang, continent = 'europe') {
  const id = tpl.id.replace(/^map\//, '');
  const base = needsContinent(tpl.map) ? `${id}-${continent}` : id;
  return tpl.map.data || LOCALIZED_BASEMAPS.has(tpl.map.basemap) ? `${base}-${lang === 'fr' ? 'fr' : 'en'}` : base;
}

/** Scales where the user is asked which place to centre on. */
export const isLocal = (spec) => ['region', 'city', 'district'].includes(spec.scale);

/**
 * Centre and zoom of a template's map.
 * @param o { center: the place chosen, where: { continent, country }, places: places.json, env }
 */
export function mapView(spec, o = {}) {
  const { where = {}, places } = o;
  if (spec.scale === 'world') return SCALE_VIEWS.world;
  if (spec.scale === 'continent') return CONTINENT_VIEWS[where.continent] || CONTINENT_VIEWS.europe;
  const iso = spec.only || where.country;
  const country = places?.countries[iso];
  if (spec.scale === 'country') return country ? fitView(country.bbox) : SCALE_VIEWS.world;
  const center = o.center || spec.at || (country && spotOf(places, iso, o.env)) || null;
  if (!center) return SCALE_VIEWS.world;
  return { center, zoom: spec.zoom ?? SCALE_VIEWS[spec.scale].zoom };
}

/** The template's map, without its boundary data (see buildMap). */
export function mapModel(spec, lang, o = {}) {
  return {
    type: 'FeatureCollection',
    features: [],
    eogis: { version: 1, basemap: spec.basemap, view: mapView(spec, o) },
  };
}

// Countries Natural Earth places in Asia but that a map of Europe usually shows.
const EUROPE_EXTRA = new Set(['TUR', 'CYP', 'GEO', 'ARM', 'AZE']);

const AREA_STYLE = { fill: '#e9ecef', 'fill-opacity': 1, stroke: '#868e96', 'stroke-width': 1 };

/** Source of each boundary set, kept in the file (the licences ask for it). */
export const DATA_SOURCES = {
  countries: 'Natural Earth (public domain), naturalearthdata.com',
  regions: 'Natural Earth (public domain), naturalearthdata.com',
  'fr-regions': 'IGN Admin Express, Licence Ouverte Etalab 2.0, via github.com/gregoiredavid/france-geojson',
  'fr-departements': 'IGN Admin Express, Licence Ouverte Etalab 2.0, via github.com/gregoiredavid/france-geojson',
};

const LOADERS = {
  countries: () => import('../data/countries.json'),
  'fr-regions': () => import('../data/fr-regions.json'),
  'fr-departements': () => import('../data/fr-departements.json'),
};

/** States, provinces or regions of a country: a file of the site, fetched only for that country. */
let regionsLoader = async (iso) => {
  const r = await fetch(`/boundaries/${iso}.json`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};
/** For the tests, which read the files from disk. */
export const setRegionsLoader = (fn) => (regionsLoader = fn);

/** The boundary set a template uses for a country (France has its own, from IGN). */
export const regionSet = (data, iso) => (data.set === 'regions' && iso === 'FR' ? 'fr-regions' : data.set);

/** Boundaries of a "to colour" template as styled, editable features in the template's language. */
export async function boundaryFeatures(data, lang, o = {}) {
  const fr = lang === 'fr';
  const set = regionSet(data, o.where?.country);
  if (set === 'regions') {
    const { features } = await regionsLoader(o.where.country);
    return features.map((f) => {
      const p = f.properties;
      const name = fr ? p.name_fr : p.name_en;
      const props = { title: name, [fr ? 'nom' : 'name']: name, [fr ? 'nom_local' : 'local_name']: p.name_local, code: p.code, type: p.type_en };
      if (features.length <= 40) props['eogis-label'] = true;
      return { type: 'Feature', properties: { ...props, ...AREA_STYLE }, geometry: f.geometry };
    });
  }
  const { default: file } = await LOADERS[set]();
  let feats = file.features;
  if (data.filter === 'continent') {
    const continent = o.where?.continent || 'europe';
    feats = feats.filter((f) => continentOf(f.properties, o.places) === continent || (continent === 'europe' && EUROPE_EXTRA.has(f.properties.iso3)));
  }
  return feats.map((f) => {
    const p = f.properties;
    let props;
    if (set === 'countries') {
      props = {
        title: fr ? p.name_fr : p.name_en,
        [fr ? 'nom' : 'name']: fr ? p.name_fr : p.name_en,
        iso2: p.iso2,
        iso3: p.iso3,
        continent: p.continent,
        population: p.population,
        [fr ? 'annee_population' : 'population_year']: p.population_year,
      };
    } else {
      props = { title: p.nom, code: p.code, [fr ? 'nom' : 'name']: p.nom };
    }
    if (data.label || set === 'fr-regions') props['eogis-label'] = true;
    return { type: 'Feature', properties: { ...props, ...AREA_STYLE }, geometry: f.geometry };
  });
}

/** The complete template map. @param o see mapView */
export async function buildMap(spec, lang, o = {}) {
  const model = mapModel(spec, lang, o);
  if (spec.data) {
    model.features = await boundaryFeatures(spec.data, lang, o);
    model.source = DATA_SOURCES[regionSet(spec.data, o.where?.country)];
  }
  return model;
}
