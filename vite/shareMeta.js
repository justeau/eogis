/**
 * Link previews (production build only): writes the default card into index.html and
 * share.json (one card per page and per template, in French and English), which the server
 * (deploy/server/server.js) puts into the page asked for. Pictures: public/share/,
 * drawn by scripts/share-images.mjs.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runnerImport } from 'vite';

const require = createRequire(import.meta.url);
const { metaBlock, cardFor } = require('../deploy/server/share.js');

const FREE = { fr: 'Gratuit, sans compte, sans pistage.', en: 'Free, no account, no tracking.' };

/** Page → card text, per language. The picture is /share/<image>-<lang>.jpg. */
const PAGES = {
  '/': {
    image: 'home',
    fr: { title: 'EoGIS : texte, tableur, présentation et carte dans le navigateur', description: `Écrire, calculer, présenter, cartographier, en formats ouverts (OpenDocument, Office, GeoJSON). ${FREE.fr}` },
    en: { title: 'EoGIS: text, spreadsheet, slides and maps in your browser', description: `Write, calculate, present and map, in open formats (OpenDocument, Office, GeoJSON). ${FREE.en}` },
  },
  '/doc': {
    image: 'doc',
    fr: { title: 'Texte · EoGIS', description: `Lettres, rapports, CV : un traitement de texte dans le navigateur, avec 120 modèles. Enregistre en .odt, exporte en .docx et PDF. ${FREE.fr}` },
    en: { title: 'Text · EoGIS', description: `Letters, reports, CVs: a word processor in your browser, with 120 templates. Saves .odt, exports .docx and PDF. ${FREE.en}` },
  },
  '/sheet': {
    image: 'sheet',
    fr: { title: 'Tableur · EoGIS', description: `Budgets, listes, plannings : formules, graphiques et 100 modèles. Ouvre et enregistre .ods, .xlsx et .csv. ${FREE.fr}` },
    en: { title: 'Spreadsheet · EoGIS', description: `Budgets, lists, schedules: formulas, charts and 100 templates. Opens and saves .ods, .xlsx and .csv. ${FREE.en}` },
  },
  '/slides': {
    image: 'slides',
    fr: { title: 'Présentation · EoGIS', description: `Des diapos simples et nettes, avec graphiques, icônes et cartes. Ouvre .pptx, enregistre .odp et .pptx. ${FREE.fr}` },
    en: { title: 'Slides · EoGIS', description: `Simple, clean slides with charts, icons and maps. Opens .pptx, saves .odp and .pptx. ${FREE.en}` },
  },
  '/map': {
    image: 'map',
    fr: { title: 'Carte · EoGIS', description: `Placez des lieux, tracez des parcours et des zones sur le fond de carte de votre choix. GeoJSON, KML, GPX. ${FREE.fr}` },
    en: { title: 'Map · EoGIS', description: `Place points, draw routes and areas on the basemap of your choice. GeoJSON, KML, GPX. ${FREE.en}` },
  },
  '/templates': {
    image: 'templates',
    fr: { title: 'Plus de 300 modèles gratuits · EoGIS', description: 'CV, courriers, budgets, plannings, présentations, cartes : des modèles prêts à remplir dans le navigateur, en français et en anglais.' },
    en: { title: '300+ free templates · EoGIS', description: 'CVs, letters, budgets, schedules, presentations, maps: templates ready to fill in your browser, in French and English.' },
  },
  '/privacy': {
    image: 'home',
    fr: { title: 'Confidentialité · EoGIS', description: 'Pas de compte, pas de cookie, pas de mesure d’audience : vos documents restent sur votre disque.' },
    en: { title: 'Privacy · EoGIS', description: 'No account, no cookie, no analytics: your documents stay on your disk.' },
  },
  '/about': {
    image: 'home',
    fr: { title: 'À propos · EoGIS', description: 'Une petite suite bureautique libre (AGPL-3.0), sans compte ni pistage, pour écrire, calculer, présenter et cartographier.' },
    en: { title: 'About · EoGIS', description: 'A small free-software office suite (AGPL-3.0), with no account or tracking, to write, calculate, present and map.' },
  },
};

const ALT = {
  fr: (title) => `${title} : aperçu de l'application`,
  en: (title) => `${title}: a view of the app`,
};

const TEMPLATE_TITLE = { fr: (t) => `${t} : modèle gratuit · EoGIS`, en: (t) => `${t}: free template · EoGIS` };
const CATALOG = ['docA', 'docB', 'docC', 'sheetA', 'sheetB', 'slides', 'maps'];

async function loadTemplates(root) {
  const all = [];
  for (const part of CATALOG) {
    const { module } = await runnerImport(join(root, `src/templates/catalog/${part}.js`), { configFile: false, logLevel: 'error' });
    all.push(...module.default);
  }
  return all;
}

export function shareData(templates) {
  const pages = {};
  for (const [path, p] of Object.entries(PAGES)) {
    pages[path] = {};
    for (const lang of ['fr', 'en']) pages[path][lang] = { ...p[lang], image: `/share/${p.image}-${lang}.jpg`, imageAlt: ALT[lang](p[lang].title) };
  }
  const tpl = {};
  for (const x of templates) {
    tpl[x.id] = { module: x.module };
    for (const lang of ['fr', 'en']) tpl[x.id][lang] = { title: TEMPLATE_TITLE[lang](x.title[lang]), description: x.desc[lang], imageAlt: pages[`/${x.module}`][lang].imageAlt };
  }
  return { pages, templates: tpl };
}

export function shareMeta() {
  let root;
  let outDir;
  return {
    name: 'eogis-share-meta',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = config.build.outDir;
    },
    transformIndexHtml(html) {
      const card = cardFor(shareData([]), '/', new URLSearchParams());
      return html.replace('<!--share-->', `<!--share-->\n    ${metaBlock(card)}\n    <!--/share-->`);
    },
    async closeBundle() {
      const data = shareData(await loadTemplates(root));
      writeFileSync(join(root, outDir, 'share.json'), JSON.stringify(data));
    },
  };
}
