// Self-removing service worker. A browser with a worker registered at this address fetches
// this file when it checks for an update: the worker clears the caches, unregisters itself
// and reloads the open pages. EoGIS's own worker is /sw.js.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) await caches.delete(key);
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
    })()
  );
});
