/**
 * Opening and saving workbooks, whatever the format: .ods/.ots (native), .xlsx, .csv/.tsv.
 */
import { readOds } from './ods/read';
import { writeOds } from './ods/write';
import { readXlsx, writeXlsx } from './xlsx';
import { isPicture } from './placed';

/** Zip whose "mimetype" entry says OpenDocument spreadsheet (or holds a content.xml). */
function isOds(bytes) {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
  if (head.includes('application/vnd.oasis.opendocument.spreadsheet')) return true;
  return !head.includes('[Content_Types].xml') && head.includes('mimetype');
}

/** @returns Promise<{ book, title }> */
export async function readSpreadsheet(bytes) {
  return isOds(bytes) ? readOds(bytes) : readXlsx(bytes);
}

/** @param bookType 'ods' | 'xlsx' — @returns Promise<Uint8Array> */
export async function writeSpreadsheet(book, bookType, opts = {}) {
  return (bookType === 'xlsx' ? writeXlsx : writeOds)(book, { ...opts, images: opts.images ?? (await prepareSheetImages(book)) });
}

/** PNG copies of the SVG and WebP pictures placed on the sheets (browser only: drawing needs a canvas). */
export async function prepareSheetImages(book) {
  if (typeof document === 'undefined') return null;
  const srcs = new Set();
  for (const s of book.sheets) for (const o of s.charts) if (isPicture(o) && /^data:image\/(svg\+xml|webp)/.test(o.src || '')) srcs.add(o.src);
  if (!srcs.size) return null;
  const { rasterize } = await import('../../doc/convert/raster');
  const map = new Map();
  await Promise.all(
    [...srcs].map(async (src) => {
      const img = await rasterize(src);
      if (img) map.set(src, { bytes: img.bytes, mime: img.mime, ext: img.type });
    })
  );
  return map;
}

/** First sheet as rows of raw text and its book (embedded tables). */
export async function firstSheet(bytes) {
  const { book } = await readSpreadsheet(bytes);
  return book.sheets[0];
}
