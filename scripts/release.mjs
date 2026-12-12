#!/usr/bin/env node
/**
 * Prepares the files to upload to the host (deploy/DEPLOYMENT.md), after `vite build`:
 *
 *   release/eogis/            the Node.js application folder (cPanel › Setup Node.js App)
 *     app.js, server.js         the server (no dependency, nothing to install)
 *     package.json              CommonJS, no dependency
 *     site/                     the built site (copy of dist/)
 *   release/eogis.zip         the same folder in one file, to upload and extract in cPanel's File Manager
 *
 * Run with `npm run release`.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'release');
const APP = join(OUT, 'eogis');

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/ is missing: run `npm run build` first.');
  process.exit(1);
}
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

rmSync(OUT, { recursive: true, force: true });
mkdirSync(APP, { recursive: true });
cpSync(join(ROOT, 'deploy/server/app.js'), join(APP, 'app.js'));
cpSync(join(ROOT, 'deploy/server/server.js'), join(APP, 'server.js'));
cpSync(join(ROOT, 'deploy/server/share.js'), join(APP, 'share.js'));
cpSync(DIST, join(APP, 'site'), { recursive: true });
writeFileSync(
  join(APP, 'package.json'),
  `${JSON.stringify({ name: 'eogis', version: pkg.version, private: true, license: pkg.license, type: 'commonjs', main: 'app.js', scripts: { start: 'node app.js' }, engines: { node: '>=18' } }, null, 2)}\n`
);

// One zip, folder included, so that extracting it in the home folder gives ~/eogis/.
const files = {};
let count = 0;
let bytes = 0;
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const data = readFileSync(p);
      files[relative(OUT, p)] = [data, { level: /\.(woff2?|png|webp|jpe?g|ico|zip)$/.test(name) ? 0 : 9 }];
      count += 1;
      bytes += data.length;
    }
  }
})(APP);
const zip = zipSync(files);
writeFileSync(join(OUT, 'eogis.zip'), zip);
console.log(`release/eogis/: ${count} files, ${(bytes / 1048576).toFixed(1)} MB`);
console.log(`release/eogis.zip: ${(zip.length / 1048576).toFixed(1)} MB`);
