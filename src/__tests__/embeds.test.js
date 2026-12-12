// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Editor } from '@tiptap/core';
import { Marked } from 'marked';
import { docExtensions } from '../modules/doc/extensions';
import { serializeDoc } from '../modules/doc/markdownReadable';
import { packMap, unpackMap } from '../modules/embeds/mapPayload';
import { gridFromFile, gridToTable, looksLikeTsv, parseTsv, MAX_ROWS } from '../modules/embeds/tables';
import { parseDeck, serializeDeck } from '../modules/slides/model/marp';

const FIXTURE = readFileSync(join(__dirname, '../modules/doc/fixtures/map-block.md'), 'utf8');
const load = (md) => new Editor({ extensions: docExtensions(), content: md, contentType: 'markdown' });

describe('map block', () => {
  it('opens as a map block, ordinary images stay images', () => {
    const ed = load(FIXTURE);
    const types = ed.getJSON().content.map((n) => n.type);
    expect(types).toEqual(['heading', 'paragraph', 'eogisMap', 'paragraph', 'image']);
    const map = ed.getJSON().content[2].attrs;
    expect(map.alt).toBe('Route [loop] of 12 May');
    expect(map.data).toMatch(/^q1Yq/);
    expect(map.src).toMatch(/^data:image\/webp;base64,/);
    ed.destroy();
  });

  it('is written back unchanged', () => {
    const out = serializeDoc(load(FIXTURE));
    expect(out).toBe(FIXTURE);
  });

  it('without its data is an ordinary image', () => {
    const ed = load(FIXTURE);
    ed.commands.command(({ tr }) => {
      let pos = -1;
      tr.doc.descendants((n, p) => {
        if (n.type.name === 'eogisMap') pos = p;
      });
      tr.setNodeMarkup(pos, undefined, { ...tr.doc.nodeAt(pos).attrs, data: null });
      return true;
    });
    const out = serializeDoc(ed);
    expect(out).not.toContain('eogis:map');
    expect(load(out).getJSON().content[2].type).toBe('image');
  });

  it('degrades to an image in a third-party Markdown renderer (marked)', () => {
    const html = new Marked().parse(FIXTURE); // a fresh instance: TipTap extends the shared one
    // The comment stays an HTML comment (invisible), the image is an <img>.
    expect(html).toMatch(/<!-- eogis:map [A-Za-z0-9+/=]+ -->/);
    expect(html).toMatch(/<img src="data:image\/webp;base64,[^"]+" alt="Route \[loop\] of 12 May">/);
    const text = new DOMParser().parseFromString(html, 'text/html').body.textContent;
    expect(text).not.toContain('eogis');
  });

  it('works in slides and with the map layout', () => {
    const deck = parseDeck(`---\nmarp: true\n---\n\n<!-- _class: map -->\n\n## The route\n\n${FIXTURE.split('\n').slice(4, 6).join('\n')}\n\n<!-- Point out the pass -->\n`);
    expect(deck.slides[0].layout).toBe('map');
    expect(deck.slides[0].notes).toBe('Point out the pass');
    expect(deck.slides[0].md).toContain('<!-- eogis:map q1Yq');
    const out = serializeDeck(deck);
    expect(out).toContain('<!-- _class: map -->');
    expect(serializeDeck(parseDeck(out))).toBe(out);
  });

  it('compresses its GeoJSON losslessly', async () => {
    const geojson = JSON.stringify({ type: 'FeatureCollection', features: Array.from({ length: 50 }, (_, i) => ({ type: 'Feature', properties: { name: `Place ${i} – é` }, geometry: { type: 'Point', coordinates: [2 + i / 100, 48] } })) });
    const packed = await packMap(geojson);
    expect(packed).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(packed.length).toBeLessThan(geojson.length);
    expect(await unpackMap(packed)).toBe(geojson);
  });
});

describe('tables from the spreadsheet', () => {
  it('recognizes a range copied as tab-separated text', () => {
    expect(looksLikeTsv('City\tPopulation\nNantes\t320000\n')).toBe(true);
    expect(looksLikeTsv('one line\ttwo')).toBe(false);
    expect(looksLikeTsv('deux\nlignes')).toBe(false);
    expect(parseTsv('a\t"b\tc"\n"d ""e"""\tf\n')).toEqual([['a', 'b\tc'], ['d "e"', 'f']]);
  });

  it('becomes a GFM table with a header row', () => {
    const { node, truncated } = gridToTable([['City', 'Population', ''], ['Nantes', '320 000', ''], ['A | B', '', ''], ['', '', '']]);
    expect(truncated).toBe(false);
    const ed = load('');
    ed.commands.insertContent(node);
    const md = serializeDoc(ed);
    expect(md).toContain('| City');
    expect(md).toMatch(/\| Nantes\s*\| 320 000\s*\|/);
    expect(md).toContain('A \\| B');
    const back = load(md).getJSON().content.find((n) => n.type === 'table');
    expect(back.content).toHaveLength(3);
    expect(back.content[0].content).toHaveLength(2);
    expect(back.content[0].content[0].type).toBe('tableHeader');
  });

  it('reads a spreadsheet file as displayed values, not formulas', async () => {
    // jsdom's File has no text(); browsers do.
    const file = { name: 'shopping.csv', text: async () => 'Product;Price;Total\nApples;1,5;=B2*2\n' };
    expect(await gridFromFile(file, 'fr')).toEqual([
      ['Product', 'Price', 'Total'],
      ['Apples', '1,5', '3'],
    ]);
  });

  it('is capped in size', () => {
    const { node, truncated } = gridToTable(Array.from({ length: MAX_ROWS + 10 }, (_, i) => [`r${i}`, 'x']));
    expect(truncated).toBe(true);
    expect(node.content).toHaveLength(MAX_ROWS);
  });
});
