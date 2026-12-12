/**
 * TipTap extensions of the Text module. Shared by the editor and the round-trip tests,
 * so what is tested is exactly what the user edits.
 * The schema accepts everything a GFM file may contain (H1–H6, code blocks…) even when
 * the toolbar offers less, so opening and saving a file never drops content.
 */
import StarterKit from '@tiptap/starter-kit';
import Strike from '@tiptap/extension-strike';
import Image from '@tiptap/extension-image';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { Markdown } from '@tiptap/markdown';
import { MarkdownReadable, ReadableLink } from './markdownReadable';
import { MapEmbed } from '../embeds/mapEmbed';

export function docExtensions({ extra = [] } = {}) {
  return [
    StarterKit.configure({
      // Markdown has no underline: keep the format honest.
      underline: false,
      link: false,
      // Default strike shortcut (Mod-Shift-s) collides with "Save as".
      strike: false,
    }),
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
    Image.configure({ allowBase64: true, inline: false }),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    Markdown.configure({ indentation: { style: 'space', size: 2 } }),
    MarkdownReadable,
    MapEmbed,
    ...extra,
  ];
}
