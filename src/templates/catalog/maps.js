/**
 * Map templates: a starting point (scale × basemap theme), not example drawings.
 * Each one opens an empty map on the right basemap, centred and zoomed for its scale;
 * the local scales ask where to centre it. "To colour" templates come with editable
 * boundaries (countries, French regions or departments) ready for a thematic map.
 */
import { def } from '../define';
import { mapModel } from '../build/map';

/**
 * T(category, id, [fr, en] title, [fr, en] description, spec)
 * spec: { basemap, scale, at?: [lon, lat], zoom?, data?: { set, filter?, label? } }
 */
const T = (cat, id, title, desc, spec) => ({ ...def('map', cat, id, title, desc, (t, L) => mapModel(spec, L)), map: spec });

const SCALES = {
  world: ['Monde', 'World'],
  europe: ['Europe', 'Europe'],
  france: ['France', 'France'],
  region: ['Région', 'Region'],
  city: ['Ville', 'City'],
  district: ['Quartier', 'Neighbourhood'],
};
const title = (scale, fr, en) => [`${SCALES[scale][0]} — ${fr}`, `${SCALES[scale][1]} — ${en}`];

// ---- General basemaps ----

const NEUTRAL_DESC = {
  world: ['Fond clair et discret à l’échelle du monde, pour y placer vos lieux.', 'A light, quiet basemap of the whole world for your places.'],
  europe: ['Fond clair et discret centré sur l’Europe.', 'A light, quiet basemap centred on Europe.'],
  france: ['Fond clair et discret de la France entière.', 'A light, quiet basemap of the whole of France.'],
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
  T('boundaries', 'europe-admin', title('europe', 'pays et régions', 'countries and regions'), ['Pays et grandes régions d’Europe, avec les noms en français.', 'Countries and major regions of Europe, with place names.'], { basemap: 'admin', scale: 'europe' }),
  T('boundaries', 'france-admin', title('france', 'régions et départements', 'regions and departments'), ['Limites des régions, puis des départements en zoomant, et noms des villes.', 'Borders of regions, then departments as you zoom in, and town names.'], { basemap: 'admin', scale: 'france' }),
  T('boundaries', 'region-admin', title('region', 'départements et communes', 'counties and municipalities'), ['Limites administratives d’une région jusqu’aux communes : choisissez le lieu à l’ouverture.', 'Administrative borders of a region down to municipalities: pick the place when you open it.'], { basemap: 'admin', scale: 'region' }),
  T('boundaries', 'city-admin', title('city', 'limites communales', 'municipal boundaries'), ['La commune et ses voisines, avec les noms de lieux, sans le détail des rues.', 'The municipality and its neighbours, with place names, without street detail.'], { basemap: 'admin', scale: 'city' }),
  T('boundaries', 'world-color', title('world', 'pays à colorier', 'countries to colour'), ['Les 242 pays et territoires en zones modifiables, avec leur code ISO et leur population : une carte thématique en deux clics, ou vos propres chiffres dans la table attributaire.', 'All 242 countries and territories as editable areas, with ISO codes and population: a thematic map in two clicks, or your own figures in the attribute table.'], { basemap: 'none', scale: 'world', data: { set: 'countries' } }),
  T('boundaries', 'europe-color', title('europe', 'pays à colorier', 'countries to colour'), ['Les pays d’Europe en zones modifiables, avec leur code ISO et leur population, sans fond de carte : prêts pour une carte thématique.', 'The countries of Europe as editable areas, with ISO codes and population, without a basemap: ready for a thematic map.'], { basemap: 'none', scale: 'europe', data: { set: 'countries', filter: 'europe' } }),
  T('boundaries', 'france-regions-color', ['France — régions à colorier', 'France — regions to colour'], ['Les 13 régions de métropole en zones modifiables, avec leur code INSEE : saisissez vos chiffres dans la table attributaire, puis colorez-les avec la carte thématique.', 'The 13 regions of mainland France as editable areas, with their INSEE code: type your figures in the attribute table, then colour them with a thematic map.'], { basemap: 'none', scale: 'france', data: { set: 'fr-regions', label: true } }),
  T('boundaries', 'france-departements-color', ['France — départements à colorier', 'France — departments to colour'], ['Les 96 départements de métropole en zones modifiables, avec leur numéro : saisissez vos chiffres dans la table attributaire, puis colorez-les avec la carte thématique.', 'The 96 departments of mainland France as editable areas, with their number: type your figures in the attribute table, then colour them with a thematic map.'], { basemap: 'none', scale: 'france', data: { set: 'fr-departements' } }),
];

// ---- Hiking and nature ----

const ALPS = [6.87, 45.92];
const NATURE = [
  T('nature', 'region-outdoors', title('region', 'randonnée et nature', 'hiking and nature'), ['Forêts, parcs, sommets et cours d’eau à l’échelle d’un massif ou d’une région.', 'Woods, parks, summits and rivers at the scale of a range or a region.'], { basemap: 'outdoors', scale: 'region', at: ALPS }),
  T('nature', 'city-outdoors', title('city', 'secteur de randonnée', 'hiking area'), ['Sentiers et chemins mis en évidence, sommets avec leur altitude : pour préparer une sortie.', 'Paths and tracks stand out, summits with their height: to plan an outing.'], { basemap: 'outdoors', scale: 'city', at: ALPS }),
  T('nature', 'district-outdoors', title('district', 'sentiers en détail', 'trails in detail'), ['Vue rapprochée des sentiers, chemins et points d’eau, pour tracer un parcours précis.', 'A close view of trails, tracks and water, to draw a precise route.'], { basemap: 'outdoors', scale: 'district', at: ALPS }),
  T('nature', 'city-ign', ['Randonnée sur Plan IGN (France)', 'Hiking on the IGN map (France)'], ['Le Plan IGN avec courbes de niveau et chemins, en France uniquement.', 'The French IGN map with contour lines and paths, for France only.'], { basemap: 'ign-plan', scale: 'city', at: ALPS, zoom: 13.5 }),
  T('nature', 'district-ign', ['Sentier sur Plan IGN (France)', 'Trail on the IGN map (France)'], ['Le Plan IGN au plus près : courbes de niveau, sentiers et lieux-dits, en France uniquement.', 'The French IGN map close up: contour lines, trails and place names, for France only.'], { basemap: 'ign-plan', scale: 'district', at: ALPS, zoom: 15.5 }),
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

const AERIAL = [
  T('aerial', 'world-aerial', title('world', 'vue satellite', 'satellite view'), ['La Terre vue par satellite avec le relief (NASA Blue Marble).', 'The Earth from space with relief (NASA Blue Marble).'], { basemap: 'blue-marble', scale: 'world' }),
  T('aerial', 'europe-aerial', title('europe', 'vue satellite', 'satellite view'), ['L’Europe vue par satellite avec le relief (NASA Blue Marble).', 'Europe from space with relief (NASA Blue Marble).'], { basemap: 'blue-marble', scale: 'europe' }),
  T('aerial', 'france-aerial', title('france', 'photo aérienne', 'aerial photo'), ['Photographie aérienne de l’IGN sur toute la France.', 'IGN aerial photography of the whole of France.'], { basemap: 'ign-ortho', scale: 'france' }),
  T('aerial', 'region-aerial', title('region', 'photo aérienne (France)', 'aerial photo (France)'), ['Photographie aérienne de l’IGN à l’échelle d’une région, en France uniquement.', 'IGN aerial photography at regional scale, for France only.'], { basemap: 'ign-ortho', scale: 'region', zoom: 9 }),
  T('aerial', 'city-aerial', title('city', 'photo aérienne (France)', 'aerial photo (France)'), ['Photographie aérienne de l’IGN à l’échelle d’une ville, en France uniquement.', 'IGN aerial photography at city scale, for France only.'], { basemap: 'ign-ortho', scale: 'city' }),
  T('aerial', 'district-aerial', title('district', 'photo aérienne (France)', 'aerial photo (France)'), ['Photographie aérienne de l’IGN au plus près : toits, jardins, parcelles. En France uniquement.', 'IGN aerial photography close up: roofs, gardens, plots. For France only.'], { basemap: 'ign-ortho', scale: 'district', zoom: 17 }),
];

export default [...GENERAL, ...BOUNDARIES, ...NATURE, ...COMMERCE, ...MOBILITY, ...AERIAL];
