/**
 * Images are embedded in the Markdown file as data URIs so a .md stays self-contained.
 * Raster images are downscaled to MAX_SIDE px and re-encoded (WebP, else JPEG/PNG) to keep files small.
 */
export const MAX_SIDE = 1600;
const QUALITY = 0.85;

const readAsDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

const toBlob = (canvas, type) => new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));

export async function imageFileToDataUrl(file) {
  // Keep vectors and animations as they are.
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return readAsDataUrl(file);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  let blob = await toBlob(canvas, 'image/webp');
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, file.type === 'image/png' ? 'image/png' : 'image/jpeg');
  // Never make an image heavier than the original.
  if (scale === 1 && blob.size >= file.size) return readAsDataUrl(file);
  return readAsDataUrl(blob);
}

export const isImageFile = (f) => f && /^image\//.test(f.type);

/** Opens the file picker for one image. @returns File or null */
export function pickImage() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/**
 * Pasted HTML may reference remote images: loading them would contact third parties
 * (and the CSP blocks them anyway). Drop them, keep everything else.
 */
export function stripRemoteImages(html) {
  if (!/<img/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('img').forEach((img) => {
    if (!/^data:image\//.test(img.getAttribute('src') || '')) img.remove();
  });
  return doc.body.innerHTML;
}
