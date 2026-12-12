// Smoke flows: typing in each editor, the draft survives a reload, dialogs pass the WCAG audit.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { expectClean, save, watch } from './helpers';

const axe = async (page, include) => {
  const r = await new AxeBuilder({ page }).include(include).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
};

test('Text: typing, autosave, reload', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/doc');
  await page.locator('.ProseMirror').click();
  await page.keyboard.type('# Essai de bout en bout');
  await page.keyboard.press('Enter');
  await page.keyboard.type('A paragraph in **bold**.');
  await expect(page).toHaveTitle(/●/);
  await page.waitForTimeout(2500); // autosave delay
  await page.reload();
  await expect(page.locator('.ProseMirror h1')).toHaveText('Essai de bout en bout');
  await expect(page.locator('.ProseMirror strong')).toHaveText('bold');
  await expectClean(seen);
});

test('Spreadsheet: formula, formatting, sheets, autosave, reload', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/sheet');
  const grid = page.locator('.sheet-grid');
  await grid.focus();
  for (const v of ['12', '30', '=A1+A2']) {
    await page.keyboard.type(v);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#sheet-active-cell')).toHaveText(/A3, 42/);
  await page.keyboard.press('Control+b');
  await expect(page.getByRole('button', { name: /Gras/ })).toHaveAttribute('aria-pressed', 'true');
  // A second sheet reading the first one.
  await page.getByRole('button', { name: 'Ajouter une feuille' }).click();
  await expect(page.getByRole('tab', { name: 'Feuille2' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.type('=Feuille1!A3*2');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#sheet-active-cell')).toHaveText(/A1, 84/);
  // Conditional formatting dialog passes the audit.
  await page.getByRole('button', { name: 'Mise en forme conditionnelle' }).click();
  await page.getByRole('button', { name: 'Ajouter une règle' }).click();
  expect(await axe(page, 'dialog[open]')).toEqual([]);
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await page.waitForTimeout(2500);
  await page.reload();
  await expect(page.getByRole('tab')).toHaveCount(2);
  await page.getByRole('tab', { name: 'Feuille1' }).click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#sheet-active-cell')).toHaveText(/A3, 42/);
  await expect(page.getByRole('button', { name: /Gras/ })).toHaveAttribute('aria-pressed', 'true');
  await expectClean(seen);
});

test('Slides: new slide, objects, presenting, reload', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/slides');
  await expect(page.locator('.edit-canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle diapositive', exact: true }).click();
  // The new slide's title is selected: typing writes it.
  await page.keyboard.type('S');
  await page.waitForTimeout(200);
  await page.keyboard.type('econd slide');
  await page.keyboard.press('Escape');
  // A shape from the menu, then moved with the arrow keys.
  await page.getByRole('button', { name: 'Forme' }).click();
  await page.getByRole('menuitem', { name: 'Étoile' }).click();
  await expect(page.locator('.edit-frame .so-shape')).toHaveCount(1);
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.locator('#slides-canvas-help')).toBeAttached();
  expect(await axe(page, '.slides-editor')).toEqual([]);
  await page.waitForTimeout(2500);
  await page.reload();
  await expect(page.getByText('Second slide').first()).toBeVisible();
  await expect(page.locator('nav .so-shape')).toHaveCount(1); // in the second slide's thumbnail
  await expect(page.getByRole('button', { name: 'Présenter' })).toBeVisible();
  await page.waitForTimeout(500); // shortcuts are bound once the editor has mounted
  await page.keyboard.press('F5');
  await page.waitForTimeout(500);
  await expect(page.locator('.presenter')).toBeVisible();
  await page.keyboard.press('Escape');
  await expectClean(seen);
});

test('Map: the map shows, the File menu and Export dialog are accessible', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/map');
  await expect(page.locator('.ol-viewport')).toBeVisible();
  await page.getByRole('button', { name: 'Fichier' }).click();
  expect(await axe(page, '[role=menu]')).toEqual([]);
  await page.getByRole('menuitem', { name: 'Exporter' }).click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  expect(await axe(page, 'dialog[open]')).toEqual([]);
  await page.keyboard.press('Escape');
  await expectClean(seen);
});

test('Templates: gallery from the home page, search, preview, use (text and slides)', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Nouveau depuis un modèle' }).click();
  await expect(page.getByRole('heading', { name: 'Modèles' })).toBeVisible();
  await expect(page.locator('[data-template]')).toHaveCount(318);
  expect(await axe(page, 'main')).toEqual([]);
  // Search folds accents and case, across both languages.
  await page.getByRole('searchbox', { name: 'Rechercher un modèle' }).fill('COMPTE RENDU');
  await page.getByRole('tab', { name: /Texte/ }).click();
  await page.locator('[data-template]').first().click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  expect(await axe(page, 'dialog[open]')).toEqual([]);
  await page.getByRole('button', { name: 'Utiliser ce modèle' }).click();
  await expect(page).toHaveURL(/\/doc\?id=/);
  await expect(page.locator('.ProseMirror')).toContainText('[');
  // From the File menu, the gallery opens on the current module.
  await page.getByRole('button', { name: 'Fichier' }).click();
  await page.getByRole('menuitem', { name: 'Nouveau depuis un modèle…' }).click();
  await expect(page.getByRole('tab', { name: /Texte/ })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: /Présentation/ }).click();
  await page.locator('[data-template="slides/pitch-deck"]').click();
  await page.getByRole('combobox', { name: 'Langue du modèle' }).last().selectOption('en');
  await page.getByRole('button', { name: 'Utiliser ce modèle' }).click();
  await expect(page).toHaveURL(/\/slides\?id=/);
  await expect(page.getByText('[Start-up name]').first()).toBeVisible();
  await expectClean(seen);
});

test('Templates: a city map template is centred on the place searched for', async ({ page }) => {
  const seen = await watch(page);
  // The gallery itself calls no tile server: previews are pictures of the site.
  await page.goto('/templates?module=map');
  await expect(page.locator('[data-template="map/world-neutral"] img')).toHaveJSProperty('complete', true);
  expect(seen.external).toEqual([]);
  // Nominatim answers with a fixed place (no real request in tests).
  await page.route('https://nominatim.openstreetmap.org/**', (r) =>
    r.fulfill({ json: [{ display_name: 'Nantes, Loire-Atlantique, France', lat: '47.2186', lon: '-1.5541', boundingbox: ['47.15', '47.30', '-1.65', '-1.47'] }] })
  );
  const tiles = page.waitForRequest((r) => /tiles\.openfreemap\.org\/.+\/14\/812[0-3]\//.test(r.url()));
  await page.locator('[data-template="map/city-business"]').click();
  await page.getByLabel('Où centrer la carte ?').fill('Nantes');
  await page.getByRole('button', { name: 'Chercher le lieu' }).click();
  await expect(page.getByRole('radio', { name: /Nantes, Loire-Atlantique/ })).toBeChecked();
  await page.getByRole('button', { name: 'Utiliser ce modèle' }).click();
  await expect(page).toHaveURL(/\/map\?id=/);
  await expect(page.getByRole('button', { name: /Commerce et activité/ })).toBeVisible();
  // The tiles drawn are those of Nantes (column 8121 at zoom 14), not of the default place (Paris, 8299).
  await tiles;
  await expectClean(seen);
});

test('Templates: map templates follow the continent and country chosen, guessed from the time zone', async ({ browser }) => {
  // A visitor in Sydney (the app in English): Australia is chosen for them, France-only templates are hidden.
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, timezoneId: 'Australia/Sydney', locale: 'en-AU' });
  const page = await context.newPage();
  const seen = await watch(page);
  await page.goto('/templates?module=map');
  const where = page.getByRole('region', { name: 'Where?' });
  await expect(where.getByRole('combobox', { name: 'Country' })).toHaveValue('AU');
  await expect(where.getByRole('combobox', { name: 'Continent' })).toHaveValue('oceania');
  await expect(page.locator('[data-template="map/city-aerial-ign"]')).toHaveCount(0);
  await page.locator('[data-template="map/continent-color"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-template="map/continent-color"] img')).toHaveAttribute('src', /continent-color-oceania-en\.webp$/);
  // States to colour: a file of the site, fetched only now, named in English.
  await page.locator('[data-template="map/country-regions-color"]').click();
  await page.getByRole('button', { name: 'Use this template' }).click();
  await expect(page).toHaveURL(/\/map\?id=/);
  await page.getByRole('button', { name: 'Attribute table' }).click();
  await expect(page.getByRole('region', { name: 'Attribute table' })).toContainText('New South Wales');
  // Choosing France brings its own templates back.
  await page.goto('/templates?module=map');
  await expect(where.getByRole('combobox', { name: 'Country' })).toHaveValue('AU'); // the choice is kept
  await where.getByRole('combobox', { name: 'Continent' }).selectOption('europe');
  await expect(where.getByRole('combobox', { name: 'Country' })).toHaveValue('');
  await where.getByRole('combobox', { name: 'Country' }).selectOption('FR');
  await expect(page.locator('[data-template="map/city-aerial-ign"]')).toHaveCount(1);
  await expectClean(seen);
  await context.close();
});

test('Templates: a spreadsheet and a map template open as working documents', async ({ page }) => {
  const seen = await watch(page);
  await page.goto('/templates?module=sheet');
  await page.locator('[data-template="sheet/budget-personal"]').click();
  await page.getByRole('button', { name: 'Utiliser ce modèle' }).click();
  await expect(page).toHaveURL(/\/sheet\?id=/);
  await expect(page.locator('.sheet-grid')).toContainText('Salaire net');
  // Boundaries to colour: 96 departments, named, no basemap.
  await page.goto('/templates?module=map');
  await page.locator('[data-template="map/france-departements-color"]').click();
  await page.getByRole('button', { name: 'Utiliser ce modèle' }).click();
  await expect(page).toHaveURL(/\/map\?id=/);
  await page.getByRole('button', { name: 'Table attributaire' }).click();
  await expect(page.getByText('96 objets')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Table attributaire' })).toContainText('Bouches-du-Rhône13Bouches-du-Rhône');
  await expectClean(seen);
});

test('Slides: charts are drawn once Chart.js arrives (loaded on demand)', async ({ page }) => {
  const seen = await watch(page);
  const chartJs = [];
  page.on('request', (r) => /chartConfig-/.test(r.url()) && chartJs.push(r.url()));
  await page.goto('/slides');
  await expect(page.locator('.edit-canvas')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(chartJs, 'Chart.js is not downloaded for a deck without charts').toEqual([]);
  await page.goto('/templates?module=slides');
  await page.locator('[data-template="slides/pitch-deck"]').click();
  await page.getByRole('button', { name: 'Utiliser ce modèle' }).click();
  await expect(page).toHaveURL(/\/slides\?id=/);
  // The pitch deck has no picture: its only image is the "Traction" chart, drawn as a PNG.
  await expect(page.locator('nav img.so-image[src^="data:image/png"]')).toHaveCount(1);
  expect(chartJs.length).toBeGreaterThan(0);
  await expectClean(seen);
});

test('Spreadsheet: Chart.js on demand; a workbook with a chart still prints it', async ({ page }) => {
  const seen = await watch(page);
  const chartJs = [];
  page.on('request', (r) => /chartConfig-/.test(r.url()) && chartJs.push(r.url()));
  await page.goto('/sheet');
  await expect(page.locator('.sheet-grid')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(chartJs, 'Chart.js is not downloaded for a workbook without charts').toEqual([]);
  await page.goto('/templates?module=sheet');
  await page.locator('[data-template="sheet/budget-personal"]').click();
  await page.getByRole('button', { name: 'Utiliser ce modèle' }).click();
  await expect(page).toHaveURL(/\/sheet\?id=/);
  await expect.poll(() => chartJs.length).toBeGreaterThan(0);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('.print-book img[src^="data:image/png"]').first()).toBeAttached();
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expectClean(seen);
});

test('Media library: icons, emojis and shapes in the four modules, served by the site only', async ({ page }) => {
  const seen = await watch(page);
  const media = [];
  page.on('request', (r) => /\/assets\/media-/.test(r.url()) && media.push(new URL(r.url()).pathname));
  const panel = page.getByRole('dialog', { name: 'Icônes et médias' });

  // Slides: search in French, insert, recolour, the panel passes the audit.
  await page.goto('/slides');
  await expect(page.locator('.edit-canvas')).toBeVisible();
  expect(media, 'nothing downloaded before the panel opens').toEqual([]);
  await page.getByRole('button', { name: 'Icônes et médias…' }).click();
  await expect(panel).toBeVisible();
  await panel.getByRole('searchbox').fill('maison');
  await panel.getByRole('button', { name: 'Maison', exact: true }).click();
  const icon = page.locator('.edit-canvas img[src^="data:image/svg+xml"]');
  await expect(icon).toHaveCount(1);
  expect(await axe(page, '.media-panel')).toEqual([]);
  await panel.getByRole('button', { name: 'Fermer' }).click();
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: "Couleur de l'icône" }).click();
  await page.getByRole('dialog', { name: "Couleur de l'icône" }).getByRole('button', { name: '#c00000' }).click();
  await expect.poll(async () => Buffer.from((await icon.getAttribute('src')).split(',')[1], 'base64').toString()).toContain('stroke="#c00000"');
  await page.waitForTimeout(2500); // autosave delay (its PNG copy is drawn while the page is alive)

  // Text: an emoji from the Insert menu.
  await page.goto('/doc');
  await page.locator('.ProseMirror').click();
  await page.getByRole('button', { name: 'Insérer' }).click();
  await page.getByRole('menuitem', { name: 'Icônes et médias…' }).click();
  await panel.getByRole('tab', { name: 'Emojis' }).click();
  await panel.getByRole('searchbox').fill('soleil');
  await panel.getByRole('button', { name: 'Soleil', exact: true }).click();
  await expect(page.locator('.ProseMirror img[src^="data:image/svg+xml"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  // Spreadsheet: a shape placed on the sheet.
  await page.goto('/sheet');
  await page.getByRole('button', { name: 'Icônes et médias…' }).click();
  await panel.getByRole('tab', { name: 'Formes' }).click();
  await panel.getByRole('button', { name: 'Étoile', exact: true }).click();
  await expect(page.locator('.sheet-chart.is-image img')).toHaveCount(1);
  await page.keyboard.press('Escape');

  // Map: an icon as a new point, then as its symbol in the style panel.
  await page.goto('/map');
  await page.getByRole('button', { name: 'Icônes sur la carte' }).click();
  await panel.getByRole('tab', { name: 'Icônes' }).click();
  await panel.getByRole('searchbox').fill('vélo');
  await panel.locator('.media-tile').first().click();
  await expect(page.getByText('Icône', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: "Retirer l'icône" })).toBeVisible();

  expect(media.length, 'catalogue files downloaded from the site').toBeGreaterThan(0);
  expect(seen.external.filter((h) => !['tiles.openfreemap.org'].includes(h)), 'no other site contacted').toEqual([]);
  await expectClean(seen);
});

test('Media library: photos from Wikimedia Commons, only once allowed, with their credit (Slides, Text, Map)', async ({ page }) => {
  const seen = await watch(page);
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwnwEIAAz+Af8fwG6rAAAAAElFTkSuQmCC', 'base64');
  const commons = [];
  const info = (index, title, license, name) => ({
    pageid: 10 + index,
    index,
    title: `File:${title}`,
    imageinfo: [{ mime: 'image/jpeg', width: 300, height: 200, url: `https://upload.wikimedia.org/x/${title}`, thumburl: `https://thumb.wikimedia.org/x/330px-${title}`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${title}`, extmetadata: { License: { value: license }, LicenseShortName: { value: name }, Artist: { value: 'Jane Doe' }, ObjectName: { value: title.replace('.jpg', '') } } }],
  });
  // Wikimedia answers are simulated: the test contacts no real server.
  await page.route('https://commons.wikimedia.org/**', (route) => {
    commons.push(new URL(route.request().url()).searchParams.get('gsrsearch'));
    route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'api-user-agent' }, json: { query: { pages: [info(1, 'Lighthouse.jpg', 'cc-by-sa-4.0', 'CC BY-SA 4.0'), info(2, 'Logo.jpg', 'gfdl', 'GFDL')] } } });
  });
  await page.route(/https:\/\/(thumb|upload)\.wikimedia\.org\//, (route) => route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG }));

  await page.goto('/slides');
  await page.evaluate(() => localStorage.removeItem('eogis.photos-consent'));
  await page.getByRole('button', { name: 'Icônes et médias…' }).click();
  const panel = page.getByRole('dialog', { name: 'Icônes et médias' });
  await panel.getByRole('tab', { name: 'Photos' }).click();
  await panel.getByRole('searchbox').fill('plage');
  await expect(panel.getByRole('button', { name: 'Rechercher', exact: true })).toBeDisabled();
  expect(commons, 'nothing sent before the user allows it').toEqual([]);
  expect(await axe(page, '.media-panel')).toEqual([]);
  await panel.getByRole('button', { name: 'Autoriser et rechercher' }).click();
  // Only the free-licence photo is offered; "plage" is also searched in English.
  const photo = panel.getByRole('button', { name: 'Lighthouse — Jane Doe, CC BY-SA 4.0, Wikimedia Commons' });
  await expect(photo).toBeVisible();
  await expect(panel.locator('.media-photo')).toHaveCount(1);
  expect(commons[0]).toBe('filetype:bitmap beach OR plage');
  await photo.click();
  await expect(page.locator('.edit-canvas img[src^="data:image/png"]')).toHaveCount(1);
  await expect(page.locator('.edit-canvas').getByText('Lighthouse — Jane Doe, CC BY-SA 4.0, Wikimedia Commons')).toBeVisible();

  // Text: allowed once, the next search goes straight; the credit is a linked caption.
  await page.goto('/doc');
  await page.locator('.ProseMirror').click();
  await page.getByRole('button', { name: 'Insérer' }).click();
  await page.getByRole('menuitem', { name: 'Icônes et médias…' }).click();
  await panel.getByRole('tab', { name: 'Photos' }).click();
  await panel.getByRole('searchbox').fill('lighthouse');
  await panel.getByRole('searchbox').press('Enter');
  await photo.click();
  await expect(page.locator('.ProseMirror img[alt^="Lighthouse — Jane Doe"]')).toHaveCount(1);
  await expect(page.locator('.ProseMirror a[href="https://commons.wikimedia.org/wiki/File:Lighthouse.jpg"]')).toHaveCount(1);

  // Map: a photo attached to a point, shown in the style panel and, if asked, on the map.
  await page.goto('/map');
  await page.getByRole('button', { name: 'Icônes sur la carte' }).click();
  await panel.locator('.media-tile').first().click();
  await panel.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Ajouter une photo' }).click();
  await expect(panel.getByRole('tab')).toHaveCount(0);
  await panel.getByRole('searchbox').fill('lighthouse');
  await panel.getByRole('searchbox').press('Enter');
  await photo.click();
  await expect(panel).toBeHidden();
  await expect(page.locator('figure img[src^="data:image/jpeg"]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lighthouse — Jane Doe, CC BY-SA 4.0, Wikimedia Commons' })).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Lighthouse.jpg');
  await page.getByLabel('Afficher la photo sur la carte').check();
  await expect(page.getByRole('button', { name: 'Retirer la photo' })).toBeVisible();

  // The privacy page names the service.
  await page.goto('/privacy');
  await expect(page.getByText('commons.wikimedia.org, thumb.wikimedia.org, upload.wikimedia.org')).toBeVisible();
  expect([...new Set(seen.external)].sort()).toEqual(['commons.wikimedia.org', 'thumb.wikimedia.org', 'tiles.openfreemap.org']);
  await expectClean(seen);
});

test('Existing map: copied whole into a text, a presentation and a spreadsheet', async ({ page }) => {
  const seen = await watch(page);
  const geojson = {
    name: 'Corsica.geojson',
    mimeType: 'application/geo+json',
    buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { title: 'Lighthouse' }, geometry: { type: 'Point', coordinates: [8.7, 41.9] } }], eogis: { version: 1, basemap: 'none', view: { center: [8.7, 41.9], zoom: 9 } } })),
  };
  const picker = page.getByRole('dialog', { name: 'Insérer une carte existante' });
  const editorDialog = page.getByRole('dialog', { name: 'Insérer une carte' });
  const fromFile = async () => {
    await expect(picker).toBeVisible();
    expect(await axe(page, 'dialog[open]')).toEqual([]);
    const chooser = page.waitForEvent('filechooser');
    await picker.getByRole('button', { name: 'Ouvrir un fichier…' }).click();
    await (await chooser).setFiles(geojson);
    await expect(editorDialog).toBeVisible();
    await expect(editorDialog.getByRole('textbox', { name: 'Légende' })).toHaveValue('Corsica');
    await editorDialog.getByRole('button', { name: 'Insérer', exact: true }).click();
    await expect(editorDialog).toBeHidden();
  };

  await page.goto('/doc');
  await page.locator('.ProseMirror').click();
  await page.getByRole('button', { name: 'Insérer' }).click();
  await page.getByRole('menuitem', { name: 'Carte existante…' }).click();
  await fromFile();
  await expect(page.locator('.ProseMirror img[alt="Corsica"]')).toHaveCount(1);

  await page.goto('/slides');
  await page.getByRole('button', { name: 'Carte', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Carte existante…' }).click();
  await fromFile();
  await expect(page.locator('.edit-canvas img[alt="Corsica"]')).toHaveCount(1);

  await page.goto('/sheet');
  // The button sits at the end of a scrolling toolbar: bring it into view first (scrolling closes menus).
  await page.getByRole('button', { name: 'Carte', exact: true }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Carte', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Carte existante…' }).click();
  await fromFile();
  const placed = page.locator('.sheet-chart.is-image img[alt="Corsica"]');
  await expect(placed).toHaveCount(1);
  // Double-click edits it again.
  await page.locator('.sheet-chart.is-image').dblclick();
  await expect(page.getByRole('dialog', { name: 'Modifier la carte' })).toBeVisible();
  await page.getByRole('button', { name: 'Mettre à jour' }).click();
  await expect(page.getByRole('dialog', { name: 'Modifier la carte' })).toBeHidden();
  await page.waitForTimeout(2500); // autosave delay
  expect(seen.external, 'no basemap: nothing contacted').toEqual([]);
  await expectClean(seen);
});

test('Sharing: the dialog (links, e-mail, QR code), a template link, and the invitation shown once', async ({ page, context }) => {
  const seen = await watch(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Saving downloads a copy (no File System Access API), as in e2e/files.e2e.js.
  await page.addInitScript(() => {
    for (const k of ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker']) {
      delete Window.prototype[k];
      delete window[k];
    }
  });
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: /Partager/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Partager EoGIS' });
  await expect(dialog).toBeVisible();
  expect(await axe(page, 'dialog[open]')).toEqual([]);
  await dialog.getByRole('button', { name: 'Copier le lien' }).click();
  await expect(dialog.getByRole('button', { name: 'Lien copié' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://eogis.com/');
  // Plain links, opened in a new tab: nothing of the networks is loaded.
  await expect(dialog.locator('[data-network="linkedin"]')).toHaveAttribute('href', 'https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Feogis.com%2F');
  await expect(dialog.locator('[data-network="whatsapp"]')).toHaveAttribute('target', '_blank');
  await expect(dialog.getByRole('link', { name: 'E-mail' })).toHaveAttribute('href', /^mailto:\?subject=D%C3%A9couvrez%20EoGIS&body=/);
  await expect(dialog.getByRole('img', { name: 'QR code de https://eogis.com/' })).toBeVisible();
  // Mastodon asks for the server first.
  await dialog.locator('[data-network="mastodon"]').click();
  const server = page.getByRole('dialog', { name: 'Votre serveur Mastodon' });
  await expect(server).toBeVisible();
  await context.route('https://piaille.fr/**', (r) => r.fulfill({ body: 'ok' })); // the server is not contacted for real
  const popup = page.waitForEvent('popup');
  await server.getByRole('textbox').fill('@moi@piaille.fr');
  await server.getByRole('button', { name: 'Ouvrir' }).click();
  const tab = await popup;
  await tab.waitForURL(/^https:\/\/piaille\.fr\/share\?text=EoGIS/);
  await tab.close();
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();

  // A template link opens its preview, and the preview shares its own link.
  await page.goto('/templates?t=slides/pitch-deck&lang=en');
  await expect(page.getByRole('heading', { name: 'Pitch deck' })).toBeVisible();
  await page.getByRole('button', { name: 'Partager ce modèle' }).click();
  await expect(page.getByRole('dialog', { name: 'Partager ce modèle' })).toContainText('https://eogis.com/templates?t=slides%2Fpitch-deck&lang=en');

  // The invitation: once, after the third document saved or exported.
  await page.goto('/doc');
  await page.locator('.ProseMirror').click();
  await page.keyboard.type('Bonjour');
  for (let i = 0; i < 3; i++) await save(page);
  await expect(page.getByText('EoGIS vous a été utile ? Faites-le connaître.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('eogis.share-invite'))).toBe('done');
  expect(seen.external, 'nothing contacted').toEqual([]);
  await expectClean(seen);
});
