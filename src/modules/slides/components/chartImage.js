/** Picture of a slide chart (drawn once per content and size, with the spreadsheet's chart style). */

// Chart.js is only downloaded once a deck shows a chart (most decks have none).
let charts = null;
let loading = null;
export const chartsLoaded = () => charts !== null;
export function loadCharts() {
  loading ??= import('../../sheet/charts/chartConfig').then((m) => {
    charts = m;
  });
  return loading;
}

const cache = new Map();
const OTHER = { fr: 'Autres', en: 'Other' };

function luminance(hex) {
  const h = String(hex || '#ffffff').replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @returns PNG data URL, or null (no numbers, no DOM, or Chart.js not loaded yet: see loadCharts) */
export function chartPng(o, theme) {
  if (typeof document === 'undefined') return null;
  if (!charts) {
    loadCharts();
    return null;
  }
  const lang = document.documentElement.lang || 'en';
  const dark = luminance(theme?.colors?.bg) < 0.35;
  const w = Math.max(40, Math.round(o.w));
  const h = Math.max(40, Math.round(o.h));
  const key = JSON.stringify([o.chart, o.labels, o.series, w, h, dark, lang]);
  if (cache.has(key)) return cache.get(key);
  const data = { labels: o.labels.map(String), series: o.series.map((s) => ({ name: s.name, values: s.values.map((v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))) })) };
  let url = null;
  try {
    url = charts.chartImage(data, { type: o.chart?.kind || 'bar', title: o.chart?.title || '', legend: o.chart?.legend !== false, w, h }, { dark, lang, t: () => OTHER[lang.slice(0, 2)] || OTHER.en });
  } catch (e) {
    console.error(e);
  }
  if (cache.size > 200) cache.clear();
  cache.set(key, url);
  return url;
}
