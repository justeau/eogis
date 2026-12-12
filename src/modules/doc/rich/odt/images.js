/** Images for the .odt file: decoded from the editor's data URIs. */
import { rasterize } from '../../convert/raster';
import { imageSources } from './write';

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/svg+xml': 'svg' };

/**
 * PNG and JPEG are kept; other formats (WebP, which Word cannot read) become PNG or JPEG.
 * @returns Map src → { bytes, mime, ext, width, height }
 */
export async function prepareImages(json) {
  const srcs = [...imageSources(json)];
  const done = await Promise.all(
    srcs.map(async (src) => {
      const img = await rasterize(src);
      return img ? { bytes: img.bytes, mime: img.mime, ext: EXT[img.mime] || img.type, width: img.width, height: img.height } : null;
    })
  );
  const map = new Map();
  srcs.forEach((s, i) => done[i] && map.set(s, done[i]));
  return map;
}
