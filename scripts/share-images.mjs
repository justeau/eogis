/**
 * Draws the link preview pictures (public/share/<page>-<lang>.jpg, 1200×630) from real
 * screenshots of the app, opened on templates. Run it when the look of the app changes:
 *   npm run dev            (in another terminal)
 *   node scripts/share-images.mjs [http://localhost:5173]
 * Uses the Chrome installed on the machine; map tiles come from OpenFreeMap.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BASE = process.argv[2] || 'http://localhost:5173';
const OUT = 'public/share';
const LOGO = `data:image/png;base64,${readFileSync('public/icons/eogis-64.png').toString('base64')}`;
mkdirSync(OUT, { recursive: true });

const SHOTS = {
  doc: 'doc/report-project',
  sheet: 'sheet/budget-family',
  slides: 'slides/annual-results',
  map: 'map/continent-admin',
};

const TEXT = {
  fr: {
    home: ['Texte, tableur, présentation et carte dans le navigateur', 'OpenDocument · Office · GeoJSON'],
    doc: ['Traitement de texte', 'Lettres, rapports, CV · .odt · .docx · PDF'],
    sheet: ['Tableur', 'Formules, graphiques · .ods · .xlsx · .csv'],
    slides: ['Présentation', 'Graphiques, icônes, cartes · .odp · .pptx'],
    map: ['Carte', 'Lieux, parcours, zones · GeoJSON · KML · GPX'],
    templates: ['Plus de 300 modèles gratuits', 'CV, budgets, présentations, cartes…'],
    free: 'Gratuit · Sans compte · Sans pistage',
  },
  en: {
    home: ['Text, spreadsheet, slides and maps in your browser', 'OpenDocument · Office · GeoJSON'],
    doc: ['Word processor', 'Letters, reports, CVs · .odt · .docx · PDF'],
    sheet: ['Spreadsheet', 'Formulas, charts · .ods · .xlsx · .csv'],
    slides: ['Slides', 'Charts, icons, maps · .odp · .pptx'],
    map: ['Maps', 'Points, routes, areas · GeoJSON · KML · GPX'],
    templates: ['300+ free templates', 'CVs, budgets, slides, maps…'],
    free: 'Free · No account · No tracking',
  },
};

const browser = await chromium.launch({ channel: 'chrome' });

async function screenshots(lang) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: lang === 'fr' ? 'fr-FR' : 'en-GB' });
  await context.addInitScript((l) => {
    localStorage.setItem('eogis.lang', l);
    localStorage.setItem('eogis.theme', 'light');
    localStorage.setItem('eogis.share-invite', 'done');
    // Map templates open on a continent other than the machine's own, to show the app is worldwide.
    localStorage.setItem('eogis.map-place', JSON.stringify({ continent: 'africa', country: null }));
  }, lang);
  const page = await context.newPage();
  const shots = {};
  for (const [key, id] of Object.entries(SHOTS)) {
    await page.goto(`${BASE}/templates?t=${id}&lang=${lang}`);
    await page.locator('dialog[open] .btn-primary').click();
    await page.waitForURL((u) => !u.pathname.startsWith('/templates'));
    await page.waitForTimeout(key === 'map' ? 6000 : 2500);
    await page.mouse.click(1270, 790); // no selection
    shots[key] = (await page.screenshot()).toString('base64');
  }
  await page.goto(`${BASE}/templates`);
  await page.waitForTimeout(3500);
  shots.templates = (await page.screenshot()).toString('base64');
  await context.close();
  return shots;
}

const card = (lang, key, shots) => {
  const [title, sub] = TEXT[lang][key];
  const img = (k) => `<img src="data:image/png;base64,${shots[k]}" />`;
  const right =
    key === 'home'
      ? `<div class="grid">${['doc', 'sheet', 'slides', 'map'].map((k) => `<div class="win small">${img(k)}</div>`).join('')}</div>`
      : `<div class="win big">${img(key)}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; }
    body { width: 1200px; height: 630px; overflow: hidden; font-family: system-ui, "Noto Sans", sans-serif; color: #1c2b12;
      background: linear-gradient(135deg, #f4f9ee 0%, #e3f0d3 100%); display: flex; }
    .left { width: 470px; padding: 56px 40px 48px 64px; display: flex; flex-direction: column; }
    .brand { display: flex; align-items: center; gap: 16px; font-size: 40px; font-weight: 700; letter-spacing: -0.5px; }
    .brand img { width: 64px; height: 64px; }
    h1 { margin-top: 48px; font-size: ${title.length > 30 ? 40 : 52}px; line-height: 1.12; font-weight: 750; letter-spacing: -0.8px; }
    .sub { margin-top: 18px; font-size: 22px; color: #4a5a3c; line-height: 1.35; }
    .free { margin-top: auto; font-size: 19px; white-space: nowrap; font-weight: 600; color: #3d6b12; }
    .url { margin-top: 8px; font-size: 21px; color: #4a5a3c; }
    .right { flex: 1; position: relative; }
    .win { position: absolute; border-radius: 14px; overflow: hidden; background: #fff; box-shadow: 0 18px 50px rgba(30, 50, 10, 0.25), 0 0 0 1px rgba(0,0,0,0.06); }
    .win img { display: block; width: 100%; }
    .big { left: 0; top: 64px; width: 900px; }
    .grid { position: absolute; left: 0; top: 40px; width: 860px; display: grid; grid-template-columns: 1fr 1fr; gap: 22px; }
    .small { position: relative; }
    .credit { position: absolute; right: 16px; bottom: 10px; font-size: 13px; color: #4a5a3c; background: rgba(244, 249, 238, 0.9); padding: 2px 8px; border-radius: 6px; }
  </style></head><body>
    <div class="left">
      <div class="brand"><img src="${LOGO}" />EoGIS</div>
      <h1>${title}</h1>
      <p class="sub">${sub}</p>
      <p class="free">${TEXT[lang].free}</p>
      <p class="url">eogis.com</p>
    </div>
    <div class="right">${right}${key === 'map' || key === 'home' ? '<p class="credit">© OpenStreetMap contributors · OpenFreeMap</p>' : ''}</div>
  </body></html>`;
};

const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const lang of ['fr', 'en']) {
  const shots = await screenshots(lang);
  for (const key of ['home', 'doc', 'sheet', 'slides', 'map', 'templates']) {
    await page.setContent(card(lang, key, shots), { waitUntil: 'load' });
    const file = `${OUT}/${key}-${lang}.jpg`;
    writeFileSync(file, await page.screenshot({ type: 'jpeg', quality: 86 }));
    console.log(file);
  }
}
await browser.close();
