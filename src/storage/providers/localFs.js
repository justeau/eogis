/**
 * Local disk via the File System Access API (Chromium browsers).
 * Ctrl+S rewrites the original file; handles are persisted in IndexedDB for "Recent files".
 */
import { ACCEPT_ALL } from '../../core/fileTypes';

export const id = 'localFs';

export const isSupported = () =>
  typeof window !== 'undefined' && 'showOpenFilePicker' in window && 'showSaveFilePicker' in window;

const isAbort = (e) => e?.name === 'AbortError';

/** Ask for permission (must run inside a user gesture when the state is "prompt"). */
export async function ensurePermission(handle, mode = 'read') {
  if (!handle?.queryPermission) return true;
  if ((await handle.queryPermission({ mode })) === 'granted') return true;
  return (await handle.requestPermission({ mode })) === 'granted';
}

/** @returns {Promise<{file: File, ref: object} | null>} null when the user cancels */
export async function open() {
  try {
    const [handle] = await window.showOpenFilePicker({
      multiple: false,
      types: [{ description: 'EoGIS', accept: { 'text/plain': ACCEPT_ALL.split(',') } }],
    });
    const file = await handle.getFile();
    return { file, ref: { provider: id, handle } };
  } catch (e) {
    if (isAbort(e)) return null;
    throw e;
  }
}

export async function read(ref) {
  if (!(await ensurePermission(ref.handle, 'read'))) {
    const err = new Error('permission-denied');
    err.code = 'permission-denied';
    throw err;
  }
  return ref.handle.getFile();
}

export async function write(ref, blob) {
  if (!(await ensurePermission(ref.handle, 'readwrite'))) {
    const err = new Error('permission-denied');
    err.code = 'permission-denied';
    throw err;
  }
  const writable = await ref.handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return { ...ref, name: ref.handle.name };
}

/** @returns {Promise<object|null>} new ref, or null when the user cancels */
export async function saveAs(suggestedName, blob, { mime, ext } = {}) {
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName,
      types: ext ? [{ description: ext.toUpperCase(), accept: { [mime || 'text/plain']: [`.${ext}`] } }] : undefined,
    });
    const ref = { provider: id, handle };
    return write(ref, blob);
  } catch (e) {
    if (isAbort(e)) return null;
    throw e;
  }
}
