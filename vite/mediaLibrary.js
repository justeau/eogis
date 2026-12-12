/**
 * Media library files (icons, emojis, shapes) built from npm packages: emitted under
 * assets/media-<hash>/ at build time (hashed folder: cached as immutable by the server, and
 * left out of the service worker install), served from memory by the dev server.
 * The client finds the folder through the __EOGIS_MEDIA__ constant.
 */
import { buildMediaCatalog } from './media/catalog.js';

const TYPE = { 'Content-Type': 'application/json; charset=utf-8' };

export function mediaLibrary() {
  let catalog;
  const get = () => (catalog ||= buildMediaCatalog());
  let base = '';
  return {
    name: 'eogis-media-library',
    config(_, { command }) {
      base = command === 'build' ? `assets/media-${get().hash}/` : 'assets/media-dev/';
      return { define: { __EOGIS_MEDIA__: JSON.stringify(`/${base}`) } };
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '').split('?')[0];
        if (!path.startsWith(`/${base}`)) return next();
        const body = get().files.get(path.slice(base.length + 1));
        if (body == null) return next();
        res.writeHead(200, TYPE);
        res.end(body);
      });
    },
    generateBundle() {
      if (!base.startsWith('assets/media-') || base === 'assets/media-dev/') return;
      for (const [name, source] of get().files) this.emitFile({ type: 'asset', fileName: `${base}${name}`, source });
    },
  };
}
