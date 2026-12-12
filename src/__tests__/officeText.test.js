// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { unzipSync, strFromU8 } from 'fflate';
import { docExtensions } from '../modules/doc/extensions';
import { toDocx } from '../modules/doc/convert/toDocx';
import { toOdt } from '../modules/doc/convert/toOdt';
import { toHtmlPage } from '../modules/doc/convert/toHtml';
import { importDocument, htmlToMarkdown } from '../modules/doc/convert/importDocument';

const MD = `# Meeting minutes

Meeting of **12 May**, with *Camille* and ~~Paul~~ [the website](https://example.org) and \`code\`.

## Decisions

1. Budget approved
2. New premises
   - visit on Monday
   - quote

- [x] Send the minutes
- [ ] Book the room

> A quote
> on two lines

\`\`\`
const a  = 1;
\`\`\`

---

| City   | People    |
| ------ | --------- |
| Nantes | 320 000   |
`;

const json = () => {
  const ed = new Editor({ extensions: docExtensions(), content: MD, contentType: 'markdown' });
  const j = ed.getJSON();
  ed.destroy();
  return j;
};

// jsdom's Blob has no arrayBuffer(): read it the old way.
const bytesOf = (blob) =>
  new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result));
    r.readAsArrayBuffer(blob);
  });

const parseXml = (text) => {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
  return doc;
};

// OFFICE_OUT=dir writes the exported files there (checked by hand in LibreOffice / Word).
const keep = async (name, blob) => {
  if (!process.env.OFFICE_OUT) return;
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${process.env.OFFICE_OUT}/${name}`, await bytesOf(blob));
};

describe('Word export', () => {
  it('writes a .docx that reads back with headings, lists, tables and links', async () => {
    const blob = await toDocx(json(), { title: 'Meeting minutes' });
    await keep('text.docx', blob);
    const bytes = await bytesOf(blob);
    const files = unzipSync(bytes);
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['word/document.xml', 'word/numbering.xml', '[Content_Types].xml']));
    parseXml(strFromU8(files['word/document.xml']));
    // Read it back as Word would be read by EoGIS (import).
    const md = await importDocument('docx', bytes, { shrink: false });
    expect(md).toContain('# Meeting minutes');
    expect(md).toContain('## Decisions');
    expect(md).toContain('**12 May**');
    expect(md).toContain('*Camille*');
    expect(md).toContain('[the website](https://example.org)');
    expect(md).toMatch(/1\. Budget approved\n2\. New premises\n {3}- visit on Monday/);
    expect(md).toContain('☒ Send the minutes');
    expect(md).toMatch(/\| City\s*\| People\s*\|/);
    expect(md).toMatch(/\| Nantes\s*\| 320 000\s*\|/);
    expect(md).toContain('> A quote on two lines');
    expect(md).toContain('```\nconst a  = 1;\n```');
  });
});

describe('OpenDocument export', () => {
  it('writes a valid .odt package', async () => {
    const blob = await toOdt(json(), { title: 'Meeting minutes' });
    await keep('text.odt', blob);
    const bytes = await bytesOf(blob);
    // The mimetype comes first, stored, as ODF requires.
    expect(strFromU8(bytes.subarray(30, 38))).toBe('mimetype');
    expect(bytes[8]).toBe(0); // compression method: stored
    const files = unzipSync(bytes);
    expect(strFromU8(files.mimetype)).toBe('application/vnd.oasis.opendocument.text');
    const content = parseXml(strFromU8(files['content.xml']));
    parseXml(strFromU8(files['styles.xml']));
    parseXml(strFromU8(files['META-INF/manifest.xml']));
    const text = strFromU8(files['content.xml']);
    expect(content.getElementsByTagName('text:h')).toHaveLength(2);
    expect(text).toContain('text:outline-level="2"');
    expect(content.getElementsByTagName('table:table-cell')).toHaveLength(4);
    expect(text).toContain('xlink:href="https://example.org"');
    expect(text).toContain('const a <text:s text:c="1"/>= 1;');
    expect(content.getElementsByTagName('text:list')).toHaveLength(2); // numbered + nested bullets; checkboxes are paragraphs
    expect(text).toContain('☒ Send the minutes');
  });
});

describe('web page export and import', () => {
  it('writes a standalone page and reads web pages without scripts or remote images', () => {
    const page = toHtmlPage('<h1>T</h1><figure data-eogis-map="abc"><img src="data:image/png;base64,AA" alt="m"></figure>', { title: 'T <1>' });
    expect(page).toMatch(/^<!DOCTYPE html>/);
    expect(page).toContain('<title>T &lt;1&gt;</title>');
    expect(page).not.toContain('data-eogis-map');
    return importDocument('html', '<html><head><script>alert(1)</script></head><body><h2>Hello</h2><p>a <b>b</b><img src="https://tracker.example/x.png"></p><script>x()</script></body></html>', { shrink: false }).then((md) => {
      expect(md).toBe('## Hello\n\na **b**\n');
    });
  });

  it('keeps only what the editor supports', () => {
    expect(htmlToMarkdown('<p style="color:red"><u>underlined</u> <span>text</span></p>')).toBe('underlined text\n');
  });
});
