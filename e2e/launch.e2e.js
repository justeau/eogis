// Launch criteria (M8, extended in M14): every page loads cleanly, without CSP violations, without
// requests to third parties (map tiles excepted, on the map page only), and passes an automated
// WCAG 2.1 AA audit — in both themes, in English as well as French, and on a phone-sized screen.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { MAP_TILE_HOSTS, ROUTES, expectClean, watch } from './helpers';

async function check(page, route, { theme = 'light', lang = 'fr' } = {}) {
  await page.addInitScript(([t, l]) => {
    localStorage.setItem('eogis.theme', t);
    localStorage.setItem('eogis.lang', l);
  }, [theme, lang]);
  const seen = await watch(page);
  await page.goto(route);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expectClean(seen);
  const allowed = route === '/map' ? MAP_TILE_HOSTS : [];
  expect([...new Set(seen.external)].filter((h) => !allowed.includes(h)), 'third-party requests').toEqual([]);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.ol-viewport canvas').analyze();
  const issues = axe.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(issues, 'accessibility').toEqual([]);
}

for (const route of ROUTES) {
  for (const theme of ['light', 'dark']) {
    test(`${route} (${theme}) loads cleanly and passes WCAG AA`, async ({ page }) => check(page, route, { theme }));
  }
  test(`${route} (English) loads cleanly and passes WCAG AA`, async ({ page }) => check(page, route, { lang: 'en' }));
}

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const route of ROUTES) {
    test(`${route} (phone) loads cleanly, passes WCAG AA, no horizontal scroll`, async ({ page }) => {
      await check(page, route);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, 'page wider than the screen').toBeLessThanOrEqual(1);
    });
  }
});
