// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { attributeNames, numericAttributes, parseGeoJson, roundGeometry, serializeGeoJson, toNumber } from '../modules/map/model/geojson';
import { normalizeColor, resolveStyle } from '../modules/map/model/simplestyle';
import { buildThematic, classIndex, classify, naturalBreaks, proportionalRadius } from '../modules/map/model/thematic';
import { analyzeCsv, readCsvPoints, readGpx, readKml, readKmz, writeFormat, writeKmz } from '../modules/map/model/formats';
import { kmlColor } from '../modules/map/model/kml';
import { item } from '../modules/map/model/geojson';
import { unzipSync, strFromU8 } from 'fflate';

const FILE = {
  type: 'FeatureCollection',
  name: 'communes',
  crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
  features: [
    { type: 'Feature', id: 7, properties: { nom: 'A', pop: 1200, 'marker-color': '#f00' }, geometry: { type: 'Point', coordinates: [2.123456789012, 48.1] } },
    { type: 'Feature', properties: null, geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] }, bbox: [0, 0, 1, 1], extra: { a: 1 } },
    { type: 'Feature', properties: { nom: 'C', pop: '3 400' }, geometry: null },
  ],
};

describe('GeoJSON documents', () => {
  it('round-trips files without changing anything', () => {
    const text = JSON.stringify(FILE, null, 2);
    const doc = parseGeoJson(text);
    const out = JSON.parse(serializeGeoJson(doc));
    expect(out).toEqual(FILE);
    expect(Object.keys(out)).toEqual(['type', 'name', 'crs', 'features']);
  });

  it('keeps the map state in a foreign member, last', () => {
    const doc = parseGeoJson(JSON.stringify(FILE));
    const out = JSON.parse(serializeGeoJson({ ...doc, eogis: { basemap: 'osm', view: { center: [2, 48], zoom: 6 } } }));
    expect(Object.keys(out).pop()).toBe('eogis');
    expect(out.eogis).toEqual({ version: 1, basemap: 'osm', view: { center: [2, 48], zoom: 6 } });
    const again = parseGeoJson(JSON.stringify(out));
    expect(again.eogis.basemap).toBe('osm');
    expect(again.root.eogis).toBeUndefined();
  });

  it('accepts a single feature or geometry and rejects other JSON', () => {
    expect(parseGeoJson('{"type":"Point","coordinates":[1,2]}').items).toHaveLength(1);
    expect(parseGeoJson('{"type":"Feature","properties":{},"geometry":null}').items).toHaveLength(1);
    expect(() => parseGeoJson('{"a":1}')).toThrow('not-geojson');
    expect(() => parseGeoJson('{oops')).toThrow('invalid-json');
    expect(parseGeoJson('').items).toEqual([]);
  });

  it('keeps one-line files on one line', () => {
    const big = { type: 'FeatureCollection', features: Array.from({ length: 60 }, (_, i) => ({ type: 'Feature', properties: { i }, geometry: { type: 'Point', coordinates: [i, i] } })) };
    expect(serializeGeoJson(parseGeoJson(JSON.stringify(big))).trim().split('\n')).toHaveLength(1);
  });

  it('rounds drawn coordinates to 7 decimals', () => {
    expect(roundGeometry({ type: 'Point', coordinates: [2.123456789, 48.987654321] }).coordinates).toEqual([2.1234568, 48.9876543]);
    expect(roundGeometry({ type: 'Polygon', coordinates: [[[0.11111111, 0], [1, 1], [0, 0]]] }).coordinates[0][0][0]).toBe(0.1111111);
  });

  it('lists attributes and numeric ones', () => {
    const { items } = parseGeoJson(JSON.stringify(FILE));
    expect(attributeNames(items)).toEqual(['nom', 'pop']);
    expect(numericAttributes(items)).toEqual(['pop']);
    expect(toNumber('3 400')).toBe(3400);
    expect(toNumber('1,5')).toBe(1.5);
    expect(toNumber('abc')).toBeNull();
  });
});

describe('simplestyle', () => {
  it('resolves members with spec defaults', () => {
    expect(normalizeColor('f00')).toBe('#ff0000');
    expect(normalizeColor('red', '#000000')).toBe('#000000');
    const s = resolveStyle({ stroke: '#123', 'stroke-width': '4', 'fill-opacity': 3 });
    expect(s).toMatchObject({ stroke: '#112233', strokeWidth: 4, fillOpacity: 1, fill: '#555555', markerSize: 'medium' });
  });
});

describe('thematic', () => {
  const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  it('classifies', () => {
    expect(classify(values, 'equal-intervals', 5)).toEqual([3, 5, 6, 8]);
    expect(classify(values, 'quantiles', 5)).toEqual([3, 5, 7, 9]);
    expect(naturalBreaks([1, 2, 3, 10, 11, 12, 30, 31], 3)).toEqual([10, 30]);
    expect(classIndex(1, [3, 5])).toBe(0);
    expect(classIndex(4, [3, 5])).toBe(1);
    expect(classIndex(99, [3, 5])).toBe(2);
    expect(classIndex(null, [3, 5])).toBe(-1);
  });
  it('keeps Jenks fast on large data', () => {
    const many = Array.from({ length: 50000 }, (_, i) => (i * 7919) % 100003);
    const t0 = performance.now();
    expect(naturalBreaks(many, 5)).toHaveLength(4);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
  it('builds choropleth colors and proportional radii', () => {
    const items = values.map((v, i) => ({ uid: `u${i}`, feature: { properties: { v } } }));
    items.push({ uid: 'none', feature: { properties: {} } });
    const th = buildThematic(items, { attribute: 'v', mode: 'choropleth', classes: 5, palette: 'blues' });
    expect(th.legend.items).toHaveLength(5);
    expect(th.legend.noData).toBe(1);
    expect(th.colorOf('u0')).toBe(th.legend.items[0].color);
    expect(th.colorOf('u9')).toBe(th.legend.items[4].color);
    const pr = buildThematic(items, { attribute: 'v', mode: 'proportional' });
    expect(pr.radiusOf('u9')).toBeCloseTo(36);
    expect(proportionalRadius(0, 10)).toBe(0);
    expect(pr.legend.items[0].value).toBe(10);
  });
});

describe('formats', () => {
  it('reads KML with names and styles', async () => {
    const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>
      <Style id="s"><LineStyle><color>ff0000ff</color><width>3</width></LineStyle></Style>
      <Placemark><name>Route</name><styleUrl>#s</styleUrl><LineString><coordinates>2,48 3,49</coordinates></LineString></Placemark>
      <Placemark><name>Ici</name><ExtendedData><Data name="pop"><value>12</value></Data></ExtendedData><Point><coordinates>2.5,48.5</coordinates></Point></Placemark>
    </Document></kml>`;
    const items = await readKml(kml);
    expect(items).toHaveLength(2);
    expect(items[0].feature.geometry.type).toBe('LineString');
    expect(items[0].feature.properties).toMatchObject({ title: 'Route', stroke: '#ff0000', 'stroke-width': 3 });
    expect(items[1].feature.properties).toEqual({ name: 'Ici', title: 'Ici', pop: '12' });
    expect(items[0].feature.properties.styleUrl).toBeUndefined();
    expect(items[0].feature.properties.fill).toBeUndefined();
    const back = await writeFormat('kml', items);
    expect(back).toContain('<name>Route</name>');
  });

  it('reads GPX tracks and waypoints', async () => {
    const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1">
      <wpt lat="48.1" lon="2.1"><name>Start</name></wpt>
      <trk><name>Rando</name><trkseg><trkpt lat="48" lon="2"/><trkpt lat="48.2" lon="2.2"/></trkseg></trk></gpx>`;
    const items = await readGpx(gpx);
    expect(items.map((i) => i.feature.geometry.type).sort()).toEqual(['MultiLineString', 'Point']);
    expect(items.find((i) => i.feature.geometry.type === 'Point').feature.properties.title).toBe('Start');
  });

  it('reads CSV points with French decimals and keeps codes as text', () => {
    const csv = analyzeCsv('nom;latitude;longitude;cp;pop\nNantes;47,2184;-1,5536;44000;320000\nZéro;;;01000;5\nBrest;48,39;-4,49;29200;140000\n');
    expect([csv.lat, csv.lon]).toEqual([1, 2]);
    const { items, skipped } = readCsvPoints(csv);
    expect(skipped).toBe(1);
    expect(items[0].feature).toEqual({ type: 'Feature', properties: { nom: 'Nantes', cp: 44000, pop: 320000 }, geometry: { type: 'Point', coordinates: [-1.5536, 47.2184] } });
    expect(analyzeCsv('adresse,ville\n1 rue X,Nantes\n').address).toBe(0);
  });
});

describe('KML, KMZ and GPX exports keep the map styles', () => {
  const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path stroke="currentColor" d="M1 1h20"/></svg>';
  const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const items = () => [
    item({ type: 'Feature', properties: { title: 'Chien', description: 'Un chien', 'marker-color': '#ec4647', 'marker-size': 'large', 'eogis-icon': ICON, 'eogis-icon-name': 'dog', 'eogis-photo': PHOTO, 'eogis-photo-credit': 'Dog — Ann, CC BY', 'eogis-photo-link': 'https://commons.wikimedia.org/wiki/File:Dog.jpg', 'eogis-photo-show': true, 'eogis-label': true }, geometry: { type: 'Point', coordinates: [2, 48] } }),
    item({ type: 'Feature', properties: { title: 'Plain', 'marker-color': '#257de0' }, geometry: { type: 'Point', coordinates: [2.1, 48.1] } }),
    item({ type: 'Feature', properties: { title: 'Route', stroke: '#0000ff', 'stroke-width': 4, 'stroke-opacity': 0.5 }, geometry: { type: 'LineString', coordinates: [[2, 48], [3, 49]] } }),
    item({ type: 'Feature', properties: { title: 'Zone', fill: '#00b894', 'fill-opacity': 0.4, 'stroke-width': 0 }, geometry: { type: 'Polygon', coordinates: [[[2, 48], [3, 48], [3, 49], [2, 48]]] } }),
  ];
  const xml = (text) => new DOMParser().parseFromString(text, 'application/xml');
  const styleOf = (doc, i) => doc.getElementsByTagName('Placemark')[i].getElementsByTagName('Style')[0];

  it('converts colours to KML aabbggrr', () => {
    expect(kmlColor('#ec4647')).toBe('ff4746ec');
    expect(kmlColor('#0000ff', 0.5)).toBe('80ff0000');
    expect(kmlColor('nonsense')).toBe('ff7e7e7e');
  });

  it('KML: a style per placemark (point colour and size, line, polygon, labels)', async () => {
    const doc = xml(await writeFormat('kml', items()));
    const p = styleOf(doc, 0);
    expect(p.getElementsByTagName('IconStyle')[0].getElementsByTagName('color')[0].textContent).toBe('ff4746ec');
    expect(p.getElementsByTagName('IconStyle')[0].getElementsByTagName('scale')[0].textContent).toBe('1.3');
    expect(p.getElementsByTagName('Icon')).toHaveLength(0); // plain KML: the viewer's own marker
    expect(p.getElementsByTagName('LabelStyle')[0].textContent).toBe('1');
    expect(styleOf(doc, 1).getElementsByTagName('LabelStyle')[0].textContent).toBe('0');
    const line = styleOf(doc, 2).getElementsByTagName('LineStyle')[0];
    expect(line.getElementsByTagName('color')[0].textContent).toBe('80ff0000');
    expect(line.getElementsByTagName('width')[0].textContent).toBe('4');
    const poly = styleOf(doc, 3).getElementsByTagName('PolyStyle')[0];
    expect(poly.getElementsByTagName('color')[0].textContent).toBe('6694b800');
    expect(poly.getElementsByTagName('outline')[0].textContent).toBe('0');
    // Schema order: the style comes before ExtendedData and the geometry.
    const names = [...doc.getElementsByTagName('Placemark')[2].children].map((c) => c.localName);
    expect(names.indexOf('Style')).toBeLessThan(names.indexOf('ExtendedData'));
    expect(names.indexOf('Style')).toBeLessThan(names.indexOf('LineString'));
  });

  it('KML: the thematic map colours polygons and lines', async () => {
    const its = items();
    const doc = xml(await writeFormat('kml', its, { themeColorOf: (uid) => (uid === its[3].uid ? '#08519c' : null) }));
    expect(styleOf(doc, 3).getElementsByTagName('PolyStyle')[0].getElementsByTagName('color')[0].textContent).toBe('d99c5108');
  });

  it('KML opened again in EoGIS keeps the EoGIS properties, switches as booleans', async () => {
    const back = await readKml(await writeFormat('kml', items()));
    expect(back[0].feature.properties).toMatchObject({ title: 'Chien', 'eogis-icon': ICON, 'eogis-photo': PHOTO, 'eogis-photo-show': true, 'eogis-label': true });
  });

  it('KMZ: doc.kml first, one picture per point look, photos as files shown in the balloon, read back whole', async () => {
    const drawn = [];
    const renderPoint = async (s, color) => {
      drawn.push([color, s.markerSize, !!s.icon]);
      return new Uint8Array([137, 80, 78, 71]);
    };
    const bytes = await writeKmz(items(), { renderPoint });
    const files = unzipSync(bytes);
    expect(Object.keys(files)[0]).toBe('doc.kml');
    expect(Object.keys(files).sort()).toEqual(['doc.kml', 'icons/point-1.png', 'icons/point-2.png', 'photos/photo-1.jpg']);
    expect(drawn).toEqual([['#ec4647', 'large', true], ['#257de0', 'medium', false]]);
    const kml = strFromU8(files['doc.kml']);
    const doc = xml(kml);
    const icon = styleOf(doc, 0).getElementsByTagName('IconStyle')[0];
    expect(icon.getElementsByTagName('href')[0].textContent).toBe('icons/point-1.png');
    expect(icon.getElementsByTagName('scale')[0].textContent).toBe('1.38'); // (2 × 20 + 4) / 32
    const desc = doc.getElementsByTagName('Placemark')[0].getElementsByTagName('description')[0].textContent;
    expect(desc).toContain('<p>Un chien</p>');
    expect(desc).toContain('<img src="photos/photo-1.jpg" width="320"/>');
    expect(desc).toContain('<a href="https://commons.wikimedia.org/wiki/File:Dog.jpg">Dog — Ann, CC BY</a>');
    expect(kml).not.toContain('base64'); // the photo is a file, not text
    const back = await readKmz(bytes);
    expect(back).toHaveLength(4);
    expect(back[0].feature.properties['eogis-photo']).toBe(PHOTO);
    expect(back[0].feature.properties['eogis-photo-file']).toBeUndefined();
    expect(back[0].feature.properties['eogis-icon']).toBe(ICON);
  });

  it('GPX: descriptions, the icon name as waypoint symbol, EoGIS as creator', async () => {
    const doc = xml(await writeFormat('gpx', items()));
    expect(doc.documentElement.getAttribute('creator')).toBe('EoGIS');
    const wpt = doc.getElementsByTagName('wpt')[0];
    expect([...wpt.children].map((c) => c.localName)).toEqual(['name', 'desc', 'sym']);
    expect(wpt.getElementsByTagName('desc')[0].textContent).toBe('Un chien');
    expect(wpt.getElementsByTagName('sym')[0].textContent).toBe('dog');
    expect(doc.getElementsByTagName('rte')).toHaveLength(1);
    expect(doc.getElementsByTagName('wpt')).toHaveLength(2);
  });
});
