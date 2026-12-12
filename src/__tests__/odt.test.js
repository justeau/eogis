// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { getSchema } from '@tiptap/core';
import { unzipSync, strFromU8 } from 'fflate';
import { richExtensions } from '../modules/doc/rich/extensions';
import { writeOdt, imageSources } from '../modules/doc/rich/odt/write';
import { readOdt } from '../modules/doc/rich/odt/read';
import { resolvePage, resolveStyles } from '../modules/doc/rich/page';

const schema = getSchema(richExtensions());
/** Normalize through the editor schema (fills default attributes). */
const norm = (json) => schema.nodeFromJSON(json).toJSON();

// 2×1 PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwnwEIAAz+Af8fwG6rAAAAAElFTkSuQmCC';

function fakeImages(json) {
  const map = new Map();
  for (const src of imageSources(json)) {
    const [, mime, b64] = /^data:([^;]+);base64,(.*)$/.exec(src);
    const bin = atob(b64);
    map.set(src, { bytes: Uint8Array.from(bin, (c) => c.charCodeAt(0)), mime, ext: mime.split('/')[1].replace('jpeg', 'jpg'), width: 200, height: 100 });
  }
  return map;
}

const roundTrip = (json) => {
  const bytes = writeOdt(json, { images: fakeImages(json), title: 'T', tocTitle: 'Sommaire' });
  return { bytes, back: readOdt(bytes).json };
};

const p = (text, attrs = {}, marks) => ({ type: 'paragraph', attrs, content: text ? [{ type: 'text', text, ...(marks ? { marks } : {}) }] : undefined });
const ts = (a) => ({ type: 'textStyle', attrs: { fontFamily: null, fontSize: null, color: null, ...a } });

const PAGE = { size: 'Letter', orientation: 'landscape', width: null, height: null, margins: { top: 3, right: 2, bottom: 2.5, left: 1.5 }, header: { left: '{title}', center: '', right: 'Page {page} / {pages}' }, footer: { left: '', center: 'Confidentiel', right: '' } };
const STYLES = {
  normal: { font: 'Arial', size: 10.5, color: '#222222', lineHeight: 1.3, spaceBefore: 0, spaceAfter: 6 },
  h1: { font: 'Montserrat', size: 24, color: '#aa0000', bold: true, italic: false, spaceBefore: 20, spaceAfter: 8 },
  h2: { font: null, size: 15, color: '#2f5496', bold: false, italic: true, spaceBefore: 12, spaceAfter: 4 },
};

const DOC = {
  type: 'doc',
  attrs: { page: PAGE, styles: STYLES },
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Rapport annuel' }] },
    { type: 'tableOfContents', attrs: { depth: 2 } },
    { type: 'heading', attrs: { level: 2, textAlign: 'center' }, content: [{ type: 'text', text: 'Introduction' }] },
    p('Centred, 1.5 line spacing, indent', { textAlign: 'center', lineHeight: 1.5, indent: 1.25, firstLine: 0.5, spaceBefore: 6, spaceAfter: 12 }),
    {
      type: 'paragraph',
      attrs: { textAlign: 'justify' },
      content: [
        { type: 'text', text: 'gras ', marks: [{ type: 'bold' }] },
        { type: 'text', text: 'italique ', marks: [{ type: 'italic' }] },
        { type: 'text', text: 'underlined ', marks: [{ type: 'underline' }] },
        { type: 'text', text: 'struck ', marks: [{ type: 'strike' }] },
        { type: 'text', text: '2', marks: [{ type: 'superscript' }] },
        { type: 'text', text: 'x', marks: [{ type: 'subscript' }] },
        { type: 'text', text: ' rouge 14 Lora ', marks: [ts({ fontFamily: 'Lora', fontSize: 14, color: '#c00000' })] },
        { type: 'text', text: 'highlighted', marks: [{ type: 'highlight', attrs: { color: '#ffff00' } }] },
        { type: 'text', text: ' and ' },
        { type: 'text', text: 'un lien', marks: [{ type: 'link', attrs: { href: 'https://eogis.com', target: '_blank', rel: 'noopener noreferrer nofollow', class: null } }] },
        { type: 'text', text: ' and ' },
        { type: 'text', text: 'some code', marks: [{ type: 'code' }] },
        { type: 'hardBreak' },
        { type: 'text', text: 'after  two spaces\tand a tab' },
      ],
    },
    { type: 'bulletList', content: [{ type: 'listItem', content: [p('un'), { type: 'bulletList', content: [{ type: 'listItem', content: [p('un.un')] }] }] }, { type: 'listItem', content: [p('deux')] }] },
    { type: 'orderedList', attrs: { start: 3, type: null }, content: [{ type: 'listItem', content: [p('trois')] }, { type: 'listItem', content: [p('quatre')] }] },
    { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [p('done')] }, { type: 'taskItem', attrs: { checked: false }, content: [p('to do')] }] },
    { type: 'pageBreak' },
    { type: 'blockquote', content: [p('A quote'), p('on two paragraphs')] },
    { type: 'codeBlock', attrs: { language: null }, content: [{ type: 'text', text: 'ligne 1\n  ligne 2' }] },
    { type: 'horizontalRule' },
    {
      type: 'table',
      attrs: { borders: 'horizontal' },
      content: [
        { type: 'tableRow', content: [{ type: 'tableHeader', attrs: { colspan: 2, rowspan: 1, colwidth: [100, 200], background: '#dde4ee' }, content: [p('Merged heading')] }, { type: 'tableHeader', attrs: { colwidth: [150] }, content: [p('C')] }] },
        { type: 'tableRow', content: [{ type: 'tableCell', attrs: { rowspan: 2, valign: 'middle' }, content: [p('A2-A3')] }, { type: 'tableCell', content: [p('B2')] }, { type: 'tableCell', content: [p('C2')] }] },
        { type: 'tableRow', content: [{ type: 'tableCell', content: [p('B3')] }, { type: 'tableCell', content: [p('C3')] }] },
      ],
    },
    { type: 'columns', attrs: { count: 3, gap: 0.8 }, content: [p('colonne a'), p('colonne b')] },
    { type: 'image', attrs: { src: PNG, alt: 'logo', title: null, width: 120, height: 60, align: 'center' } },
    { type: 'eogisMap', attrs: { src: PNG, alt: 'Map', data: 'eJxLTEoGAAJNASc=' } },
    p('Fin.'),
  ],
};

describe('OpenDocument text (native format)', () => {
  it('writes a valid package: mimetype first and stored, manifest, styles', () => {
    const { bytes } = roundTrip(DOC);
    expect(strFromU8(bytes.subarray(30, 38))).toBe('mimetype');
    const files = unzipSync(bytes);
    expect(strFromU8(files.mimetype)).toBe('application/vnd.oasis.opendocument.text');
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['content.xml', 'styles.xml', 'meta.xml', 'META-INF/manifest.xml', 'Pictures/image1.png']));
    for (const f of ['content.xml', 'styles.xml', 'meta.xml', 'META-INF/manifest.xml']) {
      const xml = new DOMParser().parseFromString(strFromU8(files[f]), 'application/xml');
      expect(xml.getElementsByTagName('parsererror').length, f).toBe(0);
    }
    const styles = strFromU8(files['styles.xml']);
    expect(styles).toContain('fo:page-width="27.94cm"');
    expect(styles).toContain('<text:page-number');
    expect(styles).toContain('style:font-name="Arial"');
  });

  it('reads back exactly what it wrote', () => {
    const { back } = roundTrip(DOC);
    expect(norm(back)).toEqual(norm({ ...DOC, attrs: { page: resolvePage(PAGE), styles: resolveStyles(STYLES) } }));
  });

  it('is stable: writing what was read gives the same document', () => {
    const once = roundTrip(DOC).back;
    const twice = roundTrip(once).back;
    expect(norm(twice)).toEqual(norm(once));
  });

  it('keeps parts it does not edit (footnotes, drawings) verbatim', () => {
    const note = '<text:note xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" text:id="ftn1" text:note-class="footnote"><text:note-citation>1</text:note-citation><text:note-body><text:p text:style-name="Footnote">Source : INSEE</text:p></text:note-body></text:note>';
    const shape = '<draw:custom-shape xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" text:anchor-type="paragraph" svg:width="2cm" svg:height="1cm"><draw:enhanced-geometry draw:type="rectangle"/></draw:custom-shape>';
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Chiffre' }, { type: 'odfInline', attrs: { xml: note, label: 'Note', text: '1' } }] },
        { type: 'odfBlock', attrs: { xml: `<text:p xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">${shape}</text:p>`, label: 'Dessin' } },
      ],
    };
    const { back } = roundTrip(doc);
    const inline = back.content[0].content[1];
    expect(inline.type).toBe('odfInline');
    expect(inline.attrs.xml).toContain('Source : INSEE');
    expect(inline.attrs.text).toBe('1');
    expect(back.content[1].type).toBe('odfBlock');
    expect(back.content[1].attrs.xml).toContain('draw:custom-shape');
  });

  it('defaults: an empty document is a valid file with the default page', () => {
    const { back } = roundTrip({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(back.attrs.page).toMatchObject({ size: 'A4', orientation: 'portrait', margins: { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 }, header: null, footer: null });
    expect(back.attrs.styles.normal).toMatchObject({ font: 'Calibri', size: 11 });
  });
});

// ODT_OUT=dir writes the sample file to check it in LibreOffice / Word.
if (typeof process !== 'undefined' && process.env.ODT_OUT) {
  it('writes the sample file', async () => {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(`${process.env.ODT_OUT}/eogis-sample.odt`, roundTrip(DOC).bytes);
    const { toDocx } = await import('../modules/doc/convert/toDocx');
    const images = new Map([...fakeImages(DOC)].map(([k, v]) => [k, { ...v, type: 'png' }]));
    const blob = await toDocx(DOC, { title: 'T', tocTitle: 'Sommaire', images });
    writeFileSync(`${process.env.ODT_OUT}/eogis-export.docx`, new Uint8Array(await blob.arrayBuffer()));
  });
}
if (typeof process !== 'undefined' && process.env.ODT_IN) {
  it('reads a file written by another program', async () => {
    const { readFileSync, writeFileSync } = await import('node:fs');
    const { json } = readOdt(new Uint8Array(readFileSync(process.env.ODT_IN)));
    writeFileSync(`${process.env.ODT_IN}.json`, JSON.stringify(norm(json), null, 1));
  });
}
