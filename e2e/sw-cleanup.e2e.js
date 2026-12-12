// A browser with a worker registered at /service-worker.js gets the self-removing script there:
// it clears the caches, unregisters itself, and lets EoGIS install its own worker (/sw.js).
import { test, expect } from '@playwright/test';

test('a worker registered at /service-worker.js removes itself', async ({ page }) => {
  await page.goto('/privacy');
  const state = await page.evaluate(async () => {
    await caches.open('stale-cache').then((c) => c.put('/stale', new Response('stale')));
    // The scope "/" runs /service-worker.js.
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    const had = (await caches.keys()).includes('stale-cache');
    await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });
    return had;
  });
  expect(state).toBe(true);
  // It activates, cleans up and unregisters (pages it controlled are reloaded by it).
  await expect
    .poll(async () => page.evaluate(async () => (await caches.keys()).includes('stale-cache')), { timeout: 10_000 })
    .toBe(false);
  const scripts = () => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => (r.active || r.installing || r.waiting)?.scriptURL || ''));
  await expect.poll(async () => (await scripts()).some((u) => u.endsWith('/service-worker.js')), { timeout: 10_000 }).toBe(false);
  // The next visit registers EoGIS's own worker.
  await page.reload();
  await expect
    .poll(async () => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => (r.active || r.installing || r.waiting)?.scriptURL || '')), { timeout: 15_000 })
    .toEqual([expect.stringMatching(/\/sw\.js$/)]);
});
