/** An existing map (GeoJSON text) turned into the data of a map block. */
import { parseGeoJson, serializeGeoJson } from '../map/model/geojson';
import { MAX_PAYLOAD, packMap } from './mapPayload';
import { useEmbedStore } from './embedStore';

/** @returns {{ data: string, alt: string }} throws if the text is not a map, or too large to embed. */
export async function existingMapAttrs(text, name = '') {
  const doc = parseGeoJson(text); // throws GeoJsonError
  const data = await packMap(serializeGeoJson({ ...doc, compact: true }));
  if (data.length > MAX_PAYLOAD) throw new Error('too-large');
  return { data, alt: String(name).replace(/\.(geo)?json$/i, '') };
}

/** Opens the picker; open(attrs) then starts the map editor on the chosen map. */
export const chooseExistingMap = (open) => useEmbedStore.getState().pickMap(open);
