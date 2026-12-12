/** Insertion of map and spreadsheet blocks, shared by the Text and Presentation editors. */
import { toast } from '../../ui/toastStore';
import { useEmbedStore } from './embedStore';
import { chooseExistingMap } from './existingMap';
import { gridFromFile, gridToTable, looksLikeTsv, MAX_COLS, MAX_ROWS, parseTsv, pickTableFile } from './tables';

export const insertMap = (editor) => useEmbedStore.getState().editMap(editor, null);

/** A new map block that starts as a copy of an existing map. */
export const insertExistingMap = (editor) => chooseExistingMap((attrs) => useEmbedStore.getState().editMap(editor, null, attrs));

export async function insertTableFromFile(editor, t, lang) {
  const file = await pickTableFile();
  if (!file) return;
  try {
    const { node, truncated } = gridToTable(await gridFromFile(file, lang));
    editor.chain().focus().insertContent(node).run();
    if (truncated) toast(t('embed.table.truncated', { rows: MAX_ROWS, cols: MAX_COLS }), { duration: 10000 });
  } catch (e) {
    console.error(e);
    toast(t('embed.table.read-error', { name: file.name }), { tone: 'error' });
  }
}

/**
 * Paste handler part: a range copied from a spreadsheet as plain tab-separated text becomes a table.
 * (Copies from office suites carry HTML tables, which the editor already understands.)
 * @returns true if handled
 */
export function pasteTsvAsTable(editor, event, t) {
  const cd = event.clipboardData;
  if (!cd || cd.types.includes('text/html') || editor.isActive('codeBlock') || editor.isActive('table')) return false;
  const text = cd.getData('text/plain');
  if (!looksLikeTsv(text)) return false;
  const { node, truncated } = gridToTable(parseTsv(text));
  editor.chain().focus().insertContent(node).run();
  if (truncated) toast(t('embed.table.truncated', { rows: MAX_ROWS, cols: MAX_COLS }), { duration: 10000 });
  return true;
}
