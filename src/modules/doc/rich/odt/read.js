/**
 * OpenDocument text (.odt, also .ott templates) → rich text (TipTap JSON).
 *
 * Styles are resolved through their parent chain. What matches the document's own styles
 * (Normal, Heading 1–6) stays as style; differences become direct formatting. Parts EoGIS
 * does not edit (drawings, footnotes, comments, other indexes…) are kept verbatim
 * (odfBlock / odfInline) and written back as they were.
 */
import { unzipSync, strFromU8 } from 'fflate';
import { NS, attr, is, kid, kids } from '../../../../core/odf';
import { canonicalFont } from '../fonts';
import { BAND } from './write';
import { DEFAULT_STYLES, PX_PER_CM, round, sizeFromDims, toCm, toPt } from '../page';

const ALIGN = { start: 'left', left: 'left', center: 'center', end: 'right', right: 'right', justify: 'justify' };
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp' };
const BROWSER_IMAGE = /^image\/(png|jpeg|gif|webp|svg\+xml|bmp)$/;
const MAX_REPEAT = 200;

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Properties of one style element, by kind (paragraph, text, table-cell…). */
function propsOf(el) {
  const out = {};
  for (const c of kids(el, 'style')) {
    const m = /^(.*)-properties$/.exec(c.localName);
    if (!m) continue;
    const p = {};
    for (const a of c.attributes) p[`${a.prefix}:${a.localName}`] = a.value;
    // Columns of sections live in a child element.
    const cols = kid(c, 'style', 'columns');
    if (cols) p.columns = Number(attr(cols, 'fo', 'column-count')) || 1;
    if (cols) p.columnGap = toCm(attr(cols, 'fo', 'column-gap'));
    out[m[1]] = p;
  }
  return out;
}

class Styles {
  constructor() {
    this.byFamily = {}; // family → name → { parent, props, auto, listStyle, display }
    this.defaults = {}; // family → props
    this.lists = {}; // name → [{ kind, char }]
    this.fonts = {}; // style:font-face name → family
    this.layouts = {};
    this.masters = {};
  }

  add(root, auto) {
    if (!root) return;
    for (const el of kids(root)) {
      if (is(el, 'style', 'style')) {
        const fam = attr(el, 'style', 'family');
        (this.byFamily[fam] ||= {})[attr(el, 'style', 'name')] = {
          parent: attr(el, 'style', 'parent-style-name'),
          props: propsOf(el),
          auto,
          listStyle: attr(el, 'style', 'list-style-name'),
          display: attr(el, 'style', 'display-name'),
          master: attr(el, 'style', 'master-page-name'),
        };
      } else if (is(el, 'style', 'default-style')) this.defaults[attr(el, 'style', 'family')] = propsOf(el);
      else if (is(el, 'text', 'list-style')) {
        this.lists[attr(el, 'style', 'name')] = kids(el, 'text').map((l) => ({
          kind: l.localName === 'list-level-style-number' && attr(l, 'style', 'num-format') ? 'number' : 'bullet',
          char: attr(l, 'text', 'bullet-char') || '',
        }));
      } else if (is(el, 'style', 'page-layout')) this.layouts[attr(el, 'style', 'name')] = { props: propsOf(el), header: propsOf(kid(el, 'style', 'header-style') || el)['header-footer'], footer: propsOf(kid(el, 'style', 'footer-style') || el)['header-footer'], hasHeaderStyle: !!kid(kid(el, 'style', 'header-style'), 'style', 'header-footer-properties'), hasFooterStyle: !!kid(kid(el, 'style', 'footer-style'), 'style', 'header-footer-properties') };
      else if (is(el, 'style', 'master-page')) this.masters[attr(el, 'style', 'name')] = el;
      else if (is(el, 'style', 'font-face')) this.fonts[attr(el, 'style', 'name')] = attr(el, 'svg', 'font-family') || attr(el, 'style', 'name');
    }
  }

  get(family, name) {
    return name ? this.byFamily[family]?.[name] || null : null;
  }

  /** Merged properties of a style and its ancestors (defaults first). */
  resolve(family, name, kind, stopAt = null) {
    const chain = [];
    let n = name;
    for (let guard = 0; n && guard < 20 && n !== stopAt; guard += 1) {
      const st = this.get(family, n);
      if (!st) break;
      chain.unshift(st.props[kind] || {});
      n = st.parent;
    }
    return Object.assign({}, stopAt ? {} : this.defaults[family]?.[kind] || {}, ...chain);
  }

  /** First non-automatic style in the chain (the named style a paragraph uses). */
  named(family, name) {
    let n = name;
    for (let guard = 0; n && guard < 20; guard += 1) {
      const st = this.get(family, n);
      if (!st) return n;
      if (!st.auto) return n;
      n = st.parent;
    }
    return n;
  }

  /** List style name of a paragraph style (inherited). */
  listStyleOf(name) {
    let n = name;
    for (let guard = 0; n && guard < 20; guard += 1) {
      const st = this.get('paragraph', n);
      if (!st) return null;
      if (st.listStyle) return st.listStyle;
      n = st.parent;
    }
    return null;
  }

  font(textProps) {
    const name = textProps['style:font-name'];
    const fam = name ? this.fonts[name] || name : textProps['fo:font-family'];
    return fam ? canonicalFont(fam.split(',')[0]) : null;
  }
}

const HEADING_NAME = /^Heading_20_([1-6])$|^Heading ([1-6])$/;
function headingLevelOfStyle(styles, name) {
  let n = name;
  for (let guard = 0; n && guard < 20; guard += 1) {
    const m = HEADING_NAME.exec(n) || HEADING_NAME.exec(styles.get('paragraph', n)?.display || '');
    if (m) return Number(m[1] || m[2]);
    n = styles.get('paragraph', n)?.parent;
  }
  return 0;
}

/** Names LibreOffice and Word give these styles, in several languages (normalised: lower case, no "_20_"). */
const KNOWN = {
  quote: ['quotations', 'quote', 'intense quote', 'bloc de citation', 'citation', 'citations', 'citation intense', 'zitat', 'zitate', 'cita', 'citas', 'citazione', 'citazioni', 'citação', 'citações'],
  code: ['preformatted text', 'html preformatted', 'texte préformaté', 'vorformatierter text', 'texto preformateado', 'testo preformattato', 'texto pré-formatado', 'code', 'source code'],
  hr: ['horizontal line', 'ligne horizontale', 'horizontale linie', 'línea horizontal', 'linea orizzontale', 'linha horizontal'],
  sourceText: ['source text', 'texte source', 'quelltext', 'texto fuente', 'testo sorgente', 'texto fonte', 'html code'],
  table: ['table contents', 'table heading', 'contenu de tableau', 'titre de tableau', 'tabelleninhalt', 'tabellenüberschrift', 'contenido de la tabla', 'encabezado de la tabla', 'contenuto tabella', 'intestazione tabella'],
  body: ['standard', 'text body', 'body text', 'default paragraph style', 'default style', 'style par défaut', 'corps de texte', 'textkörper', 'cuerpo de texto', 'corpo del testo', 'list paragraph', 'paragraphe de liste', 'listenabsatz', 'párrafo de lista', 'paragrafo elenco', 'first line indent', 'retrait de première ligne'],
  link: ['internet link', 'lien internet', 'internet-link', 'internetlink', 'enlace de internet', 'collegamento internet', 'link da internet', 'visited internet link', 'hyperlink', 'lien hypertexte'],
};
const normName = (n) => (n || '').replace(/_20_/g, ' ').replace(/_27_/g, "'").toLowerCase();

function hasAncestor(styles, name, kind, family = 'paragraph') {
  const wanted = KNOWN[kind];
  let n = name;
  for (let guard = 0; n && guard < 20; guard += 1) {
    if (wanted.includes(normName(n)) || wanted.includes(normName(styles.get(family, n)?.display))) return true;
    n = styles.get(family, n)?.parent;
  }
  return false;
}

const colorOf = (v) => (v && v !== 'transparent' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);
const isBold = (p) => (p['fo:font-weight'] ? p['fo:font-weight'] === 'bold' || Number(p['fo:font-weight']) >= 600 : null);
const isItalic = (p) => (p['fo:font-style'] ? p['fo:font-style'] === 'italic' || p['fo:font-style'] === 'oblique' : null);
const underline = (p) => (p['style:text-underline-style'] ? p['style:text-underline-style'] !== 'none' : null);
const strike = (p) => (p['style:text-line-through-style'] ? p['style:text-line-through-style'] !== 'none' : null);
function position(p) {
  const v = p['style:text-position'];
  if (!v) return null;
  const first = v.split(/\s+/)[0];
  if (first === 'super' || parseFloat(first) > 0) return 'super';
  if (first === 'sub' || parseFloat(first) < 0) return 'sub';
  return 'none';
}

/** Text properties (effective) → TipTap marks, relative to the paragraph style's own properties. */
function marksFrom(eff, base, styles) {
  const marks = [];
  const flag = (fn, type) => {
    const v = fn(eff);
    if (v && !fn(base)) marks.push({ type });
  };
  flag(isBold, 'bold');
  flag(isItalic, 'italic');
  flag(underline, 'underline');
  flag(strike, 'strike');
  const pos = position(eff);
  if (pos === 'super' && position(base) !== 'super') marks.push({ type: 'superscript' });
  if (pos === 'sub' && position(base) !== 'sub') marks.push({ type: 'subscript' });
  const ts = {};
  const font = styles.font(eff);
  if (font && font !== styles.font(base)) ts.fontFamily = font;
  const size = eff['fo:font-size'] && !eff['fo:font-size'].endsWith('%') ? toPt(eff['fo:font-size']) : null;
  const baseSize = base['fo:font-size'] ? toPt(base['fo:font-size']) : null;
  if (size && size !== baseSize) ts.fontSize = size;
  const color = colorOf(eff['fo:color']);
  if (color && color !== colorOf(base['fo:color'])) ts.color = color;
  if (Object.keys(ts).length) marks.push({ type: 'textStyle', attrs: { fontFamily: null, fontSize: null, color: null, ...ts } });
  const bg = colorOf(eff['fo:background-color']);
  if (bg && bg !== colorOf(base['fo:background-color'])) marks.push({ type: 'highlight', attrs: { color: bg } });
  return marks;
}

/** Paragraph properties that differ from the paragraph style → node attributes. */
function paragraphAttrs(eff, base) {
  const a = {};
  const diff = (k) => eff[k] != null && eff[k] !== base[k];
  if (diff('fo:text-align') && ALIGN[eff['fo:text-align']] && ALIGN[eff['fo:text-align']] !== 'left') a.textAlign = ALIGN[eff['fo:text-align']];
  else if (diff('fo:text-align') && ALIGN[eff['fo:text-align']] === 'left' && base['fo:text-align'] && ALIGN[base['fo:text-align']] !== 'left') a.textAlign = 'left';
  if (diff('fo:line-height') && eff['fo:line-height'].endsWith('%')) a.lineHeight = round(parseFloat(eff['fo:line-height']) / 100);
  if (diff('fo:margin-left')) {
    const v = toCm(eff['fo:margin-left']);
    if (v != null && Math.abs(v) > 0.01) a.indent = round(v);
  }
  if (diff('fo:text-indent')) {
    const v = toCm(eff['fo:text-indent']);
    if (v != null && Math.abs(v) > 0.01) a.firstLine = round(v);
  }
  if (diff('fo:margin-top') && !eff['fo:margin-top'].endsWith('%')) a.spaceBefore = toPt(eff['fo:margin-top']);
  if (diff('fo:margin-bottom') && !eff['fo:margin-bottom'].endsWith('%')) a.spaceAfter = toPt(eff['fo:margin-bottom']);
  return a;
}

const LABELS = {
  'text:note': 'note',
  'office:annotation': 'comment',
  'draw:frame': 'frame',
  'draw:custom-shape': 'shape',
  'draw:rect': 'shape',
  'draw:ellipse': 'shape',
  'draw:line': 'shape',
  'draw:g': 'shape',
  'draw:connector': 'shape',
  'draw:polygon': 'shape',
  'draw:path': 'shape',
  'text:alphabetical-index': 'index',
  'text:illustration-index': 'index',
  'text:table-index': 'index',
  'text:object-index': 'index',
  'text:user-index': 'index',
  'text:bibliography': 'index',
};
const qname = (el) => `${el.prefix}:${el.localName}`;

class Reader {
  constructor(files, labels) {
    this.files = files;
    this.labels = labels;
    this.styles = new Styles();
    this.serializer = new XMLSerializer();
    this.notes = 0;
  }

  xml(el) {
    return this.serializer.serializeToString(el);
  }

  label(el) {
    const kind = LABELS[qname(el)] || 'other';
    return this.labels[kind] || this.labels.other;
  }

  // ---------- images ----------

  imageFromFrame(frame) {
    const image = kid(frame, 'draw', 'image');
    if (!image) return null;
    const href = (attr(image, 'xlink', 'href') || '').replace(/^\.\//, '');
    const bytes = this.files[href];
    if (!bytes) return null;
    const ext = href.split('.').pop().toLowerCase();
    const mime = attr(image, 'draw', 'mime-type') || MIME[ext];
    if (!mime || !BROWSER_IMAGE.test(mime)) return null;
    const src = `data:${mime};base64,${base64(bytes)}`;
    const w = toCm(attr(frame, 'svg', 'width'));
    const h = toCm(attr(frame, 'svg', 'height'));
    const title = kid(frame, 'svg', 'title')?.textContent || '';
    const desc = kid(frame, 'svg', 'desc')?.textContent || '';
    if (attr(frame, 'draw', 'name') === 'eogis-map') return { type: 'eogisMap', attrs: { src, alt: title, data: desc || null } };
    const pos = this.styles.resolve('graphic', attr(frame, 'draw', 'style-name'), 'graphic')['style:horizontal-pos'];
    return {
      type: 'image',
      attrs: {
        src,
        alt: title || null,
        title: null,
        width: w ? Math.round(w * PX_PER_CM) : null,
        height: h ? Math.round(h * PX_PER_CM) : null,
        align: pos === 'center' ? 'center' : pos === 'right' ? 'right' : 'left',
      },
    };
  }

  // ---------- inline ----------

  /** Inline content of a paragraph → { inline, blocks (images, kept frames…) }. */
  inline(el, eff, base, out, link = null) {
    for (let c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        const text = c.nodeValue.replace(/[\n\r\t ]+/g, ' ');
        if (text) this.pushText(out, text, eff, base, link);
        continue;
      }
      if (c.nodeType !== 1) continue;
      const q = qname(c);
      if (c.namespaceURI === NS.text) {
        switch (c.localName) {
          case 's':
            this.pushText(out, ' '.repeat(Math.min(1000, Number(attr(c, 'text', 'c')) || 1)), eff, base, link, true);
            continue;
          case 'tab':
            this.pushText(out, '\t', eff, base, link, true);
            continue;
          case 'line-break':
            out.inline.push({ type: 'hardBreak' });
            continue;
          case 'span': {
            const name = attr(c, 'text', 'style-name');
            const code = eff.__code || hasAncestor(this.styles, name, 'sourceText', 'text');
            // Inline code and links: their style's own look (monospace, link colour) is the mark itself.
            const plain = code || (link && hasAncestor(this.styles, name, 'link', 'text'));
            const own = this.styles.get('text', name) && !plain ? this.styleChainText(name) : {};
            this.inline(c, { ...eff, ...own, __code: code }, base, out, link);
            continue;
          }
          case 'a':
            this.inline(c, eff, base, out, attr(c, 'xlink', 'href'));
            continue;
          case 'note': {
            this.notes += 1;
            const citation = kid(c, 'text', 'note-citation')?.textContent || String(this.notes);
            out.inline.push({ type: 'odfInline', attrs: { xml: this.xml(c), label: this.label(c), text: citation } });
            continue;
          }
          case 'soft-page-break':
          case 'bookmark':
          case 'bookmark-start':
          case 'bookmark-end':
          case 'reference-mark':
          case 'reference-mark-start':
          case 'reference-mark-end':
          case 'alphabetical-index-mark':
          case 'toc-mark':
          case 'change':
          case 'change-start':
          case 'change-end':
            continue;
          default:
            // Fields (page number, date, title…) and anything else: their text.
            this.inline(c, eff, base, out, link);
            continue;
        }
      }
      if (q === 'office:annotation') {
        out.inline.push({ type: 'odfInline', attrs: { xml: this.xml(c), label: this.label(c), text: '' } });
        continue;
      }
      if (q === 'office:annotation-end') continue;
      if (q === 'draw:frame') {
        const img = this.imageFromFrame(c);
        if (img) out.blocks.push(img);
        else if (kid(c, 'draw', 'object') || kid(c, 'draw', 'object-ole')) {
          // Charts and formulas: their picture when the file has one.
          const rep = kid(c, 'draw', 'image');
          const fake = rep && this.imageFromFrame(c);
          if (fake) out.blocks.push(fake);
        } else out.blocks.push({ type: 'odfBlock', attrs: { xml: `<text:p>${this.xml(c)}</text:p>`, label: this.label(c) } });
        continue;
      }
      if (c.namespaceURI === NS.draw) {
        out.blocks.push({ type: 'odfBlock', attrs: { xml: `<text:p>${this.xml(c)}</text:p>`, label: this.label(c) } });
        continue;
      }
      this.inline(c, eff, base, out, link);
    }
  }

  /** Text properties of an automatic or named text style, chain included, without defaults. */
  styleChainText(name) {
    return this.styles.resolve('text', name, 'text', '\u0000none');
  }


  pushText(out, text, eff, base, link, keepSpaces = false) {
    if (!keepSpaces && !out.inline.length) text = text.replace(/^ /, '');
    if (!text) return;
    const marks = marksFrom(eff, base, this.styles);
    if (eff.__code) marks.push({ type: 'code' });
    if (link) marks.push({ type: 'link', attrs: { href: link, target: '_blank', rel: 'noopener noreferrer nofollow', class: null } });
    const prev = out.inline[out.inline.length - 1];
    if (prev?.type === 'text' && JSON.stringify(prev.marks || []) === JSON.stringify(marks)) prev.text += text;
    else out.inline.push(marks.length ? { type: 'text', text, marks } : { type: 'text', text });
  }

  // ---------- blocks ----------

  /** Base (style-level) properties of a paragraph style, against which direct formatting is measured. */
  baseFor(styleName) {
    const level = headingLevelOfStyle(this.styles, styleName);
    const named = level ? null : this.styles.named('paragraph', styleName);
    // Paragraphs in ordinary or role styles (quote, code, table…) are measured against that style;
    // other named styles (Title, Subtitle, custom ones) against Normal, so their look is kept as formatting.
    const role = named && ['body', 'quote', 'code', 'hr', 'table'].some((k) => hasAncestor(this.styles, named, k));
    const baseName = level ? this.headingStyleName(level) : role ? named : 'Standard';
    return {
      level,
      paragraph: this.styles.resolve('paragraph', baseName, 'paragraph'),
      text: this.styles.resolve('paragraph', baseName, 'text'),
    };
  }

  headingStyleName(level) {
    return this.headingStyles?.[level] || `Heading_20_${level}`;
  }

  /** text:p / text:h → blocks. */
  paragraph(el, { parentType = null } = {}) {
    const styleName = attr(el, 'text', 'style-name');
    const fam = 'paragraph';
    const base = this.baseFor(styleName);
    const effP = this.styles.resolve(fam, styleName, 'paragraph');
    const effT = this.styles.resolve(fam, styleName, 'text');
    const out = { inline: [], blocks: [] };
    this.inline(el, effT, base.text, out);
    const before = [];
    if (effP['fo:break-before'] === 'page') before.push({ type: 'pageBreak' });
    const isH = is(el, 'text', 'h');
    const level = isH ? Math.min(6, Number(attr(el, 'text', 'outline-level')) || base.level || 1) : base.level;
    let node;
    if (hasAncestor(this.styles, styleName, 'hr') && !out.inline.length) node = { type: 'horizontalRule' };
    else {
      const attrs = paragraphAttrs(effP, base.paragraph);
      const type = level && !parentType ? 'heading' : 'paragraph';
      node = { type, attrs: { ...(type === 'heading' ? { level } : {}), ...attrs } };
      if (out.inline.length) node.content = out.inline;
      // A paragraph holding only images is replaced by them (aligned like the paragraph).
      if (!out.inline.length && out.blocks.length) {
        const align = attrs.textAlign;
        out.blocks.forEach((b) => b.type === 'image' && align && align !== 'justify' && (b.attrs.align = align));
        return [...before, ...out.blocks];
      }
    }
    const code = hasAncestor(this.styles, styleName, 'code');
    const quote = hasAncestor(this.styles, styleName, 'quote');
    if (node.type === 'paragraph' && code) node.__code = true;
    if (node.type === 'paragraph' && quote) node.__quote = true;
    return [...before, node, ...out.blocks];
  }

  list(el, inheritedStyle = null, depth = 0) {
    const styleName = attr(el, 'text', 'style-name') || inheritedStyle || this.styles.listStyleOf(attr(kid(kid(el, 'text', 'list-item'), 'text', 'p'), 'text', 'style-name'));
    const level = this.styles.lists[styleName]?.[Math.min(depth, 9)] || { kind: 'bullet', char: '•' };
    const task = level.kind === 'bullet' && /[☐☑☒]/.test(level.char);
    const type = task ? 'taskList' : level.kind === 'number' ? 'orderedList' : 'bulletList';
    const items = [];
    let start = null;
    let flat = false;
    kids(el, 'text').forEach((item, i) => {
      if (item.localName !== 'list-item' && item.localName !== 'list-header') return;
      if (i === 0 && attr(item, 'text', 'start-value')) start = Number(attr(item, 'text', 'start-value'));
      const content = [];
      for (const c of kids(item)) {
        if (is(c, 'text', 'list')) {
          const sub = this.list(c, styleName, depth + 1);
          if (sub.type === '__flat') content.push(...sub.content);
          else content.push(sub);
        }
        else content.push(...this.block(c));
      }
      if (content.some((b) => b.type === 'heading')) flat = true;
      if (!content.length || content[0].type !== 'paragraph') content.unshift({ type: 'paragraph' });
      const override = attr(item, 'text', 'style-override');
      const checked = task && (override ? /[☑☒]/.test(this.styles.lists[override]?.[0]?.char || '') : /[☑☒]/.test(level.char));
      items.push({ type: task ? 'taskItem' : 'listItem', ...(task ? { attrs: { checked } } : {}), content: content.map(clean) });
    });
    if (flat) return { type: '__flat', content: items.flatMap((it) => it.content) };
    if (!items.length) return { type: '__flat', content: [] };
    return { type, ...(type === 'orderedList' ? { attrs: { start: start || 1, type: null } } : {}), content: items };
  }

  table(el) {
    const before = [];
    const tStyle = this.styles.resolve('table', attr(el, 'table', 'style-name'), 'table');
    if (tStyle['fo:break-before'] === 'page') before.push({ type: 'pageBreak' });
    const colWidths = [];
    const addCols = (parent) => {
      for (const c of kids(parent, 'table')) {
        if (c.localName === 'table-column') {
          const w = toCm(this.styles.resolve('table-column', attr(c, 'table', 'style-name'), 'table-column')['style:column-width']);
          const rep = Math.min(MAX_REPEAT, Number(attr(c, 'table', 'number-columns-repeated')) || 1);
          for (let i = 0; i < rep; i += 1) colWidths.push(w);
        } else if (['table-columns', 'table-header-columns', 'table-column-group'].includes(c.localName)) addCols(c);
      }
    };
    addCols(el);
    const rows = [];
    const addRows = (parent, header) => {
      for (const r of kids(parent, 'table')) {
        if (r.localName === 'table-row') {
          const rep = Math.min(20, Number(attr(r, 'table', 'number-rows-repeated')) || 1);
          for (let i = 0; i < rep; i += 1) rows.push({ el: r, header });
        } else if (r.localName === 'table-header-rows') addRows(r, true);
        else if (['table-rows', 'table-row-group'].includes(r.localName)) addRows(r, header);
      }
    };
    addRows(el, false);
    let borders = null;
    const outRows = rows.map(({ el: r, header }, ri) => {
      const cells = [];
      let col = 0;
      let skip = 0; // covered cells that belong to the previous cell's column span
      for (const c of kids(r, 'table')) {
        const rep = Math.min(MAX_REPEAT, Number(attr(c, 'table', 'number-columns-repeated')) || 1);
        if (c.localName === 'covered-table-cell') {
          const own = Math.min(skip, rep);
          skip -= own;
          col += rep - own;
          continue;
        }
        if (c.localName !== 'table-cell') continue;
        for (let k = 0; k < rep; k += 1) {
          const cp = this.styles.resolve('table-cell', attr(c, 'table', 'style-name'), 'table-cell');
          if (borders == null) {
            const b = cp['fo:border'] || cp['fo:border-top'] || cp['fo:border-left'] || 'none';
            borders = /none|^0(\.0+)?(pt|cm|mm|in)?\b/.test(b) || b === '' ? 'none' : 'all';
            if (borders === 'none' && (cp['fo:border-bottom'] || '').match(/solid|double/)) borders = 'horizontal';
          }
          const colspan = Number(attr(c, 'table', 'number-columns-spanned')) || 1;
          const rowspan = Number(attr(c, 'table', 'number-rows-spanned')) || 1;
          const content = kids(c).flatMap((b) => this.block(b, { parentType: 'cell' })).map(clean);
          const widths = colWidths.slice(col, col + colspan);
          const attrs = {
            colspan,
            rowspan,
            colwidth: ri === 0 && widths.length === colspan && widths.every((w) => w) ? widths.map((w) => Math.round(w * PX_PER_CM)) : null,
            background: colorOf(cp['fo:background-color']),
            valign: cp['style:vertical-align'] && cp['style:vertical-align'] !== 'top' ? cp['style:vertical-align'] : null,
          };
          cells.push({ type: header ? 'tableHeader' : 'tableCell', attrs, content: content.length ? content : [{ type: 'paragraph' }] });
          col += colspan;
          skip = colspan - 1;
        }
      }
      return { type: 'tableRow', content: cells };
    });
    // Trailing empty rows/cells repeated by spreadsheets-made tables are dropped.
    while (outRows.length > 1 && outRows[outRows.length - 1].content.every((c) => c.content.every((b) => b.type === 'paragraph' && !b.content))) outRows.pop();
    const valid = outRows.filter((r) => r.content.length);
    if (!valid.length) return before;
    return [...before, { type: 'table', attrs: { borders: borders || 'all' }, content: valid }];
  }

  section(el) {
    const props = this.styles.resolve('section', attr(el, 'text', 'style-name'), 'section');
    const inner = this.blocks(el);
    if ((props.columns || 1) > 1 && inner.length) return [{ type: 'columns', attrs: { count: Math.min(3, props.columns), gap: props.columnGap ? round(props.columnGap) : 1.25 }, content: inner }];
    return inner;
  }

  block(el, ctx = {}) {
    if (el.nodeType !== 1) return [];
    const q = qname(el);
    if (el.namespaceURI === NS.text) {
      switch (el.localName) {
        case 'p':
        case 'h':
          return this.paragraph(el, ctx);
        case 'list': {
          const l = this.list(el);
          return l.type === '__flat' ? l.content : [l];
        }
        case 'section':
          return this.section(el);
        case 'table-of-content': {
          const depth = Number(attr(kid(el, 'text', 'table-of-content-source'), 'text', 'outline-level')) || 3;
          return [{ type: 'tableOfContents', attrs: { depth: Math.min(6, depth) } }];
        }
        case 'sequence-decls':
        case 'variable-decls':
        case 'user-field-decls':
        case 'dde-connection-decls':
        case 'soft-page-break':
        case 'tracked-changes':
        case 'bookmark':
        case 'bookmark-start':
        case 'bookmark-end':
          return [];
        default:
          break;
      }
    }
    if (q === 'table:table') return this.table(el);
    if (q === 'office:forms' || q === 'office:annotation-end') return [];
    if (q === 'draw:frame') {
      const img = this.imageFromFrame(el);
      if (img) return [img];
    }
    return [{ type: 'odfBlock', attrs: { xml: this.xml(el), label: this.label(el) } }];
  }

  blocks(parent) {
    return groupBlocks(kids(parent).flatMap((c) => this.block(c))).map(clean);
  }

  // ---------- page & styles ----------

  pageSetup() {
    const first = Object.values(this.styles.byFamily.paragraph || {}).find((s) => s.master)?.master;
    const master = this.styles.masters[first] || this.styles.masters.Standard || Object.values(this.styles.masters)[0];
    if (!master) return null;
    const layout = this.styles.layouts[attr(master, 'style', 'page-layout-name')];
    const p = layout?.props?.['page-layout'] || {};
    const width = toCm(p['fo:page-width']);
    const height = toCm(p['fo:page-height']);
    const margin = (k) => toCm(p[`fo:margin-${k}`] ?? p['fo:margin']) ?? 2;
    const band = (tag, props) => {
      const el = kid(master, 'style', tag);
      if (!el || attr(el, 'style', 'display') === 'false') return { band: null, extra: 0 };
      const paras = kids(el, 'text').filter((x) => x.localName === 'p' || x.localName === 'h');
      const texts = paras.map((x) => bandText(x)).filter((t) => t.text.trim());
      if (!texts.length) return { band: null, extra: 0 };
      const { text, align } = texts[0];
      const parts = text.split('\t').map((s) => s.trim());
      let b;
      if (parts.length >= 3) b = { left: parts[0], center: parts[1], right: parts.slice(2).join(' ') };
      else if (parts.length === 2) b = { left: parts[0], center: '', right: parts[1] };
      else b = { left: align === 'left' ? parts[0] : '', center: align === 'center' ? parts[0] : '', right: align === 'right' ? parts[0] : '' };
      const h = toCm(props?.['fo:min-height']) ?? BAND.height;
      const gap = toCm(props?.[tag === 'header' ? 'fo:margin-bottom' : 'fo:margin-top']) ?? BAND.gap;
      return { band: b, extra: h + gap };
    };
    const bandText = (x) => {
      const pp = this.styles.resolve('paragraph', attr(x, 'text', 'style-name'), 'paragraph');
      const walk = (n) => {
        let s = '';
        for (let c = n.firstChild; c; c = c.nextSibling) {
          if (c.nodeType === 3) s += c.nodeValue;
          else if (c.nodeType === 1) {
            const ln = c.localName;
            if (ln === 'tab') s += '\t';
            else if (ln === 's') s += ' '.repeat(Number(attr(c, 'text', 'c')) || 1);
            else if (ln === 'page-number') s += '{page}';
            else if (ln === 'page-count') s += '{pages}';
            else if (ln === 'title') s += '{title}';
            else if (ln === 'date') s += '{date}';
            else s += walk(c);
          }
        }
        return s;
      };
      return { text: walk(x), align: ALIGN[pp['fo:text-align']] || 'left' };
    };
    const header = band('header', layout?.header);
    const footer = band('footer', layout?.footer);
    const dims = width && height ? sizeFromDims(width, height) : { size: 'A4', orientation: 'portrait', width: null, height: null };
    return {
      ...dims,
      margins: {
        top: round(margin('top') + header.extra),
        right: round(margin('right')),
        bottom: round(margin('bottom') + footer.extra),
        left: round(margin('left')),
      },
      header: header.band,
      footer: footer.band,
    };
  }

  documentStyles() {
    const st = this.styles;
    const p = st.resolve('paragraph', 'Standard', 'paragraph');
    const t = st.resolve('paragraph', 'Standard', 'text');
    const lh = p['fo:line-height'];
    const normal = {
      font: st.font(t) || DEFAULT_STYLES.normal.font,
      size: toPt(t['fo:font-size']) || 12,
      color: colorOf(t['fo:color']) || '#000000',
      lineHeight: lh && lh.endsWith('%') ? round(parseFloat(lh) / 100) : 1,
      spaceBefore: toPt(p['fo:margin-top']) ?? 0,
      spaceAfter: toPt(p['fo:margin-bottom']) ?? 0,
    };
    const out = { normal };
    this.headingStyles = {};
    for (let i = 1; i <= 6; i += 1) {
      // The style LibreOffice or Word uses for this outline level.
      const name = Object.keys(st.byFamily.paragraph || {}).find((n) => !st.get('paragraph', n).auto && headingLevelOfStyle(st, n) === i && (HEADING_NAME.test(n) || HEADING_NAME.test(st.get('paragraph', n).display || ''))) || `Heading_20_${i}`;
      this.headingStyles[i] = name;
      const hp = st.resolve('paragraph', name, 'paragraph');
      const ht = st.resolve('paragraph', name, 'text');
      const size = ht['fo:font-size'];
      out[`h${i}`] = {
        font: st.font(ht) && st.font(ht) !== normal.font ? st.font(ht) : null,
        size: size?.endsWith('%') ? round((normal.size * parseFloat(size)) / 100, 1) : toPt(size) || normal.size,
        color: colorOf(ht['fo:color']) || normal.color,
        bold: isBold(ht) ?? true,
        italic: isItalic(ht) ?? false,
        spaceBefore: toPt(hp['fo:margin-top']) ?? DEFAULT_STYLES[`h${i}`].spaceBefore,
        spaceAfter: toPt(hp['fo:margin-bottom']) ?? DEFAULT_STYLES[`h${i}`].spaceAfter,
      };
    }
    return out;
  }
}

/** Remove reader-only markers. */
function clean(n) {
  if (!n || typeof n !== 'object') return n;
  delete n.__code;
  delete n.__quote;
  return n;
}

/** Consecutive preformatted / quotation paragraphs → one code block / quote. */
function groupBlocks(blocks) {
  const out = [];
  for (const b of blocks) {
    const prev = out[out.length - 1];
    if (b.__code) {
      const text = (b.content || []).map((t) => (t.type === 'hardBreak' ? '\n' : t.text || '')).join('');
      if (prev?.type === 'codeBlock' && prev.__open) prev.content[0].text += `\n${text}`;
      else out.push({ type: 'codeBlock', attrs: { language: null }, __open: true, content: [{ type: 'text', text }] });
      continue;
    }
    if (b.__quote) {
      if (prev?.type === 'blockquote' && prev.__open) prev.content.push(clean(b));
      else out.push({ type: 'blockquote', __open: true, content: [clean(b)] });
      continue;
    }
    out.push(b);
  }
  for (const b of out) {
    delete b.__open;
    if (b.type === 'codeBlock' && !b.content[0].text) b.content = [];
  }
  return out;
}

/**
 * @param bytes   the .odt file
 * @param labels  names shown for kept parts: { note, comment, frame, shape, index, other }
 * @returns TipTap document JSON (page setup and styles in doc.attrs) and the file's title
 */
export function readOdt(bytes, { labels = {} } = {}) {
  const files = unzipSync(bytes);
  const parse = (name) => (files[name] ? new DOMParser().parseFromString(strFromU8(files[name]), 'application/xml') : null);
  const content = parse('content.xml');
  if (!content || content.getElementsByTagName('parsererror').length) throw new Error('odt: content.xml');
  const stylesDoc = parse('styles.xml');
  const metaDoc = parse('meta.xml');
  const r = new Reader(files, { note: 'Note', comment: 'Comment', frame: 'Frame', shape: 'Drawing', index: 'Index', other: 'Object', ...labels });
  const sRoot = stylesDoc?.documentElement;
  const cRoot = content.documentElement;
  for (const root of [sRoot, cRoot]) {
    if (!root) continue;
    r.styles.add(kid(root, 'office', 'font-face-decls'), false);
  }
  r.styles.add(kid(sRoot, 'office', 'styles'), false);
  r.styles.add(kid(sRoot, 'office', 'automatic-styles'), true);
  r.styles.add(kid(sRoot, 'office', 'master-styles'), false);
  r.styles.add(kid(cRoot, 'office', 'automatic-styles'), true);
  const styles = r.documentStyles();
  const page = r.pageSetup();
  const text = kid(kid(cRoot, 'office', 'body'), 'office', 'text');
  let blocks = text ? r.blocks(text) : [];
  if (!blocks.length) blocks = [{ type: 'paragraph' }];
  const title = metaDoc?.getElementsByTagNameNS(NS.dc, 'title')[0]?.textContent || '';
  return { json: { type: 'doc', attrs: { page, styles, odf: null }, content: blocks }, title };
}
