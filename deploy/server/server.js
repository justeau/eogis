'use strict';
/**
 * EoGIS web server: a small Node.js application, for any host that runs one (shared hosting with
 * a Node.js application manager such as cPanel's "Setup Node.js App", a VPS behind a reverse proxy…).
 *
 * The site is static (the built dist/ folder, copied next to this file as site/): this server
 * only sends files, with the security headers, cache rules and redirects of the site.
 * No dependency (Node 18 or newer), no request log (no tracking), no cookie.
 *
 * CommonJS on purpose: some application managers (Phusion Passenger) load the startup file with require().
 */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { cardFor, withCard } = require('./share');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt', '.xml', '.ico']);

// Security headers. The CSP itself is a <meta> in index.html;
// frame-ancestors can only be sent as a header.
const SECURITY = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), interest-cohort=()',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'Cross-Origin-Opener-Policy': 'same-origin',
};

// Pages of the app (React Router routes, src/App.jsx). Any other address without an extension
// goes to the home page; real files are checked first.
const PAGES = /^\/(doc|sheet|slides|map|templates|privacy|about)?\/?$/;

// Always revalidated, so that a new version is seen at once.
const NO_CACHE = /^\/(index\.html|sw\.js|workbox-[^/]+\.js|manifest\.webmanifest|service-worker\.js|eogis\/service-worker\.js|route-preload[^/]*\.js|theme-init\.js)$/;

function cacheControl(urlPath) {
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable'; // hashed names
  if (NO_CACHE.test(urlPath)) return 'no-cache';
  return 'public, max-age=86400'; // icons, template previews, robots.txt
}

/**
 * @param {string} root folder of the built site
 */
function createHandler(root) {
  root = path.resolve(root);
  const compressed = new Map(); // `${file}:${mtime}:${encoding}` → Buffer

  function stat(file) {
    try {
      const s = fs.statSync(file);
      return s.isFile() ? s : null;
    } catch {
      return null;
    }
  }

  /** Sends a file, or `raw` (a page built in memory) with the headers of `file`. */
  function send(req, res, file, st, urlPath, status = 200, raw = null) {
    const ext = path.extname(file).toLowerCase();
    const headers = { ...SECURITY, 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': cacheControl(urlPath) };
    const size = raw ? raw.length : st.size;
    const etag = raw ? `W/"${crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 16)}"` : `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
    headers.ETag = etag;
    headers['Last-Modified'] = st.mtime.toUTCString();
    if (COMPRESSIBLE.has(ext)) headers.Vary = 'Accept-Encoding';
    if (status === 200 && req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      return res.end();
    }
    let body = null;
    const accept = String(req.headers['accept-encoding'] || '');
    const encoding = !COMPRESSIBLE.has(ext) || size < 1024 ? null : /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null;
    if (encoding) {
      const key = raw ? `${etag}:${encoding}` : `${file}:${st.mtimeMs}:${encoding}`;
      body = compressed.get(key);
      if (!body) {
        const source = raw || fs.readFileSync(file);
        body =
          encoding === 'br'
            ? zlib.brotliCompressSync(source, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 10, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: source.length } })
            : zlib.gzipSync(source, { level: 9 });
        compressed.set(key, body);
      }
      headers['Content-Encoding'] = encoding;
      headers['Content-Length'] = body.length;
    } else {
      headers['Content-Length'] = size;
    }
    res.writeHead(status, headers);
    if (req.method === 'HEAD') return res.end();
    if (body) return res.end(body);
    if (raw) return res.end(raw);
    fs.createReadStream(file).pipe(res);
  }

  // Pages with their link preview card (deploy/server/share.js), from share.json written by the build.
  let pages = null;
  function pageWithCard(index, ist, url) {
    const dataFile = path.join(root, 'share.json');
    const dst = stat(dataFile);
    if (!dst) return null;
    const key = `${ist.mtimeMs}:${dst.mtimeMs}`;
    if (pages?.key !== key) pages = { key, html: fs.readFileSync(index, 'utf8'), data: JSON.parse(fs.readFileSync(dataFile, 'utf8')), built: new Map() };
    const card = cardFor(pages.data, decodeURIComponent(url.pathname), url.searchParams);
    if (!card) return null;
    let html = pages.built.get(card.url);
    if (!html) {
      html = Buffer.from(withCard(pages.html, card));
      pages.built.set(card.url, html);
    }
    return html;
  }

  function redirect(res, location) {
    res.writeHead(301, { ...SECURITY, Location: location, 'Cache-Control': 'public, max-age=3600' });
    res.end();
  }

  return function handler(req, res) {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { ...SECURITY, Allow: 'GET, HEAD' });
        return res.end();
      }
      const host = String(req.headers.host || '');
      // www.eogis.com → eogis.com (any www. name to the same name without it).
      if (/^www\./i.test(host)) return redirect(res, `https://${host.slice(4)}${req.url}`);
      // HTTPS ends at the host's web server or proxy in front of this one. Browsers ignore this header on
      // plain HTTP, so it is always sent; the HTTP → HTTPS redirect is the host's job.
      res.setHeader('Strict-Transport-Security', 'max-age=31536000');

      let urlPath;
      let url;
      try {
        url = new URL(req.url, 'http://x');
        urlPath = decodeURIComponent(url.pathname);
      } catch {
        res.writeHead(400, SECURITY);
        return res.end();
      }
      const file = path.join(root, path.normalize(urlPath));
      if (file !== root && !file.startsWith(root + path.sep)) {
        res.writeHead(404, SECURITY);
        return res.end();
      }
      const st = urlPath.endsWith('/') ? null : stat(file);
      if (st) return send(req, res, file, st, urlPath);
      // A missing file (with an extension) is a real 404; an unknown address goes to the home page.
      if (path.extname(urlPath) && urlPath !== '/index.html') {
        res.writeHead(404, { ...SECURITY, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
        return res.end('Not found');
      }
      if (!PAGES.test(urlPath)) return redirect(res, '/');
      const index = path.join(root, 'index.html');
      const ist = fs.statSync(index);
      return send(req, res, index, ist, '/index.html', 200, pageWithCard(index, ist, url));
    } catch (e) {
      console.error(e);
      if (!res.headersSent) res.writeHead(500, SECURITY);
      res.end();
    }
  };
}

function createServer(root) {
  return http.createServer(createHandler(root));
}

module.exports = { createHandler, createServer };
