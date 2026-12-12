/** Library icons on the map: as a point symbol, or as a new point. */
import { toLonLat } from 'ol/proj';
import { openMedia } from '../media/mediaStore';
import { useMapStore } from './mapStore';
import { mapHandle } from './mapHandle';

export const MAP_MEDIA_SETS = ['icons', 'emoji', 'color'];

/** English name of a library item ("dog"): written as the waypoint symbol of GPX exports. */
export const iconName = (m) => m.item?.name || String(m.id || '').split('/').pop() || undefined;

/** Adds a point with a library icon at [lon, lat] (the map centre when not given). */
export function addIconPoint(m, lonLat) {
  const map = mapHandle.map;
  const at = lonLat || (map && toLonLat(map.getView().getCenter()));
  if (!at) return;
  const coordinates = at.map((v) => Math.round(v * 1e6) / 1e6);
  useMapStore.getState().add([{ type: 'Feature', properties: { title: m.label, 'eogis-icon': m.template, 'eogis-icon-name': iconName(m) }, geometry: { type: 'Point', coordinates } }]);
}

/**
 * Toolbar button: the chosen icon goes on the selected point, or on a new point in the
 * middle of the map. The panel stays open to add more.
 */
export function pickMapIcon(title) {
  openMedia(
    (m) => {
      const st = useMapStore.getState();
      const sel = st.items.find((i) => i.uid === st.selected);
      if (sel && sel.feature.geometry?.type === 'Point' && sel.feature.properties?.['eogis-text'] !== true) st.setProps(sel.uid, { 'eogis-icon': m.template, 'eogis-icon-name': iconName(m), 'marker-symbol': undefined });
      else addIconPoint(m);
    },
    { sets: MAP_MEDIA_SETS, title, sizes: false, target: 'map' }
  );
}

/** Drop of a library item on the map (event from the map container). */
export function dropIconOnMap(e, m) {
  const map = mapHandle.map;
  if (!map) return false;
  addIconPoint(m, toLonLat(map.getEventCoordinate(e.nativeEvent || e)));
  return true;
}
