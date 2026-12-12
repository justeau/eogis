/** Points drawn as on the map (disc, ring, icon or symbol), as PNG pictures for KMZ files. */
import { ICON_RADIUS, MARKER_RADIUS, contrastText } from './model/simplestyle';
import { iconUrl } from './olStyles';

const SCALE = 2; // drawn at twice the size: sharp when viewers enlarge it

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });

/** @returns {Promise<Uint8Array|null>} */
export async function renderPoint(s, color) {
  try {
    const R = s.icon ? ICON_RADIUS[s.markerSize] : MARKER_RADIUS[s.markerSize];
    const size = (2 * R + 4) * SCALE;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    const c = size / SCALE / 2;
    ctx.beginPath();
    ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.fillStyle = s.icon ? '#ffffff' : color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = s.icon ? color : '#ffffff';
    ctx.stroke();
    if (s.icon) {
      const img = await loadImage(iconUrl(s.icon, color));
      const w = Math.round(R * 1.3);
      ctx.drawImage(img, c - w / 2, c - w / 2, w, w);
    } else if (s.markerSymbol) {
      ctx.fillStyle = contrastText(color);
      ctx.font = `700 ${Math.round(R * 1.3)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.markerSymbol, c, c + 0.5);
    }
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch {
    return null;
  }
}
