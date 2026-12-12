/**
 * File extension → module routing.
 * `binary: true` formats are kept as bytes; with a `milestone` they are not supported yet;
 * `convert` formats are imported into a new document of the module's native format.
 */
export const FILE_TYPES = {
  md: { module: 'doc', mime: 'text/markdown' },
  markdown: { module: 'doc', mime: 'text/markdown' },
  txt: { module: 'doc', mime: 'text/plain' },
  odt: { module: 'doc', binary: true, mime: 'application/vnd.oasis.opendocument.text' },
  // A template opens as a new document (see files.recordFromFile).
  ott: { module: 'doc', binary: true, template: true, mime: 'application/vnd.oasis.opendocument.text-template' },
  // Converted to a new .odt document when opened (the original is not modified).
  docx: { module: 'doc', binary: true, convert: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  html: { module: 'doc', convert: 'html', mime: 'text/html' },
  htm: { module: 'doc', convert: 'html', mime: 'text/html' },
  csv: { module: 'sheet', mime: 'text/csv' },
  tsv: { module: 'sheet', mime: 'text/tab-separated-values' },
  xlsx: { module: 'sheet', binary: true, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  ods: { module: 'sheet', binary: true, mime: 'application/vnd.oasis.opendocument.spreadsheet' },
  ots: { module: 'sheet', binary: true, template: true, native: 'ods', mime: 'application/vnd.oasis.opendocument.spreadsheet-template' },
  odp: { module: 'slides', binary: true, mime: 'application/vnd.oasis.opendocument.presentation' },
  otp: { module: 'slides', binary: true, template: true, native: 'odp', mime: 'application/vnd.oasis.opendocument.presentation-template' },
  // PowerPoint: converted to a new .odp presentation when opened.
  pptx: { module: 'slides', binary: true, convert: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  geojson: { module: 'map', mime: 'application/geo+json' },
  json: { module: 'map', mime: 'application/json' },
  kml: { module: 'map', mime: 'application/vnd.google-earth.kml+xml' },
  gpx: { module: 'map', mime: 'application/gpx+xml' },
  // Zipped KML with its pictures: imported into a new .geojson map.
  kmz: { module: 'map', binary: true, convert: 'kmz', mime: 'application/vnd.google-earth.kmz' },
};

export function extensionOf(name = '') {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}

export function baseName(name = '') {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

/** A Markdown file is a presentation when its YAML frontmatter declares `eogis: slides` or `marp: true`. */
export function isSlidesMarkdown(text = '') {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return false;
  return /^\s*(eogis:\s*slides|marp:\s*true)\s*$/m.test(m[1]);
}

/**
 * Decide which module opens a file.
 * @returns {{ module: string, ext: string, binary?: boolean, milestone?: string } | null}
 */
export function resolveFileType(name, text) {
  const ext = extensionOf(name);
  const type = FILE_TYPES[ext];
  if (!type) return null;
  if (type.module === 'doc' && (ext === 'md' || ext === 'markdown') && text != null && isSlidesMarkdown(text)) {
    return { ...type, module: 'slides', ext };
  }
  return { ...type, ext };
}

/** Value for the `accept` attribute / showOpenFilePicker types. */
export const ACCEPT_ALL = Object.keys(FILE_TYPES).map((e) => `.${e}`).join(',');

export const mimeOf = (name) => FILE_TYPES[extensionOf(name)]?.mime || 'application/octet-stream';
