/**
 * The document open in this tab. One tab = one document (open a new tab for another).
 * Every change is autosaved to the on-device library after AUTOSAVE_DELAY ms.
 */
import { create } from 'zustand';
import { getRecord, putRecord } from '../storage/library';
import * as files from '../storage/files';
import { MODULES } from './modules';
import { newId } from './id';
import { extensionOf } from './fileTypes';

export const AUTOSAVE_DELAY = 2000;

let timer = null;
// Rich editors register a function returning their current serialized content,
// so serialization happens on autosave/save instead of on every keystroke.
let contentSource = null;
let saveGuard = null;
let nameHint = null;

/** fn() → text whose first line names a new document (for binary formats, whose content is not text). */
export function registerNameHint(fn) {
  nameHint = fn;
  return () => {
    if (nameHint === fn) nameHint = null;
  };
}

/** fn() → string | Uint8Array, or a Promise of it (binary formats are serialized asynchronously). */
export function registerContentSource(fn) {
  contentSource = fn;
  return () => {
    if (contentSource === fn) contentSource = null;
  };
}

/**
 * fn(doc, { as }) → 'proceed' | 'cancel' | { name } (save under a new name / format instead).
 * Lets a module ask a question before saving (e.g. formulas in a CSV).
 */
export function registerSaveGuard(fn) {
  saveGuard = fn;
  return () => {
    if (saveGuard === fn) saveGuard = null;
  };
}

/** File name suggested from the first line of a document ("# Compte rendu" → "Compte rendu"). */
export function suggestName(content = '', ext) {
  const line = String(content ?? '')
    .replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, '') // front matter (presentations)
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n')
    .map((l) => l.replace(/^\s*(#{1,6}\s+|[-*+]\s+(\[[ xX]\]\s+)?|>\s*|\d+[.)]\s+)/, '').replace(/[*_`~\\[\]()!]/g, '').trim())
    .find((l) => l && !l.startsWith('|') && !/^-{3,}$/.test(l));
  if (!line) return null;
  const base = line.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
  return base ? `${base}.${ext}` : null;
}

export const useDocumentStore = create((set, get) => ({
  doc: null, // library record
  lastSavedTo: null, // 'localFs' | 'download' | null (this session)
  draftAt: null, // last autosave timestamp
  saving: false,
  rev: 0, // incremented on every edit; lets save() detect edits made while it was running

  /** New empty document (not persisted until the first edit). */
  createNew(module, untitled) {
    const now = Date.now();
    const doc = {
      id: newId(),
      module,
      name: `${untitled}.${MODULES[module].defaultExt}`,
      content: '',
      ref: null,
      dirty: false,
      createdAt: now,
      updatedAt: now,
      savedAt: null,
      autoName: module === 'doc' || module === 'slides', // a text's or presentation's name is suggested from its first heading on first save
    };
    set({ doc, lastSavedTo: null, draftAt: null });
    return doc;
  },

  /** Load a record from the library. @returns record or null */
  async load(id) {
    if (get().doc?.id === id) return get().doc;
    const doc = await getRecord(id);
    set({
      doc: doc ?? null,
      lastSavedTo: doc && !doc.dirty && doc.ref ? doc.ref.provider : null,
      draftAt: doc?.dirty ? doc.updatedAt : null,
    });
    return doc ?? null;
  },

  /** Put an already-built record (opened/dropped file) in the library and make it current. */
  async adopt(record) {
    await putRecord(record);
    set({
      doc: record,
      lastSavedTo: !record.dirty && record.ref ? record.ref.provider : null,
      draftAt: record.dirty ? record.updatedAt : null,
    });
  },

  setContent(content) {
    const { doc } = get();
    if (!doc || doc.content === content) return;
    set({ doc: { ...doc, content, dirty: true }, rev: get().rev + 1 });
    scheduleAutosave(get);
  },

  /** Used with registerContentSource: the content is pulled later. */
  markDirty() {
    const { doc } = get();
    if (!doc) return;
    set({ doc: doc.dirty ? doc : { ...doc, dirty: true }, rev: get().rev + 1 });
    scheduleAutosave(get);
  },

  /** Pull the latest content from the registered rich editor, if any. */
  async syncContent() {
    const { doc } = get();
    if (!doc || !contentSource) return;
    const content = await contentSource();
    const current = get().doc;
    if (current?.id === doc.id && content !== current.content) set({ doc: { ...current, content } });
  },

  async flush() {
    clearTimeout(timer);
    timer = null;
    if (!get().doc?.dirty) return;
    await get().syncContent();
    const { doc } = get();
    if (!doc?.dirty) return;
    const now = Date.now();
    await putRecord({ ...doc, updatedAt: now });
    // Only stamp the draft if the user hasn't switched documents meanwhile.
    if (get().doc?.id === doc.id) set({ draftAt: now });
  },

  hasPendingAutosave: () => timer !== null,

  /** @returns 'saved' | 'cancelled' */
  async save({ as = false } = {}) {
    if (!get().doc) return 'cancelled';
    if (saveGuard) {
      const decision = await saveGuard(get().doc, { as });
      if (decision === 'cancel') return 'cancelled';
      if (decision?.name) {
        // Saving in another format: a new file, never the original one.
        set({ doc: { ...get().doc, name: decision.name, ref: null, autoName: false } });
        as = true;
      }
    }
    await get().syncContent();
    let { doc } = get();
    if (!doc) return 'cancelled';
    const rev = get().rev;
    if (doc.autoName && !doc.ref) {
      const text = typeof doc.content === 'string' ? doc.content : (nameHint?.() ?? '');
      const suggested = suggestName(text, extensionOf(doc.name));
      if (suggested) doc = { ...doc, name: suggested };
    }
    set({ saving: true });
    try {
      const ref = as ? await files.saveAs(doc) : await files.save(doc);
      if (!ref) return 'cancelled';
      const now = Date.now();
      const next = {
        ...doc,
        name: ref.name || doc.name,
        ref: ref.provider === 'download' ? doc.ref : ref,
        autoName: false,
        // Edits typed while the save dialog was open stay unsaved.
        dirty: get().rev !== rev,
        savedAt: now,
        updatedAt: now,
      };
      clearTimeout(timer);
      timer = null;
      await putRecord(next);
      // Keep content typed during the save (plain editor writes it straight into the store).
      const current = get().doc;
      const content = current?.id === next.id ? current.content : next.content;
      set({ doc: { ...next, content }, lastSavedTo: ref.provider, draftAt: null });
      if (next.dirty) scheduleAutosave(get);
      return 'saved';
    } finally {
      set({ saving: false });
    }
  },

  /**
   * Rename. On disk, tries FileSystemHandle.move(); when unavailable the file is detached
   * and the next save asks where to write.
   * @returns 'moved' | 'detached' | 'renamed'
   */
  async rename(newName) {
    const { doc } = get();
    if (!doc) return 'renamed';
    const ext = extensionOf(doc.name);
    const name = extensionOf(newName) ? newName : `${newName}.${ext}`;
    let ref = doc.ref;
    let outcome = 'renamed';
    if (ref?.handle) {
      try {
        if (typeof ref.handle.move !== 'function') throw new Error('unsupported');
        await ref.handle.move(name);
        outcome = 'moved';
      } catch {
        ref = null;
        outcome = 'detached';
      }
    }
    const next = { ...doc, name, ref, autoName: false, updatedAt: Date.now() };
    if (outcome === 'detached') next.dirty = true;
    set({ doc: next });
    await putRecord(next);
    return outcome;
  },

  close() {
    clearTimeout(timer);
    timer = null;
    set({ doc: null, lastSavedTo: null, draftAt: null });
  },
}));

function scheduleAutosave(get) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    get().flush();
  }, AUTOSAVE_DELAY);
}

/**
 * Status shown next to the file name.
 * @returns {{ key: string, tone: 'muted'|'warn'|'ok' }}
 */
export function documentStatus({ doc, lastSavedTo, draftAt, saving }) {
  if (!doc) return null;
  if (saving) return { key: 'status.saving', tone: 'muted' };
  if (doc.dirty) return draftAt ? { key: 'status.draft', tone: 'warn' } : { key: 'status.modified', tone: 'warn' };
  if (lastSavedTo === 'localFs' || doc.ref?.provider === 'localFs') return { key: 'status.on-disk', tone: 'ok' };
  if (lastSavedTo === 'download') return { key: 'status.downloaded', tone: 'ok' };
  if (doc.origin === 'file') return { key: 'status.working-copy', tone: 'muted' };
  return { key: 'status.new', tone: 'muted' };
}
