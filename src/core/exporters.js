/**
 * Export formats offered by the open editor (File › Export…).
 * An exporter: { id, label, hint?, ext, mime, run: async () => Blob } or { id, label, hint?, print: true }.
 */
import { create } from 'zustand';

export const useExportStore = create(() => ({ exporters: [] }));

/** @returns unregister function */
export function registerExporters(list) {
  useExportStore.setState({ exporters: list });
  return () => {
    if (useExportStore.getState().exporters === list) useExportStore.setState({ exporters: [] });
  };
}

/** Mime types of exported files. */
export const EXPORT_MIME = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  html: 'text/html',
  csv: 'text/csv',
  kml: 'application/vnd.google-earth.kml+xml',
  kmz: 'application/vnd.google-earth.kmz',
  gpx: 'application/gpx+xml',
  png: 'image/png',
  geojson: 'application/geo+json',
};
