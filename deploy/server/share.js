'use strict';
/**
 * Link previews (Open Graph and X cards): what Facebook, WhatsApp, LinkedIn, Bluesky,
 * Mastodon, Slack or Teams show when an EoGIS address is pasted. Their robots do not run
 * JavaScript, so the server writes each page's title, description and picture into the HTML:
 * one card per page, per template (/templates?t=…) and per language (?lang=en).
 * Used by the build (vite/shareMeta.js) and by the server (server.js).
 */

const SITE = 'https://eogis.com';
const LANGS = ['fr', 'en'];
const LOCALE = { fr: 'fr_FR', en: 'en_GB' };

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The <meta> tags of one card.
 * @param {{lang: string, title: string, description: string, url: string, image: string, imageAlt: string}} m
 */
function metaBlock(m) {
  const tags = [
    ['name', 'description', m.description],
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', 'EoGIS'],
    ['property', 'og:locale', LOCALE[m.lang]],
    ['property', 'og:title', m.title],
    ['property', 'og:description', m.description],
    ['property', 'og:url', m.url],
    ['property', 'og:image', SITE + m.image],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', m.imageAlt],
    ['name', 'twitter:card', 'summary_large_image'],
  ];
  return tags.map(([attr, key, value]) => `<meta ${attr}="${key}" content="${escape(value)}" />`).join('\n    ');
}

/**
 * The card of an address, from the site's share.json; null if the page has none.
 * @param {object} data share.json
 * @param {string} urlPath  e.g. "/templates"
 * @param {URLSearchParams} params
 */
function cardFor(data, urlPath, params) {
  const lang = LANGS.includes(params.get('lang')) ? params.get('lang') : 'fr';
  const page = urlPath.replace(/\/+$/, '') || '/';
  const query = new URLSearchParams();
  let found = data.pages[page]?.[lang];
  if (!found) return null;
  if (page === '/templates' && params.get('t') && data.templates[params.get('t')]) {
    const tpl = data.templates[params.get('t')];
    found = { ...found, ...tpl[lang], image: `/share/${tpl.module}-${lang}.jpg` };
    query.set('t', params.get('t'));
  }
  if (lang !== 'fr') query.set('lang', lang);
  const qs = query.toString();
  return { lang, ...found, url: `${SITE}${page === '/' ? '/' : page}${qs ? `?${qs}` : ''}` };
}

/** index.html with a card: its <!--share--> block, <title> and <html lang> replaced. */
function withCard(html, card) {
  return html
    .replace(/<!--share-->[\s\S]*?<!--\/share-->/, `<!--share-->\n    ${metaBlock(card)}\n    <!--/share-->`)
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(card.title)}</title>`)
    .replace(/<html lang="[a-z]+"/, `<html lang="${card.lang}"`);
}

module.exports = { SITE, LANGS, metaBlock, cardFor, withCard };
