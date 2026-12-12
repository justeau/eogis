/**
 * Styles for KML and GPX written from a map, and KMZ packages (KML with its pictures).
 *
 * OpenLayers writes the geometry and the attributes; these functions then add, in the
 * document it wrote, what other tools need to show the map as EoGIS does: KML styles
 * (colours, widths, icons, labels), photos in the point balloons, GPX descriptions.
 * The EoGIS properties stay in ExtendedData, so a file opened again in EoGIS keeps everything.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { ICON_RADIUS, MARKER_RADIUS, resolveStyle } from './simplestyle';

/** "#rrggbb" + opacity → KML "aabbggrr". */
export function kmlColor(hex, opacity = 1) {
  const h = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex.slice(1).toLowerCase() : '7e7e7e';
  const a = Math.round(Math.max(0, Math.min(1, Number(opacity) || 0)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${a}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`;
}

const kindOf = (geometry) => {
  const t = geometry?.type || '';
  return t.includes('Polygon') ? 'polygon' : t.includes('LineString') ? 'line' : t.includes('Point') ? 'point' : '';
};

/** Pixel diameter of a point as drawn on the map (disc and ring). */
export const pointDiameter = (s) => 2 * (s.icon ? ICON_RADIUS[s.markerSize] : MARKER_RADIUS[s.markerSize]) + 4;

/** Key of the picture of a point: same look, same file. */
export const pointKey = (s, color) => `${color}|${s.markerSize}|${s.icon ? s.icon : `sym:${s.markerSymbol}`}`;

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function builder(doc) {
  const NS = doc.documentElement.namespaceURI;
  const el = (name, ...kids) => {
    const e = doc.createElementNS(NS, name);
    for (const k of kids) e.append(typeof k === 'string' || typeof k === 'number' ? doc.createTextNode(String(k)) : k);
    return e;
  };
  const child = (parent, name) => [...parent.children].find((c) => c.localName === name) || null;
  return { NS, el, child };
}

/**
 * Adds a <Style> to each placemark of a KML written by OpenLayers (same order as `items`).
 * @param opts.themeColorOf (uid) → colour of the thematic map, or null
 * @param opts.iconHref (style, colour) → path of the point's picture in a KMZ, or null (plain KML)
 * @param opts.photoHref (photo data URL) → path of the photo in a KMZ, or null (plain KML)
 */
export function styleKml(text, items, { themeColorOf = null, iconHref = null, photoHref = null } = {}) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return text;
  const { NS, el, child } = builder(doc);
  const placemarks = [...doc.getElementsByTagNameNS(NS, 'Placemark')];
  if (placemarks.length !== items.length) return text;

  placemarks.forEach((pm, i) => {
    const { feature, uid } = items[i];
    const props = feature.properties || {};
    const s = resolveStyle(props);
    const kind = kindOf(feature.geometry);
    const theme = themeColorOf ? themeColorOf(uid) : null;
    const style = el('Style');

    if (kind === 'point' && props['eogis-text'] === true) {
      // Text on the map: the label alone.
      style.append(el('IconStyle', el('scale', 0)), el('LabelStyle', el('color', kmlColor(s.markerColor === '#7e7e7e' ? '#111111' : s.markerColor)), el('scale', 1.2)));
    } else if (kind === 'point') {
      const color = theme || s.markerColor;
      const href = iconHref ? iconHref(s, color) : null;
      const icon = el('IconStyle');
      if (href) {
        // The picture already has its colours; scale 1 = 32 px in KML viewers.
        icon.append(el('scale', +(pointDiameter(s) / 32).toFixed(2)), el('Icon', el('href', href)));
        const hot = el('hotSpot');
        for (const [k, v] of [['x', '0.5'], ['y', '0.5'], ['xunits', 'fraction'], ['yunits', 'fraction']]) hot.setAttribute(k, v);
        icon.append(hot);
      } else {
        // Plain KML: the viewer's own marker, in the point's colour.
        icon.append(el('color', kmlColor(color)), el('scale', { small: 0.8, medium: 1, large: 1.3 }[s.markerSize]));
      }
      style.append(icon, el('LabelStyle', el('scale', s.label ? 1 : 0)));
    } else if (kind === 'line') {
      style.append(el('LineStyle', el('color', kmlColor(theme || s.stroke, theme ? 1 : s.strokeOpacity)), el('width', s.strokeWidth)));
    } else if (kind === 'polygon') {
      const width = theme ? 1 : s.strokeWidth;
      style.append(
        el('LineStyle', el('color', theme ? 'e6ffffff' : kmlColor(s.stroke, s.strokeOpacity)), el('width', width)),
        el('PolyStyle', el('color', theme ? kmlColor(theme, 0.85) : kmlColor(s.fill, s.fillOpacity)), ...(width > 0 ? [] : [el('outline', 0)]))
      );
    }
    if (!style.children.length) return;

    // Photo of a point (KMZ): shown in the balloon, with its credit; its data stays a file.
    const photo = kind === 'point' && s.photo && photoHref ? photoHref(s.photo) : null;
    if (photo) {
      let desc = child(pm, 'description');
      const text0 = desc?.textContent || '';
      const credit = s.photoCredit ? (s.photoLink ? `<a href="${escapeHtml(s.photoLink)}">${escapeHtml(s.photoCredit)}</a>` : escapeHtml(s.photoCredit)) : '';
      const html = `${text0 ? `<p>${escapeHtml(text0).replace(/\n/g, '<br/>')}</p>` : ''}<p><img src="${photo}" width="320"/>${credit ? `<br/><small>${credit}</small>` : ''}</p>`;
      if (!desc) {
        desc = el('description');
        const name = child(pm, 'name');
        pm.insertBefore(desc, name ? name.nextSibling : pm.firstChild);
      }
      desc.textContent = '';
      desc.append(doc.createCDATASection(html));
      const data = child(pm, 'ExtendedData');
      const d = data && [...data.children].find((c) => c.getAttribute('name') === 'eogis-photo');
      if (d) {
        d.setAttribute('name', 'eogis-photo-file');
        d.textContent = '';
        d.append(el('value', photo));
      }
    }

    // KML order: name, description… then the style, then ExtendedData and the geometry.
    const before = child(pm, 'ExtendedData') || [...pm.children].find((c) => /^(Point|LineString|LinearRing|Polygon|MultiGeometry)$/.test(c.localName)) || null;
    pm.insertBefore(style, before);
  });
  return new XMLSerializer().serializeToString(doc);
}

const GPX_KINDS = /^(Point|LineString|MultiLineString)$/;

/** GPX written by OpenLayers → with descriptions, waypoint symbols and EoGIS as creator. */
export function styleGpx(text, items) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return text;
  const { el, child } = builder(doc);
  doc.documentElement.setAttribute('creator', 'EoGIS');
  const nodes = [...doc.documentElement.children].filter((c) => /^(wpt|rte|trk)$/.test(c.localName));
  const kept = items.filter((i) => GPX_KINDS.test(i.feature.geometry?.type || ''));
  if (nodes.length !== kept.length) return new XMLSerializer().serializeToString(doc);
  nodes.forEach((node, i) => {
    const props = kept[i].feature.properties || {};
    const after = (names) => names.map((n) => child(node, n)).filter(Boolean).pop() || null;
    const insertAfter = (e, ref) => node.insertBefore(e, ref ? ref.nextSibling : node.firstChild);
    if (props.description != null && String(props.description).trim() && !child(node, 'desc')) {
      insertAfter(el('desc', String(props.description)), after(['ele', 'time', 'magvar', 'geoidheight', 'name', 'cmt']));
    }
    // Waypoint symbol: the name of the library icon (GPS units show it when they know it).
    const sym = typeof props['eogis-icon-name'] === 'string' ? props['eogis-icon-name'].slice(0, 60) : '';
    if (node.localName === 'wpt' && sym && !child(node, 'sym')) insertAfter(el('sym', sym), after(['ele', 'time', 'magvar', 'geoidheight', 'name', 'cmt', 'desc', 'src', 'link']));
  });
  return new XMLSerializer().serializeToString(doc);
}

/** "data:image/jpeg;base64,…" → { bytes, ext } */
function dataUrlBytes(url) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.*)$/s.exec(url || '');
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return { bytes, ext: m[1] === 'jpeg' ? 'jpg' : m[1] };
}

/**
 * KMZ: doc.kml with the pictures of the points (icons/) and the photos (photos/).
 * @param writeKml (opts) → KML text written with styleKml(…, opts)
 * @param renderPoint async (style, colour) → PNG bytes of the point as drawn on the map
 */
export async function buildKmz(items, { writeKml, renderPoint, themeColorOf = null }) {
  const files = {};
  const icons = new Map(); // key → path
  const photos = new Map(); // data URL → path
  for (const { feature, uid } of items) {
    const props = feature.properties || {};
    if (kindOf(feature.geometry) !== 'point' || props['eogis-text'] === true) continue;
    const s = resolveStyle(props);
    const color = (themeColorOf && themeColorOf(uid)) || s.markerColor;
    const key = pointKey(s, color);
    if (!icons.has(key)) {
      const png = await renderPoint(s, color);
      if (png) {
        const path = `icons/point-${icons.size + 1}.png`;
        files[path] = png;
        icons.set(key, path);
      } else icons.set(key, null);
    }
    if (s.photo && !photos.has(s.photo)) {
      const p = dataUrlBytes(s.photo);
      if (p) {
        const path = `photos/photo-${photos.size + 1}.${p.ext}`;
        files[path] = p.bytes;
        photos.set(s.photo, path);
      }
    }
  }
  const kml = await writeKml({
    themeColorOf,
    iconHref: (s, color) => icons.get(pointKey(s, color)) || null,
    photoHref: (url) => photos.get(url) || null,
  });
  // doc.kml first: viewers read the first .kml of the archive.
  return zipSync({ 'doc.kml': strToU8(kml), ...files }, { level: 6 });
}

/** KMZ bytes → { kml, photo(path) → data URL or null } */
export function openKmz(bytes) {
  const files = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  const names = Object.keys(files);
  const main = names.find((n) => n.toLowerCase() === 'doc.kml') || names.find((n) => n.toLowerCase().endsWith('.kml'));
  if (!main) throw new Error('no-kml');
  const photo = (path) => {
    const b = files[path];
    const ext = path.split('.').pop().toLowerCase();
    const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext];
    if (!b || !mime) return null;
    let bin = '';
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return `data:${mime};base64,${btoa(bin)}`;
  };
  return { kml: strFromU8(files[main]), photo };
}
