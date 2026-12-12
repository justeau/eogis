// @vitest-environment jsdom
/** Every template of the gallery: catalogue rules, and each one opens without error in both languages. */
import { describe, it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import { CATEGORIES, buildFile, fileName, loadCatalog } from '../templates/index';
import { readOdt } from '../modules/doc/rich/odt/read';
import { readOds } from '../modules/sheet/model/ods/read';
import { readOdp } from '../modules/slides/model/odp/read';
import { parseGeoJson } from '../modules/map/model/geojson';
import { BASEMAPS } from '../modules/map/basemaps';
import { isLocal, previewName } from '../templates/build/map';
import { isError, numberRaw, interpret } from '../modules/sheet/model/values';
import { Sheet } from '../modules/sheet/model/engine';
import { Book } from '../modules/sheet/model/book';
import { writeOds } from '../modules/sheet/model/ods/write';

const OUT = process.env.TPL_OUT; // optional folder to write every file to, for visual review
const all = await loadCatalog();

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
          const content = await buildFile(tpl, lang, { images: false });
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
            const expected = { countries: 242, 'fr-regions': 13, 'fr-departements': 96 }[tpl.map.data?.set] ?? 0;
            if (tpl.map.data?.filter === 'europe') expect(items.length).toBeGreaterThan(40);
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
    const missing = all.filter((x) => x.module === 'map').flatMap((x) => ['fr', 'en'].map((l) => previewName(x, l))).filter((n) => !existsSync(`public/templates/maps/${n}.webp`));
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
