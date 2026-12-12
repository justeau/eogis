/**
 * Keeps saved Markdown readable by humans.
 *
 * @tiptap/markdown encodes every `&`, `<`, `>` of plain text as HTML entities
 * ("R&D" → "R&amp;D"). We replace that with the minimum CommonMark escaping:
 *   - `<` → `\<` (never read as HTML)
 *   - `&` → `\&` only when it would otherwise form an entity ("&copy;")
 *   - `>` and block markers (#, -, +, 1.) → escaped only at the start of a paragraph,
 *     where they would turn the text into a quote, heading or list
 * Inline syntax characters (* _ ` [ ] ~ \) stay backslash-escaped as upstream does.
 *
 * Also writes bare URLs as GFM autolinks ("https://x.org" instead of "[https://x.org](https://x.org)").
 */
import { Extension } from '@tiptap/core';
import Link from '@tiptap/extension-link';

const INLINE = /([\\`*_[\]~])/g;
const ENTITY_AMP = /&(?=#?[a-zA-Z0-9]+;)/g;
const BLOCK_START = /^(\s*)(#{1,6}(?=\s|$)|>|[-+](?=\s)|\d+(?=[.)]\s))/;

export function escapeText(text, { atBlockStart = false } = {}) {
  let out = text.replace(INLINE, '\\$1').replace(/</g, '\\<').replace(ENTITY_AMP, '\\&');
  if (atBlockStart) {
    out = out.replace(BLOCK_START, (m, sp, marker) => {
      if (/^\d+$/.test(marker)) return `${sp}${marker}\\`; // "1." → "1\." (escape the dot that follows)
      return `${sp}\\${marker}`;
    });
  }
  return out;
}

export const MarkdownReadable = Extension.create({
  name: 'markdownReadable',
  // Runs after the Markdown extension (priority 100) has attached editor.markdown.
  priority: 50,
  onBeforeCreate() {
    const manager = this.editor.markdown;
    if (!manager) return;
    manager.encodeTextForMarkdown = function (text, node, parentNode) {
      const inCode =
        (parentNode?.type != null && this.codeTypes.has(parentNode.type)) ||
        (node.marks || []).some((m) => this.codeTypes.has(typeof m === 'string' ? m : m.type));
      if (inCode) return text;
      const atBlockStart = Array.isArray(parentNode?.content) && parentNode.content[0] === node;
      return escapeText(text, { atBlockStart });
    };
  },
});

/** Link that serializes "text === href" as a bare GFM autolink. */
export const ReadableLink = Link.extend({
  // Marks are rendered with a placeholder child; the real text comes in context.meta.markText.
  renderMarkdown(node, h, context) {
    const href = node.attrs?.href ?? '';
    const title = node.attrs?.title ?? '';
    const text = context?.meta?.markText;
    const bare = href.startsWith('mailto:') ? href.slice(7) : href;
    const isAutolink = /^(https?:\/\/|mailto:)/.test(href) && text === bare && escapeText(bare) === bare;
    if (!title && isAutolink) return h.renderChildren(node);
    const inner = h.renderChildren(node);
    return title ? `[${inner}](${href} "${title}")` : `[${inner}](${href})`;
  },
});

/**
 * Normalizes blank lines: empty paragraphs become blank lines or "&nbsp;" lines that
 * clutter the file. Collapse them, except inside code fences,
 * and end the file with exactly one newline.
 */
export function tidyMarkdown(md) {
  const out = [];
  let fence = null;
  let blanks = 0;
  for (const line of md.split('\n')) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      out.push(line);
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) fence = null;
      continue;
    }
    if (marker) fence = marker;
    // TipTap writes "&nbsp;" to keep consecutive empty paragraphs; treat them as blank lines.
    // (Text typed as "&nbsp;" by the user is escaped as "\&nbsp;", so it is not affected.)
    if (line.trim() === '' || line.trim() === '&nbsp;') {
      blanks += 1;
      if (blanks > 1) continue;
    } else blanks = 0;
    out.push(line);
  }
  const text = out.join('\n').replace(/^\n+/, '').trimEnd();
  return text ? `${text}\n` : '';
}

/** What gets written to disk. */
export const serializeDoc = (editor) => tidyMarkdown(editor.getMarkdown());
