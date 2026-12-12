/**
 * The on-device library: one IndexedDB record per document the user opened or created.
 * It serves both as autosave (draft) and as the "Recent files" list.
 * Nothing here ever leaves the browser.
 *
 * Record: { id, module, name, content, ref: { provider, handle? } | null,
 *           dirty, createdAt, updatedAt, savedAt }
 */
import { createStore, get, set, del, values, clear } from 'idb-keyval';

const store = createStore('eogis.documents', 'documents');
export const MAX_RECORDS = 30;

export const getRecord = (id) => get(id, store);

export async function putRecord(record) {
  await set(record.id, { ...record, updatedAt: record.updatedAt ?? Date.now() }, store);
  await prune();
}

export const deleteRecord = (id) => del(id, store);

export const clearLibrary = () => clear(store);

/** Most recent first. */
export async function listRecords() {
  const all = await values(store);
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Keep the library bounded; never evict unsaved drafts silently. */
async function prune() {
  const all = await listRecords();
  if (all.length <= MAX_RECORDS) return;
  const removable = all.slice(MAX_RECORDS).filter((r) => !r.dirty);
  await Promise.all(removable.map((r) => del(r.id, store)));
}
