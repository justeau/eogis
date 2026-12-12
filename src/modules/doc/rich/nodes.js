/**
 * Block nodes of the rich Text module beyond Markdown: page break, columns, table of
 * contents, and nodes that keep parts of an OpenDocument file EoGIS does not edit.
 */
import { Node, mergeAttributes } from '@tiptap/core';

export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: 'div[data-page-break]' }, { tag: 'hr[data-page-break]' }],
  renderHTML: () => ['div', { 'data-page-break': '', class: 'page-break' }],
  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ chain }) =>
          chain().insertContent([{ type: 'pageBreak' }, { type: 'paragraph' }]).run(),
    };
  },
  addKeyboardShortcuts() {
    return { 'Mod-Enter': () => this.editor.commands.setPageBreak() };
  },
});

/** Text in 2 or 3 columns (an OpenDocument section). */
export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      count: {
        default: 2,
        parseHTML: (el) => Number(el.getAttribute('data-columns')) || 2,
        renderHTML: (a) => ({ 'data-columns': a.count, style: `column-count: ${a.count}` }),
      },
      gap: {
        default: 1.25, // cm
        parseHTML: (el) => Number(el.getAttribute('data-gap')) || 1.25,
        renderHTML: (a) => ({ 'data-gap': a.gap, style: `column-gap: ${a.gap}cm` }),
      },
    };
  },
  parseHTML: () => [{ tag: 'div[data-columns]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes({ class: 'doc-columns' }, HTMLAttributes), 0],
  addCommands() {
    return {
      setColumns:
        (count) =>
        ({ editor, commands, chain }) => {
          if (editor.isActive('columns')) return count > 1 ? commands.updateAttributes('columns', { count }) : commands.lift('columns');
          return count > 1 ? chain().wrapIn('columns', { count }).run() : false;
        },
    };
  },
});

/**
 * Table of contents: rebuilt from the headings while editing. In the file it is a real
 * OpenDocument index, which LibreOffice and Word can update.
 */
export const TableOfContents = Node.create({
  name: 'tableOfContents',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return { depth: { default: 3, parseHTML: (el) => Number(el.getAttribute('data-depth')) || 3, renderHTML: (a) => ({ 'data-depth': a.depth }) } };
  },
  addStorage() {
    return { title: 'Table of contents', empty: 'Headings will appear here.' };
  },
  parseHTML: () => [{ tag: 'nav[data-toc]' }],
  renderHTML: ({ HTMLAttributes }) => ['nav', mergeAttributes({ 'data-toc': '', class: 'doc-toc' }, HTMLAttributes)],
  addNodeView() {
    return ({ node, editor }) => {
      const dom = document.createElement('nav');
      dom.className = 'doc-toc';
      dom.setAttribute('data-toc', '');
      dom.contentEditable = 'false';
      let depth = node.attrs.depth;
      const render = () => {
        const { title, empty } = editor.storage.tableOfContents;
        const items = tocEntries(editor.state.doc, depth);
        dom.replaceChildren();
        const h = document.createElement('p');
        h.className = 'doc-toc-title';
        h.textContent = title;
        dom.append(h);
        if (!items.length) {
          const p = document.createElement('p');
          p.className = 'doc-toc-empty';
          p.textContent = empty;
          dom.append(p);
        }
        for (const it of items) {
          const p = document.createElement('p');
          p.className = `doc-toc-entry doc-toc-l${it.level}`;
          p.textContent = it.text;
          dom.append(p);
        }
      };
      render();
      const onUpdate = () => render();
      editor.on('update', onUpdate);
      return {
        dom,
        update: (n) => {
          if (n.type.name !== 'tableOfContents') return false;
          depth = n.attrs.depth;
          render();
          return true;
        },
        destroy: () => editor.off('update', onUpdate),
        ignoreMutation: () => true,
      };
    };
  },
  addCommands() {
    return {
      insertTableOfContents:
        () =>
        ({ chain }) =>
          chain().insertContent([{ type: 'tableOfContents' }, { type: 'paragraph' }]).run(),
    };
  },
});

/** Headings for a table of contents. */
export function tocEntries(doc, depth = 3) {
  const out = [];
  doc.descendants((n) => {
    if (n.type.name === 'heading' && n.attrs.level <= depth && n.textContent.trim()) out.push({ level: n.attrs.level, text: n.textContent.trim() });
    return n.type.name !== 'heading';
  });
  return out;
}

/**
 * Part of an OpenDocument file EoGIS does not edit (drawing, form, index, footnote…):
 * shown as a labelled box and written back unchanged.
 */
export const OdfBlock = Node.create({
  name: 'odfBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return { xml: { default: '', rendered: false }, label: { default: '', rendered: false } };
  },
  parseHTML: () => [{ tag: 'div[data-odf-block]' }],
  renderHTML: ({ node }) => ['div', { 'data-odf-block': '', class: 'odf-kept', title: node.attrs.label }, `⧉ ${node.attrs.label}`],
});

export const OdfInline = Node.create({
  name: 'odfInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { xml: { default: '', rendered: false }, label: { default: '', rendered: false }, text: { default: '', rendered: false } };
  },
  parseHTML: () => [{ tag: 'span[data-odf-inline]' }],
  renderHTML: ({ node }) => ['span', { 'data-odf-inline': '', class: 'odf-kept-inline', title: node.attrs.label }, node.attrs.text || '⧉'],
  renderText: ({ node }) => node.attrs.text || '',
});
