import { useEffect, useRef } from 'react';
import OlMap from 'ol/Map';
import View from 'ol/View';
import Overlay from 'ol/Overlay';
import Collection from 'ol/Collection';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import GeoJSON from 'ol/format/GeoJSON';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import { Attribution, ScaleLine, Zoom } from 'ol/control';
import { Draw, Modify, defaults as defaultInteractions } from 'ol/interaction';
import { fromLonLat } from 'ol/proj';
import { createEmpty, extend, isEmpty } from 'ol/extent';
import { unByKey } from 'ol/Observable';
import 'ol/ol.css';
import { useT } from '../../../i18n/I18nProvider';
import { useMapStore } from '../mapStore';
import { createBasemapLayer, resolveBasemap } from '../basemaps';
import { featureStyle, sketchStyle, symbolStyle } from '../olStyles';
import { geometryKind, roundGeometry } from '../model/geojson';
import { resolveStyle } from '../model/simplestyle';
import { buildThematic } from '../model/thematic';
import { areaOf, formatArea, formatLength, lengthOf } from '../model/measure';
import { mapHandle } from '../mapHandle';
import { isPhone } from '../../../ui/useIsPhone';

const fmt = new GeoJSON({ featureProjection: 'EPSG:3857', dataProjection: 'EPSG:4326' });
const readGeom = (g) => (g ? fmt.readGeometry(g) : null);
const writeGeom = (g) => roundGeometry(fmt.writeGeometryObject(g));
// Drawn objects get explicit colors (written in the file, so other tools show the same thing).
const NEW_STYLE = {
  point: { 'marker-color': '#257de0' },
  line: { stroke: '#257de0', 'stroke-width': 3 },
  polygon: { stroke: '#257de0', 'stroke-width': 2, fill: '#257de0', 'fill-opacity': 0.25 },
};
const DRAW_TYPES = { point: 'Point', text: 'Point', line: 'LineString', polygon: 'Polygon', 'measure-line': 'LineString', 'measure-area': 'Polygon' };

/** Interior point of a polygon (the largest part of a multipolygon), for proportional symbols. */
function anchorOf(geom) {
  if (!geom) return null;
  const type = geom.getType();
  if (type === 'Point') return geom.getCoordinates();
  if (type === 'Polygon') return geom.getInteriorPoint().getCoordinates().slice(0, 2);
  if (type === 'MultiPolygon') {
    let best = null;
    let area = -1;
    for (const p of geom.getPolygons()) {
      const a = p.getArea();
      if (a > area) {
        area = a;
        best = p;
      }
    }
    return best?.getInteriorPoint().getCoordinates().slice(0, 2) ?? null;
  }
  const e = geom.getExtent();
  return [(e[0] + e[2]) / 2, (e[1] + e[3]) / 2];
}

export function MapView({ dark, onTextPoint }) {
  const { t, language } = useT();
  const targetRef = useRef(null);
  const tipRef = useRef(null);
  const measureRef = useRef(null);
  const ctx = useRef({}); // OpenLayers objects, stable across renders

  // ---- Create the map once ----
  useEffect(() => {
    const source = new VectorSource();
    const symbols = new VectorSource();
    const measure = new VectorSource();
    const c = ctx.current;
    c.source = source;
    c.symbols = symbols;
    c.byUid = new Map();
    c.thematic = null;
    c.selected = null;

    const kindOf = (f) => f.get('kind');
    c.layer = new VectorLayer({
      source,
      style: (f) =>
        featureStyle(f.get('ref').properties || {}, kindOf(f), {
          selected: f.get('uid') === c.selected,
          themeColor: c.thematic?.mode === 'choropleth' ? c.thematic.colorOf(f.get('uid')) : null,
        }),
      properties: { name: 'features' },
      zIndex: 10,
    });
    c.symbolLayer = new VectorLayer({
      source: symbols,
      style: (f) => symbolStyle(f.get('radius'), f.get('uid') === c.selected),
      zIndex: 11,
    });
    c.measureLayer = new VectorLayer({ source: measure, style: sketchStyle, zIndex: 20 });
    c.measure = measure;

    const map = new OlMap({
      target: targetRef.current,
      layers: [c.layer, c.symbolLayer, c.measureLayer],
      controls: [new Zoom({ zoomInTipLabel: t('map.zoom-in'), zoomOutTipLabel: t('map.zoom-out') }), new ScaleLine(), new Attribution({ collapsible: false })],
      interactions: defaultInteractions({ doubleClickZoom: true }),
      view: new View({ center: fromLonLat([2.4, 46.6]), zoom: language === 'fr' ? 5 : 2, maxZoom: 21 }),
    });
    c.map = map;
    mapHandle.map = map;
    mapHandle.ctx = c;

    c.tip = new Overlay({ element: tipRef.current, offset: [12, 0], positioning: 'center-left' });
    c.measureTip = new Overlay({ element: measureRef.current, offset: [0, -14], positioning: 'bottom-center', stopEvent: false });
    map.addOverlay(c.tip);
    map.addOverlay(c.measureTip);

    // Hover: pointer cursor and title tooltip.
    map.on('pointermove', (e) => {
      if (e.dragging) return;
      const hit = map.forEachFeatureAtPixel(e.pixel, (f) => f, { layerFilter: (l) => l === c.layer || l === c.symbolLayer, hitTolerance: 4 });
      const tool = useMapStore.getState().tool;
      map.getTargetElement().style.cursor = hit && tool === 'select' ? 'pointer' : tool === 'select' ? '' : 'crosshair';
      const uid = hit?.get('uid');
      const it = uid && c.byUid.get(uid)?.get('ref');
      const title = it?.properties?.title;
      const th = c.thematic;
      const value = th && uid ? th.valueOf(uid) : null;
      const text = [title, th && value != null ? `${th.legend.attribute} : ${value.toLocaleString(language)}` : null].filter(Boolean).join(' · ');
      const photo = it ? resolveStyle(it.properties).photo : '';
      if ((text || photo) && tool === 'select') {
        const tip = tipRef.current;
        tip.textContent = '';
        if (photo) {
          const img = document.createElement('img');
          img.src = photo;
          img.alt = '';
          tip.append(img);
        }
        if (text) tip.append(text);
        c.tip.setPosition(e.coordinate);
      } else c.tip.setPosition(undefined);
    });

    // Selection
    map.on('singleclick', (e) => {
      if (useMapStore.getState().tool !== 'select') return;
      const hit = map.forEachFeatureAtPixel(e.pixel, (f) => f, { layerFilter: (l) => l === c.layer || l === c.symbolLayer, hitTolerance: 4 });
      const st = useMapStore.getState();
      st.select(hit ? hit.get('uid') : null);
      // Phones show a small card for the tapped object first (its Style button opens the panel).
      if (hit && !st.panel && !isPhone()) st.setPanel('style');
    });

    // Initial view: the one saved in the file, otherwise the data.
    const { initialView } = useMapStore.getState();
    if (initialView?.center) {
      map.getView().setCenter(fromLonLat(initialView.center));
      map.getView().setZoom(initialView.zoom ?? 5);
    } else c.fitOnLoad = true;

    return () => {
      map.setTarget(undefined);
      mapHandle.map = null;
      mapHandle.ctx = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Basemap ----
  const basemap = useMapStore((s) => s.basemap);
  useEffect(() => {
    const c = ctx.current;
    const id = resolveBasemap(basemap, dark);
    if (c.baseLayer) c.map.removeLayer(c.baseLayer);
    c.baseLayer = createBasemapLayer(id);
    if (c.baseLayer) {
      c.baseLayer.setZIndex(0);
      c.map.addLayer(c.baseLayer);
    }
    targetRef.current.dataset.basemap = id;
  }, [basemap, dark]);

  // ---- Features: incremental sync from the store ----
  const items = useMapStore((s) => s.items);
  const thematicSettings = useMapStore((s) => s.thematic);
  const selected = useMapStore((s) => s.selected);
  useEffect(() => {
    const c = ctx.current;
    const seen = new Set();
    const added = [];
    for (const { uid, feature } of items) {
      seen.add(uid);
      const olf = c.byUid.get(uid);
      if (!olf) {
        const f = new Feature({ geometry: readGeom(feature.geometry) });
        f.setProperties({ uid, ref: feature, kind: geometryKind(feature.geometry) });
        c.byUid.set(uid, f);
        added.push(f);
      } else if (olf.get('ref') !== feature) {
        if (olf.get('ref').geometry !== feature.geometry) olf.setGeometry(readGeom(feature.geometry));
        olf.setProperties({ ref: feature, kind: geometryKind(feature.geometry) });
      }
    }
    for (const [uid, olf] of c.byUid) {
      if (!seen.has(uid)) {
        c.source.removeFeature(olf);
        c.byUid.delete(uid);
      }
    }
    if (added.length) c.source.addFeatures(added);
    if (c.fitOnLoad) {
      c.fitOnLoad = false;
      const ext = c.source.getExtent();
      if (!isEmpty(ext) && Number.isFinite(ext[0])) c.map.getView().fit(ext, { padding: [40, 40, 40, 40], maxZoom: 16 });
    }
  }, [items]);

  // ---- Thematic layer ----
  useEffect(() => {
    const c = ctx.current;
    c.thematic = thematicSettings?.attribute ? buildThematic(items, thematicSettings) : null;
    mapHandle.thematic = c.thematic;
    c.symbols.clear();
    if (c.thematic?.mode === 'proportional') {
      const pts = [];
      for (const { uid } of items) {
        const r = c.thematic.radiusOf(uid);
        const anchor = r > 0 ? anchorOf(c.byUid.get(uid)?.getGeometry()) : null;
        if (anchor) {
          const f = new Feature({ geometry: new Point(anchor) });
          f.setProperties({ uid, radius: r });
          pts.push(f);
        }
      }
      c.symbols.addFeatures(pts);
    }
    c.layer.changed();
  }, [items, thematicSettings]);

  // ---- Selection: highlight + vertex editing ----
  useEffect(() => {
    const c = ctx.current;
    c.selected = selected;
    c.layer.changed();
    c.symbolLayer.changed();
    if (c.modify) {
      c.map.removeInteraction(c.modify);
      c.modify = null;
    }
    const olf = selected && c.byUid.get(selected);
    if (olf) {
      c.modify = new Modify({ features: new Collection([olf]), pixelTolerance: 8 });
      c.modify.on('modifyend', () => {
        const uid = olf.get('uid');
        const geometry = writeGeom(olf.getGeometry());
        // Keep the OL geometry: the store update must not re-read it.
        useMapStore.getState().setGeometry(uid, geometry);
      });
      c.map.addInteraction(c.modify);
    }
  }, [selected, items]);

  // ---- Tools: drawing and measuring ----
  const tool = useMapStore((s) => s.tool);
  useEffect(() => {
    const c = ctx.current;
    c.measure.clear();
    c.measureTip.setPosition(undefined);
    if (c.draw) {
      c.map.removeInteraction(c.draw);
      c.draw = null;
    }
    const type = DRAW_TYPES[tool];
    if (!type) return undefined;
    const measuring = tool.startsWith('measure');
    const draw = new Draw({ type, style: sketchStyle, source: measuring ? c.measure : undefined, stopClick: true });
    c.draw = draw;
    let listener = null;
    draw.on('drawstart', (e) => {
      if (!measuring) return;
      c.measure.clear();
      listener = e.feature.getGeometry().on('change', (ev) => {
        const g = ev.target;
        const isArea = g.getType() === 'Polygon';
        measureRef.current.textContent = isArea ? formatArea(areaOf(g), language) : formatLength(lengthOf(g), language);
        c.measureTip.setPosition(isArea ? g.getInteriorPoint().getCoordinates() : g.getLastCoordinate());
      });
    });
    draw.on('drawend', (e) => {
      if (listener) unByKey(listener);
      if (measuring) return; // the shape stays visible until the tool changes
      const geometry = writeGeom(e.feature.getGeometry());
      if (tool === 'text') {
        onTextPoint(geometry);
        return;
      }
      const st = useMapStore.getState();
      st.setTool('select');
      st.add([{ type: 'Feature', properties: NEW_STYLE[tool] || {}, geometry }]);
    });
    c.map.addInteraction(draw);
    c.map.getTargetElement().style.cursor = 'crosshair';
    return () => {
      if (listener) unByKey(listener);
    };
  }, [tool, language, onTextPoint]);

  // ---- Keyboard: Escape, Delete, undo/redo ----
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"], dialog')) return;
      const st = useMapStore.getState();
      const c = ctx.current;
      if (e.key === 'Escape') {
        if (c.draw && st.tool !== 'select') {
          if (c.draw.getActive()) c.draw.abortDrawing();
          st.setTool('select');
        } else st.select(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && st.selected) {
        e.preventDefault();
        st.remove(st.selected);
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          st.undo();
        } else if ((k === 'z' && e.shiftKey) || k === 'y') {
          e.preventDefault();
          st.redo();
        }
      } else if (e.key === 'Enter' && c.draw?.getActive()) c.draw.finishDrawing();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="map-view relative h-full w-full">
      <div ref={targetRef} className="absolute inset-0" />
      <div ref={tipRef} className="map-tip" />
      <div ref={measureRef} className="map-measure" />
    </div>
  );
}

/** Extent (EPSG:3857) of all features. */
export function featuresExtent() {
  const c = mapHandle.ctx;
  if (!c) return null;
  const ext = createEmpty();
  c.source.getFeatures().forEach((f) => extend(ext, f.getGeometry().getExtent()));
  return isEmpty(ext) ? null : ext;
}
