/**
 * Blocks the user can insert: used by the "/" menu and the toolbar's Insert menu.
 * `run(editor, ctx)`: ctx.insertImage(), ctx.insertMedia(), ctx.insertMap(), ctx.insertExistingMap(), ctx.insertTableFile() open their pickers.
 */
import {
  Shapes,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Minus,
  Code2,
  Image as ImageIcon,
  Table as TableIcon,
  Pilcrow,
  Map as MapIcon,
  FileSpreadsheet,
  TableOfContents,
  SeparatorHorizontal,
  Columns2,
} from 'lucide-react';

export const BLOCKS = [
  { id: 'paragraph', icon: Pilcrow, key: 'doc.style.paragraph', words: 'text texte paragraphe', run: (e) => e.chain().focus().setParagraph().run() },
  { id: 'h1', icon: Heading1, key: 'doc.style.h1', words: 'h1 title titre heading', run: (e) => e.chain().focus().setHeading({ level: 1 }).run() },
  { id: 'h2', icon: Heading2, key: 'doc.style.h2', words: 'h2 heading titre', run: (e) => e.chain().focus().setHeading({ level: 2 }).run() },
  { id: 'h3', icon: Heading3, key: 'doc.style.h3', words: 'h3 heading titre', run: (e) => e.chain().focus().setHeading({ level: 3 }).run() },
  { id: 'bullet', icon: List, key: 'doc.bullet-list', words: 'ul bullet puces liste list', run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: 'ordered', icon: ListOrdered, key: 'doc.ordered-list', words: 'ol numbered numérotée liste list', run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: 'task', icon: ListChecks, key: 'doc.task-list', words: 'todo checkbox tâches cases liste', run: (e) => e.chain().focus().toggleTaskList().run() },
  { id: 'quote', icon: Quote, key: 'doc.quote', words: 'blockquote citation quote', run: (e) => e.chain().focus().toggleBlockquote().run() },
  { id: 'table', icon: TableIcon, key: 'doc.table', words: 'table tableau grid', run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { id: 'table-file', icon: FileSpreadsheet, key: 'embed.table.from-file', words: 'table tableau tableur spreadsheet csv excel xlsx ods calc fichier file', run: (e, ctx) => ctx.insertTableFile() },
  { id: 'map', icon: MapIcon, key: 'embed.map.block', words: 'map carte plan géographie geo', run: (e, ctx) => ctx.insertMap() },
  { id: 'map-existing', icon: MapIcon, key: 'embed.map.existing', words: 'map carte existante existing geojson fichier file recent récente', run: (e, ctx) => ctx.insertExistingMap() },
  { id: 'image', icon: ImageIcon, key: 'doc.image', words: 'image photo picture img', run: (e, ctx) => ctx.insertImage() },
  { id: 'media', icon: Shapes, key: 'media.insert', words: 'icon icone emoji pictogramme picto symbole symbol forme shape media sticker', run: (e, ctx) => ctx.insertMedia() },
  { id: 'divider', icon: Minus, key: 'doc.divider', words: 'hr divider séparateur ligne line', run: (e) => e.chain().focus().setHorizontalRule().run() },
  { id: 'toc', icon: TableOfContents, key: 'doc.insert.toc', words: 'toc sommaire table des matières contents index', run: (e) => e.chain().focus().insertTableOfContents().run() },
  { id: 'page-break', icon: SeparatorHorizontal, key: 'doc.insert.page-break', words: 'page break saut de page nouvelle page', run: (e) => e.chain().focus().setPageBreak().run() },
  { id: 'columns', icon: Columns2, key: 'doc.insert.columns-2', words: 'columns colonnes deux two', run: (e) => e.chain().focus().setColumns(2).run() },
  { id: 'code', icon: Code2, key: 'doc.code-block', words: 'code pre block bloc', run: (e) => e.chain().focus().toggleCodeBlock().run() },
];

const normalize = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Blocks matching what was typed after "/" (label in the UI language, or keywords). */
export function filterBlocks(query, t, ctx) {
  const q = normalize(query.trim());
  return BLOCKS.filter((b) => !q || normalize(`${t(b.key)} ${b.words}`).includes(q)).map((b) => ({ ...b, label: t(b.key), run: (e) => b.run(e, ctx) }));
}
