/**
 * Map templates → GeoJSON: an empty map (or boundaries to colour) with its basemap and view.
 * The `eogis` member holds the map state the Map module restores (basemap, centre, zoom).
 */

/** Default centre and zoom of each scale. Local scales are centred on the chosen place. */
export const SCALE_VIEWS = {
  world: { center: [10, 25], zoom: 2 },
  europe: { center: [12, 52], zoom: 4 },
  france: { center: [2.4, 46.6], zoom: 6 },
  region: { center: [4.835, 45.76], zoom: 8 },
  city: { center: [4.835, 45.76], zoom: 12.5 },
  district: { center: [4.8345, 45.7605], zoom: 16 },
};

/** Basemaps whose place names follow the language (our themes), so their previews exist in both. */
const LOCALIZED_BASEMAPS = new Set(['admin', 'outdoors', 'business', 'mobility']);

/** File name (without extension) of a map template's preview picture, in public/templates/maps/. */
export function previewName(tpl, lang) {
  const id = tpl.id.replace(/^map\//, '');
  return tpl.map.data || LOCALIZED_BASEMAPS.has(tpl.map.basemap) ? `${id}-${lang === 'fr' ? 'fr' : 'en'}` : id;
}

/** Scales where the user is asked which place to centre on. */
export const isLocal = (spec) => ['region', 'city', 'district'].includes(spec.scale);

const AREA_STYLE = { fill: '#e9ecef', 'fill-opacity': 1, stroke: '#868e96', 'stroke-width': 1 };
const EUROPE_EXTRA = new Set(['TUR', 'CYP', 'GEO', 'ARM', 'AZE']);

/** The template's map, without its boundary data (see withData). @param o { center } */
export function mapModel(spec, lang, o = {}) {
  const base = SCALE_VIEWS[spec.scale];
  const center = o.center || spec.at || base.center;
  return {
    type: 'FeatureCollection',
    features: [],
    eogis: { version: 1, basemap: spec.basemap, view: { center, zoom: spec.zoom ?? base.zoom } },
  };
}

/** Source of each boundary set, kept in the file (the licences ask for it). */
export const DATA_SOURCES = {
  countries: 'Natural Earth (public domain), naturalearthdata.com',
  'fr-regions': 'IGN Admin Express, Licence Ouverte Etalab 2.0, via github.com/gregoiredavid/france-geojson',
  'fr-departements': 'IGN Admin Express, Licence Ouverte Etalab 2.0, via github.com/gregoiredavid/france-geojson',
};

const LOADERS = {
  countries: () => import('../data/countries.json'),
  'fr-regions': () => import('../data/fr-regions.json'),
  'fr-departements': () => import('../data/fr-departements.json'),
};

/** Boundaries of a "to colour" template as styled, editable features in the template's language. */
export async function boundaryFeatures(data, lang) {
  const { default: set } = await LOADERS[data.set]();
  let feats = set.features;
  if (data.filter === 'europe') feats = feats.filter((f) => f.properties.continent === 'Europe' || EUROPE_EXTRA.has(f.properties.iso3));
  return feats.map((f) => {
    const p = f.properties;
    let props;
    if (data.set === 'countries') {
      props = {
        title: lang === 'fr' ? p.name_fr : p.name_en,
        [lang === 'fr' ? 'nom' : 'name']: lang === 'fr' ? p.name_fr : p.name_en,
        iso2: p.iso2,
        iso3: p.iso3,
        continent: p.continent,
        population: p.population,
        [lang === 'fr' ? 'annee_population' : 'population_year']: p.population_year,
      };
    } else {
      props = { title: p.nom, code: p.code, [lang === 'fr' ? 'nom' : 'name']: p.nom };
    }
    if (data.label) props['eogis-label'] = true;
    return { type: 'Feature', properties: { ...props, ...AREA_STYLE }, geometry: f.geometry };
  });
}

/** The complete template map. @param o { center } */
export async function buildMap(spec, lang, o = {}) {
  const model = mapModel(spec, lang, o);
  if (spec.data) {
    model.features = await boundaryFeatures(spec.data, lang);
    model.source = DATA_SOURCES[spec.data.set];
  }
  return model;
}
