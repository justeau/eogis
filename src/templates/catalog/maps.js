/**
 * Map templates: a starting point (scale × basemap theme), not example drawings.
 * Each one opens an empty map on the right basemap, centred and zoomed for its scale, on the
 * continent, country or place chosen in the gallery (by default the visitor's own country).
 * "To colour" templates come with editable boundaries ready for a thematic map: countries,
 * or the states, provinces and regions of a country. A few use French data (IGN) and are
 * shown only for France (`only: 'FR'`).
 */
import { def } from '../define';
import { mapModel } from '../build/map';

/**
 * T(category, id, [fr, en] title, [fr, en] description, spec)
 * spec: { basemap, scale, only?: 'FR', at?: [lon, lat], zoom?, data?: { set, filter? } }
 */
const T = (cat, id, title, desc, spec) => ({ ...def('map', cat, id, title, desc, (t, L) => mapModel(spec, L)), map: spec });

const SCALES = {
  world: ['Monde', 'World'],
  continent: ['Continent', 'Continent'],
  country: ['Pays', 'Country'],
  region: ['Région', 'Region'],
  city: ['Ville', 'City'],
  district: ['Quartier', 'Neighbourhood'],
};
const title = (scale, fr, en) => [`${SCALES[scale][0]} — ${fr}`, `${SCALES[scale][1]} — ${en}`];

// ---- General basemaps ----

const NEUTRAL_DESC = {
  world: ['Fond clair et discret à l’échelle du monde, pour y placer vos lieux.', 'A light, quiet basemap of the whole world for your places.'],
  continent: ['Fond clair et discret à l’échelle du continent choisi.', 'A light, quiet basemap of the chosen continent.'],
  country: ['Fond clair et discret du pays choisi, en entier.', 'A light, quiet basemap of the whole chosen country.'],
  region: ['Fond clair à l’échelle d’une région : choisissez le lieu à l’ouverture.', 'A light basemap at regional scale: pick the place when you open it.'],
  city: ['Fond clair à l’échelle d’une ville : choisissez la ville à l’ouverture.', 'A light basemap at city scale: pick the city when you open it.'],
  district: ['Fond clair à l’échelle d’un quartier, rues et bâtiments compris.', 'A light basemap at neighbourhood scale, with streets and buildings.'],
};
const DARK_DESC = ['Fond sombre et sobre, lisible sur grand écran : idéal pour insérer la carte dans une présentation.', 'A dark, sober basemap that reads well on a big screen: made for maps inside a presentation.'];

const GENERAL = [
  ...Object.keys(SCALES).map((s) => T('basemaps', `${s}-neutral`, title(s, 'fond neutre', 'neutral basemap'), NEUTRAL_DESC[s], { basemap: 'positron', scale: s })),
  ...Object.keys(SCALES).map((s) => T('basemaps', `${s}-dark`, title(s, 'fond sombre pour présentation', 'dark basemap for slides'), DARK_DESC, { basemap: 'dark', scale: s })),
];

// ---- Boundaries ----

const BOUNDARIES = [
  T('boundaries', 'world-admin', title('world', 'frontières', 'borders'), ['Frontières des pays et noms, sans routes ni relief : un fond sobre pour une carte mondiale.', 'Country borders and names, without roads or terrain: a sober basemap for a world map.'], { basemap: 'admin', scale: 'world' }),
  T('boundaries', 'continent-admin', title('continent', 'pays et frontières', 'countries and borders'), ['Les pays du continent choisi, leurs frontières et leurs grandes régions, avec les noms dans la langue de l’interface.', 'The countries of the chosen continent, their borders and main regions, with names in the interface language.'], { basemap: 'admin', scale: 'continent' }),
  T('boundaries', 'country-admin', title('country', 'régions et provinces', 'states and provinces'), ['Le pays choisi avec ses régions, États ou provinces, puis les divisions plus fines en zoomant, et les noms des villes.', 'The chosen country with its states, provinces or regions, then finer divisions as you zoom in, and town names.'], { basemap: 'admin', scale: 'country' }),
  T('boundaries', 'region-admin', title('region', 'limites administratives', 'administrative borders'), ['Les limites administratives d’une région jusqu’aux communes ou districts : choisissez le lieu à l’ouverture.', 'Administrative borders of a region down to municipalities or districts: pick the place when you open it.'], { basemap: 'admin', scale: 'region' }),
  T('boundaries', 'city-admin', title('city', 'limites locales', 'local boundaries'), ['La commune ou le district et ses voisins, avec les noms de lieux, sans le détail des rues.', 'The municipality or district and its neighbours, with place names, without street detail.'], { basemap: 'admin', scale: 'city' }),
  T('boundaries', 'world-color', title('world', 'pays à colorier', 'countries to colour'), ['Les 242 pays et territoires en zones modifiables, avec leur code ISO et leur population : une carte thématique en deux clics, ou vos propres chiffres dans la table attributaire.', 'All 242 countries and territories as editable areas, with ISO codes and population: a thematic map in two clicks, or your own figures in the attribute table.'], { basemap: 'none', scale: 'world', data: { set: 'countries' } }),
  T('boundaries', 'continent-color', title('continent', 'pays à colorier', 'countries to colour'), ['Les pays du continent choisi en zones modifiables, avec leur code ISO et leur population, sans fond de carte : prêts pour une carte thématique.', 'The countries of the chosen continent as editable areas, with ISO codes and population, without a basemap: ready for a thematic map.'], { basemap: 'none', scale: 'continent', data: { set: 'countries', filter: 'continent' } }),
  T('boundaries', 'country-regions-color', title('country', 'régions à colorier', 'regions to colour'), ['Les régions, États ou provinces du pays choisi en zones modifiables, avec leur code : saisissez vos chiffres dans la table attributaire, puis colorez-les avec la carte thématique.', 'The states, provinces or regions of the chosen country as editable areas, with their code: type your figures in the attribute table, then colour them with a thematic map.'], { basemap: 'none', scale: 'country', data: { set: 'regions' } }),
  T('boundaries', 'france-departements-color', ['France — départements à colorier', 'France — departments to colour'], ['Les 96 départements de métropole en zones modifiables, avec leur numéro : saisissez vos chiffres dans la table attributaire, puis colorez-les avec la carte thématique.', 'The 96 departments of mainland France as editable areas, with their number: type your figures in the attribute table, then colour them with a thematic map.'], { basemap: 'none', scale: 'country', only: 'FR', data: { set: 'fr-departements' } }),
];

// ---- Hiking and nature ----

const ALPS = [6.87, 45.92];
const NATURE = [
  T('nature', 'region-outdoors', title('region', 'randonnée et nature', 'hiking and nature'), ['Forêts, parcs, sommets et cours d’eau à l’échelle d’un massif ou d’une région.', 'Woods, parks, summits and rivers at the scale of a range or a region.'], { basemap: 'outdoors', scale: 'region' }),
  T('nature', 'city-outdoors', title('city', 'secteur de randonnée', 'hiking area'), ['Sentiers et chemins mis en évidence, sommets avec leur altitude : pour préparer une sortie.', 'Paths and tracks stand out, summits with their height: to plan an outing.'], { basemap: 'outdoors', scale: 'city' }),
  T('nature', 'district-outdoors', title('district', 'sentiers en détail', 'trails in detail'), ['Vue rapprochée des sentiers, chemins et points d’eau, pour tracer un parcours précis.', 'A close view of trails, tracks and water, to draw a precise route.'], { basemap: 'outdoors', scale: 'district' }),
  T('nature', 'city-ign', ['France — randonnée sur Plan IGN', 'France — hiking on the IGN map'], ['Le Plan IGN avec courbes de niveau et chemins, en France uniquement.', 'The French IGN map with contour lines and paths, for France only.'], { basemap: 'ign-plan', scale: 'city', only: 'FR', at: ALPS, zoom: 13.5 }),
  T('nature', 'district-ign', ['France — sentier sur Plan IGN', 'France — trail on the IGN map'], ['Le Plan IGN au plus près : courbes de niveau, sentiers et lieux-dits, en France uniquement.', 'The French IGN map close up: contour lines, trails and place names, for France only.'], { basemap: 'ign-plan', scale: 'district', only: 'FR', at: ALPS, zoom: 15.5 }),
];

// ---- Shops and business ----

const COMMERCE = [
  T('commerce', 'city-business', title('city', 'commerces et services', 'shops and services'), ['Commerces, restaurants, services et arrêts de transport dans le centre d’une ville : prospection, zone de chalandise.', 'Shops, restaurants, services and stops in a town centre: prospecting, catchment areas.'], { basemap: 'business', scale: 'city', zoom: 15 }),
  T('commerce', 'district-business', title('district', 'commerces et services', 'shops and services'), ['Chaque commerce et service de la rue, avec les bâtiments : implantation, plan de quartier.', 'Every shop and service along the street, with buildings: siting a business, local plans.'], { basemap: 'business', scale: 'district' }),
];

// ---- Mobility ----

const MOBILITY = [
  T('mobility', 'region-mobility', title('region', 'routes et voies ferrées', 'roads and railways'), ['Autoroutes, grands axes et voies ferrées d’une région, pour les déplacements et la logistique.', 'Motorways, main roads and railways of a region, for travel and logistics.'], { basemap: 'mobility', scale: 'region' }),
  T('mobility', 'city-mobility', title('city', 'transports et vélo', 'transport and cycling'), ['Grands axes, rails, gares, arrêts et pistes cyclables d’une ville.', 'Main roads, rails, stations, stops and cycle paths of a city.'], { basemap: 'mobility', scale: 'city' }),
  T('mobility', 'district-mobility', title('district', 'accès et arrêts', 'access and stops'), ['Rues, arrêts, gares et pistes cyclables autour d’un lieu : plan d’accès, mobilité douce.', 'Streets, stops, stations and cycle paths around a place: directions, active travel.'], { basemap: 'mobility', scale: 'district' }),
];

// ---- Aerial imagery ----

const S2 = ['Images satellite Sentinel-2 sans nuages (EOX), partout dans le monde', 'Cloud-free Sentinel-2 satellite imagery (EOX), anywhere in the world'];
const AERIAL = [
  T('aerial', 'world-aerial', title('world', 'vue satellite', 'satellite view'), ['La Terre vue par satellite avec le relief (NASA Blue Marble).', 'The Earth from space with relief (NASA Blue Marble).'], { basemap: 'blue-marble', scale: 'world' }),
  T('aerial', 'continent-aerial', title('continent', 'vue satellite', 'satellite view'), ['Le continent choisi vu par satellite avec le relief (NASA Blue Marble).', 'The chosen continent from space with relief (NASA Blue Marble).'], { basemap: 'blue-marble', scale: 'continent' }),
  T('aerial', 'country-aerial', title('country', 'vue satellite', 'satellite view'), [`${S2[0]} : le pays choisi en entier.`, `${S2[1]}: the whole chosen country.`], { basemap: 's2cloudless', scale: 'country' }),
  T('aerial', 'region-aerial', title('region', 'vue satellite', 'satellite view'), [`${S2[0]}, à l’échelle d’une région : champs, forêts, reliefs, villes.`, `${S2[1]}, at regional scale: fields, forests, relief, towns.`], { basemap: 's2cloudless', scale: 'region', zoom: 9 }),
  T('aerial', 'city-aerial', title('city', 'vue satellite', 'satellite view'), [`${S2[0]}, à l’échelle d’une ville (10 m par pixel).`, `${S2[1]}, at city scale (10 m per pixel).`], { basemap: 's2cloudless', scale: 'city', zoom: 12 }),
  T('aerial', 'city-aerial-ign', ['France — photo aérienne IGN', 'France — IGN aerial photo'], ['Photographie aérienne de l’IGN à l’échelle d’une ville, très détaillée, en France uniquement.', 'Very detailed IGN aerial photography at city scale, for France only.'], { basemap: 'ign-ortho', scale: 'city', only: 'FR' }),
  T('aerial', 'district-aerial-ign', ['France — photo aérienne IGN en détail', 'France — IGN aerial photo close up'], ['Photographie aérienne de l’IGN au plus près : toits, jardins, parcelles. En France uniquement.', 'IGN aerial photography close up: roofs, gardens, plots. For France only.'], { basemap: 'ign-ortho', scale: 'district', only: 'FR', zoom: 17 }),
];

export default [...GENERAL, ...BOUNDARIES, ...NATURE, ...COMMERCE, ...MOBILITY, ...AERIAL];
