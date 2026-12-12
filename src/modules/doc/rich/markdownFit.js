/**
 * Does a document use what a Markdown file cannot store? (Then saving it as .md would lose
 * formatting, and the save guard offers .odt.)
 */
const MD_NODES = new Set(['doc', 'paragraph', 'heading', 'text', 'hardBreak', 'bulletList', 'orderedList', 'listItem', 'taskList', 'taskItem', 'blockquote', 'codeBlock', 'horizontalRule', 'image', 'table', 'tableRow', 'tableHeader', 'tableCell', 'eogisMap']);
const MD_MARKS = new Set(['bold', 'italic', 'strike', 'code', 'link']);
const PARA_ATTRS = ['textAlign', 'lineHeight', 'indent', 'firstLine', 'spaceBefore', 'spaceAfter'];

export function needsRichFormat(node) {
  if (!node) return false;
  if (node.type === 'doc' && (node.attrs?.page || node.attrs?.styles)) return true;
  if (!MD_NODES.has(node.type)) return true;
  const a = node.attrs || {};
  if ((node.type === 'paragraph' || node.type === 'heading') && PARA_ATTRS.some((k) => a[k] != null && !(k === 'textAlign' && a[k] === 'left'))) return true;
  if (node.type === 'image' && (a.width || (a.align && a.align !== 'left'))) return true;
  if (node.type === 'table' && a.borders && a.borders !== 'all') return true;
  if ((node.type === 'tableCell' || node.type === 'tableHeader') && (a.background || a.valign || a.colspan > 1 || a.rowspan > 1 || a.colwidth)) return true;
  if (node.marks?.some((m) => !MD_MARKS.has(m.type))) return true;
  return (node.content || []).some(needsRichFormat);
}

/** First line of text (for the file name suggested on first save). */
export function firstLine(node) {
  let out = '';
  const walk = (n) => {
    if (out) return;
    if (n.type === 'paragraph' || n.type === 'heading') {
      const text = (n.content || []).map((c) => c.text || '').join('').trim();
      if (text) out = text;
      return;
    }
    (n.content || []).forEach(walk);
  };
  walk(node);
  return out;
}
