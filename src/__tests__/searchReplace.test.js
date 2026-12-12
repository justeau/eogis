// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { docExtensions } from '../modules/doc/extensions';
import { SearchReplace } from '../modules/doc/searchReplace';
import { serializeDoc } from '../modules/doc/markdownReadable';

const make = (md) =>
  new Editor({ extensions: docExtensions({ extra: [SearchReplace] }), content: md, contentType: 'markdown' });

describe('search & replace', () => {
  it('counts matches case-insensitively, across marks', () => {
    const e = make('Bonjour **bon**jour BONJOUR');
    e.commands.setSearchTerm('bon');
    expect(e.storage.searchReplace.results).toHaveLength(3);
  });

  it('replaces one by one without looping on a still-matching replacement', () => {
    const e = make('e e e');
    e.commands.setSearchTerm('e');
    e.commands.replaceCurrent('E');
    e.commands.replaceCurrent('E');
    expect(serializeDoc(e)).toBe('E E e\n');
    // The commands compose with undo history.
    e.commands.undo();
    expect(serializeDoc(e)).not.toBe('E E e\n');
  });

  it('replaces all and keeps formatting', () => {
    const e = make('Nantes, **Nantes** and nantes');
    e.commands.setSearchTerm('nantes');
    e.commands.replaceAll('Rennes');
    expect(serializeDoc(e)).toBe('Rennes, **Rennes** and Rennes\n');
    expect(e.storage.searchReplace.results).toHaveLength(0);
  });
});
