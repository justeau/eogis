/**
 * Images for office formats: Word and PowerPoint do not read WebP (the format EoGIS stores),
 * so embedded images are converted to PNG (with transparency) or JPEG.
 */
const cache = new Map();
const SVG_MIN_SIDE = 1024;

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });

function hasAlpha(ctx, w, h) {
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < data.length; i += 4 * 7) if (data[i] < 255) return true;
  return false;
}

/**
 * @returns {Promise<{ bytes: Uint8Array, type: 'png' | 'jpg', mime, width, height } | null>} null if unreadable
 */
export async function rasterize(src) {
  if (!src) return null;
  if (cache.has(src)) return cache.get(src);
  const job = (async () => {
    try {
      const img = await loadImage(src);
      const width = img.naturalWidth || 800;
      const height = img.naturalHeight || 600;
      // Vectors (library icons are 64–256 px) are drawn larger so the picture stays sharp when
      // printed or enlarged; width and height stay the display size.
      const k = /^data:image\/svg\+xml/.test(src) ? Math.min(8, Math.max(1, SVG_MIN_SIDE / Math.max(width, height))) : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * k);
      canvas.height = Math.round(height * k);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const alpha = hasAlpha(ctx, canvas.width, canvas.height);
      const mime = alpha ? 'image/png' : 'image/jpeg';
      const blob = await new Promise((r) => canvas.toBlob(r, mime, 0.9));
      return { bytes: new Uint8Array(await blob.arrayBuffer()), type: alpha ? 'png' : 'jpg', mime, width, height };
    } catch {
      return null;
    }
  })();
  cache.set(src, job);
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return job;
}

/** Fit (w, h) into a box, keeping the ratio. */
export function fit(w, h, maxW, maxH = Infinity) {
  const s = Math.min(1, maxW / w, maxH / h);
  return { width: Math.round(w * s), height: Math.round(h * s) };
}

/** All image sources of a TipTap JSON document (images and map blocks). */
export function imageSources(node, out = new Set()) {
  if ((node.type === 'image' || node.type === 'eogisMap') && node.attrs?.src) out.add(node.attrs.src);
  node.content?.forEach((c) => imageSources(c, out));
  return out;
}

/** @returns Map src → rasterized image */
export async function rasterizeAll(json) {
  const srcs = [...imageSources(json)];
  const done = await Promise.all(srcs.map(rasterize));
  return new Map(srcs.map((s, i) => [s, done[i]]));
}

/**
 * Bytes of an SVG data URL (null for other images). OpenDocument files keep the SVG itself,
 * followed by a PNG copy for applications that cannot draw SVG (ODF 1.2+, as LibreOffice does).
 */
export function svgBytes(src) {
  const m = /^data:image\/svg\+xml(;charset=[^;,]+)?(;base64)?,(.*)$/s.exec(src || '');
  if (!m) return null;
  if (!m[2]) return new TextEncoder().encode(decodeURIComponent(m[3]));
  const bin = atob(m[3]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}
