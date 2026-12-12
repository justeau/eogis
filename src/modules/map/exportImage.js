/**
 * PNG export of the map as shown: basemap, features, thematic legend and attribution.
 */
import { mapHandle } from './mapHandle';
import { resolveStyle, rgba } from './model/simplestyle';
import { useMapStore } from './mapStore';
import { NO_DATA } from './model/thematic';
import { SYMBOL_COLOR } from './olStyles';

const strip = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html;
  return d.textContent.replace(/\s+/g, ' ').trim();
};

function drawLegend(ctx, legend, { x, y, dpr, format, noDataLabel, dark }) {
  ctx.save();
  ctx.scale(dpr, dpr);
  const pad = 10;
  const lineH = 18;
  ctx.font = '12px Inter, system-ui, sans-serif';
  const rows = legend.mode === 'proportional' ? legend.items.map((it) => format(it.value)) : legend.items.map((it) => `${format(it.from)} – ${format(it.to)}`);
  if (legend.mode !== 'proportional' && legend.noData > 0) rows.push(noDataLabel);
  const R = legend.mode === 'proportional' ? legend.items[0]?.radius || 0 : 0;
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  const titleW = ctx.measureText(legend.attribute).width;
  ctx.font = '12px Inter, system-ui, sans-serif';
  const textW = Math.max(...rows.map((r) => ctx.measureText(r).width), 0);
  const w = Math.max(titleW, (legend.mode === 'proportional' ? 2 * R + 14 : 28) + textW) + pad * 2;
  const h = pad * 2 + lineH + (legend.mode === 'proportional' ? 2 * R + 4 : rows.length * lineH);
  const top = y / dpr - h;
  ctx.fillStyle = dark ? 'rgba(23,23,23,0.92)' : 'rgba(255,255,255,0.92)';
  ctx.fillRect(x / dpr, top, w, h);
  ctx.fillStyle = dark ? '#efefef' : '#191919';
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  ctx.fillText(legend.attribute, x / dpr + pad, top + pad + 12);
  ctx.font = '12px Inter, system-ui, sans-serif';
  const y0 = top + pad + lineH;
  if (legend.mode === 'proportional') {
    legend.items.forEach((it, i) => {
      const cy = y0 + 2 + 2 * R - it.radius;
      ctx.beginPath();
      ctx.arc(x / dpr + pad + R, cy, it.radius, 0, Math.PI * 2);
      ctx.fillStyle = rgba(SYMBOL_COLOR, 0.25);
      ctx.fill();
      ctx.strokeStyle = SYMBOL_COLOR;
      ctx.stroke();
      ctx.fillStyle = dark ? '#efefef' : '#191919';
      ctx.fillText(rows[i], x / dpr + pad + 2 * R + 14, cy - it.radius + 4);
    });
  } else {
    rows.forEach((label, i) => {
      const color = i < legend.items.length ? legend.items[i].color : NO_DATA;
      ctx.fillStyle = color;
      ctx.fillRect(x / dpr + pad, y0 + i * lineH + 3, 20, 12);
      ctx.fillStyle = dark ? '#efefef' : '#191919';
      ctx.fillText(label, x / dpr + pad + 28, y0 + i * lineH + 13);
    });
  }
  ctx.restore();
}

/** @returns {Promise<Blob>} PNG by default; `type`/`quality` for WebP, `pixelRatio` to fix the resolution. */
export function exportPng({ format, noDataLabel, photoLabel = 'Photos:', dark, type = 'image/png', quality, pixelRatio }) {
  const map = mapHandle.map;
  return new Promise((resolve, reject) => {
    map.once('rendercomplete', () => {
      try {
        const size = map.getSize();
        const dpr = pixelRatio || window.devicePixelRatio || 1;
        const out = document.createElement('canvas');
        out.width = Math.round(size[0] * dpr);
        out.height = Math.round(size[1] * dpr);
        const ctx = out.getContext('2d');
        ctx.fillStyle = dark ? '#171717' : '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
        map.getViewport().querySelectorAll('.ol-layer canvas, canvas.ol-layer').forEach((canvas) => {
          if (canvas.width === 0) return;
          const layer = canvas.parentNode;
          const opacity = layer.style.opacity || canvas.style.opacity;
          ctx.globalAlpha = opacity === '' ? 1 : Number(opacity);
          const m = canvas.style.transform.match(/^matrix\(([^(]*)\)$/);
          const matrix = m ? m[1].split(',').map(Number) : [parseFloat(canvas.style.width) / canvas.width, 0, 0, parseFloat(canvas.style.height) / canvas.height, 0, 0];
          ctx.setTransform(matrix[0] * dpr, matrix[1], matrix[2], matrix[3] * dpr, matrix[4] * dpr, matrix[5] * dpr);
          ctx.drawImage(canvas, 0, 0);
        });
        ctx.globalAlpha = 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const legend = mapHandle.thematic?.legend;
        if (legend) drawLegend(ctx, legend, { x: 12 * dpr, y: out.height - 28 * dpr, dpr, format, noDataLabel, dark });
        // Attribution (required by ODbL / Etalab)
        const attributions = [...map.getViewport().querySelectorAll('.ol-attribution li')].map((li) => strip(li.innerHTML)).filter(Boolean);
        // Credits of the photos shown on the map (their licence asks for it).
        const photos = useMapStore.getState().items.map((it) => resolveStyle(it.feature.properties)).filter((s) => s.photoShow && s.photo && s.photoCredit);
        const credits = [...new Set(photos.map((s) => s.photoCredit))];
        if (credits.length) attributions.push(`${photoLabel} ${credits.slice(0, 3).join(' ; ')}${credits.length > 3 ? ' …' : ''}`);
        const text = [...new Set(attributions)].join(' · ');
        if (text) {
          ctx.font = `${11 * dpr}px Inter, system-ui, sans-serif`;
          const w = ctx.measureText(text).width + 12 * dpr;
          ctx.fillStyle = dark ? 'rgba(23,23,23,0.85)' : 'rgba(255,255,255,0.85)';
          ctx.fillRect(out.width - w, out.height - 18 * dpr, w, 18 * dpr);
          ctx.fillStyle = dark ? '#cfcfcf' : '#333333';
          ctx.fillText(text, out.width - w + 6 * dpr, out.height - 5 * dpr);
        }
        out.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), type, quality);
      } catch (e) {
        reject(e);
      }
    });
    map.renderSync();
  });
}
