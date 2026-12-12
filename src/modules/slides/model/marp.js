/**
 * Presentation files: Markdown compatible with Marp (https://marp.app).
 *
 *   ---                      front matter (YAML): Marp keys + eogis-theme / eogis-accent
 *   marp: true
 *   eogis: slides
 *   ---
 *   <!-- _class: lead -->    per-slide Marp directive: the layout
 *   # Title
 *   <!--                     any other comment: speaker notes (Marp does the same)
 *   Notes…
 *   -->
 *   ---                      next slide
 *
 * Layouts: title (`_class: lead`), content, two-columns (`_class: cols`, CSS in the
 * front matter `style`), image (an image with alt text "bg", Marp's background image),
 * map (`_class: map`: a map block filling the slide under its title).
 * Unknown front-matter keys and directives are kept as they are.
 */

export const LAYOUTS = ['title', 'content', 'two-columns', 'image', 'map'];
export const THEMES = ['light', 'dark', 'contrast'];
export const DEFAULT_ACCENT = { light: '#1d64c8', dark: '#5aa2f5', contrast: '#ffd400' };

// Marp directives (global and local); a comment made only of these is a directive, not a note.
const DIRECTIVES = new Set([
  'marp', 'theme', 'style', 'headingDivider', 'size', 'math', 'lang', 'title', 'description', 'author', 'image', 'keywords', 'url', 'transition',
  'paginate', 'header', 'footer', 'class', 'backgroundColor', 'backgroundImage', 'backgroundPosition', 'backgroundRepeat', 'backgroundSize', 'color',
]);
const isDirectiveKey = (k) => DIRECTIVES.has(k.replace(/^_/, ''));

const STYLE_BEGIN = '/* eogis */';
const STYLE_END = '/* /eogis */';

// ---- Front matter (a small YAML subset: `key: value` and block scalars) ----

function parseFrontMatter(text) {
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(text);
  if (!m) return { entries: [], body: text };
  const lines = m[1].split(/\r?\n/);
  const entries = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!kv) {
      // continuation of a block value, or a comment: attach to the previous entry
      if (entries.length) entries[entries.length - 1].raw.push(line);
      else entries.push({ key: null, raw: [line] });
      continue;
    }
    entries.push({ key: kv[1], raw: [line] });
  }
  return { entries, body: text.slice(m[0].length) };
}

const unquote = (v) => {
  const s = v.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
  return s;
};

const scalar = (entry) => (entry ? unquote(entry.raw[0].replace(/^[^:]+:\s*/, '')) : undefined);

/** Text of a block scalar (`key: |` + indented lines). */
const block = (entry) => {
  if (!entry) return '';
  const first = entry.raw[0].replace(/^[^:]+:\s*/, '');
  if (!/^[|>][-+]?\s*$/.test(first)) return unquote(first);
  const rest = entry.raw.slice(1);
  const indent = Math.min(...rest.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length), 99);
  return rest.map((l) => l.slice(indent)).join('\n').replace(/\s+$/, '');
};

// ---- Slides ----

/** Split the body into slides on `---` (also `***`, `___`, as Marp does) outside code fences. */
function splitSlides(body) {
  const slides = [[]];
  let fence = null;
  for (const line of body.split(/\r?\n/)) {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
    }
    if (!fence && /^ {0,3}(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) slides.push([]);
    else slides[slides.length - 1].push(line);
  }
  return slides.map((l) => l.join('\n'));
}

/** Directive `key: value` pairs of a comment, or null if it is a note. */
function directiveOf(inner) {
  const lines = inner.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  const pairs = [];
  for (const l of lines) {
    const m = /^(_?[A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(l);
    if (!m || !isDirectiveKey(m[1])) return null;
    pairs.push([m[1], unquote(m[2])]);
  }
  return pairs;
}

function parseSlide(text) {
  const directives = []; // raw directive comments kept as is
  const notes = [];
  let classes = [];
  const out = [];
  const lines = text.split('\n');
  let fence = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
    }
    // A comment starting a line (EoGIS embeds `<!-- eogis:… -->` stay in the content).
    if (!fence && /^\s*<!--/.test(line) && !/^\s*<!--\s*eogis:/.test(line)) {
      let j = i;
      let buf = line;
      while (!buf.includes('-->') && j < lines.length - 1) buf += `\n${lines[(j += 1)]}`;
      const m = /^\s*<!--([\s\S]*?)-->\s*$/.exec(buf);
      if (m) {
        const pairs = directiveOf(m[1]);
        if (pairs) {
          const rest = pairs.filter(([k]) => k !== '_class');
          const cls = pairs.find(([k]) => k === '_class');
          if (cls) classes = cls[1].split(/\s+/).filter(Boolean);
          if (rest.length) directives.push(rest.map(([k, v]) => `${k}: ${v}`).join('\n'));
        } else {
          notes.push(m[1].replace(/^\s*\n|\n\s*$/g, '').replace(/^ /, '').replace(/ $/, ''));
        }
        i = j;
        continue;
      }
    }
    out.push(line);
  }
  const md = out.join('\n').replace(/^\s*\n/, '').replace(/\s+$/, '');
  let layout = 'content';
  if (classes.includes('lead')) layout = 'title';
  else if (classes.includes('cols')) layout = 'two-columns';
  else if (classes.includes('map')) layout = 'map';
  else if (/!\[bg\b[^\]]*\]\(/.test(md)) layout = 'image';
  const extraClasses = classes.filter((c) => !['lead', 'cols', 'map', 'invert'].includes(c));
  return { md, layout, classes: extraClasses, directives, notes: notes.join('\n\n') };
}

let seq = 0;
export const slideId = () => `s${Date.now().toString(36)}${(seq += 1)}`;

/**
 * @returns {{ front: Array<{key, raw}>, theme, accent, paginate, slides: Array<{ id, md, layout, classes, directives, notes }> }}
 */
export function parseDeck(text) {
  const { entries, body } = parseFrontMatter((text || '').replace(/^﻿/, ''));
  const get = (k) => entries.find((e) => e.key === k);
  const globalClass = (scalar(get('class')) || '').split(/\s+/);
  let theme = scalar(get('eogis-theme'));
  if (!THEMES.includes(theme)) theme = globalClass.includes('invert') ? 'dark' : 'light';
  const accent = /^#[0-9a-f]{6}$/i.test(scalar(get('eogis-accent')) || '') ? scalar(get('eogis-accent')).toLowerCase() : DEFAULT_ACCENT[theme];
  const paginate = scalar(get('paginate')) !== 'false';
  let parts = splitSlides(body);
  // Text before the first separator is the first slide; a file ending with `---` has no empty last slide.
  if (parts.length > 1 && !parts[parts.length - 1].trim()) parts = parts.slice(0, -1);
  const slides = parts.map((p) => ({ id: slideId(), ...parseSlide(p) }));
  if (!slides.length) slides.push({ id: slideId(), md: '', layout: 'title', classes: [], directives: [], notes: '' });
  return { front: entries, theme, accent, paginate, slides };
}

// ---- Serialization ----

const yamlString = (s) => (/^[\w#./-]+$/.test(s) ? s : `'${s.replace(/'/g, "''")}'`);

/** CSS given to Marp so that the file looks the same there. */
export function marpStyle(theme, accent) {
  const base = [
    `section { --accent: ${accent}; }`,
    'h1, h2, h3 { color: var(--accent); }',
    'a { color: var(--accent); }',
    'section.cols { columns: 2; column-gap: 2em; column-fill: balance; }',
    'section.cols h1, section.cols h2 { column-span: all; }',
    'section.lead h1 { font-size: 2.2em; }',
    'section.map img { display: block; width: 100%; max-height: 500px; object-fit: contain; margin: 0 auto; }',
  ];
  if (theme === 'contrast') base.unshift('section { background: #000; color: #fff; }');
  return base.join('\n');
}

function serializeFront(deck) {
  const managed = new Set(['marp', 'eogis', 'theme', 'class', 'paginate', 'eogis-theme', 'eogis-accent']);
  const keep = deck.front.filter((e) => !managed.has(e.key) && e.key !== 'style');
  const prev = deck.front.find((e) => e.key === 'theme');
  const lines = ['marp: true', 'eogis: slides', prev ? prev.raw.join('\n') : 'theme: default'];
  if (deck.theme !== 'light') lines.push('class: invert');
  lines.push(`paginate: ${deck.paginate ? 'true' : 'false'}`);
  lines.push(`eogis-theme: ${deck.theme}`);
  lines.push(`eogis-accent: '${deck.accent}'`);
  for (const e of keep) lines.push(e.raw.join('\n'));
  // `style`: user CSS kept, EoGIS part between markers replaced.
  const userStyle = block(deck.front.find((e) => e.key === 'style'));
  const kept = userStyle.replace(new RegExp(`${escapeRe(STYLE_BEGIN)}[\\s\\S]*?${escapeRe(STYLE_END)}\\n?`), '').trim();
  const css = [STYLE_BEGIN, marpStyle(deck.theme, deck.accent), STYLE_END, kept].filter(Boolean).join('\n');
  lines.push(`style: |\n${css.split('\n').map((l) => `  ${l}`).join('\n')}`);
  return `---\n${lines.join('\n')}\n---\n`;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

function serializeSlide(slide, theme) {
  const parts = [];
  const layoutClass = { title: 'lead', 'two-columns': 'cols', map: 'map' }[slide.layout] || null;
  const cls = [layoutClass, ...slide.classes, theme !== 'light' && (layoutClass || slide.classes.length) ? 'invert' : null].filter(Boolean);
  if (cls.length) parts.push(`<!-- _class: ${cls.join(' ')} -->`);
  for (const d of slide.directives) parts.push(d.includes('\n') ? `<!--\n${d}\n-->` : `<!-- ${d} -->`);
  if (slide.md.trim()) parts.push(slide.md.trim());
  if (slide.notes.trim()) parts.push(`<!--\n${slide.notes.trim().replace(/-->/g, '-- >')}\n-->`);
  return parts.join('\n\n');
}

export function serializeDeck(deck) {
  return `${serializeFront(deck)}\n${deck.slides.map((s) => serializeSlide(s, deck.theme)).join('\n\n---\n\n')}\n`;
}

/** A new presentation (titles in the UI language). */
export function newDeck(title, subtitle) {
  return {
    front: [],
    theme: 'light',
    accent: DEFAULT_ACCENT.light,
    paginate: true,
    slides: [{ id: slideId(), md: `# ${title}\n\n${subtitle}`, layout: 'title', classes: [], directives: [], notes: '' }],
  };
}
