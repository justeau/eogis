/**
 * The editable data of a map block: its GeoJSON (with the `eogis` map state),
 * compressed (deflate) and base64-encoded, so it fits in an HTML comment.
 */
export const MAX_PAYLOAD = 1024 * 1024; // compressed + base64, as stored in the file

async function pipe(bytes, stream) {
  const out = new Response(new Response(bytes).body.pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const fromBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** @returns base64 string */
export async function packMap(geojsonText) {
  return toBase64(await pipe(new TextEncoder().encode(geojsonText), new CompressionStream('deflate')));
}

/** @returns GeoJSON text */
export async function unpackMap(b64) {
  return new TextDecoder().decode(await pipe(fromBase64(b64), new DecompressionStream('deflate')));
}
