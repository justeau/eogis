// Office pack (PLAN.md M18 item 7): files exported by EoGIS, made in a real browser from
// templates with an icon and a map added, to be opened by hand in Microsoft Word, Excel and
// PowerPoint (or other office suites). Not part of `npm run e2e`.
//   npm run office-pack   →   office-pack/ (not in the repository)
import { mkdirSync, writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { exportAs, save } from './helpers';

const OUT = 'office-pack';
mkdirSync(OUT, { recursive: true });

const MAP = {
  name: 'Nantes.geojson',
  mimeType: 'application/geo+json',
  buffer: Buffer.from(
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { title: 'Château des ducs', 'marker-color': '#c00000' }, geometry: { type: 'Point', coordinates: [-1.5498, 47.2161] } },
        { type: 'Feature', properties: { title: 'Île de Nantes', fill: '#1d64c8', 'fill-opacity': 0.25, stroke: '#1d64c8' }, geometry: { type: 'Polygon', coordinates: [[[-1.575, 47.2065], [-1.528, 47.2025], [-1.515, 47.198], [-1.548, 47.1985], [-1.575, 47.2065]]] } },
      ],
      eogis: { version: 1, basemap: 'positron', view: { center: [-1.548, 47.207], zoom: 13 } },
    })
  ),
};

async function useTemplate(page, id) {
  await page.goto('/templates');
  await page.locator(`[data-template="${id}"]`).click();
  await page.getByRole('button', { name: 'Utiliser ce modèle' }).click();
  await expect(page).not.toHaveURL(/templates/);
}

const panel = (page) => page.getByRole('dialog', { name: 'Icônes et médias' });

async function addIcon(page, word, name) {
  await panel(page).getByRole('searchbox').fill(word);
  await panel(page).getByRole('button', { name, exact: true }).click();
  await panel(page).getByRole('button', { name: 'Fermer' }).click();
}

async function addMap(page) {
  await page.getByRole('menuitem', { name: 'Carte existante…' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('dialog', { name: 'Insérer une carte existante' }).getByRole('button', { name: 'Ouvrir un fichier…' }).click();
  await (await chooser).setFiles(MAP);
  const dialog = page.getByRole('dialog', { name: 'Insérer une carte' });
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(4000); // basemap tiles
  await dialog.getByRole('button', { name: 'Insérer', exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function keep(page, ext, name) {
  const f = ext === 'native' ? await save(page) : await exportAs(page, ext);
  const { readFile } = await import('node:fs/promises');
  const out = `${name}.${f.name.split('.').pop()}`;
  writeFileSync(`${OUT}/${out}`, await readFile(f.path));
  return out;
}

test.describe.configure({ mode: 'serial', timeout: 180_000 });

// Saving downloads a copy (no File System Access API), as in e2e/files.e2e.js.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    for (const k of ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker']) {
      delete Window.prototype[k];
      delete window[k];
    }
  });
});

for (const [id, name] of [
  ['doc/business-plan', '1-texte-business-plan'],
  ['doc/cv-modern', '2-texte-cv'],
]) {
  test(`Text: ${id}`, async ({ page }) => {
    await useTemplate(page, id);
    // At the end of the document: a new paragraph with an icon, then a map.
    await page.locator('.ProseMirror').click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Insérer' }).click();
    await page.getByRole('menuitem', { name: 'Icônes et médias…' }).click();
    await addIcon(page, 'maison', 'Maison');
    await page.locator('.ProseMirror').press('End');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Insérer' }).click();
    await addMap(page);
    await page.waitForTimeout(2500);
    await keep(page, 'native', name);
    await keep(page, 'docx', name);
  });
}

for (const [id, name] of [
  ['sheet/budget-family', '3-tableur-budget'],
  ['sheet/budget-event', '4-tableur-evenement'],
]) {
  test(`Spreadsheet: ${id}`, async ({ page }) => {
    await useTemplate(page, id);
    // Below the data: the icon in A32, the map in C32.
    const goTo = async (down, right) => {
      await page.locator('.sheet-grid').focus();
      await page.keyboard.press('Control+Home');
      for (let i = 0; i < down; i += 1) await page.keyboard.press('ArrowDown');
      for (let i = 0; i < right; i += 1) await page.keyboard.press('ArrowRight');
    };
    await goTo(31, 0);
    await page.getByRole('button', { name: 'Icônes et médias…' }).click();
    await addIcon(page, 'maison', 'Maison');
    await goTo(31, 2);
    await page.getByRole('button', { name: 'Carte', exact: true }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Carte', exact: true }).click();
    await addMap(page);
    await page.waitForTimeout(2500);
    await keep(page, 'native', name);
    await keep(page, 'xlsx', name);
  });
}

for (const [id, name] of [
  ['slides/steering-committee', '5-presentation-comite'],
  ['slides/pitch-deck', '6-presentation-pitch'],
]) {
  test(`Slides: ${id}`, async ({ page }) => {
    await useTemplate(page, id);
    await expect(page.locator('.edit-canvas')).toBeVisible();
    // On a slide of their own, added after the first one.
    await page.getByRole('button', { name: 'Nouvelle diapositive', exact: true }).click();
    await page.getByRole('button', { name: 'Carte', exact: true }).click();
    await addMap(page);
    await page.getByRole('button', { name: 'Icônes et médias…' }).click();
    await addIcon(page, 'maison', 'Maison'); // drawn over the map
    await page.waitForTimeout(2500);
    await keep(page, 'native', name);
    await keep(page, 'pptx', name);
  });
}
