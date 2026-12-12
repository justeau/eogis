/**
 * Chart.js configuration of a sheet chart. Validated categorical palette, fixed order,
 * light and dark steps; values formatted in the sheet's language.
 */
import {
  Chart,
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  PieController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
  Legend,
  Title,
} from 'chart.js';
import { SERIES_COLORS, chartData } from '../model/chart';
import { colName } from '../model/address';

Chart.register(BarController, BarElement, LineController, LineElement, PointElement, PieController, ArcElement, CategoryScale, LinearScale, Filler, Tooltip, Legend, Title);
export { Chart };

const INK = {
  light: { surface: '#ffffff', text: '#191919', muted: '#666666', grid: '#ececec' },
  dark: { surface: '#171717', text: '#efefef', muted: '#9c9c9c', grid: '#2a2a2a' },
};
const MAX_SLICES = 8; // pie: the rest folds into "Other"

function pieItems(data, otherLabel) {
  const s = data.series[0];
  const items = data.labels.map((label, i) => ({ label, value: s.values[i] })).filter((d) => d.value > 0);
  if (items.length <= MAX_SLICES) return items;
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const rest = sorted.slice(MAX_SLICES - 1).reduce((sum, d) => sum + d.value, 0);
  return [...sorted.slice(0, MAX_SLICES - 1), { label: otherLabel, value: rest, other: true }];
}

/** Data of a chart placed on `sheet`. */
export const dataOf = (sheet, chart, t) => chartData(sheet, chart.range, (c) => t('sheet.chart.column', { col: colName(c) }));

/** @returns Chart.js config, or null when the range has no numbers. */
export function chartConfig(data, chart, { dark = false, lang = 'en', t, print = false }) {
  if (!data) return null;
  const mode = dark && !print ? 'dark' : 'light';
  const ink = INK[mode];
  const colors = SERIES_COLORS[mode];
  const fmt = (v) => (typeof v === 'number' ? v.toLocaleString(lang) : v);
  const type = chart.type;
  let config;
  if (type === 'pie') {
    const items = pieItems(data, t('sheet.chart.other'));
    config = {
      type: 'pie',
      data: {
        labels: items.map((d) => d.label),
        datasets: [{ data: items.map((d) => d.value), backgroundColor: items.map((d, i) => (d.other ? ink.muted : colors[i])), borderColor: ink.surface, borderWidth: 2 }],
      },
      options: {},
    };
  } else {
    const line = type === 'line' || type === 'area';
    const horizontal = type === 'barh';
    const valueAxis = { beginAtZero: !line || type === 'area', grid: { color: ink.grid }, ticks: { color: ink.muted, callback: fmt }, border: { display: false } };
    const catAxis = { grid: { display: false }, ticks: { color: ink.muted, maxRotation: 0, autoSkip: true }, border: { color: ink.grid } };
    config = {
      type: line ? 'line' : 'bar',
      data: {
        labels: data.labels,
        datasets: data.series.map((s, i) => ({
          label: s.name,
          data: s.values,
          backgroundColor: type === 'area' ? `${colors[i]}55` : colors[i],
          borderColor: line ? colors[i] : ink.surface,
          borderWidth: line ? 2 : 1,
          borderRadius: line ? 0 : 4,
          borderSkipped: line ? undefined : 'start',
          maxBarThickness: 40,
          fill: type === 'area' ? 'origin' : false,
          pointRadius: line && data.labels.length <= 40 ? 3 : 0,
          pointHoverRadius: 5,
          pointBorderColor: ink.surface,
          pointBorderWidth: 2,
          spanGaps: true,
          tension: 0,
        })),
      },
      options: {
        indexAxis: horizontal ? 'y' : 'x',
        scales: horizontal ? { y: catAxis, x: valueAxis } : { x: catAxis, y: valueAxis },
        interaction: { mode: 'index', intersect: false },
      },
    };
  }
  const legend = chart.legend !== false && (type === 'pie' || data.series.length > 1);
  config.options = {
    ...config.options,
    responsive: !print,
    maintainAspectRatio: false,
    animation: false,
    devicePixelRatio: print ? 2 : undefined,
    color: ink.text,
    font: { family: 'Inter, system-ui, sans-serif' },
    plugins: {
      title: { display: !!chart.title, text: chart.title, color: ink.text, font: { size: 14, weight: '600' } },
      legend: { display: legend, position: 'bottom', labels: { color: ink.text, boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 2 } },
      tooltip: { enabled: !print, callbacks: { label: (ctx) => ` ${ctx.dataset.label ? `${ctx.dataset.label} : ` : `${ctx.label} : `}${fmt(ctx.parsed?.y ?? ctx.parsed?.x ?? ctx.parsed)}` } },
    },
  };
  // Surface behind the image (PNG export, print).
  config.plugins = [
    {
      id: 'surface',
      beforeDraw: (c) => {
        const { ctx } = c;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = ink.surface;
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.restore();
      },
    },
  ];
  return config;
}

/** PNG data URL of a chart (print, export), drawn off screen. */
export function chartImage(data, chart, opts) {
  const config = chartConfig(data, chart, { ...opts, print: true });
  if (!config) return null;
  const canvas = document.createElement('canvas');
  canvas.width = chart.w;
  canvas.height = chart.h;
  canvas.style.width = `${chart.w}px`;
  canvas.style.height = `${chart.h}px`;
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:-10000px;top:0;width:${chart.w}px;height:${chart.h}px`;
  box.appendChild(canvas);
  document.body.appendChild(box);
  const c = new Chart(canvas, config);
  const url = c.toBase64Image('image/png');
  c.destroy();
  box.remove();
  return url;
}
