// The phone layout (screens narrower than 768 px): fewer tools at first, the language and theme in
// the File menu, the slides above a strip of thumbnails, the text as a reading column.
import { test, expect } from '@playwright/test';
import { fresh } from './helpers';

test.use({ viewport: { width: 412, height: 860 }, hasTouch: true, isMobile: true });

async function openTemplate(page, context, id) {
  await fresh(context);
  await context.addInitScript(() => {
    localStorage.setItem('eogis.lang', 'fr');
    localStorage.setItem('eogis.share-invite', 'done');
  });
  await page.goto(`/templates?t=${id}&lang=fr`);
  await page.locator('dialog[open] .btn-primary').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/templates'));
}

test('the toolbar shows the other tools on demand', async ({ page, context }) => {
  await openTemplate(page, context, 'sheet/budget-family');
  const font = page.getByRole('combobox', { name: 'Police' });
  await expect(page.getByRole('button', { name: 'Gras' })).toBeVisible();
  await expect(font).toBeHidden();
  await page.getByRole('button', { name: "Plus d'outils" }).click();
  await expect(font).toBeVisible();
  await page.getByRole('button', { name: "Moins d'outils" }).click();
  await expect(font).toBeHidden();
});

test('language and theme are in the File menu, without shortcuts', async ({ page, context }) => {
  await openTemplate(page, context, 'map/world-color');
  await expect(page.locator('#lang')).toBeHidden();
  await page.getByRole('button', { name: 'Fichier' }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByText('Ctrl+S', { exact: true })).toBeHidden();
  await menu.getByRole('menuitem', { name: /English/ }).click();
  await expect(page.getByRole('button', { name: 'File' })).toBeVisible();
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('menuitem', { name: /dark theme/i }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('slides: the slide fills the width, thumbnails below', async ({ page, context }) => {
  await openTemplate(page, context, 'slides/annual-results');
  const rail = page.getByRole('navigation', { name: /diapositives/i });
  const frame = await page.locator('.edit-frame').boundingBox();
  const strip = await rail.boundingBox();
  expect(strip.y).toBeGreaterThan(frame.y + frame.height - 1);
  expect(frame.width).toBeGreaterThan(300);
});

test('text: a reading column without page sheets', async ({ page, context }) => {
  await openTemplate(page, context, 'doc/report-project');
  await expect(page.locator('.doc-reading .ProseMirror')).toBeVisible();
  await expect(page.locator('.doc-sheet')).toHaveCount(0);
  const h1 = page.locator('.ProseMirror h1').first();
  expect(await h1.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(20);
});

test('the toolbar sits at the bottom, its menus open upwards', async ({ page, context }) => {
  await openTemplate(page, context, 'doc/report-project');
  const bar = await page.locator('.toolbar-frame').boundingBox();
  expect(bar.y + bar.height).toBeGreaterThan(860 - 2);
  await page.getByRole('button', { name: "Plus d'outils" }).click();
  await page.getByRole('button', { name: 'Alignement' }).click();
  const menu = await page.getByRole('menu').boundingBox();
  const button = await page.getByRole('button', { name: 'Alignement' }).boundingBox();
  expect(menu.y + menu.height).toBeLessThanOrEqual(button.y);
});

test('map: the bar floats over the map', async ({ page, context }) => {
  await openTemplate(page, context, 'map/world-color');
  const map = await page.locator('.ol-viewport').boundingBox();
  const bar = await page.locator('.toolbar-floating').boundingBox();
  expect(bar.y).toBeGreaterThan(map.y);
  expect(bar.y + bar.height).toBeLessThan(map.y + map.height);
});

test('spreadsheet: larger cells, a tap selects the cell under the finger', async ({ page, context }) => {
  await openTemplate(page, context, 'sheet/budget-family');
  const cell = page.locator('[data-cell][data-r="8"][data-c="0"]').first();
  const box = await cell.boundingBox();
  expect(box.height).toBeGreaterThan(26);
  await page.mouse.click(box.x + 20, box.y + box.height / 2);
  await expect(page.getByRole('textbox', { name: 'Adresse de la cellule' })).toHaveValue('A9');
});
