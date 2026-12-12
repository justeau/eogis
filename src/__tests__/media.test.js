// @vitest-environment jsdom
/**
 * Media library (M17): catalogue built from the npm packages, search, colours, and media
 * kept by every format (SVG first, PNG copy next to it in OpenDocument files).
 * MEDIA_OUT=folder writes the generated .odt/.odp/.ods for checking in LibreOffice.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { buildMediaCatalog, fold as buildFold } from '../../vite/media/catalog';
import { buildSvg, fold, mediaColor, recolorMedia, searchItems, svgDataUrl, svgFromDataUrl } from '../modules/media/library';
import { writeOdt } from '../modules/doc/rich/odt/write';
import { readOdt } from '../modules/doc/rich/odt/read';
import { writeOdp } from '../modules/slides/model/odp/write';
import { readOdp } from '../modules/slides/model/odp/read';
import { imageObject, newDeck } from '../modules/slides/model/deck';
import { Sheet } from '../modules/sheet/model/engine';
import { Book } from '../modules/sheet/model/book';
import { readSpreadsheet, writeSpreadsheet } from '../modules/sheet/model/spreadsheet';
import { parseGeoJson, serializeGeoJson, attributeNames } from '../modules/map/model/geojson';
import { resolveStyle } from '../modules/map/model/simplestyle';
import { existingMapAttrs } from '../modules/embeds/existingMap';
import { unpackMap } from '../modules/embeds/mapPayload';
import { isFreeLicence, parsePhotos, photoCredit, photoQuery, plainText } from '../modules/media/photos';

const { files } = buildMediaCatalog();
const json = (path) => JSON.parse(files.get(path));

/** Index rows expanded as the client does (library.js loadSet). */
function expand(id) {
  const raw = json(`${id}/index.json`);
  const set = { id, w: raw.w, h: raw.h, mono: raw.mono };
  set.items = raw.items.map(([name, chunk, cat, en, fr, k]) => {
    const label = en || name;
    return { set: id, name, chunk, cat, en: label, fr: fr || label, text: ` ${fold(`${name.replace(/-/g, ' ')} ${label} ${fr} ${k}`)} ` };
  });
  return set;
}
const bodyOf = (set, name) => json(`${set.id}/${set.items.find((i) => i.name === name).chunk}.json`)[name];

const icons = expand('icons');
const emoji = expand('emoji');
const home = buildSvg(icons, { set: 'icons', name: 'home' }, bodyOf(icons, 'home'), { color: '#c00000', size: 128 });
const sun = buildSvg(emoji, { set: 'emoji', name: 'sun' }, bodyOf(emoji, 'sun'), { size: 96 });
const HOME = svgDataUrl(home);
const SUN = svgDataUrl(sun);
// 2×1 PNG standing for the copy drawn by the browser
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwnwEIAAz+Af8fwG6rAAAAAElFTkSuQmCC'), (c) => c.charCodeAt(0));
const pngCopies = (...srcs) => new Map(srcs.map((s) => [s, { bytes: PNG, mime: 'image/png', ext: 'png', type: 'png', width: 128, height: 128 }]));

const out = process.env.MEDIA_OUT;
const save = (name, bytes) => {
  if (!out) return;
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, name), bytes);
};

describe('catalogue', () => {
  it('lists four sets with their licence and leaves out brand logos', () => {
    const sets = json('sets.json');
    expect(sets.map((s) => s.id)).toEqual(['icons', 'emoji', 'color', 'shapes']);
    for (const s of sets) expect(['MIT', 'AGPL-3.0-or-later']).toContain(s.licence);
    expect(sets.find((s) => s.id === 'icons').count).toBeGreaterThan(5000);
    expect(sets.find((s) => s.id === 'emoji').count).toBeGreaterThan(1500);
    expect(icons.items.some((i) => i.name.startsWith('brand-'))).toBe(false);
    // No skin-tone duplicates of the emojis.
    expect(emoji.items.some((i) => /-(light|medium|dark)$/.test(i.name))).toBe(false);
  });

  it('cuts the SVG bodies into small chunks, every item in its chunk', () => {
    for (const id of ['icons', 'emoji', 'color', 'shapes']) {
      const set = expand(id);
      const chunks = new Map();
      for (const it of set.items) {
        if (!chunks.has(it.chunk)) chunks.set(it.chunk, json(`${id}/${it.chunk}.json`));
        expect(chunks.get(it.chunk)[it.name], `${id}/${it.name}`).toMatch(/</);
      }
      for (const [n] of chunks) expect(files.get(`${id}/${n}.json`).length).toBeLessThan(200_000);
    }
  });

  it('ships the licence notices of the sets', () => {
    const text = files.get('licenses.txt');
    for (const holder of ['Paweł Kuna', 'Microsoft Corporation', 'Icons8', 'Miles Johnson']) expect(text).toContain(holder);
    expect(text.match(/Permission is hereby granted/g)).toHaveLength(4);
  });

  it('is identical from one build to the next (hashed folder)', () => {
    expect(buildMediaCatalog().hash).toBe(buildMediaCatalog().hash);
  });

  it('finds items with French and English words, accents ignored', () => {
    const names = (set, q) => searchItems(set.items, q).map((i) => i.name);
    expect(names(icons, 'maison')).toContain('home');
    expect(names(icons, 'house')).toContain('home');
    expect(names(icons, 'fleche droite')).toContain('arrow-right');
    expect(names(icons, 'flèche droite')[0]).toMatch(/arrow/);
    expect(names(emoji, 'soleil')).toContain('sun');
    expect(names(emoji, 'vélo')).toContain('bicycle');
    expect(names(icons, 'zzzzqx')).toEqual([]);
    expect(buildFold('Éléphant œuf')).toBe('elephant oeuf');
  });

  it('gives French labels and categories', () => {
    expect(icons.items.find((i) => i.name === 'home').fr).toBe('Maison');
    expect(emoji.items.find((i) => i.name === 'grinning-face').fr).toBe('Visage rieur');
    expect(json('emoji/index.json').cats[0]).toEqual(['smileys-emotion', 'Smileys & emotion', 'Smileys et émotions']);
  });
});

describe('library SVG', () => {
  it('draws single-colour items in the chosen colour, without currentColor', () => {
    expect(home).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="128" height="128" viewBox="0 0 24 24"/);
    expect(home).not.toContain('currentColor');
    expect(home).toContain('stroke="#c00000"');
    expect(mediaColor(HOME)).toBe('#c00000');
    expect(svgFromDataUrl(HOME)).toBe(home);
  });

  it('recolours a single-colour item, not a colour one', () => {
    const blue = recolorMedia(HOME, '#0070c0');
    expect(mediaColor(blue)).toBe('#0070c0');
    expect(svgFromDataUrl(blue)).not.toContain('#c00000');
    expect(mediaColor(SUN)).toBe(null);
    expect(recolorMedia(SUN, '#0070c0')).toBe(null);
    expect(recolorMedia('data:image/png;base64,AAAA', '#0070c0')).toBe(null);
  });

  it('encodes non-ASCII text safely', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><title>Été</title></svg>';
    expect(svgFromDataUrl(svgDataUrl(svg))).toBe(svg);
  });
});

describe('formats keep library media', () => {
  it('.odt: SVG then its PNG copy, read back as the SVG with its size', () => {
    const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Media' }] }, { type: 'image', attrs: { src: HOME, alt: 'Home', width: 128, height: 128 } }, { type: 'image', attrs: { src: SUN, alt: 'Sun', width: 96, height: 96, align: 'center' } }] };
    const bytes = writeOdt(doc, { images: pngCopies(HOME, SUN), title: 'Media' });
    save('media.odt', bytes);
    const zip = unzipSync(bytes);
    const content = strFromU8(zip['content.xml']);
    expect(content).toMatch(/<draw:image xlink:href="Pictures\/image\d+\.svg"[^>]*draw:mime-type="image\/svg\+xml"\/><draw:image xlink:href="Pictures\/image\d+\.png"/);
    expect(strFromU8(zip['META-INF/manifest.xml'])).toContain('image/svg+xml');
    const images = [];
    const walk = (n) => (n.type === 'image' ? images.push(n.attrs) : n.content?.forEach(walk));
    walk(readOdt(bytes).json);
    expect(images.map((a) => [a.src, a.alt, a.width])).toEqual([
      [HOME, 'Home', 128],
      [SUN, 'Sun', 96],
    ]);
  });

  it('.odp: SVG then its PNG copy, read back as the SVG', () => {
    const deck = newDeck('Media', '');
    deck.slides[0].objects.push(imageObject(HOME, 100, 100, 200, 200, 'Home'), imageObject(SUN, 400, 100, 200, 200, 'Sun'));
    const bytes = writeOdp(deck, { images: pngCopies(HOME, SUN), title: 'Media' });
    save('media.odp', bytes);
    expect(strFromU8(unzipSync(bytes)['content.xml'])).toMatch(/draw:mime-type="image\/svg\+xml"><text:p\/><\/draw:image><draw:image xlink:href="Pictures\/\d+\.png"/);
    const back = readOdp(bytes).deck.slides[0].objects.filter((o) => o.type === 'image');
    expect(back.map((o) => [o.src, o.alt, Math.round(o.w)])).toEqual([
      [HOME, 'Home', 200],
      [SUN, 'Sun', 200],
    ]);
  });

  it('.ods: an image placed on a sheet keeps its cell, offset and size', async () => {
    const sheet = new Sheet({ name: 'Sheet1', rows: [['Budget', '12']] });
    sheet.charts = [{ id: 'i1', type: 'image', src: HOME, alt: 'Home', anchor: { r: 2, c: 1, dx: 5, dy: 3 }, w: 128, h: 128 }];
    const book = new Book({ sheets: [sheet] });
    const bytes = await writeSpreadsheet(book, 'ods', { images: pngCopies(HOME) });
    save('media.ods', bytes);
    const zip = unzipSync(bytes);
    expect(Object.keys(zip).filter((n) => n.startsWith('Pictures/')).sort()).toEqual(['Pictures/0001.svg', 'Pictures/0002.png']);
    const { book: back } = await readSpreadsheet(bytes);
    const [img] = back.sheets[0].charts;
    expect(img).toMatchObject({ type: 'image', src: HOME, alt: 'Home', w: 128, h: 128, anchor: { r: 2, c: 1, dx: 5, dy: 3 } });
  });

  it('.geojson: the map icon is kept, hidden from the attribute table, used as the point symbol', () => {
    const template = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${bodyOf(icons, 'bike')}</svg>`;
    const text = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { title: 'Bike', 'marker-color': '#257de0', 'eogis-icon': template }, geometry: { type: 'Point', coordinates: [2.35, 48.85] } }] });
    const doc = parseGeoJson(text);
    expect(JSON.parse(serializeGeoJson(doc)).features[0].properties['eogis-icon']).toBe(template);
    expect(attributeNames(doc.items)).toEqual(['title']);
    expect(resolveStyle(doc.items[0].feature.properties).icon).toBe(template);
    expect(resolveStyle({ 'eogis-icon': 'not an svg' }).icon).toBe('');
  });

  it('.geojson: a photo attached to a point is kept with its credit, hidden from the table, shown only if asked', () => {
    const photo = 'data:image/jpeg;base64,/9j/4AAQ';
    const props = { title: 'Lighthouse', 'eogis-photo': photo, 'eogis-photo-credit': 'Lighthouse — Jane, CC BY-SA 4.0, Wikimedia Commons', 'eogis-photo-link': 'https://commons.wikimedia.org/wiki/File:L.jpg' };
    const text = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [8.7, 41.9] } }] });
    const doc = parseGeoJson(text);
    expect(JSON.parse(serializeGeoJson(doc)).features[0].properties).toEqual(props);
    expect(attributeNames(doc.items)).toEqual(['title']);
    expect(resolveStyle(props)).toMatchObject({ photo, photoCredit: props['eogis-photo-credit'], photoLink: props['eogis-photo-link'], photoShow: false });
    expect(resolveStyle({ ...props, 'eogis-photo-show': true }).photoShow).toBe(true);
    // Only image data URLs and https links are used.
    expect(resolveStyle({ 'eogis-photo': 'https://example.com/a.jpg', 'eogis-photo-link': 'javascript:alert(1)' })).toMatchObject({ photo: '', photoLink: '' });
  });
});

describe('photos (Wikimedia Commons)', () => {
  const words = json('photo-words.json');
  const page = (index, title, license, licenceName, extra = {}) => ({
    pageid: index + 100,
    index,
    title: `File:${title}`,
    imageinfo: [
      {
        mime: 'image/jpeg',
        width: 4000,
        height: 3000,
        url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${title}`,
        thumburl: `https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/${title}/330px-${title}?utm_source=commons.wikimedia.org`,
        descriptionurl: `https://commons.wikimedia.org/wiki/File:${title}`,
        extmetadata: { License: { value: license }, LicenseShortName: { value: licenceName }, Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Jane">Jane &amp; Co</a>' }, ObjectName: { value: title.replace('.jpg', '') } },
        ...extra,
      },
    ],
  });

  it('also searches French words in English, bitmaps only', () => {
    expect(words.chat).toBe('cat');
    expect(photoQuery('chat noir', words)).toBe('filetype:bitmap cat black OR chat noir');
    expect(photoQuery('  Plage ', words)).toBe('filetype:bitmap beach OR Plage');
    expect(photoQuery('lighthouse', words)).toBe('filetype:bitmap lighthouse');
    expect(photoQuery('   ', words)).toBe('');
  });

  it('keeps only free licences that allow reuse', () => {
    for (const [code, name] of [['cc0', 'CC0'], ['pd', 'Public domain'], ['cc-by-4.0', 'CC BY 4.0'], ['cc-by-sa-3.0', 'CC BY-SA 3.0'], ['', 'Public domain']]) expect(isFreeLicence(code, name), name).toBe(true);
    for (const [code, name] of [['', ''], ['gfdl', 'GFDL'], ['cc-by-nc-4.0', 'CC BY-NC 4.0'], ['cc-by-nd-4.0', 'CC BY-ND 4.0'], ['fair use', 'Fair use']]) expect(isFreeLicence(code, name), name).toBe(false);
  });

  it('reads the search results in order, without tracking parameters, with a credit', () => {
    const photos = parsePhotos([page(2, 'Lighthouse.jpg', 'cc-by-sa-4.0', 'CC BY-SA 4.0'), page(1, 'Beach.jpg', 'cc0', 'CC0'), page(3, 'Logo.jpg', 'gfdl', 'GFDL'), page(4, 'Map.svg', 'cc0', 'CC0', { mime: 'image/svg+xml' })]);
    expect(photos.map((p) => p.title)).toEqual(['Beach', 'Lighthouse']);
    expect(photos[1]).toMatchObject({ author: 'Jane & Co', licence: 'CC BY-SA 4.0', pd: false, width: 4000, file: 'File:Lighthouse.jpg', page: 'https://commons.wikimedia.org/wiki/File:Lighthouse.jpg' });
    expect(photos[1].thumb).toBe('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Lighthouse.jpg/330px-Lighthouse.jpg');
    expect(photoCredit(photos[1])).toBe('Lighthouse — Jane & Co, CC BY-SA 4.0, Wikimedia Commons');
    expect(photoCredit({ title: 'Old map', author: '', licence: 'Public domain' })).toBe('Old map — Public domain, Wikimedia Commons');
    expect(plainText('<bdi>A<br>B</bdi>  <script>x</script>')).not.toContain('<');
  });
});

describe('existing maps in documents', () => {
  const geo = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { title: 'Lighthouse', 'marker-color': '#ec4647' }, geometry: { type: 'Point', coordinates: [8.7, 41.9] } }], eogis: { version: 1, basemap: 'ign-plan', view: { center: [8.7, 41.9], zoom: 12 } } });

  it('copies the whole map (features, basemap, view) into the data of a map block', async () => {
    const attrs = await existingMapAttrs(geo, 'Corsica.geojson');
    expect(attrs.alt).toBe('Corsica');
    const back = JSON.parse(await unpackMap(attrs.data));
    expect(back.features[0].properties.title).toBe('Lighthouse');
    expect(back.eogis).toMatchObject({ basemap: 'ign-plan', view: { center: [8.7, 41.9], zoom: 12 } });
    await expect(existingMapAttrs('not json', 'x.geojson')).rejects.toThrow();
  });

  it('.ods: a map placed on a sheet keeps its picture, size, place and map data', async () => {
    const WEBP = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
    const { data } = await existingMapAttrs(geo, 'Corsica');
    const sheet = new Sheet({ name: 'Sheet1', rows: [['Sites']] });
    sheet.charts = [{ id: 'm1', type: 'map', src: WEBP, alt: 'Corsica', data, anchor: { r: 1, c: 2, dx: 4, dy: 4 }, w: 640, h: 330 }];
    const bytes = await writeSpreadsheet(new Book({ sheets: [sheet] }), 'ods', { images: pngCopies(WEBP) });
    save('map.ods', bytes);
    expect(strFromU8(unzipSync(bytes)['content.xml'])).toContain(`<svg:desc>eogis:map:${data}</svg:desc>`);
    const { book } = await readSpreadsheet(bytes);
    const [map] = book.sheets[0].charts;
    expect(map).toMatchObject({ type: 'map', alt: 'Corsica', data, w: 640, h: 330, anchor: { r: 1, c: 2, dx: 4, dy: 4 } });
    expect(map.src).toMatch(/^data:image\/png;base64,/);
  });
});
