/** Pictures of the .odp file: PNG and JPEG kept, other formats (WebP…) converted; chart previews. */
import { rasterize } from '../../../doc/convert/raster';
import { deckImageSources } from './write';
import { flatObjects, themeOf } from '../deck';
import { chartPng, loadCharts } from '../../components/chartImage';

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg' };

function fromDataUrl(src) {
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(src || '');
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return { bytes, mime: m[1], ext: EXT[m[1]] || 'png' };
}

/** @returns Map src → { bytes, mime, ext } (and `chart:<id>` → chart picture) */
export async function prepareDeckImages(deck) {
  const map = new Map();
  await Promise.all(
    deckImageSources(deck).map(async (src) => {
      if (/^data:image\/(png|jpeg);/.test(src)) return;
      const img = await rasterize(src);
      if (img) map.set(src, { bytes: img.bytes, mime: img.mime, ext: EXT[img.mime] || img.type });
    })
  );
  const theme = themeOf(deck);
  if (deck.slides.some((s) => flatObjects(s.objects).some((o) => o.type === 'chart')) || deck.masters.some((m) => flatObjects(m.objects).some((o) => o.type === 'chart'))) await loadCharts();
  for (const list of [...deck.slides.map((s) => s.objects), ...deck.masters.map((m) => m.objects)]) {
    for (const o of flatObjects(list)) {
      if (o.type !== 'chart') continue;
      const png = fromDataUrl(chartPng(o, theme));
      if (png) map.set(`chart:${o.id}`, png);
    }
  }
  return map;
}
