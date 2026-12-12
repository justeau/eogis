// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Editor } from '@tiptap/core';
import { docExtensions } from '../modules/doc/extensions';
import { escapeText, serializeDoc, tidyMarkdown } from '../modules/doc/markdownReadable';
import { jsonToMarkdown, markdownToJson } from '../modules/doc/markdownIO';

const dir = join(__dirname, '../modules/doc/fixtures');
const fixtures = readdirSync(dir).filter((f) => f.endsWith('.md')).sort();

const load = (md) => new Editor({ extensions: docExtensions(), content: md, contentType: 'markdown' });

describe('Markdown round trip', () => {
  it.each(fixtures)('%s survives open → save → open', (name) => {
    const src = readFileSync(join(dir, name), 'utf8');
    const a = load(src);
    const out1 = serializeDoc(a);
    const b = load(out1);
    const out2 = serializeDoc(b);
    if (process.env.SHOW_MD) console.log(`\n=== ${name} ===\n--- source\n${src}--- output\n${out1}\n`);
    // Saving what was opened must not change the document…
    expect(b.getJSON()).toEqual(a.getJSON());
    // …and saving again must be stable (no drift across sessions).
    expect(out2).toBe(out1);
    a.destroy();
    b.destroy();
  });

  it.each(fixtures)('%s survives open → save → open in the Text editor (Markdown loaded on demand)', (name) => {
    const src = readFileSync(join(dir, name), 'utf8');
    const a = markdownToJson(src);
    const out1 = jsonToMarkdown(a);
    const b = markdownToJson(out1);
    expect(b).toEqual(a);
    expect(jsonToMarkdown(b)).toBe(out1);
  });
});


describe('escapeText', () => {
  it('keeps prose readable', () => {
    expect(escapeText('R&D, a > b, 50 %')).toBe('R&D, a > b, 50 %');
  });
  it('escapes what Markdown would interpret', () => {
    expect(escapeText('<b>')).toBe('\\<b>');
    expect(escapeText('&copy;')).toBe('\\&copy;');
    expect(escapeText('5 * 3')).toBe('5 \\* 3');
    expect(escapeText('# x', { atBlockStart: true })).toBe('\\# x');
    expect(escapeText('# x')).toBe('# x');
    expect(escapeText('1. x', { atBlockStart: true })).toBe('1\\. x');
    expect(escapeText('> x', { atBlockStart: true })).toBe('\\> x');
    expect(escapeText('- x', { atBlockStart: true })).toBe('\\- x');
    expect(escapeText('-x', { atBlockStart: true })).toBe('-x');
  });
});

describe('tidyMarkdown', () => {
  it('collapses blank lines outside code fences', () => {
    expect(tidyMarkdown('\n\n# A\n\n\n\nB\n\n\n')).toBe('# A\n\nB\n');
    expect(tidyMarkdown('```\na\n\n\n\nb\n```\n\n\nc')).toBe('```\na\n\n\n\nb\n```\n\nc\n');
    expect(tidyMarkdown('')).toBe('');
  });

  it('removes empty paragraphs left in the editor', () => {
    const e = new Editor({ extensions: docExtensions(), content: '<p>a</p><p></p><p></p><p>b</p><p></p>' });
    expect(serializeDoc(e)).toBe('a\n\nb\n');
    e.destroy();
  });
});
