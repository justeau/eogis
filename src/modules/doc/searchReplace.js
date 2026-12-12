/**
 * Find & replace: highlights matches with decorations, steps through them, replaces one or all.
 * Matches are searched inside text nodes (a match spanning two differently formatted runs is not found).
 */
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const searchKey = new PluginKey('searchReplace');

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function findMatches(doc, term, caseSensitive = false) {
  if (!term) return [];
  const re = new RegExp(escapeRegExp(term), caseSensitive ? 'g' : 'gi');
  const results = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const m of node.text.matchAll(re)) results.push({ from: pos + m.index, to: pos + m.index + m[0].length });
  });
  return results;
}

export const SearchReplace = Extension.create({
  name: 'searchReplace',

  addStorage() {
    return { term: '', caseSensitive: false, results: [], index: 0 };
  },

  addCommands() {
    const storage = () => this.storage;
    const refresh = (tr) => tr.setMeta(searchKey, { refresh: true });
    // Commands only touch the transaction TipTap hands them (never view.dispatch),
    // so they compose with chains and undo history.
    const select = (i) => ({ tr, dispatch }) => {
      const s = storage();
      if (!s.results.length) return false;
      if (dispatch) {
        s.index = (i + s.results.length) % s.results.length;
        const { from, to } = s.results[s.index];
        refresh(tr.setSelection(TextSelection.create(tr.doc, from, to)).scrollIntoView());
      }
      return true;
    };
    return {
      setSearchTerm:
        (term, caseSensitive = false) =>
        ({ tr, dispatch }) => {
          Object.assign(storage(), { term, caseSensitive, index: 0 });
          if (dispatch) refresh(tr);
          return true;
        },
      findNext: () => (props) => select(storage().index + 1)(props),
      findPrevious: () => (props) => select(storage().index - 1)(props),
      revealCurrentMatch: () => (props) => select(storage().index)(props),
      replaceCurrent:
        (replacement) =>
        ({ tr, dispatch }) => {
          const s = storage();
          const match = s.results[s.index];
          if (!match) return false;
          if (dispatch) {
            tr.insertText(replacement, match.from, match.to);
            const after = match.from + replacement.length;
            // Continue from the first match after the replaced text (it may itself still match,
            // e.g. "e" → "E" with a case-insensitive search).
            tr.setSelection(TextSelection.create(tr.doc, after)).setMeta(searchKey, { refresh: true, nextFrom: after });
          }
          return true;
        },
      replaceAll:
        (replacement) =>
        ({ tr, dispatch }) => {
          const s = storage();
          if (!s.results.length) return false;
          if (dispatch) {
            [...s.results].reverse().forEach(({ from, to }) => tr.insertText(replacement, from, to));
            refresh(tr);
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    const ext = this;
    return [
      new Plugin({
        key: searchKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old) {
            const meta = tr.getMeta(searchKey);
            if (!tr.docChanged && !meta) return old;
            const s = ext.storage;
            s.results = findMatches(tr.doc, s.term, s.caseSensitive);
            if (meta?.nextFrom != null) {
              const i = s.results.findIndex((r) => r.from >= meta.nextFrom);
              s.index = i === -1 ? 0 : i;
            }
            if (s.index >= s.results.length) s.index = Math.max(0, s.results.length - 1);
            return DecorationSet.create(
              tr.doc,
              s.results.map((r, i) =>
                Decoration.inline(r.from, r.to, { class: i === s.index ? 'search-match search-current' : 'search-match' })
              )
            );
          },
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});
