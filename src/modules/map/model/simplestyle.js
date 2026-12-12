/**
 * simplestyle-spec 1.1 (https://github.com/mapbox/simplestyle-spec), as read by
 * GitHub, geojson.io and uMap. Missing members take the spec defaults.
 */

export const DEFAULTS = {
  'marker-color': '#7e7e7e',
  'marker-size': 'medium',
  stroke: '#555555',
  'stroke-width': 2,
  'stroke-opacity': 1,
  fill: '#555555',
  'fill-opacity': 0.6,
};

/** Colors offered in the style panel (distinct, readable on light and dark basemaps). */
export const SWATCHES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647', '#555555', '#111111'];

export const MARKER_RADIUS = { small: 5, medium: 7, large: 10 };

/** Radius of the disc behind a library icon, per marker size. */
export const ICON_RADIUS = { small: 10, medium: 14, large: 20 };
export const MAX_ICON = 60000;
/** Photo attached to a point (data URL of a small JPEG copy). */
export const MAX_PHOTO = 250000;
const PHOTO = /^data:image\/(jpeg|png|webp);base64,/;

/** "#abc" → "#aabbcc"; anything unreadable → fallback. */
export function normalizeColor(value, fallback) {
  if (typeof value !== 'string') return fallback;
  let s = value.trim();
  if (!s.startsWith('#')) s = `#${s}`;
  if (/^#[0-9a-f]{3}$/i.test(s)) s = `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : fallback;
}

const num = (v, fallback, min, max) => {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Resolved style of a feature's properties. */
export function resolveStyle(props = {}) {
  return {
    markerColor: normalizeColor(props['marker-color'], DEFAULTS['marker-color']),
    markerSize: MARKER_RADIUS[props['marker-size']] ? props['marker-size'] : 'medium',
    markerSymbol: typeof props['marker-symbol'] === 'string' ? [...props['marker-symbol']].slice(0, 2).join('') : '',
    // Library icon (EoGIS extension, ignored by other tools): an SVG document, currentColor = marker colour.
    icon: typeof props['eogis-icon'] === 'string' && props['eogis-icon'].startsWith('<svg') && props['eogis-icon'].length <= MAX_ICON ? props['eogis-icon'] : '',
    // Photo attached to a point (EoGIS extension): shown when hovering, in the style panel, and on the map if asked.
    photo: typeof props['eogis-photo'] === 'string' && PHOTO.test(props['eogis-photo']) && props['eogis-photo'].length <= MAX_PHOTO ? props['eogis-photo'] : '',
    photoCredit: typeof props['eogis-photo-credit'] === 'string' ? props['eogis-photo-credit'].slice(0, 400) : '',
    photoLink: typeof props['eogis-photo-link'] === 'string' && /^https:\/\//.test(props['eogis-photo-link']) ? props['eogis-photo-link'] : '',
    photoShow: props['eogis-photo-show'] === true,
    stroke: normalizeColor(props.stroke, DEFAULTS.stroke),
    strokeWidth: num(props['stroke-width'], DEFAULTS['stroke-width'], 0, 50),
    strokeOpacity: num(props['stroke-opacity'], DEFAULTS['stroke-opacity'], 0, 1),
    fill: normalizeColor(props.fill, DEFAULTS.fill),
    fillOpacity: num(props['fill-opacity'], DEFAULTS['fill-opacity'], 0, 1),
    title: props.title == null ? '' : String(props.title),
    label: props['eogis-label'] === true,
  };
}

export function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Best text color (dark or white) on a background. */
export function contrastText(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#111111' : '#ffffff';
}
