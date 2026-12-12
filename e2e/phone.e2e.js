// The phone layout (screens narrower than 768 px): reading first, five large actions at the
// bottom, bottom sheets for everything else; the map full screen with floating controls.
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
const button = (page, name) => page.getByRole('button', { name, exact: true });

test('text: read first, then edit with the action bar and the Format sheet', async ({ page, context }) => {
  await openTemplate(page, context, 'doc/report-project');
  const text = page.locator('.doc-reading .ProseMirror');
  await expect(text).toHaveAttribute('contenteditable', 'false');
  await expect(page.locator('.doc-sheet')).toHaveCount(0);
  await button(page, 'Modifier').click();
  await expect(text).toHaveAttribute('contenteditable', 'true');
  await button(page, 'Format').click();
  const sheet = page.getByRole('dialog', { name: 'Format' });
  await expect(sheet.getByRole('tab', { name: 'Paragraphe' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Fermer' }).click();
  await button(page, 'Terminer').click();
  await expect(text).toHaveAttribute('contenteditable', 'false');
});

test('the ⋮ menu holds language and theme, without keyboard shortcuts', async ({ page, context }) => {
  await openTemplate(page, context, 'map/world-color');
  await expect(page.locator('#lang')).toHaveCount(0);
  await button(page, 'Fichier').click();
  const menu = page.getByRole('menu');
  await expect(menu.getByText('Ctrl+S', { exact: true })).toBeHidden();
  await menu.getByRole('menuitem', { name: /English/ }).click();
  await button(page, 'File').click();
  await page.getByRole('menuitem', { name: /dark theme/i }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('spreadsheet: tap to select, tap again to type in the entry bar', async ({ page, context }) => {
  await openTemplate(page, context, 'sheet/budget-family');
  const cell = page.locator('[data-cell][data-r="7"][data-c="0"]').first();
  const box = await cell.boundingBox();
  expect(box.height).toBeGreaterThan(26);
  await page.mouse.click(box.x + 20, box.y + box.height / 2);
  await expect(page.getByLabel('Adresse de la cellule')).toHaveText('A8');
  await page.mouse.click(box.x + 20, box.y + box.height / 2);
  const entry = page.locator('#sheet-phone-entry');
  await expect(entry).toBeFocused();
  await entry.fill('Allocations familiales');
  await button(page, 'Terminer').first().click();
  await expect(cell).toContainText('Allocations familiales');
});

test('slides: thumbnails below, a swipe changes slide, Format follows the selection', async ({ page, context }) => {
  await openTemplate(page, context, 'slides/annual-results');
  const frame = await page.locator('.edit-frame').boundingBox();
  const strip = await page.getByRole('navigation', { name: /diapositives/i }).boundingBox();
  expect(strip.y).toBeGreaterThan(frame.y + frame.height - 1);
  await page.evaluate(() => {
    const stage = document.querySelector('.slides-stage');
    const touch = (x) => new Touch({ identifier: 1, target: stage, clientX: x, clientY: 300 });
    stage.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(330)], changedTouches: [touch(330)], bubbles: true }));
    stage.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(100)], bubbles: true }));
  });
  await expect(page.getByRole('button', { name: 'Diapositive 2' })).toHaveAttribute('aria-current', 'true');
  await page.mouse.click(frame.x + frame.width / 2, frame.y + frame.height * 0.2);
  await button(page, 'Format').click();
  await expect(page.getByRole('tab', { name: 'Organiser' })).toBeVisible();
});

test('map: full screen, + to draw a point, a card for the tapped object', async ({ page, context }) => {
  await openTemplate(page, context, 'map/world-color');
  await expect(page.getByRole('searchbox').or(page.getByLabel(/rechercher/i)).first()).toBeVisible();
  await button(page, 'Ajouter').click();
  await page.getByRole('dialog', { name: 'Ajouter' }).getByRole('button', { name: 'Point', exact: true }).click();
  const map = await page.locator('.ol-viewport').boundingBox();
  await page.mouse.click(map.x + map.width / 2, map.y + map.height * 0.4);
  await expect(page.getByRole('complementary', { name: 'Point' })).toBeVisible();
  await button(page, 'Fermer').first().click();
  await page.mouse.click(map.x + map.width / 2, map.y + map.height * 0.4);
  await expect(button(page, 'Zoomer dessus')).toBeVisible();
});
