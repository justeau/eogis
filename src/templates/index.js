/**
 * Template library: the catalogue (loaded on demand) and turning a template into a file.
 */
import { translator } from './define';

/** Categories per module, in display order (names: i18n `tpl.cat.<id>`). */
export const CATEGORIES = {
  doc: ['cv', 'letters', 'notes', 'minutes', 'procedures', 'contracts', 'reports', 'education', 'personal', 'marketing'],
  sheet: ['budgets', 'sales', 'planning', 'tracking', 'lists', 'finance', 'people'],
  slides: ['business', 'projects', 'training', 'marketing', 'events', 'personal'],
  map: ['basemaps', 'boundaries', 'nature', 'commerce', 'mobility', 'aerial'],
};

export const TEMPLATE_LANGS = ['fr', 'en'];
export const templateLang = (lang) => (lang === 'fr' ? 'fr' : 'en');

let catalog = null;

/** Every template (each part of the catalogue is its own chunk). */
export function loadCatalog() {
  catalog ??= Promise.all([
    import('./catalog/docA'),
    import('./catalog/docB'),
    import('./catalog/docC'),
    import('./catalog/sheetA'),
    import('./catalog/sheetB'),
    import('./catalog/slides'),
    import('./catalog/maps'),
  ]).then((parts) => parts.flatMap((m) => m.default));
  return catalog;
}

/** The template's model in a language (text JSON, book spec, deck, GeoJSON). */
export const buildModel = (tpl, lang) => tpl.build(translator(templateLang(lang)), templateLang(lang));

const EXT = { doc: 'odt', sheet: 'ods', slides: 'odp', map: 'geojson' };

/** A file name from a title (characters most file systems refuse are removed). */
export const fileName = (title, module) => `${title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()}.${EXT[module]}`;

/**
 * The template as file content: Uint8Array (.odt, .ods, .odp) or text (.geojson).
 * @param o { images: false } skips pictures that need a browser (chart previews);
 *          { center: [lon, lat] } centres a local-scale map template on the chosen place
 *          { where: { continent, country } } the continent or country of a map template
 */
export async function buildFile(tpl, lang, o = {}) {
  const L = templateLang(lang);
  const model = tpl.module === 'map' ? null : buildModel(tpl, L);
  const title = tpl.title[L];
  switch (tpl.module) {
    case 'doc': {
      const { writeOdt } = await import('../modules/doc/rich/odt/write');
      return writeOdt(model, { title, lang: L });
    }
    case 'sheet': {
      const [{ Book }, { Sheet }, { writeOds }] = await Promise.all([import('../modules/sheet/model/book'), import('../modules/sheet/model/engine'), import('../modules/sheet/model/ods/write')]);
      const spec = model.sheets ? model : { sheets: [model], names: {}, active: 0 };
      const sheets = spec.sheets.map((x) => (typeof x.spec === 'function' ? x.spec() : x));
      const book = new Book({ sheets: sheets.map((x) => new Sheet({ ...x, lang: L })), names: spec.names || {}, active: spec.active || 0, lang: L });
      return writeOds(book, { title, lang: L });
    }
    case 'slides': {
      const { writeOdp } = await import('../modules/slides/model/odp/write');
      let images;
      if (o.images !== false) images = await (await import('../modules/slides/model/odp/images')).prepareDeckImages(model);
      return writeOdp(model, { images, title, lang: L });
    }
    case 'map': {
      const [{ buildMap }, { loadPlaces }] = await Promise.all([import('./build/map'), import('./where')]);
      const geo = await buildMap(tpl.map, L, { center: o.center, where: o.where, places: await loadPlaces() });
      // Boundaries are large: one feature per line keeps the file compact and still readable.
      if (geo.features.length) return `{"type":"FeatureCollection","source":${JSON.stringify(geo.source)},"features":[\n${geo.features.map((f) => JSON.stringify(f)).join(',\n')}\n],"eogis":${JSON.stringify(geo.eogis)}}\n`;
      return `${JSON.stringify(geo, null, 2)}\n`;
    }
    default:
      throw new Error(`unknown module ${tpl.module}`);
  }
}
