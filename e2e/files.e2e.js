// M14: files. Each editor saves its native OpenDocument / GeoJSON file and reopens it without loss,
// every export produces a readable file, Office exports reopen (import), and a dropped file opens
// in the right module. The File System Access API is removed so that saving downloads a copy and
// opening goes through <input type=file>, which Playwright can drive (same path as Firefox/Safari).
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { test, expect } from '@playwright/test';
import { expectClean, exportAs, open, save, watch } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    for (const k of ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker']) {
      delete Window.prototype[k];
      delete window[k];
    }
  });
});

const isZip = (b) => b.length > 100 && b[0] === 0x50 && b[1] === 0x4b; // "PK": ODF and OOXML are ZIP files
const odfMime = (b) => b.subarray(38, 38 + 60).toString('latin1'); // stored first: the "mimetype" entry

test('Text: a Markdown file opens, is edited and saved back as Markdown (parser loaded on demand)', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/doc');
  await expect(page.locator('.ProseMirror')).toBeVisible();
  const md = '# Notes de terrain\n\nTexte en **gras** et un [lien](https://eogis.com/).\n\n- un\n- deux\n';
  await open(page, { name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from(md) });
  await expect(page).toHaveTitle(/notes\.md/);
  const editor = page.locator('.ProseMirror');
  await expect(editor.locator('h1')).toHaveText('Notes de terrain');
  await expect(editor.locator('strong')).toHaveText('gras');
  await expect(editor.locator('li')).toHaveCount(2);
  await editor.locator('li').last().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('trois');
  const saved = await save(page);
  expect(saved.name).toBe('notes.md');
  expect((await readFile(saved.path)).toString('utf8')).toBe('# Notes de terrain\n\nTexte en **gras** et un [lien](https://eogis.com/).\n\n- un\n- deux\n- trois\n');
  await expectClean(seen);
});

test('Text: .odt saved and reopened with its formatting; DOCX and HTML exports; DOCX reopens', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/doc');
  await page.locator('.ProseMirror').click();
  await page.keyboard.type('# ODT round trip');
  await page.keyboard.press('Enter');
  await page.keyboard.type('A paragraph in **bold** and *italic*.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Centred line');
  await page.keyboard.press('Control+Shift+e');
  await expect(page.locator('.ProseMirror p', { hasText: 'Centred line' })).toHaveCSS('text-align', 'center');

  const saved = await save(page);
  expect(saved.name).toBe('ODT round trip.odt'); // named after the first heading
  const odt = await readFile(saved.path);
  expect(isZip(odt)).toBe(true);
  expect(odfMime(odt)).toContain('application/vnd.oasis.opendocument.text');

  for (const ext of ['docx', 'html']) {
    const out = await exportAs(page, ext);
    if (ext === 'html') expect(out.bytes.toString('utf8')).toContain('ODT round trip');
    else expect(isZip(out.bytes), `${ext} is a ZIP`).toBe(true);
    if (ext === 'docx') saved.docx = out.path;
  }

  // Reopen the .odt in a new document.
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Ouvrir un fichier' }).click();
  await (await chooser).setFiles(saved.file);
  await expect(page).toHaveURL(/\/doc\?id=/);
  await expect(page.locator('.ProseMirror h1')).toHaveText('ODT round trip');
  await expect(page.locator('.ProseMirror strong')).toHaveText('bold');
  await expect(page.locator('.ProseMirror em')).toHaveText('italic');
  await expect(page.locator('.ProseMirror p', { hasText: 'Centred line' })).toHaveCSS('text-align', 'center');

  // The Word export reopens as a new .odt (import).
  await open(page, { name: 'Export.docx', mimeType: 'application/octet-stream', buffer: await readFile(saved.docx) });
  await expect(page).toHaveTitle(/Export\.odt/);
  await expect(page.locator('.ProseMirror')).toContainText('ODT round trip');
  await expect(page.locator('.ProseMirror strong')).toHaveText('bold');
  await expectClean(seen);
});

test('Spreadsheet: .ods saved and reopened with formulas and sheets; XLSX, ODS and CSV exports reopen', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/sheet');
  await page.locator('.sheet-grid').focus();
  for (const v of ['12', '30', '=SOMME(A1:A2)']) {
    await page.keyboard.type(v);
    await page.keyboard.press('Enter');
  }
  await page.getByRole('button', { name: 'Ajouter une feuille' }).click();
  await page.keyboard.type('=Feuille1!A3*2');
  await page.keyboard.press('Enter');

  const saved = await save(page);
  expect(saved.name).toBe('Sans titre.ods');
  const ods = await readFile(saved.path);
  expect(odfMime(ods)).toContain('application/vnd.oasis.opendocument.spreadsheet');

  const exports = {};
  for (const ext of ['xlsx', 'ods', 'csv']) exports[ext] = await exportAs(page, ext);
  expect(isZip(exports.xlsx.bytes)).toBe(true);
  expect(isZip(exports.ods.bytes)).toBe(true);

  const a3 = async (value) => {
    await page.locator('.sheet-grid').focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#sheet-active-cell')).toHaveText(new RegExp(`A3, ${value}`));
  };

  await open(page, saved.file);
  await expect(page).toHaveURL(/\/sheet\?id=/);
  await expect(page.getByRole('tab')).toHaveCount(2);
  await page.getByRole('tab', { name: 'Feuille1' }).click();
  await a3(42);
  await expect(page.getByRole('textbox', { name: 'Contenu de la cellule' })).toHaveValue('=SOMME(A1:A2)');
  await page.getByRole('tab', { name: 'Feuille2' }).click();
  await page.locator('.sheet-grid').focus();
  await page.keyboard.press('Control+Home');
  await expect(page.locator('#sheet-active-cell')).toHaveText(/A1, 84/);

  // XLSX keeps every sheet; CSV holds the values of the sheet that was active (Feuille2).
  await open(page, { name: 'Export.xlsx', mimeType: 'application/octet-stream', buffer: exports.xlsx.bytes });
  await expect(page).toHaveTitle(/Export\.(xlsx|ods)/);
  await expect(page.getByRole('tab')).toHaveCount(2);
  await page.getByRole('tab', { name: 'Feuille1' }).click();
  await a3(42);
  expect(exports.csv.bytes.toString('utf8').replace(/^\uFEFF/, '').trim()).toBe('84');
  await open(page, { name: 'Export.csv', mimeType: 'text/csv', buffer: exports.csv.bytes });
  await expect(page).toHaveTitle(/Export\.(csv|ods)/);
  await page.locator('.sheet-grid').focus();
  await page.keyboard.press('Control+Home');
  await expect(page.locator('#sheet-active-cell')).toHaveText(/A1, 84/);
  await expectClean(seen);
});

test('Slides: .odp saved and reopened; PPTX and HTML exports', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/slides');
  await expect(page.locator('.edit-canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle diapositive', exact: true }).click();
  await page.keyboard.type('D');
  await page.waitForTimeout(200);
  await page.keyboard.type('iapo aller-retour');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Forme' }).click();
  await page.getByRole('menuitem', { name: 'Étoile' }).click();
  await page.keyboard.press('Escape');

  const saved = await save(page);
  expect(saved.name).toBe('Titre de la présentation.odp'); // named after the first title
  expect(odfMime(await readFile(saved.path))).toContain('application/vnd.oasis.opendocument.presentation');

  const pptx = await exportAs(page, 'pptx');
  expect(isZip(pptx.bytes)).toBe(true);
  const html = await exportAs(page, 'html');
  expect(html.bytes.toString('utf8')).toContain('Diapo aller-retour');

  await open(page, saved.file);
  await expect(page).toHaveURL(/\/slides\?id=/);
  await expect(page.locator('nav').getByText('Diapo aller-retour')).toBeVisible();
  await expect(page.locator('nav .so-shape')).toHaveCount(1);

  // The PowerPoint export opens again as a new .odp presentation.
  await open(page, { name: 'Diapos.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: pptx.bytes });
  await expect(page).toHaveTitle(/Diapos\.odp/);
  await expect(page.locator('nav').getByText('Diapo aller-retour')).toBeVisible();
  await expect(page.locator('nav .so-shape')).toHaveCount(1);
  await page.waitForTimeout(2500); // autosave delay
  await expectClean(seen);
});

const GEOJSON = JSON.stringify({
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { name: 'Nantes', population: 320000 }, geometry: { type: 'Point', coordinates: [-1.5536, 47.2184] } },
    { type: 'Feature', properties: { name: 'Rennes', population: 225000 }, geometry: { type: 'Point', coordinates: [-1.6778, 48.1173] } },
    {
      type: 'Feature',
      properties: { name: 'Trajet' },
      geometry: { type: 'LineString', coordinates: [[-1.5536, 47.2184], [-1.6778, 48.1173]] },
    },
  ],
});

test('Map: GeoJSON imported, saved and reopened; KML, GPX, CSV and PNG exports', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/map');
  await expect(page.locator('.ol-viewport')).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Importer des données/ }).click();
  await (await chooser).setFiles({ name: 'cities.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(GEOJSON) });
  await expect(page.getByText('3 objets importés depuis cities.geojson.')).toBeVisible();

  const saved = await save(page);
  expect(saved.name).toMatch(/\.geojson$/);
  const json = JSON.parse(await readFile(saved.path, 'utf8'));
  expect(json.features.map((f) => f.properties.name)).toEqual(['Nantes', 'Rennes', 'Trajet']);
  expect(json.features[0].properties.population).toBe(320000);

  for (const ext of ['kml', 'gpx', 'csv']) {
    const out = await exportAs(page, ext);
    expect(out.bytes.toString('utf8'), ext).toContain('Rennes');
  }
  const png = await exportAs(page, 'png');
  expect(png.bytes.subarray(1, 4).toString('latin1')).toBe('PNG');

  await page.goto('/');
  await page.getByRole('button', { name: 'Carte' }).first().click();
  await open(page, saved.file);
  await expect(page).toHaveTitle(new RegExp(saved.name.replace('.', '\\.')));
  await page.getByRole('button', { name: 'Table attributaire' }).click();
  await expect(page.getByText('3 objets')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Nantes' }).or(page.getByRole('textbox', { name: /Nantes/ })).or(page.getByText('Nantes')).first()).toBeVisible();
  await expectClean(seen);
});

test('Spreadsheet: XLSX keeps the chart (native, linked to the cells) and the icon, and reopens them', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/sheet');
  await page.locator('.sheet-grid').focus();
  for (const [i, column] of [['Ville', 'Nantes', 'Rennes'], ['Ventes', '120', '80']].entries()) {
    await page.keyboard.press('Control+Home');
    if (i) await page.keyboard.press('ArrowRight');
    for (const v of column) {
      await page.keyboard.type(v);
      await page.keyboard.press('Enter');
    }
  }
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowRight');
  await page.getByRole('button', { name: 'Insérer un graphique' }).click();
  await page.getByRole('menuitem', { name: 'Barres', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.sheet-chart:not(.is-image)')).toHaveCount(1);
  await page.getByRole('button', { name: 'Icônes et médias…' }).click();
  await page.locator('.media-panel').getByRole('searchbox').fill('maison');
  await page.locator('.media-panel').getByRole('button', { name: 'Maison', exact: true }).click();
  await page.locator('.media-panel').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.locator('.sheet-chart.is-image')).toHaveCount(1);

  const xlsx = await exportAs(page, 'xlsx');
  const files = unzipSync(new Uint8Array(xlsx.bytes));
  expect(Object.keys(files)).toEqual(expect.arrayContaining(['xl/charts/chart1.xml', 'xl/drawings/drawing1.xml', 'xl/media/image1.png']));
  expect(strFromU8(files['xl/charts/chart1.xml'])).toContain("<c:f>'Feuille1'!$B$2:$B$3</c:f>");
  expect(Buffer.from(files['xl/media/image1.png'].subarray(1, 4)).toString('latin1')).toBe('PNG');

  await open(page, { name: 'ventes.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: xlsx.bytes });
  await expect(page).toHaveTitle(/ventes\.xlsx/);
  await expect(page.locator('.sheet-chart:not(.is-image)')).toHaveCount(1);
  await expect(page.locator('.sheet-chart.is-image img[alt="Maison"]')).toHaveCount(1);
  await page.waitForTimeout(2500); // autosave delay
  await expectClean(seen);
});

test('Map: KMZ export with the point pictures, opened again as a new map', async ({ page }) => {
  const seen = await watch(page);
  const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/></svg>';
  const geo = { type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { title: 'Phare', 'marker-color': '#ec4647', 'eogis-icon': ICON, 'eogis-icon-name': 'circle' }, geometry: { type: 'Point', coordinates: [8.7, 41.9] } },
    { type: 'Feature', properties: { title: 'Port', 'marker-symbol': 'P' }, geometry: { type: 'Point', coordinates: [8.8, 41.9] } },
    { type: 'Feature', properties: { title: 'Côte', stroke: '#257de0', 'stroke-width': 3 }, geometry: { type: 'LineString', coordinates: [[8.7, 41.9], [8.8, 42]] } },
  ] };
  await page.goto('/map');
  await expect(page.locator('.ol-viewport')).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Importer des données/ }).click();
  await (await chooser).setFiles({ name: 'corse.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(geo)) });
  await expect(page.getByText('3 objets importés depuis corse.geojson.')).toBeVisible();

  const kmz = await exportAs(page, 'kmz');
  expect(isZip(kmz.bytes)).toBe(true);
  const files = unzipSync(new Uint8Array(kmz.bytes));
  expect(Object.keys(files)).toEqual(['doc.kml', 'icons/point-1.png', 'icons/point-2.png']);
  for (const png of ['icons/point-1.png', 'icons/point-2.png']) expect(Buffer.from(files[png].subarray(1, 4)).toString('latin1')).toBe('PNG');
  const kml = strFromU8(files['doc.kml']);
  expect(kml).toContain('<href>icons/point-1.png</href>');
  expect(kml).toContain('<LineStyle><color>ffe07d25</color><width>3</width></LineStyle>');

  const gpx = await exportAs(page, 'gpx');
  expect(gpx.bytes.toString('utf8')).toContain('<sym>circle</sym>');

  await open(page, { name: 'corse.kmz', mimeType: 'application/vnd.google-earth.kmz', buffer: kmz.bytes });
  await expect(page).toHaveTitle(/corse\.geojson/);
  await page.getByRole('button', { name: 'Table attributaire' }).click();
  await expect(page.getByText('3 objets').first()).toBeVisible();
  await expectClean(seen);
});

test('Drag and drop: a CSV dropped on the home page opens in the spreadsheet', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Ouvrir un fichier' }).waitFor(); // drop listeners are bound once the app has mounted
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['City;Population\nNantes;320000\nRennes;225000\n'], 'cities.csv', { type: 'text/csv' }));
    for (const type of ['dragenter', 'dragover', 'drop']) {
      document.body.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }
  });
  await expect(page).toHaveURL(/\/sheet\?id=/);
  await expect(page.locator('.sheet-grid')).toContainText('Rennes');
  await expectClean(seen);
});
