import { getArea, getLength } from 'ol/sphere';

/** Geodesic length (m) / area (m²) of an OpenLayers geometry in EPSG:3857. */
export const lengthOf = (geom) => getLength(geom);
export const areaOf = (geom) => getArea(geom);

export function formatLength(m, lang) {
  const nf = (n, d) => n.toLocaleString(lang, { maximumFractionDigits: d });
  return m >= 1000 ? `${nf(m / 1000, m >= 100000 ? 0 : 2)} km` : `${nf(m, 0)} m`;
}

export function formatArea(m2, lang) {
  const nf = (n, d) => n.toLocaleString(lang, { maximumFractionDigits: d });
  if (m2 >= 1e6) return `${nf(m2 / 1e6, m2 >= 1e8 ? 0 : 2)} km²`;
  if (m2 >= 1e4) return `${nf(m2 / 1e4, 2)} ha`;
  return `${nf(m2, 0)} m²`;
}
