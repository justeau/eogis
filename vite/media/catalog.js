/**
 * Media library catalogue, built from npm packages at build time (no file in the repository).
 *
 * Output, under one folder per set:
 *   sets.json            the sets, their licence and source
 *   <set>/index.json     { w, h, mono, cats: [[id, en, fr]], items: [[name, chunk, cat, labelEn, labelFr, keywords]] }
 *   <set>/<n>.json       { name: svg body } for the items of chunk n
 * Chunks are cut by size (≈ CHUNK_BYTES) so the panel only downloads what it shows.
 * Keywords: English and French words, lower case, without accents, separated by spaces.
 */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FR_WORDS, TABLER_CATEGORIES_FR, SHAPE_LABELS } from './frWords.js';
import { SHAPES, SHAPE_BOX } from '../../src/modules/slides/model/shapes.js';

const require = createRequire(import.meta.url);
const CHUNK_BYTES = 120_000;
const SKIN_TONE = /-(light|medium-light|medium|medium-dark|dark)$/;

export const fold = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const humanize = (name) => name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** French label of an English name, word by word where the dictionary knows the word. */
function frLabel(name) {
  const words = name.split('-');
  const out = words.map((w) => FR_WORDS.get(w)?.[0] || w);
  // Joined with spaces (not humanize): French words keep their hyphens ("chauve-souris").
  return out.join(' ') === words.join(' ') ? '' : out.join(' ').replace(/^./, (c) => c.toUpperCase());
}

/** English words → English + French keywords. */
function keywords(...lists) {
  const en = new Set();
  for (const l of lists) for (const w of fold(l.join(' ')).split(' ')) if (w.length > 1) en.add(w);
  const all = new Set(en);
  for (const w of en) for (const fr of FR_WORDS.get(w) || []) for (const f of fold(fr).split(' ')) all.add(f);
  return [...all].join(' ');
}

/**
 * French word → English word, for the photo search: Wikimedia Commons is described mostly in
 * English, so a French search also asks for its English words. Single French words only.
 */
function photoWords() {
  const out = {};
  for (const [en, frs] of FR_WORDS) {
    for (const fr of frs) {
      const f = fold(fr);
      if (!/^[a-z]+$/.test(f) || f === en || out[f]) continue;
      out[f] = en;
    }
  }
  return out;
}

/** Splits [name, body] pairs (in display order) into chunks; returns name → chunk and the chunk files. */
function chunk(pairs) {
  const chunks = [];
  const of = new Map();
  let cur = {};
  let size = 0;
  for (const [name, body] of pairs) {
    if (size > 0 && size + body.length > CHUNK_BYTES) {
      chunks.push(cur);
      cur = {};
      size = 0;
    }
    cur[name] = body;
    size += body.length + name.length;
    of.set(name, chunks.length);
  }
  if (size) chunks.push(cur);
  return { of, chunks };
}

function tablerSet() {
  const data = require('@iconify-json/tabler/icons.json');
  const meta = require('@tabler/icons/icons.json');
  const cats = Object.keys(TABLER_CATEGORIES_FR).sort();
  const rows = [];
  for (const name of Object.keys(data.icons)) {
    const base = name.replace(/-filled$/, '');
    const m = meta[base];
    if (!m || m.category === 'Brand') continue;
    const cat = cats.indexOf(m.category);
    if (cat < 0) continue;
    const filled = name !== base;
    const tags = (m.tags || []).map(String);
    rows.push({ name, cat, en: humanize(name), fr: frLabel(name), k: keywords(name.split('-'), tags, [m.category], filled ? ['filled', 'plein'] : []), body: data.icons[name].body });
  }
  rows.sort((a, b) => a.cat - b.cat || a.name.localeCompare(b.name));
  return { id: 'icons', w: data.width, h: data.height, mono: true, cats: cats.map((c) => [fold(c).replace(/ /g, '-'), c, TABLER_CATEGORIES_FR[c]]), rows };
}

function emojiSet() {
  const data = require('@iconify-json/fluent-emoji-flat/icons.json');
  const en = require('emojibase-data/en/data.json');
  const fr = new Map(require('emojibase-data/fr/data.json').map((e) => [e.hexcode, e]));
  const groupsEn = require('emojibase-data/en/messages.json').groups;
  const groupsFr = new Map(require('emojibase-data/fr/messages.json').groups.map((g) => [g.key, g.message]));
  const slug = (s) => fold(s).replace(/ /g, '-');
  const bySlug = new Map(en.map((e) => [slug(e.label), e]));
  const groups = groupsEn.filter((g) => g.key !== 'component').sort((a, b) => a.order - b.order);
  const cats = [...groups.map((g) => [g.key, humanize(g.message), humanize(groupsFr.get(g.key) || g.message)]), ['other', 'Other', 'Autres']];
  const other = cats.length - 1;
  const rows = [];
  for (const name of Object.keys(data.icons)) {
    if (SKIN_TONE.test(name)) continue;
    const e = bySlug.get(name);
    const f = e && fr.get(e.hexcode);
    const cat = e ? Math.max(0, groups.findIndex((g) => g.order === e.group)) : other;
    rows.push({
      name,
      cat: e ? cat : other,
      order: e?.order ?? 1e6,
      en: e ? humanize(e.label) : humanize(name),
      fr: f ? humanize(f.label) : '',
      k: [keywords(name.split('-'), e?.tags || []), f ? fold([f.label, ...(f.tags || [])].join(' ')) : ''].join(' ').trim(),
      body: data.icons[name].body,
    });
  }
  rows.sort((a, b) => a.cat - b.cat || a.order - b.order || a.name.localeCompare(b.name));
  return { id: 'emoji', w: data.width, h: data.height, mono: false, cats, rows };
}

function colorSet() {
  const data = require('@iconify-json/flat-color-icons/icons.json');
  const rows = Object.keys(data.icons)
    .sort()
    .map((name) => ({ name, cat: 0, en: humanize(name), fr: frLabel(name), k: keywords(name.split('-')), body: data.icons[name].body }));
  return { id: 'color', w: data.width, h: data.height, mono: false, cats: [['all', 'All', 'Toutes']], rows };
}

function shapeSet() {
  const rows = Object.keys(SHAPES).map((name) => {
    const [en, fr] = SHAPE_LABELS[name] || [humanize(name), ''];
    return { name, cat: 0, en, fr, k: [fold(en), fold(fr), 'shape forme'].join(' '), body: `<path fill="currentColor" d="${SHAPES[name].path}"/>` };
  });
  return { id: 'shapes', w: SHAPE_BOX, h: SHAPE_BOX, mono: true, cats: [['all', 'All', 'Toutes']], rows };
}

export const SET_INFO = {
  icons: { name: 'Tabler Icons', licence: 'MIT', source: 'https://tabler.io/icons' },
  emoji: { name: 'Fluent Emoji (flat)', licence: 'MIT', source: 'https://github.com/microsoft/fluentui-emoji' },
  color: { name: 'Flat Color Icons', licence: 'MIT', source: 'https://github.com/icons8/flat-color-icons' },
  shapes: { name: 'EoGIS', licence: 'AGPL-3.0-or-later', source: 'https://github.com/justeau/eogis' },
};

/** Copyright and permission notices of the redistributed sets (the MIT licence asks for them). */
function licenses() {
  // Package "exports" hide the LICENSE file from require.resolve: read it next to package.json
  // of a file the package does export.
  const read = (pkg, file) => readFileSync(join(dirname(require.resolve(`${pkg}/${file}`)), 'LICENSE'), 'utf8').trim();
  const tabler = read('@tabler/icons', 'icons.json');
  const mitBody = tabler.slice(tabler.indexOf('Permission is hereby granted'));
  const mit = (holder) => `MIT License\n\n${holder}\n\n${mitBody}`;
  return [
    'EoGIS media library: third-party notices',
    '',
    '== Tabler Icons (https://tabler.io/icons) ==',
    tabler,
    '',
    '== Fluent Emoji, flat style (https://github.com/microsoft/fluentui-emoji) ==',
    mit('Copyright (c) Microsoft Corporation.'),
    '',
    '== Flat Color Icons (https://github.com/icons8/flat-color-icons) ==',
    mit('Copyright (c) Icons8.'),
    '',
    '== Emojibase data: emoji names and keywords (https://emojibase.dev) ==',
    read('emojibase-data', 'package.json'),
    '',
  ].join('\n');
}

/**
 * @returns {{ hash: string, files: Map<string, string> }} paths relative to the media folder
 */
export function buildMediaCatalog() {
  const files = new Map();
  const sets = [tablerSet(), emojiSet(), colorSet(), shapeSet()];
  for (const s of sets) {
    const { of, chunks } = chunk(s.rows.map((r) => [r.name, r.body]));
    // Compact rows: the English label is left out when it is the humanized name, and the
    // keywords leave out the words of the name and of the labels (the client searches those too).
    const items = s.rows.map((r) => {
      const known = new Set(fold([r.name.replace(/-/g, ' '), r.en, r.fr].join(' ')).split(' '));
      const k = [...new Set(r.k.split(' '))].filter((w) => w && !known.has(w)).join(' ');
      return [r.name, of.get(r.name), r.cat, r.en === humanize(r.name) ? 0 : r.en, r.fr, k];
    });
    const index = { w: s.w, h: s.h, mono: s.mono, cats: s.cats, items };
    files.set(`${s.id}/index.json`, JSON.stringify(index));
    chunks.forEach((c, i) => files.set(`${s.id}/${i}.json`, JSON.stringify(c)));
  }
  files.set('sets.json', JSON.stringify(sets.map((s) => ({ id: s.id, count: s.rows.length, ...SET_INFO[s.id] }))));
  files.set('licenses.txt', licenses());
  files.set('photo-words.json', JSON.stringify(photoWords()));
  const h = createHash('sha256');
  for (const [k, v] of [...files].sort(([a], [b]) => a.localeCompare(b))) h.update(k).update(v);
  return { hash: h.digest('hex').slice(0, 10), files };
}
