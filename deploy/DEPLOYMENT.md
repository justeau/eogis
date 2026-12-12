# Deploying EoGIS

EoGIS is a **static** site served by a small **Node.js application**: `app.js` + `server.js`,
**with no dependency** (nothing to install), and the built site in `site/`. No database, no environment variable.
It runs on any host that can run a Node.js application (18 or later):

- **shared hosting** with a Node.js application manager, such as cPanel's "Setup Node.js App"
  (Phusion Passenger), offered by many hosts: the step-by-step procedure below;
- a **VPS or your own server**: run `node app.js` (port `PORT`, 3000 by default) as a service,
  behind a web server or proxy that handles HTTPS (nginx, Caddy, Apache…).

The procedure below takes over a domain (eogis.com in the examples: use yours). Other subdomains are not affected.

Time: about 45 minutes, 15 of them for an optional rehearsal on a subdomain.

**Before the first release**: the legal notice of the site names its host. Write it in `.env.production.local`
at the root of the repository (never committed; `npm run release` stops if it is missing):

```bash
VITE_HOST_NAME="Name of the host"
VITE_HOST_DETAILS="postal address, country — phone number"
```

cPanel labels below are given in English; in the French cPanel they read, for example,
"Domaines", "Gestionnaire de fichiers", "Métriques", "Forcer la redirection HTTPS".

---

## 1. Prepare the files (on your computer)

```bash
cd eogis               # the repository folder
git pull                # if the repository changed elsewhere
npm ci
npm test                # ~750 unit tests, the server's included
npm run e2e             # build + 47 tests in Chrome
npm run release         # → release/eogis/ and release/eogis.zip (~16 MB)
```

Everything must pass. Optionally, try the production server as it will run on the host:

```bash
npm run serve           # http://localhost:3000 (Ctrl+C to stop)
```

`release/eogis/` contains:

| File | Role |
|------|------|
| `app.js` | Application startup file (Passenger) |
| `server.js` | Serves the files, security headers, caching, compression, redirects |
| `share.js` | Link preview cards written into each page (from `site/share.json`) |
| `package.json` | CommonJS, no dependency |
| `site/` | The built site (a copy of `dist/`) |

## 2. Record what the domain runs today (cPanel, 5 min) — so you can roll back

1. **cPanel › Setup Node.js App**: if an application already answers on eogis.com, open its settings (pencil icon)
   and **write down (or screenshot)**: Node version, mode, *Application root*, *Application URL*,
   *Application startup file*, and **every environment variable**.
2. **cPanel › Domains**: write down the **Document Root** of eogis.com (for example `~/eogis.com` or `~/public_html`).
3. **File Manager**: open that document root. Only `.htaccess` should remain there
   (and possibly `.well-known/`, `cgi-bin/`). If there are other files (`index.html`, `assets/`…),
   move them to a backup folder **outside** the document root, for example `~/backup-eogis-com/`.
   Why: Apache serves files present in the document root directly, before the Node.js application.

## 3. Upload the files (FTP, 10 min)

1. With FileZilla (or another client), upload **`release/eogis.zip`** to your home folder (`/home/<account>/`),
   in **binary** mode (FileZilla does this by default for `.zip` files).
2. **cPanel › File Manager**: right-click `eogis.zip` › **Extract** › into `/home/<account>/`.
   You get `/home/<account>/eogis/` with `app.js`, `server.js`, `package.json` and `site/`.
3. Delete `eogis.zip` (no longer needed).

Without the File Manager: upload the whole `release/eogis/` **folder** by FTP (≈ 900 files, slower).

## 4. Rehearse on a subdomain (optional, 15 min, recommended)

To check everything without touching eogis.com: use an existing subdomain or create one
(cPanel › Domains, for example `test.eogis.com`, with an SSL certificate issued by AutoSSL).

1. **Setup Node.js App › Create Application**:
   - *Node.js version*: the most recent one offered (18 or later);
   - *Application mode*: **Production**;
   - *Application root*: `eogis`;
   - *Application URL*: the subdomain;
   - *Application startup file*: `app.js`;
   - no environment variable. **Create**.
2. Open `https://test.eogis.com`: the EoGIS home page shows. Run the checks of §6 with this address.
3. Once satisfied: **delete this application** (bin icon; the `eogis/` folder is not deleted),
   so that the eogis.com application can use the same *Application root*.

## 5. Switch eogis.com over (5 min)

1. **Setup Node.js App**: if an application already answers on eogis.com, **Stop App**, then **delete** it (bin icon).
   Its files stay in place: only the application settings go away (which is why you wrote them down in §2).
2. **Create Application** with the same settings as in §4, but *Application URL* = **eogis.com**.
3. **cPanel › Domains**: check that **"Force HTTPS Redirect"** is on for eogis.com
   (and for `www.eogis.com` if it exists; the server redirects `www.eogis.com` to `eogis.com` anyway).
4. Recommended (no audience measurement): **cPanel › Metrics**: turn off AWStats/Webalizer for eogis.com
   and, under **Raw Access**, untick log archiving. The host's own technical logs remain
   (as the `/privacy` page says).

## 6. Check

In a terminal:

```bash
curl -sI https://eogis.com/ | grep -iE 'HTTP/|content-security|x-frame|referrer|strict-transport'
curl -sI https://eogis.com/nowhere | grep -iE 'HTTP/|location'    # 301 → /
curl -sI http://eogis.com/ | grep -iE 'HTTP/|location'            # 301 → https://
curl -s  https://eogis.com/service-worker.js | head -3            # self-removing service worker
curl -s 'https://eogis.com/templates?t=doc/cv-modern' | grep -o 'og:title" content="[^"]*'   # preview card
```

Link previews as the networks see them (they keep a card in cache for a while; these tools refresh it):
Facebook Sharing Debugger (developers.facebook.com/tools/debug), LinkedIn Post Inspector (linkedin.com/post-inspector).
Paste https://eogis.com/ and https://eogis.com/templates?t=slides/pitch-deck

Then, from the repository folder, the launch tests against the live site
(8 pages in light/dark/English/phone, CSP, third-party requests, accessibility):

```bash
E2E_BASE_URL=https://eogis.com npx playwright test e2e/launch.e2e.js
```

In a browser (and on a phone):
- https://eogis.com: create a text, save it (`.odt`), reopen it with "Open a file";
- "New from a template": open a map template, search for a city in "Where should the map be centred?";
- `/privacy` and `/about` ("Source code" link to GitHub, legal notice);
- an unknown address, for example https://eogis.com/nowhere: you land on the home page.

If you get an error page of the host or "Incomplete response": **Setup Node.js App › Restart**,
then look at the `stderr.log` file in `~/eogis/` (Passenger writes startup errors there).

### Service workers at other addresses

- A browser with a service worker registered at `/service-worker.js` or `/eogis/service-worker.js` receives,
  on its next check (within 24 h at most, usually on the next visit), a self-removing script, which clears the cache,
  unregisters itself and reloads the page: EoGIS then installs its own worker (`/sw.js`). Tested in `e2e/sw-cleanup.e2e.js`.
- Any address that is not a page of EoGIS redirects to the home page.

## Rolling back

1. **Setup Node.js App**: delete the EoGIS application of eogis.com.
2. If another application served the domain, recreate it with the settings and environment variables recorded in §2, then **Start App**.
3. Put back into the document root any files moved in §2.

Browsers that already loaded EoGIS get that content on their next reload
(the EoGIS service worker is replaced or unregisters if its check keeps failing).

## Updating later

```bash
npm run release
```

Upload and extract `eogis.zip` as in §3 **over** `~/eogis/` (overwrite), then **Setup Node.js App › Restart**.
Old files in `site/assets/` can stay: they are ignored (hashed names). Visitors see
"New version available — Reload" on their next visit.
