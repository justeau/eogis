/** OpenLayers styles from simplestyle properties, selection and thematic settings. */
import { Circle, Fill, Icon, Stroke, Style, Text } from 'ol/style';
import { svgDataUrl } from '../media/library';
import { ICON_RADIUS, MARKER_RADIUS, contrastText, resolveStyle, rgba } from './model/simplestyle';

const SELECT = '#1f9a5a';
const HALO = 'rgba(255,255,255,0.95)';
const FONT = '600 12px Inter, system-ui, sans-serif';
const cache = new Map();

const memo = (key, make) => {
  let s = cache.get(key);
  if (!s) {
    if (cache.size > 5000) cache.clear();
    s = make();
    cache.set(key, s);
  }
  return s;
};

const label = (text, offsetY = 0, color = '#111111') =>
  new Text({
    text,
    font: FONT,
    offsetY,
    fill: new Fill({ color }),
    stroke: new Stroke({ color: HALO, width: 3 }),
    overflow: true,
  });

/** Data URL of a library icon in a colour (currentColor replaced). */
// An explicit pixel size: without it, browsers give an SVG with only a viewBox no natural size,
// and OpenLayers cannot scale it.
export const iconUrl = (svg, color) => svgDataUrl(svg.replace(/currentColor/g, color).replace(/^<svg(?![^>]*\swidth=)/, '<svg width="64" height="64"'));

/**
 * @param props feature properties
 * @param kind 'point' | 'line' | 'polygon'
 * @param opts { selected, themeColor }
 */
export function featureStyle(props, kind, { selected = false, themeColor = null } = {}) {
  const s = resolveStyle(props);
  const showTitle = (s.label || props['eogis-text'] === true) && s.title;
  const key = `${kind}|${selected}|${themeColor}|${s.markerColor}|${s.markerSize}|${s.markerSymbol}|${s.icon}|${s.stroke}|${s.strokeWidth}|${s.strokeOpacity}|${s.fill}|${s.fillOpacity}|${showTitle ? s.title : ''}|${props['eogis-text'] === true}|${s.photoShow && s.photo ? s.photo.length + s.photo.slice(-24) : ''}`;
  return memo(key, () => {
    if (kind === 'point') {
      if (props['eogis-text'] === true) {
        return [
          new Style({
            text: new Text({
              text: s.title || '…',
              font: '600 15px Inter, system-ui, sans-serif',
              fill: new Fill({ color: s.markerColor === '#7e7e7e' ? '#111111' : s.markerColor }),
              stroke: new Stroke({ color: selected ? SELECT : HALO, width: selected ? 4 : 3 }),
              overflow: true,
            }),
          }),
        ];
      }
      const color = themeColor || s.markerColor;
      const styles = s.icon ? iconStyles(s, color, selected) : markerStyles(s, color, selected);
      const r = s.icon ? ICON_RADIUS[s.markerSize] : MARKER_RADIUS[s.markerSize];
      if (s.photoShow && s.photo) {
        // The attached photo above the point (its copy carries a white frame).
        styles.push(new Style({ image: new Icon({ src: s.photo, width: PHOTO_WIDTH, anchor: [0.5, 1], displacement: [0, r + 6] }), zIndex: selected ? 11 : 4 }));
        if (showTitle) styles.push(new Style({ text: label(s.title, r + 14), zIndex: 3 }));
      } else if (showTitle) styles.push(new Style({ text: label(s.title, -(r + 12)), zIndex: 3 }));
      return styles;
    }
    return lineOrPolygon(s, kind, { selected, themeColor, showTitle });
  });
}

const PHOTO_WIDTH = 120;

/** Library icon on a white disc ringed with the marker colour: readable on any basemap. */
function iconStyles(s, color, selected) {
  const R = ICON_RADIUS[s.markerSize];
  return [
    new Style({
      image: new Circle({ radius: R + (selected ? 2 : 0), fill: new Fill({ color: '#ffffff' }), stroke: new Stroke({ color: selected ? SELECT : color, width: selected ? 3 : 2 }) }),
      zIndex: selected ? 10 : 2,
    }),
    new Style({ image: new Icon({ src: iconUrl(s.icon, color), width: Math.round(R * 1.3), height: Math.round(R * 1.3) }), zIndex: selected ? 10 : 2 }),
  ];
}

function markerStyles(s, color, selected) {
  const r = MARKER_RADIUS[s.markerSize];
  return [
    new Style({
      image: new Circle({
        radius: r + (selected ? 2 : 0),
        fill: new Fill({ color }),
        stroke: new Stroke({ color: selected ? SELECT : '#ffffff', width: selected ? 3 : 2 }),
      }),
      text: s.markerSymbol ? new Text({ text: s.markerSymbol, font: `700 ${Math.round(r * 1.3)}px Inter, system-ui, sans-serif`, fill: new Fill({ color: contrastText(color) }) }) : undefined,
      zIndex: selected ? 10 : 2,
    }),
  ];
}

// A multi-part area is labelled once, inside its largest part (OpenLayers would label every part).
const labelPoints = new WeakMap();
function labelGeometry(feature) {
  const g = feature.getGeometry();
  if (g?.getType() !== 'MultiPolygon') return g;
  const known = labelPoints.get(g);
  if (known && known.rev === g.getRevision()) return known.point;
  let best = null;
  let area = -1;
  for (const poly of g.getPolygons()) {
    const a = poly.getArea();
    if (a > area) [best, area] = [poly, a];
  }
  const point = best ? best.getInteriorPoint() : g;
  labelPoints.set(g, { rev: g.getRevision(), point });
  return point;
}

function lineOrPolygon(s, kind, { selected, themeColor, showTitle }) {
  const strokeColor = themeColor && kind === 'polygon' ? 'rgba(255,255,255,0.9)' : themeColor && kind === 'line' ? themeColor : s.stroke;
  const width = themeColor && kind === 'polygon' ? 1 : s.strokeWidth;
  const styles = [];
  if (selected) styles.push(new Style({ stroke: new Stroke({ color: SELECT, width: width + 6 }), zIndex: 9 }));
  styles.push(
    new Style({
      fill: kind === 'polygon' ? new Fill({ color: themeColor ? rgba(themeColor, 0.85) : rgba(s.fill, s.fillOpacity) }) : undefined,
      stroke: width > 0 ? new Stroke({ color: strokeColor.startsWith('#') ? rgba(strokeColor, s.strokeOpacity) : strokeColor, width }) : undefined,
      text: showTitle && kind !== 'polygon' ? label(s.title) : undefined,
      zIndex: selected ? 10 : 1,
    })
  );
  if (showTitle && kind === 'polygon') styles.push(new Style({ geometry: labelGeometry, text: label(s.title), zIndex: 3 }));
  return styles;
}

export const SYMBOL_COLOR = '#257de0';

/** Proportional circle. Big circles are drawn behind small ones. */
export function symbolStyle(radius, selected = false) {
  return memo(`sym|${Math.round(radius * 2)}|${selected}`, () =>
    new Style({
      image: new Circle({
        radius,
        fill: new Fill({ color: rgba(SYMBOL_COLOR, 0.7) }),
        stroke: new Stroke({ color: selected ? SELECT : '#ffffff', width: selected ? 3 : 1.5 }),
      }),
      zIndex: 1000 - Math.round(radius),
    })
  );
}

/** Style of the sketch while drawing or measuring. */
export const sketchStyle = new Style({
  fill: new Fill({ color: 'rgba(31,154,90,0.15)' }),
  stroke: new Stroke({ color: SELECT, width: 2, lineDash: [6, 4] }),
  image: new Circle({ radius: 5, fill: new Fill({ color: SELECT }), stroke: new Stroke({ color: '#fff', width: 2 }) }),
});
