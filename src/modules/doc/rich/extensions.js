/**
 * TipTap extensions of the rich Text module (OpenDocument text). Markdown files open with the
 * same schema (converted by markdownIO.js, loaded on demand); the save guard offers .odt when a
 * document uses what Markdown cannot store.
 */
import StarterKit from '@tiptap/starter-kit';
import Document from '@tiptap/extension-document';
import Strike from '@tiptap/extension-strike';
import Image from '@tiptap/extension-image';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { ReadableLink } from '../markdownReadable';
import { MapEmbed } from '../../embeds/mapEmbed';
import { ParagraphFormat, TextFormat } from './formatting';
import { Columns, OdfBlock, OdfInline, PageBreak, TableOfContents } from './nodes';

/** The document node carries the page setup and the paragraph styles. */
export const RichDocument = Document.extend({
  addAttributes() {
    return {
      page: { default: null, rendered: false },
      styles: { default: null, rendered: false },
      // Namespaces of kept OpenDocument fragments (prefix → URI).
      odf: { default: null, rendered: false },
    };
  },
});

const cellAttributes = {
  background: {
    default: null,
    parseHTML: (el) => el.getAttribute('data-background') || el.style.backgroundColor || null,
    renderHTML: (a) => (a.background ? { 'data-background': a.background, style: `background-color: ${a.background}` } : {}),
  },
  valign: {
    default: null,
    parseHTML: (el) => el.getAttribute('data-valign') || null,
    renderHTML: (a) => (a.valign ? { 'data-valign': a.valign, style: `vertical-align: ${a.valign}` } : {}),
  },
};

export const RichTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      // 'all' | 'none' | 'horizontal' | 'outer'
      borders: { default: 'all', parseHTML: (el) => el.getAttribute('data-borders') || 'all', renderHTML: (a) => ({ 'data-borders': a.borders }) },
    };
  },
});

export const RichCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellAttributes };
  },
});
export const RichHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellAttributes };
  },
});

export const RichImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: { default: 'left', parseHTML: (el) => el.getAttribute('data-align') || 'left', renderHTML: (a) => ({ 'data-align': a.align }) },
    };
  },
});

export function richExtensions({ extra = [] } = {}) {
  return [
    StarterKit.configure({ document: false, link: false, strike: false }),
    RichDocument,
    Strike.extend({
      addKeyboardShortcuts() {
        return { 'Mod-Shift-x': () => this.editor.commands.toggleStrike() };
      },
    }),
    ReadableLink.configure({
      openOnClick: false,
      autolink: true,
      defaultProtocol: 'https',
      protocols: ['http', 'https', 'mailto'],
      HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
    }),
    TextStyle,
    TextFormat,
    Color,
    Highlight.configure({ multicolor: true }),
    Subscript,
    Superscript,
    TextAlign.configure({ types: ['paragraph', 'heading'], alignments: ['left', 'center', 'right', 'justify'] }),
    ParagraphFormat,
    RichImage.configure({ allowBase64: true, inline: false, resize: { enabled: true, directions: ['bottom-right', 'bottom-left'], minWidth: 40, minHeight: 20, alwaysPreserveAspectRatio: true } }),
    RichTable.configure({ resizable: true, cellMinWidth: 30 }),
    TableRow,
    RichHeader,
    RichCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    PageBreak,
    Columns,
    TableOfContents,
    OdfBlock,
    OdfInline,
    MapEmbed,
    ...extra,
  ];
}
