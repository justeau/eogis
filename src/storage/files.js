/**
 * High-level file operations used by the UI. Picks the provider and converts
 * between files and library records (local disk, or download fallback).
 */
import * as localFs from './providers/localFs';
import * as download from './providers/download';
import { resolveFileType, mimeOf, extensionOf, baseName } from '../core/fileTypes';
import { newId } from '../core/id';

const providers = { localFs, download };

export const diskProvider = () => (localFs.isSupported() ? localFs : download);
export const canWriteInPlace = () => localFs.isSupported();

export class FileError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.code = code;
    Object.assign(this, details);
  }
}

// A file reference worth keeping: one we can write back to.
const kept = (ref) => (ref?.provider === 'localFs' ? ref : null);

function newRecord(module, name, content, extra) {
  const now = Date.now();
  return { id: newId(), module, name, content, ref: null, dirty: true, createdAt: now, updatedAt: now, savedAt: null, ...extra };
}

/** Build a library record from a File (opened, dropped…). */
export async function recordFromFile(file, ref) {
  const probe = resolveFileType(file.name, null);
  if (!probe) throw new FileError('unsupported', { name: file.name });
  if (probe.milestone) throw new FileError('not-yet', { name: file.name, milestone: probe.milestone });
  const content = probe.binary ? new Uint8Array(await file.arrayBuffer()) : await file.text();
  const now = Date.now();
  if (probe.convert === 'kmz') {
    // Imported into a new GeoJSON map; the original file is left as it is.
    const [{ readKmz }, { serializeGeoJson }] = await Promise.all([import('../modules/map/model/formats'), import('../modules/map/model/geojson')]);
    let text;
    try {
      text = serializeGeoJson({ root: { type: 'FeatureCollection' }, items: await readKmz(content), compact: false });
    } catch (e) {
      throw new FileError('unreadable', { name: file.name, cause: e });
    }
    return newRecord('map', `${baseName(file.name)}.geojson`, text, { origin: 'import', importedFrom: file.name });
  }
  if (probe.convert === 'pptx') {
    // Imported into a new OpenDocument presentation; the original file is left as it is.
    const [{ readPptx }, { writeOdp }, { prepareDeckImages }] = await Promise.all([
      import('../modules/slides/model/pptx/read'),
      import('../modules/slides/model/odp/write'),
      import('../modules/slides/model/odp/images'),
    ]);
    let bytes;
    try {
      const { deck, title } = readPptx(content);
      bytes = writeOdp(deck, { images: await prepareDeckImages(deck), title: title || baseName(file.name) });
    } catch (e) {
      throw new FileError('unreadable', { name: file.name, cause: e });
    }
    return newRecord('slides', `${baseName(file.name)}.odp`, bytes, { origin: 'import', importedFrom: file.name });
  }
  if (probe.convert) {
    // Imported into a new OpenDocument text; the original file is left as it is.
    const { importAsOdt } = await import('../modules/doc/convert/importDocument');
    let bytes;
    try {
      bytes = await importAsOdt(probe.convert, content);
    } catch (e) {
      throw new FileError('unreadable', { name: file.name, cause: e });
    }
    return newRecord('doc', `${baseName(file.name)}.odt`, bytes, { origin: 'import', importedFrom: file.name });
  }
  if (probe.template) {
    // A template opens as a new, untitled document.
    return newRecord(probe.module, `${baseName(file.name)}.${probe.native || 'odt'}`, content, { origin: 'template', importedFrom: file.name });
  }
  const type = resolveFileType(file.name, probe.binary ? null : content);
  return {
    id: newId(),
    module: type.module,
    name: file.name,
    content,
    ref: kept(ref),
    dirty: false,
    origin: 'file',
    createdAt: now,
    updatedAt: now,
    savedAt: kept(ref) ? now : null,
  };
}

/** Show the open dialog. @returns record or null if cancelled */
export async function pickAndRead() {
  const picked = await diskProvider().open();
  if (!picked) return null;
  return recordFromFile(picked.file, picked.ref);
}

/** Read a dropped file, keeping its handle when the browser exposes one. */
export async function readDropped(file, handlePromise) {
  let ref = null;
  try {
    const handle = await handlePromise;
    if (handle && handle.kind === 'file') ref = { provider: 'localFs', handle };
  } catch {
    /* handle not available: fall back to a detached copy */
  }
  return recordFromFile(file, ref);
}

/** Re-read a file from disk (opening a recent entry). Must run in a user gesture. */
export async function refreshFromDisk(record) {
  if (record.ref?.provider !== 'localFs' || record.dirty) return record;
  const file = await localFs.read(record.ref);
  const content = record.content instanceof Uint8Array ? new Uint8Array(await file.arrayBuffer()) : await file.text();
  return { ...record, content, name: file.name };
}

function blobFor(record) {
  const mime = mimeOf(record.name);
  if (record.content instanceof Uint8Array) return new Blob([record.content], { type: mime });
  return new Blob([record.content ?? ''], { type: `${mime};charset=utf-8` });
}

/**
 * Save in place when possible, otherwise "Save as".
 * @returns updated ref, or null if the user cancelled
 */
export async function save(record) {
  const ref = record.ref;
  if (ref && providers[ref.provider]?.write && ref.provider !== 'download') {
    return providers[ref.provider].write(ref, blobFor(record));
  }
  return saveAs(record);
}

/** Export: save a copy under another format; the document keeps its own file. @returns ref or null */
export function exportFile(name, blob, { mime, ext }) {
  return diskProvider().saveAs(name, blob, { mime, ext });
}

export async function saveAs(record) {
  const ext = extensionOf(record.name);
  return diskProvider().saveAs(record.name, blobFor(record), { mime: mimeOf(record.name), ext });
}
