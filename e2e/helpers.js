import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';

export const ROUTES = ['/', '/doc', '/sheet', '/slides', '/map', '/templates', '/privacy', '/about'];

// Map tiles are the only third-party requests a page may make on load (PLAN.md §4.4, /privacy).
export const MAP_TILE_HOSTS = ['tiles.openfreemap.org'];

// The site's own hosts: the local preview, or the live site when E2E_BASE_URL is set.
const OWN_HOSTS = ['localhost', '127.0.0.1', ...(process.env.E2E_BASE_URL ? [new URL(process.env.E2E_BASE_URL).hostname] : [])];

/** Watch a page: console errors, CSP violations, requests leaving the site. */
export async function watch(page) {
  const seen = { errors: [], csp: [], external: [] };
  page.on('console', (m) => m.type() === 'error' && seen.errors.push(m.text()));
  page.on('pageerror', (e) => seen.errors.push(String(e)));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!OWN_HOSTS.includes(u.hostname) && !u.protocol.startsWith('data') && !u.protocol.startsWith('blob')) seen.external.push(u.hostname);
  });
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  seen.cspViolations = () => page.evaluate(() => window.__csp);
  return seen;
}

/** Fresh app state for each test: no service worker, no library, no preferences. */
export async function fresh(context) {
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('__fresh')) {
      sessionStorage.setItem('__fresh', '1');
      localStorage.clear();
    }
  });
}

export async function expectClean(seen) {
  expect(seen.errors, 'console errors').toEqual([]);
  expect(await seen.cspViolations(), 'CSP violations').toEqual([]);
}

export const fileMenu = async (page, item) => {
  await page.getByRole('button', { name: 'Fichier' }).click();
  // Items carry their shortcut in their name ("Enregistrer Ctrl+S").
  const esc = item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await page.getByRole('menuitem', { name: new RegExp(`^${esc}( (Ctrl|⌘|⇧).*)?$`) }).click();
};

/** File › Save: the download provider hands the document over as a download. */
export async function save(page) {
  const dl = page.waitForEvent('download');
  await fileMenu(page, 'Enregistrer');
  const d = await dl;
  // Playwright stores downloads without their name: keep it to reopen the file as the user would.
  const path = await d.path();
  return { name: d.suggestedFilename(), path, file: { name: d.suggestedFilename(), mimeType: 'application/octet-stream', buffer: await readFile(path) } };
}

/** File › Open… with a file from disk or an in-memory buffer. */
export async function open(page, file) {
  const chooser = page.waitForEvent('filechooser');
  await fileMenu(page, 'Ouvrir…');
  await (await chooser).setFiles(file);
}

/** File › Export…, one format: returns the downloaded bytes. */
export async function exportAs(page, ext) {
  await fileMenu(page, 'Exporter');
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  const dl = page.waitForEvent('download');
  await dialog.getByRole('button', { name: new RegExp(`\\.${ext}$`) }).click();
  const d = await dl;
  expect(d.suggestedFilename()).toMatch(new RegExp(`\\.${ext}$`));
  const path = await d.path();
  return { name: d.suggestedFilename(), path, bytes: await readFile(path) };
}
