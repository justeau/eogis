// The look of EoGIS on computers and tablets, frozen as reference pictures: work on the phone
// layout (screens narrower than 768 px) must leave these unchanged, pixel for pixel.
// After an intended change on large screens, refresh the pictures:
//   npx vite build && npx playwright test e2e/desktop-look.e2e.js --update-snapshots
import { test, expect } from '@playwright/test';
import { fresh } from './helpers';

const SIZES = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 820, height: 1100 },
};

// Templates only: their content is fixed. The map has no basemap, so no tile server is involved.
const SCREENS = [
  ['home', '/'],
  ['templates', '/templates'],
  ['doc', 'doc/report-project'],
  ['sheet', 'sheet/budget-family'],
  ['slides', 'slides/annual-results'],
  ['map', 'map/world-color'],
];

for (const [size, viewport] of Object.entries(SIZES)) {
  for (const theme of ['light', 'dark']) {
    test.describe(`${size}, ${theme} theme`, () => {
      test.use({ viewport });
      for (const [name, target] of SCREENS) {
        test(`${name} looks as before`, async ({ page, context }) => {
          await fresh(context);
          await context.addInitScript((t) => {
            localStorage.setItem('eogis.theme', t);
            localStorage.setItem('eogis.lang', 'fr');
            localStorage.setItem('eogis.share-invite', 'done');
          }, theme);
          if (target.startsWith('/')) {
            await page.goto(target);
          } else {
            await page.goto(`/templates?t=${target}&lang=fr`);
            await page.locator('dialog[open] .btn-primary').click();
            await page.waitForURL((u) => !u.pathname.startsWith('/templates'));
          }
          await page.waitForLoadState('networkidle');
          await page.waitForTimeout(1200);
          await expect(page).toHaveScreenshot(`${size}-${theme}-${name}.png`, { maxDiffPixelRatio: 0.002 });
          // The File menu of the editors too.
          if (!target.startsWith('/')) {
            await page.getByRole('button', { name: 'Fichier' }).click();
            await page.waitForTimeout(300);
            await expect(page).toHaveScreenshot(`${size}-${theme}-${name}-file-menu.png`, { maxDiffPixelRatio: 0.002 });
          }
        });
      }
    });
  }
}
