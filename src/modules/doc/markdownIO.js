/**
 * Markdown reading and writing for the Text module, loaded only when a .md file is opened,
 * saved or exported: the editor itself works on OpenDocument and does not carry the
 * Markdown parser. A hidden editor with the same schema does the conversion, so what is
 * kept is exactly what the editor supports.
 */
import { Editor } from '@tiptap/core';
import { Markdown } from '@tiptap/markdown';
import { MarkdownReadable, tidyMarkdown } from './markdownReadable';
import { richExtensions } from './rich/extensions';

let converter = null;
const manager = () => {
  converter ||= new Editor({ extensions: [...richExtensions(), Markdown.configure({ indentation: { style: 'space', size: 2 } }), MarkdownReadable], injectCSS: false });
  return converter.markdown;
};

/** Markdown text → editor JSON (checked against the schema, marks in its order). */
export function markdownToJson(text) {
  const json = manager().parse(text || '');
  return converter.schema.nodeFromJSON(json).toJSON();
}

/** Editor JSON → Markdown, as written to disk. */
export const jsonToMarkdown = (json) => tidyMarkdown(manager().serialize(json));
