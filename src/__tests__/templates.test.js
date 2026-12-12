// @vitest-environment jsdom
/** Every template of the gallery: catalogue rules, and each one opens without error in both languages. */
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { CATEGORIES, buildFile, fileName, loadCatalog } from '../templates/index';
import { readOdt } from '../modules/doc/rich/odt/read';
import { readOds } from '../modules/sheet/model/ods/read';
import { readOdp } from '../modules/slides/model/odp/read';
import { parseGeoJson } from '../modules/map/model/geojson';
import { BASEMAPS } from '../modules/map/basemaps';
import { isLocal, needsContinent, previewName, setRegionsLoader } from '../templates/build/map';
import { CONTINENTS, fitView, guessCountry, loadPlaces, spotOf } from '../templates/where';
import { isError, numberRaw, interpret } from '../modules/sheet/model/values';
import { Sheet } from '../modules/sheet/model/engine';
import { Book } from '../modules/sheet/model/book';
import { writeOds } from '../modules/sheet/model/ods/write';

const OUT = process.env.TPL_OUT; // optional folder to write every file to, for visual review
const all = await loadCatalog();
const places = await loadPlaces();
// The states and provinces of a country are files of the site: read them from disk.
setRegionsLoader(async (iso) => JSON.parse(readFileSync(`public/boundaries/${iso}.json`, 'utf8')));

describe('template catalogue', () => {
  it('has at least 300 templates, spread over the four modules', () => {
    const count = (m) => all.filter((x) => x.module === m).length;
    expect(all.length).toBeGreaterThanOrEqual(300);
    expect(count('doc')).toBeGreaterThanOrEqual(120);
    expect(count('sheet')).toBeGreaterThanOrEqual(100);
    expect(count('slides')).toBeGreaterThanOrEqual(60);
    expect(count('map')).toBeGreaterThanOrEqual(35);
  });

  it('has unique ids, known categories and texts in French and English', () => {
    expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
    for (const x of all) {
      expect(CATEGORIES[x.module], x.id).toContain(x.cat);
      for (const L of ['fr', 'en']) {
        expect(x.title[L]?.trim(), `${x.id} title ${L}`).toBeTruthy();
        expect(x.desc[L]?.trim(), `${x.id} desc ${L}`).toBeTruthy();
      }
    }
    // Every category has templates.
    for (const [m, cats] of Object.entries(CATEGORIES)) for (const c of cats) expect(all.some((x) => x.module === m && x.cat === c), `${m}/${c}`).toBe(true);
  });

  it('makes file names without forbidden characters', () => {
    expect(fileName('Budget: 2026 / Q1?', 'sheet')).toBe('Budget 2026 Q1.ods');
  });
});

for (const module of ['doc', 'sheet', 'slides', 'map']) {
  describe(`${module} templates open`, () => {
    for (const tpl of all.filter((x) => x.module === module)) {
      it(tpl.id, async () => {
        for (const lang of ['fr', 'en']) {
          // Map templates that follow the chosen place: Côte d'Ivoire, in Africa.
          const content = await buildFile(tpl, lang, { images: false, where: { continent: 'africa', country: 'CI' } });
          if (OUT) writeFileSync(`${OUT}/${tpl.id.replace('/', '_')}-${lang}.${fileName('x', module).split('.').pop()}`, content);
          if (module === 'doc') {
            const back = readOdt(content);
            expect(JSON.stringify(back).length).toBeGreaterThan(200);
          } else if (module === 'sheet') {
            const { book } = readOds(content);
            const errors = [];
            for (const sh of book.sheets)
              for (let r = 0; r < sh.rows.length; r += 1)
                for (let c = 0; c < (sh.rows[r]?.length || 0); c += 1) if (isError(sh.cell(r, c).value)) errors.push(`${sh.name}!R${r + 1}C${c + 1} ${sh.rows[r][c]}`);
            expect(errors, `${tpl.id} ${lang}`).toEqual([]);
          } else if (module === 'slides') {
            const { deck } = readOdp(content);
            expect(deck.slides.length).toBeGreaterThanOrEqual(4);
            for (const s of deck.slides) expect(s.objects.length).toBeGreaterThan(0);
          } else {
            const { items, eogis } = parseGeoJson(content);
            expect(BASEMAPS[eogis.basemap], eogis.basemap).toBeTruthy();
            expect(eogis.view.zoom).toBeGreaterThan(0);
            expect(eogis.view.center).toHaveLength(2);
            const expected = { countries: 242, regions: 19, 'fr-departements': 96 }[tpl.map.data?.set] ?? 0;
            if (tpl.map.data?.filter === 'continent') expect(items.length).toBe(58); // Africa, with Somaliland and the islands of the Indian and Atlantic oceans
            else expect(items.length).toBe(expected);
            for (const it of items) expect(it.feature.properties.title, tpl.id).toBeTruthy();
          }
        }
      });
    }
  });
}

describe('map templates', () => {
  it('centre local scales on the chosen place, keep wide scales where they are', async () => {
    const maps = all.filter((x) => x.module === 'map');
    const city = maps.find((x) => x.id === 'map/city-neutral');
    const world = maps.find((x) => x.id === 'map/world-neutral');
    expect(isLocal(city.map)).toBe(true);
    expect(isLocal(world.map)).toBe(false);
    const { eogis } = parseGeoJson(await buildFile(city, 'fr', { center: [-1.55, 47.22] }));
    expect(eogis.view.center).toEqual([-1.55, 47.22]);
    expect(eogis.view.zoom).toBe(12.5);
  });

  it('open on the chosen continent or country, and on its regions to colour', async () => {
    const byId = (id) => all.find((x) => x.id === `map/${id}`);
    const view = async (id, where, o = {}) => parseGeoJson(await buildFile(byId(id), 'en', { where, ...o })).eogis.view;
    // Australia as a whole, and its capital for the local scales.
    const au = await view('country-neutral', { continent: 'oceania', country: 'AU' });
    expect(au.center[0]).toBeGreaterThan(125);
    expect(au.center[0]).toBeLessThan(142);
    expect(au.zoom).toBeGreaterThan(3);
    expect(au.zoom).toBeLessThan(5);
    expect((await view('city-neutral', { country: 'AU' }, { center: undefined })).center).toEqual(places.countries.AU.capital);
    expect((await view('continent-neutral', { continent: 'americas' })).center[0]).toBeLessThan(-60);
    // Regions to colour: Australian states in English; France uses its IGN regions.
    const states = parseGeoJson(await buildFile(byId('country-regions-color'), 'en', { where: { country: 'AU' } }));
    expect(states.items.map((x) => x.feature.properties.title)).toEqual(expect.arrayContaining(['New South Wales', 'Victoria', 'Queensland']));
    expect(states.root.source).toMatch(/Natural Earth/);
    const fr = parseGeoJson(await buildFile(byId('country-regions-color'), 'fr', { where: { country: 'FR' } }));
    expect(fr.items).toHaveLength(13);
    expect(fr.root.source).toMatch(/IGN/);
    // Countries of a continent, Turkey kept with Europe.
    const europe = parseGeoJson(await buildFile(byId('continent-color'), 'en', { where: { continent: 'europe' } })).items.map((x) => x.feature.properties.iso3);
    expect(europe).toEqual(expect.arrayContaining(['FRA', 'DEU', 'TUR', 'NOR']));
    expect(europe).not.toContain('CHN');
  });

  it('guess the visitor\'s country without any request: time zone first, then language', () => {
    expect(guessCountry(places, { timeZone: 'Africa/Abidjan', languages: ['fr-FR'] })).toBe('CI');
    expect(guessCountry(places, { timeZone: 'Australia/Sydney', languages: ['en-US'] })).toBe('AU');
    expect(guessCountry(places, { timeZone: 'Etc/UTC', languages: ['fr', 'en-CA'] })).toBe('CA');
    expect(guessCountry(places, { timeZone: '', languages: ['fr'] })).toBe(null);
    // The spot: the time zone's city when it is in that country, else the capital.
    expect(spotOf(places, 'AU', { timeZone: 'Australia/Sydney' })).toEqual([151.217, -33.867]);
    expect(spotOf(places, 'CI', { timeZone: 'Europe/Paris' })).toEqual(places.countries.CI.capital);
    // Every country has a continent and an extent.
    for (const [iso, c] of Object.entries(places.countries)) {
      expect(CONTINENTS, iso).toContain(c.continent);
      expect(c.bbox[0], iso).toBeLessThan(c.bbox[2]);
    }
    expect(fitView([-10, 40, 10, 50]).zoom).toBeGreaterThan(4);
  });

  it('give countries their names in the template language, ISO codes and population', async () => {
    const tpl = all.find((x) => x.id === 'map/world-color');
    const fr = parseGeoJson(await buildFile(tpl, 'fr')).items.map((x) => x.feature).find((f) => f.properties.iso3 === 'DEU');
    const en = parseGeoJson(await buildFile(tpl, 'en')).items.map((x) => x.feature).find((f) => f.properties.iso3 === 'DEU');
    expect(fr.properties.title).toBe('Allemagne');
    expect(en.properties.title).toBe('Germany');
    expect(fr.properties.population).toBeGreaterThan(80e6);
    expect(parseGeoJson(await buildFile(tpl, 'fr')).root.source).toMatch(/Natural Earth/);
  });

  it('have a preview picture for every template', async () => {
    const { existsSync } = await import('node:fs');
    const missing = all
      .filter((x) => x.module === 'map')
      .flatMap((x) => ['fr', 'en'].flatMap((l) => (needsContinent(x.map) ? CONTINENTS : [undefined]).map((c) => previewName(x, l, c))))
      .filter((n) => !existsSync(`public/templates/maps/${n}.webp`));
    expect(missing).toEqual([]);
  });
});

describe('numbers read the same in every language', () => {
  it('writes ambiguous decimals with a trailing zero', () => {
    expect(numberRaw(0.035)).toBe('0.0350');
    expect(numberRaw(1.234)).toBe('1.2340');
    expect(numberRaw(0.2)).toBe('0.2');
    expect(numberRaw(1234.5)).toBe('1234.5');
    for (const L of ['fr', 'en']) expect(interpret(numberRaw(0.035), L).value).toBe(0.035);
  });

  it('opens an .ods with 0.035 as 0.035 in a French sheet', () => {
    const bytes = writeOds(new Book({ sheets: [new Sheet({ rows: [['0.0350', '1.2340']], lang: 'en' })], lang: 'en' }));
    const { book } = readOds(bytes);
    book.setLang('fr');
    expect(book.sheets[0].cell(0, 0).value).toBe(0.035);
    expect(book.sheets[0].cell(0, 1).value).toBe(1.234);
  });
});
