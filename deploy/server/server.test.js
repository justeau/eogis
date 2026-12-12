/** The the host server: files, SPA pages, redirects, headers, compression, cache, safety. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { brotliDecompressSync } from 'node:zlib';

const { createServer } = createRequire(import.meta.url)('./server.js');

let dir;
let server;
let port;
const BIG = `console.log(${JSON.stringify('x'.repeat(5000))});`;

/** Raw GET (fetch would follow redirects and decompress). */
const get = (path, headers = {}, method = 'GET') =>
  new Promise((resolve, reject) => {
    const req = request({ port, path, method, headers: { host: 'eogis.com', ...headers } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'eogis-site-'));
  mkdirSync(join(dir, 'assets'));
  mkdirSync(join(dir, 'eogis'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>EoGIS</title>');
  writeFileSync(join(dir, 'assets/app-abc123.js'), BIG);
  writeFileSync(join(dir, 'sw.js'), 'self;');
  writeFileSync(join(dir, 'service-worker.js'), 'cleanup;');
  writeFileSync(join(dir, 'eogis/service-worker.js'), 'cleanup;');
  writeFileSync(join(dir, 'robots.txt'), 'User-agent: *');
  writeFileSync(join(tmpdir(), 'eogis-secret.txt'), 'secret');
  server = createServer(dir);
  await new Promise((r) => server.listen(0, r));
  port = server.address().port;
});

afterAll(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the host server', () => {
  it('serves the app at / and at every page address, with the security headers', async () => {
    for (const p of ['/', '/doc', '/map?id=1', '/templates', '/privacy']) {
      const r = await get(p);
      expect(r.status, p).toBe(200);
      expect(r.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(r.body.toString()).toContain('<title>EoGIS</title>');
      expect(r.headers['cache-control']).toBe('no-cache');
      expect(r.headers['x-frame-options']).toBe('DENY');
      expect(r.headers['content-security-policy']).toBe("frame-ancestors 'none'");
      expect(r.headers['referrer-policy']).toBe('no-referrer');
      expect(r.headers['strict-transport-security']).toMatch(/max-age=/);
      expect(r.headers['set-cookie']).toBeUndefined();
    }
  });

  it('caches hashed assets for a year, and compresses them', async () => {
    const r = await get('/assets/app-abc123.js', { 'accept-encoding': 'gzip, deflate, br' });
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(r.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(r.headers['content-encoding']).toBe('br');
    expect(brotliDecompressSync(r.body).toString()).toBe(BIG);
    const plain = await get('/assets/app-abc123.js');
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.body.toString()).toBe(BIG);
  });

  it('answers 304 when the file has not changed, and HEAD without a body', async () => {
    const first = await get('/robots.txt');
    const again = await get('/robots.txt', { 'if-none-match': first.headers.etag });
    expect(again.status).toBe(304);
    const head = await get('/robots.txt', {}, 'HEAD');
    expect(head.status).toBe(200);
    expect(head.body.length).toBe(0);
  });

  it('keeps the service worker revalidated, and the self-removing service workers reachable', async () => {
    expect((await get('/sw.js')).headers['cache-control']).toBe('no-cache');
    for (const p of ['/service-worker.js', '/eogis/service-worker.js']) {
      const r = await get(p);
      expect(r.status, p).toBe(200);
      expect(r.body.toString()).toBe('cleanup;');
    }
  });

  it('redirects unknown addresses and www to the home page', async () => {
    for (const p of ['/nowhere', '/a/b/c', '/doc/extra', '/templates2', '/eogis/']) {
      const r = await get(p);
      expect(r.status, p).toBe(301);
      expect(r.headers.location).toBe('/');
    }
    const www = await get('/doc', { host: 'www.eogis.com' });
    expect(www.status).toBe(301);
    expect(www.headers.location).toBe('https://eogis.com/doc');
  });

  it('answers 404 for missing files, and never serves a file outside the site', async () => {
    expect((await get('/assets/missing.js')).status).toBe(404);
    for (const p of ['/../eogis-secret.txt', '/%2e%2e/eogis-secret.txt', '/assets/..%2f..%2feogis-secret.txt']) {
      const r = await get(p);
      expect(r.body.toString(), p).not.toContain('secret');
    }
    expect((await get('/', {}, 'POST')).status).toBe(405);
  });
});
