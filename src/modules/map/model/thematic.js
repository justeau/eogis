/**
 * Thematic maps: choropleth (classes of color) and proportional symbols.
 * Palettes: ColorBrewer 2.0 (Apache-2.0), Cynthia Brewer, Penn State.
 */
import { toNumber } from './geojson';

export const PALETTES = {
  blues: { type: 'sequential', colors: {
      3: ['#deebf7', '#9ecae1', '#3182bd'],
      4: ['#eff3ff', '#bdd7e7', '#6baed6', '#2171b5'],
      5: ['#eff3ff', '#bdd7e7', '#6baed6', '#3182bd', '#08519c'],
      6: ['#eff3ff', '#c6dbef', '#9ecae1', '#6baed6', '#3182bd', '#08519c'],
      7: ['#eff3ff', '#c6dbef', '#9ecae1', '#6baed6', '#4292c6', '#2171b5', '#084594'],
  } },
  greens: { type: 'sequential', colors: {
      3: ['#e5f5e0', '#a1d99b', '#31a354'],
      4: ['#edf8e9', '#bae4b3', '#74c476', '#238b45'],
      5: ['#edf8e9', '#bae4b3', '#74c476', '#31a354', '#006d2c'],
      6: ['#edf8e9', '#c7e9c0', '#a1d99b', '#74c476', '#31a354', '#006d2c'],
      7: ['#edf8e9', '#c7e9c0', '#a1d99b', '#74c476', '#41ab5d', '#238b45', '#005a32'],
  } },
  reds: { type: 'sequential', colors: {
      3: ['#fee0d2', '#fc9272', '#de2d26'],
      4: ['#fee5d9', '#fcae91', '#fb6a4a', '#cb181d'],
      5: ['#fee5d9', '#fcae91', '#fb6a4a', '#de2d26', '#a50f15'],
      6: ['#fee5d9', '#fcbba1', '#fc9272', '#fb6a4a', '#de2d26', '#a50f15'],
      7: ['#fee5d9', '#fcbba1', '#fc9272', '#fb6a4a', '#ef3b2c', '#cb181d', '#99000d'],
  } },
  oranges: { type: 'sequential', colors: {
      3: ['#fee6ce', '#fdae6b', '#e6550d'],
      4: ['#feedde', '#fdbe85', '#fd8d3c', '#d94701'],
      5: ['#feedde', '#fdbe85', '#fd8d3c', '#e6550d', '#a63603'],
      6: ['#feedde', '#fdd0a2', '#fdae6b', '#fd8d3c', '#e6550d', '#a63603'],
      7: ['#feedde', '#fdd0a2', '#fdae6b', '#fd8d3c', '#f16913', '#d94801', '#8c2d04'],
  } },
  purples: { type: 'sequential', colors: {
      3: ['#efedf5', '#bcbddc', '#756bb1'],
      4: ['#f2f0f7', '#cbc9e2', '#9e9ac8', '#6a51a3'],
      5: ['#f2f0f7', '#cbc9e2', '#9e9ac8', '#756bb1', '#54278f'],
      6: ['#f2f0f7', '#dadaeb', '#bcbddc', '#9e9ac8', '#756bb1', '#54278f'],
      7: ['#f2f0f7', '#dadaeb', '#bcbddc', '#9e9ac8', '#807dba', '#6a51a3', '#4a1486'],
  } },
  rdBu: { type: 'diverging', colors: {
      3: ['#ef8a62', '#f7f7f7', '#67a9cf'],
      4: ['#ca0020', '#f4a582', '#92c5de', '#0571b0'],
      5: ['#ca0020', '#f4a582', '#f7f7f7', '#92c5de', '#0571b0'],
      6: ['#b2182b', '#ef8a62', '#fddbc7', '#d1e5f0', '#67a9cf', '#2166ac'],
      7: ['#b2182b', '#ef8a62', '#fddbc7', '#f7f7f7', '#d1e5f0', '#67a9cf', '#2166ac'],
  } },
  brBG: { type: 'diverging', colors: {
      3: ['#d8b365', '#f5f5f5', '#5ab4ac'],
      4: ['#a6611a', '#dfc27d', '#80cdc1', '#018571'],
      5: ['#a6611a', '#dfc27d', '#f5f5f5', '#80cdc1', '#018571'],
      6: ['#8c510a', '#d8b365', '#f6e8c3', '#c7eae5', '#5ab4ac', '#01665e'],
      7: ['#8c510a', '#d8b365', '#f6e8c3', '#f5f5f5', '#c7eae5', '#5ab4ac', '#01665e'],
  } },
};

export const METHODS = ['quantiles', 'equal-intervals', 'natural-breaks'];
export const NO_DATA = '#bdbdbd';
const JENKS_SAMPLE = 1000; // Jenks is O(n²·k): classify a regular sample of large datasets

export const paletteColors = (id, n) => (PALETTES[id] || PALETTES.blues).colors[n] || PALETTES.blues.colors[5];

const finite = (values) => values.filter((v) => v != null && Number.isFinite(v));

export function equalIntervals(values, k) {
  const v = finite(values);
  if (!v.length) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const x of v) {
    if (x < min) min = x;
    if (x > max) max = x;
  }
  if (min === max) return [max];
  const ints = v.every(Number.isInteger);
  const breaks = [];
  for (let i = 1; i < k; i += 1) {
    let b = min + ((max - min) * i) / k;
    if (ints) b = Math.round(b);
    if (breaks[breaks.length - 1] !== b) breaks.push(b);
  }
  return breaks;
}

export function quantiles(values, k) {
  const s = finite(values).sort((a, b) => a - b);
  if (!s.length) return [];
  if (s[0] === s[s.length - 1]) return [s[0]];
  const breaks = [];
  for (let i = 1; i < k; i += 1) {
    const b = s[Math.min(Math.floor((i / k) * s.length), s.length - 1)];
    if (breaks[breaks.length - 1] !== b) breaks.push(b);
  }
  return breaks;
}

export function naturalBreaks(values, k) {
  let s = [...new Set(finite(values))].sort((a, b) => a - b);
  if (!s.length) return [];
  if (s.length <= k) return s.slice(1);
  if (s.length > JENKS_SAMPLE) {
    const step = (s.length - 1) / (JENKS_SAMPLE - 1);
    s = Array.from({ length: JENKS_SAMPLE }, (_, i) => s[Math.round(i * step)]);
  }
  const n = s.length;
  const lower = Array.from({ length: n + 1 }, () => new Float64Array(k + 1));
  const variance = Array.from({ length: n + 1 }, () => new Float64Array(k + 1).fill(Infinity));
  for (let j = 1; j <= k; j += 1) {
    lower[1][j] = 1;
    variance[1][j] = 0;
  }
  for (let l = 2; l <= n; l += 1) {
    let sum = 0;
    let sumSq = 0;
    for (let m = 1; m <= l; m += 1) {
      const lo = l - m + 1;
      const val = s[lo - 1];
      sum += val;
      sumSq += val * val;
      const v = sumSq - (sum * sum) / m;
      if (lo > 1) {
        for (let j = 2; j <= k; j += 1) {
          const c = variance[lo - 1][j - 1] + v;
          if (c < variance[l][j]) {
            lower[l][j] = lo;
            variance[l][j] = c;
          }
        }
      }
    }
    lower[l][1] = 1;
    variance[l][1] = sumSq - (sum * sum) / l;
  }
  const breaks = [];
  let kk = n;
  for (let j = k; j >= 2; j -= 1) {
    const id = lower[kk][j] - 1;
    breaks.unshift(s[id]);
    kk = lower[kk][j] - 1;
  }
  return breaks;
}

const FNS = { 'equal-intervals': equalIntervals, quantiles, 'natural-breaks': naturalBreaks };

/** N-1 upper bounds; falls back to equal intervals when a method finds too few distinct breaks. */
export function classify(values, method, k) {
  const breaks = (FNS[method] || quantiles)(values, k);
  if (breaks.length < k - 1) {
    const eq = equalIntervals(values, k);
    if (eq.length > breaks.length) return eq;
  }
  return breaks;
}

/** Class of a value: [min, b1], (b1, b2], …, (bN, max]. -1 for no data. */
export function classIndex(value, breaks) {
  if (value == null || !Number.isFinite(value)) return -1;
  for (let i = 0; i < breaks.length; i += 1) if (value <= breaks[i]) return i;
  return breaks.length;
}

/** Flannery's perceptual scaling for circle areas. */
export const FLANNERY = 0.5716;
export const MAX_RADIUS = 36;
export const MIN_RADIUS = 3;

export function proportionalRadius(value, max) {
  if (!(value > 0) || !(max > 0)) return 0;
  return Math.max(MIN_RADIUS, MAX_RADIUS * (value / max) ** FLANNERY);
}

function niceRound(v) {
  if (v <= 0) return 0;
  const mag = 10 ** Math.floor(Math.log10(v));
  return Math.round(v / mag) * mag;
}

/**
 * Compute a thematic layer.
 * settings: { attribute, mode: 'choropleth' | 'proportional', method, classes, palette }
 * @returns {{ valueOf(item) → number|null, colorOf(item), radiusOf(item), legend }}
 */
export function buildThematic(items, settings) {
  const { attribute, mode = 'choropleth', method = 'quantiles', classes = 5, palette = 'blues' } = settings;
  const values = new Map();
  let min = Infinity;
  let max = -Infinity;
  let count = 0;
  for (const it of items) {
    const v = toNumber(it.feature.properties?.[attribute]);
    values.set(it.uid, v);
    if (v != null) {
      count += 1;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  const noData = items.length - count;
  if (mode === 'proportional') {
    const refs = [...new Set([max, niceRound((max * 2) / 3), niceRound(max / 3)].filter((v) => v > 0 && v <= max))].sort((a, b) => b - a);
    return {
      mode,
      valueOf: (uid) => values.get(uid),
      radiusOf: (uid) => proportionalRadius(values.get(uid), max),
      legend: { mode, attribute, items: refs.map((value) => ({ value, radius: proportionalRadius(value, max) })), noData, min, max },
    };
  }
  const k = Math.max(3, Math.min(7, classes));
  const breaks = count ? classify([...values.values()], method, k) : [];
  const colors = paletteColors(palette, breaks.length + 1 >= 3 ? breaks.length + 1 : k).slice(0, breaks.length + 1);
  const legendItems = colors.map((color, i) => ({
    color,
    from: i === 0 ? min : breaks[i - 1],
    to: i === breaks.length ? max : breaks[i],
  }));
  return {
    mode,
    valueOf: (uid) => values.get(uid),
    colorOf: (uid) => {
      const i = classIndex(values.get(uid), breaks);
      return i < 0 ? NO_DATA : colors[Math.min(i, colors.length - 1)];
    },
    legend: { mode, attribute, items: legendItems, noData, min, max },
  };
}
