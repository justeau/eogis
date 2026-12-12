#!/usr/bin/env node
/**
 * Preview pictures of the map templates (public/templates/maps/*.webp).
 *
 * Map templates are basemaps: only real tiles can show them, and the gallery must not call a
 * tile server. This script opens each template in the built app, as a user would, waits for the
 * map to draw, and saves a small WebP. Run it after changing a map template or a basemap style:
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node scripts/map-previews.mjs            # every template
 *   node scripts/map-previews.mjs city-admin # only some (ids without "map/")
 *
 * Uses the Chrome installed on the machine (Playwright, like the e2e tests).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

// The catalogue is app code (imports without extensions): load it through Vite.
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { default: maps } = await vite.ssrLoadModule('/src/templates/catalog/maps.js');
const { previewName, needsContinent, needsCountry } = await vite.ssrLoadModule('/src/templates/build/map.js');
const { CONTINENTS } = await vite.ssrLoadModule('/src/templates/where.js');
await vite.close();

const BASE = process.env.BASE_URL || 'http://localhost:4173';
const OUT = new URL('../public/templates/maps/', import.meta.url);
const W = 480;
const H = Math.round(W * 0.72);
const only = process.argv.slice(2);

// Templates that follow the chosen country show an example, spread over the world.
const EXAMPLES = {
  'country-neutral': 'JP', 'country-dark': 'BR', 'country-admin': 'CA', 'country-regions-color': 'AU', 'country-aerial': 'EG',
  'region-neutral': 'KE', 'region-dark': 'CL', 'region-admin': 'IN', 'region-outdoors': 'NZ', 'region-mobility': 'DE', 'region-aerial': 'MA',
  'city-neutral': 'CI', 'city-dark': 'JP', 'city-admin': 'MX', 'city-outdoors': 'NO', 'city-business': 'SN', 'city-mobility': 'NL', 'city-aerial': 'AE',
  'district-neutral': 'IT', 'district-dark': 'US', 'district-outdoors': 'CH', 'district-business': 'VN', 'district-mobility': 'DK',
};

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });

for (const tpl of maps) {
  const id = tpl.id.replace(/^map\//, '');
  if (only.length && !only.includes(id)) continue;
  const langs = [...new Set(['fr', 'en'].map((l) => previewName(tpl, l)))].map((n) => (n.endsWith('-en') ? 'en' : 'fr'));
  const continents = needsContinent(tpl.map) ? CONTINENTS : [null];
  if (needsCountry(tpl.map) && !EXAMPLES[id]) throw new Error(`no example country for ${id}`);
  for (const continent of continents)
  for (const lang of langs) {
    const context = await browser.newContext({ bypassCSP: true, viewport: { width: 860, height: 720 }, locale: lang === 'fr' ? 'fr-FR' : 'en-GB' });
    await context.addInitScript((l) => {
      localStorage.setItem('eogis.lang', l);
      localStorage.setItem('eogis.theme', 'light');
      localStorage.setItem('eogis.map-place', JSON.stringify({ continent: null, country: null }));
    }, lang);
    const page = await context.newPage();
    await page.goto(`${BASE}/templates?module=map`);
    await page.locator(`[data-template="${tpl.id}"]`).click();
    const dialog = page.locator('dialog[open]');
    await dialog.locator('[data-field="tpl-lang"]').selectOption(lang);
    if (continent) await dialog.locator('[data-field="continent"]').selectOption(continent);
    if (EXAMPLES[id]) await dialog.locator('[data-field="country"]').selectOption(EXAMPLES[id]);
    await dialog.locator('button.btn-primary').click();
    await page.waitForURL(/\/map\?id=/);
    await page.locator('.ol-viewport').waitFor();
    await page.addStyleTag({ content: '.ol-control, .ol-scale-line, .no-print.fixed { display: none !important; }' });
    await page.waitForLoadState('networkidle', { timeout: 45000 }).catch(() => console.warn(`${id}: tiles still loading after 45 s`));
    await page.waitForTimeout(2500);
    const png = await page.locator('.ol-viewport').screenshot();
    const webp = await page.evaluate(
      async ({ b64, w, h }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const r = w / h;
        let [sx, sy, sw, sh] = [0, 0, img.width, img.height];
        if (img.width / img.height > r) {
          sw = img.height * r;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / r;
          sy = (img.height - sh) / 2;
        }
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
        return c.toDataURL('image/webp', 0.72).split(',')[1];
      },
      { b64: png.toString('base64'), w: W, h: H }
    );
    const name = previewName(tpl, lang, continent || undefined);
    await writeFile(new URL(`${name}.webp`, OUT), Buffer.from(webp, 'base64'));
    console.log(`${name}.webp`);
    await context.close();
  }
}
await browser.close();
