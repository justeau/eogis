/**
 * Built-in functions (canonical English names, as in Excel and OpenFormula). Each receives
 * its argument ASTs, the context and `ev` so IF / IFERROR / IFS can evaluate lazily.
 * ctx: the sheet the formula lives in ({ value(r, c), rowCount, lang, now(), cur }).
 */
import { err, isError, todaySerial, parseNumber, parseDate, parseTime, dateToSerial, serialToDate, formatCode } from '../values';
import { Range, compare, toBool, toNumber, toText } from './evaluate';

// ---- Argument helpers ----

/**
 * Values of all arguments, flattened. Mirrors Excel: inside ranges only numbers count
 * for numeric functions; direct arguments are coerced ("3" + TRUE are numbers).
 */
function* flat(args, ctx, ev) {
  for (const a of args) {
    const v = ev(a);
    if (v instanceof Range) for (const x of v.values(ctx)) yield { v: x, fromRange: true };
    else yield { v, fromRange: false };
  }
}

function numbers(args, ctx, ev) {
  const out = [];
  for (const { v, fromRange } of flat(args, ctx, ev)) {
    if (isError(v)) return v;
    if (fromRange) {
      if (typeof v === 'number') out.push(v);
    } else if (v != null) {
      const n = toNumber(v, ctx);
      if (isError(n)) return n;
      out.push(n);
    }
  }
  return out;
}

const withNumbers = (f) => (args, ctx, ev) => {
  const ns = numbers(args, ctx, ev);
  return isError(ns) ? ns : f(ns, ctx);
};

/** A single value: a one-cell range gives its value, a larger one is an error. */
function scalar(v, ctx) {
  if (!(v instanceof Range)) return v;
  if (v.rows === 1 && v.cols === 1) return v.at(ctx, 0, 0);
  return err('#VALUE!');
}

/**
 * Functions with a fixed number of scalar arguments.
 * kinds: string of 'n' (number), 't' (text), 'b' (boolean), 'v' (any value); defaults for optional ones.
 */
function fixed(kinds, min, f, defaults = []) {
  return (args, ctx, ev) => {
    if (args.length < min || args.length > kinds.length) return err('#VALUE!');
    const vals = [];
    for (let i = 0; i < kinds.length; i += 1) {
      const node = args[i];
      if (!node || node.type === 'empty') {
        if (i < min && !node) return err('#VALUE!');
        vals.push(defaults[i] ?? (kinds[i] === 't' ? '' : kinds[i] === 'b' ? false : kinds[i] === 'n' ? 0 : null));
        continue;
      }
      const v = scalar(ev(node), ctx);
      if (isError(v)) return v;
      const k = kinds[i];
      const x = k === 'n' ? toNumber(v, ctx) : k === 't' ? toText(v, ctx) : k === 'b' ? toBool(v, ctx) : v;
      if (isError(x)) return x;
      vals.push(x);
    }
    return f(...vals, ctx);
  };
}

const rangeArg = (node, ev) => {
  const v = node ? ev(node) : null;
  return v instanceof Range ? v : null;
};

/** Half away from zero, without binary noise: ROUND(2.675, 2) = 2.68. */
function round(n, digits, mode = Math.round) {
  const f = 10 ** digits;
  const x = Number((Math.abs(n) * f).toPrecision(15));
  return (Math.sign(n) * mode(x)) / f;
}

const wildcard = (pattern) =>
  new RegExp(
    `^${pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/~\*/g, '\u0001')
      .replace(/~\?/g, '\u0002')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.')
      .replace(/\u0001/g, '\\*')
      .replace(/\u0002/g, '\\?')}$`,
    'is'
  );

/** COUNTIF/SUMIF criteria: 5, ">10", "<>Nantes", "Nan*". */
function matcher(criteria, ctx) {
  if (typeof criteria === 'number' || typeof criteria === 'boolean') return (v) => compare(v, criteria, ctx) === 0;
  const m = /^(<=|>=|<>|<|>|=)?(.*)$/s.exec(String(criteria ?? ''));
  const op = m[1] || '=';
  const raw = m[2];
  const n = parseNumber(raw, ctx.lang) ?? parseDate(raw, ctx.lang);
  if (n !== null) {
    return (v) => {
      if (typeof v !== 'number') return op === '<>';
      return { '=': v === n, '<>': v !== n, '<': v < n, '>': v > n, '<=': v <= n, '>=': v >= n }[op];
    };
  }
  if (op === '=' || op === '<>') {
    if (raw === '') return (v) => (op === '=' ? v == null || v === '' : v != null && v !== '');
    const re = wildcard(raw);
    return (v) => {
      const hit = re.test(v == null ? '' : typeof v === 'string' ? v : toText(v, ctx));
      return op === '=' ? hit : !hit;
    };
  }
  return (v) => {
    if (typeof v !== 'string') return false;
    const c = compare(v, raw, ctx);
    return { '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[op];
  };
}

/**
 * *IFS functions: for each cell of `target` (or of the first criteria range), whether all
 * criteria match. pairs: [range node, criteria node]*. Calls visit(value) for every hit.
 */
function eachMatching(target, pairs, ctx, ev, visit) {
  const conds = [];
  for (let i = 0; i < pairs.length; i += 2) {
    const range = rangeArg(pairs[i], ev);
    if (!range || !pairs[i + 1]) return err('#VALUE!');
    const crit = scalar(ev(pairs[i + 1]), ctx);
    if (isError(crit)) return crit;
    conds.push({ range, test: matcher(crit, ctx) });
  }
  const shape = target || conds[0].range;
  if (conds.some((c) => c.range.rows !== shape.rows || c.range.cols !== shape.cols)) return err('#VALUE!');
  const last = Math.min(shape.rows, ...conds.map((c) => c.range.lastRow(ctx) - c.range.r1 + 1), target ? target.lastRow(ctx) - target.r1 + 1 : Infinity);
  for (let i = 0; i < last; i += 1) {
    for (let j = 0; j < shape.cols; j += 1) {
      let ok = true;
      for (const c of conds) {
        const v = c.range.at(ctx, i, j);
        if (isError(v) || !c.test(v)) {
          ok = false;
          break;
        }
      }
      if (ok) visit(target ? target.at(ctx, i, j) : null);
    }
  }
  return null;
}

const text1 = (f) => fixed('t', 1, (t, ctx) => f(t, ctx));

const concat = (args, ctx, ev) => {
  let s = '';
  for (const { v } of flat(args, ctx, ev)) {
    const t = toText(v, ctx);
    if (isError(t)) return t;
    s += t;
  }
  return s;
};

const mean = (ns) => ns.reduce((a, b) => a + b, 0) / ns.length;
function variance(ns, sample) {
  if (ns.length < (sample ? 2 : 1)) return err('#DIV/0!');
  const m = mean(ns);
  return ns.reduce((a, b) => a + (b - m) ** 2, 0) / (ns.length - (sample ? 1 : 0));
}

// ---- Dates ----

const ymd = (serial) => {
  const d = serialToDate(Math.floor(serial));
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const dayOfWeek = (serial) => serialToDate(Math.floor(serial)).getUTCDay(); // 0 = Sunday
const timeParts = (serial) => {
  const secs = Math.round((serial - Math.floor(serial)) * 86400) % 86400;
  return { h: Math.floor(secs / 3600), m: Math.floor(secs / 60) % 60, s: secs % 60 };
};
function addMonths(serial, months) {
  const { y, m, d } = ymd(serial);
  const total = y * 12 + (m - 1) + Math.trunc(months);
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return dateToSerial(ny, nm, Math.min(d, lastDay(ny, nm)));
}
function holidaySet(node, ctx, ev) {
  const set = new Set();
  if (!node) return set;
  const v = ev(node);
  if (v instanceof Range) for (const x of v.values(ctx)) typeof x === 'number' && set.add(Math.floor(x));
  else if (typeof v === 'number') set.add(Math.floor(v));
  return set;
}
const isWorkday = (serial, holidays) => {
  const w = dayOfWeek(serial);
  return w !== 0 && w !== 6 && !holidays.has(serial);
};
function isoWeek(serial) {
  const d = serialToDate(Math.floor(serial));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3); // Thursday of the same week
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}

// ---- Lookups ----

/** Values of a one-row or one-column range, in order. */
function vector(range, ctx) {
  const out = [];
  if (range.cols === 1) for (let i = 0; i <= range.lastRow(ctx) - range.r1; i += 1) out.push(range.at(ctx, i, 0));
  else if (range.rows === 1) for (let j = 0; j < range.cols; j += 1) out.push(range.at(ctx, 0, j));
  else return null;
  return out;
}

/** Exact match with wildcards for text (like Excel's lookups). */
function exactIndex(values, key, ctx, wild = true, reverse = false) {
  const re = wild && typeof key === 'string' && /[*?~]/.test(key) ? wildcard(key) : null;
  const order = reverse ? values.map((_, i) => values.length - 1 - i) : values.map((_, i) => i);
  for (const i of order) {
    const v = values[i];
    if (isError(v)) continue;
    if (re ? typeof v === 'string' && re.test(v) : v != null && typeof v === typeof key && compare(v, key, ctx) === 0) return i;
  }
  return -1;
}

/** Sorted lookup: last position whose value is <= key (type 1) or >= key (type -1). */
function approxIndex(values, key, ctx, type = 1) {
  let found = -1;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (v == null || isError(v) || typeof v !== typeof key) continue;
    const c = compare(v, key, ctx);
    if (type > 0 ? c <= 0 : c >= 0) found = i;
    else break;
  }
  return found;
}

/** XLOOKUP / XMATCH matching: 0 exact, -1 exact or next smaller, 1 exact or next larger, 2 wildcard. */
function xIndex(values, key, ctx, mode, search) {
  if (mode === 0 || mode === 2) return exactIndex(values, key, ctx, mode === 2, search < 0);
  const exact = exactIndex(values, key, ctx, false, search < 0);
  if (exact >= 0) return exact;
  let best = -1;
  values.forEach((v, i) => {
    if (v == null || isError(v) || typeof v !== typeof key) return;
    const c = compare(v, key, ctx);
    if ((mode < 0 && c < 0 && (best < 0 || compare(v, values[best], ctx) > 0)) || (mode > 0 && c > 0 && (best < 0 || compare(v, values[best], ctx) < 0))) best = i;
  });
  return best;
}

const lookupKey = (node, ctx, ev) => scalar(ev(node), ctx);

// ---- Finance ----

function fvOf(rate, nper, pmt, pv, type) {
  if (rate === 0) return -(pv + pmt * nper);
  const g = (1 + rate) ** nper;
  return -(pv * g + (pmt * (1 + rate * type) * (g - 1)) / rate);
}
function pmtOf(rate, nper, pv, fv, type) {
  if (nper === 0) return err('#NUM!');
  if (rate === 0) return -(pv + fv) / nper;
  const g = (1 + rate) ** nper;
  return -(rate * (fv + pv * g)) / ((1 + rate * type) * (g - 1));
}
function ipmtOf(rate, per, nper, pv, fv, type) {
  if (per < 1 || per > nper) return err('#NUM!');
  const pmt = pmtOf(rate, nper, pv, fv, type);
  if (isError(pmt)) return pmt;
  if (type === 1) return per === 1 ? 0 : (fvOf(rate, per - 2, pmt, pv, 1) - pmt) * rate;
  return fvOf(rate, per - 1, pmt, pv, 0) * rate;
}

const isNum = (v) => typeof v === 'number';

export const FUNCTIONS = {
  // ---- Aggregates ----
  SUM: withNumbers((ns) => ns.reduce((a, b) => a + b, 0)),
  AVERAGE: withNumbers((ns) => (ns.length ? mean(ns) : err('#DIV/0!'))),
  MIN: withNumbers((ns) => (ns.length ? Math.min(...ns) : 0)),
  MAX: withNumbers((ns) => (ns.length ? Math.max(...ns) : 0)),
  PRODUCT: withNumbers((ns) => (ns.length ? ns.reduce((a, b) => a * b, 1) : 0)),
  MEDIAN: withNumbers((ns) => {
    if (!ns.length) return err('#NUM!');
    const s = [...ns].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }),
  STDEV: withNumbers((ns) => {
    const v = variance(ns, true);
    return isError(v) ? v : Math.sqrt(v);
  }),
  'STDEV.P': withNumbers((ns) => {
    const v = variance(ns, false);
    return isError(v) ? v : Math.sqrt(v);
  }),
  VAR: withNumbers((ns) => variance(ns, true)),
  'VAR.P': withNumbers((ns) => variance(ns, false)),
  COUNT(args, ctx, ev) {
    let n = 0;
    for (const { v, fromRange } of flat(args, ctx, ev)) {
      if (typeof v === 'number') n += 1;
      else if (!fromRange && v != null && !isError(v) && !isError(toNumber(v, ctx))) n += 1;
    }
    return n;
  },
  COUNTA(args, ctx, ev) {
    let n = 0;
    for (const { v } of flat(args, ctx, ev)) if (v != null && v !== '') n += 1;
    return n;
  },
  COUNTBLANK(args, ctx, ev) {
    const r = args.length === 1 && rangeArg(args[0], ev);
    if (!r) return err('#VALUE!');
    let n = 0;
    for (let i = 0; i < r.rows; i += 1) for (let j = 0; j < r.cols; j += 1) {
      const v = r.r1 + i < r.src(ctx).rowCount ? r.at(ctx, i, j) : null;
      if (v == null || v === '') n += 1;
    }
    return n;
  },
  LARGE: kth(-1),
  SMALL: kth(1),
  RANK: rank,
  'RANK.EQ': rank,
  SUMPRODUCT(args, ctx, ev) {
    const ranges = args.map((a) => ev(a));
    if (!ranges.length) return err('#VALUE!');
    const first = ranges[0];
    if (!(first instanceof Range)) {
      const ns = ranges.map((v) => toNumber(v, ctx));
      return ns.find(isError) || ns.reduce((a, b) => a * b, 1);
    }
    if (ranges.some((r) => !(r instanceof Range) || r.rows !== first.rows || r.cols !== first.cols)) return err('#VALUE!');
    let total = 0;
    const rows = Math.min(first.rows, ...ranges.map((r) => r.lastRow(ctx) - r.r1 + 1));
    for (let i = 0; i < rows; i += 1) {
      for (let j = 0; j < first.cols; j += 1) {
        let p = 1;
        for (const r of ranges) {
          const v = r.at(ctx, i, j);
          if (isError(v)) return v;
          p *= isNum(v) ? v : 0;
        }
        total += p;
      }
    }
    return total;
  },

  // ---- Conditional aggregates ----
  COUNTIF(args, ctx, ev) {
    if (args.length !== 2) return err('#VALUE!');
    let n = 0;
    const e = eachMatching(null, args, ctx, ev, () => (n += 1));
    return e || n;
  },
  COUNTIFS(args, ctx, ev) {
    if (args.length < 2 || args.length % 2) return err('#VALUE!');
    let n = 0;
    const e = eachMatching(null, args, ctx, ev, () => (n += 1));
    return e || n;
  },
  SUMIF(args, ctx, ev) {
    if (args.length < 2 || args.length > 3) return err('#VALUE!');
    const range = rangeArg(args[0], ev);
    if (!range) return err('#VALUE!');
    // The sum range has the shape of the criteria range, anchored at its top-left cell.
    const sumRange = args.length === 3 ? rangeArg(args[2], ev) : range;
    if (!sumRange) return err('#VALUE!');
    const target = new Range(sumRange.r1, sumRange.c1, sumRange.r1 + range.rows - 1, sumRange.c1 + range.cols - 1, sumRange.sheet);
    let total = 0;
    const e = eachMatching(target, args.slice(0, 2), ctx, ev, (v) => isNum(v) && (total += v));
    return e || total;
  },
  SUMIFS(args, ctx, ev) {
    if (args.length < 3 || args.length % 2 === 0) return err('#VALUE!');
    const target = rangeArg(args[0], ev);
    if (!target) return err('#VALUE!');
    let total = 0;
    const e = eachMatching(target, args.slice(1), ctx, ev, (v) => isNum(v) && (total += v));
    return e || total;
  },
  AVERAGEIF(args, ctx, ev) {
    if (args.length < 2 || args.length > 3) return err('#VALUE!');
    const range = rangeArg(args[0], ev);
    const avg = args.length === 3 ? rangeArg(args[2], ev) : range;
    if (!range || !avg) return err('#VALUE!');
    const target = new Range(avg.r1, avg.c1, avg.r1 + range.rows - 1, avg.c1 + range.cols - 1, avg.sheet);
    const ns = [];
    const e = eachMatching(target, args.slice(0, 2), ctx, ev, (v) => isNum(v) && ns.push(v));
    return e || (ns.length ? mean(ns) : err('#DIV/0!'));
  },
  AVERAGEIFS: ifs((ns) => (ns.length ? mean(ns) : err('#DIV/0!'))),
  MAXIFS: ifs((ns) => (ns.length ? Math.max(...ns) : 0)),
  MINIFS: ifs((ns) => (ns.length ? Math.min(...ns) : 0)),

  // ---- Logic ----
  IF(args, ctx, ev) {
    if (args.length < 1 || args.length > 3) return err('#VALUE!');
    const c = toBool(scalar(ev(args[0]), ctx), ctx);
    if (isError(c)) return c;
    if (c) return args.length > 1 ? ev(args[1]) ?? 0 : true;
    return args.length > 2 ? ev(args[2]) ?? 0 : false;
  },
  IFS(args, ctx, ev) {
    if (!args.length || args.length % 2) return err('#VALUE!');
    for (let i = 0; i < args.length; i += 2) {
      const c = toBool(scalar(ev(args[i]), ctx), ctx);
      if (isError(c)) return c;
      if (c) return ev(args[i + 1]) ?? 0;
    }
    return err('#N/A');
  },
  SWITCH(args, ctx, ev) {
    if (args.length < 3) return err('#VALUE!');
    const v = scalar(ev(args[0]), ctx);
    if (isError(v)) return v;
    let i = 1;
    for (; i + 1 < args.length; i += 2) {
      const w = scalar(ev(args[i]), ctx);
      if (isError(w)) return w;
      if (compare(v, w, ctx) === 0 && typeof v === typeof w) return ev(args[i + 1]) ?? 0;
    }
    return i < args.length ? ev(args[i]) ?? 0 : err('#N/A');
  },
  IFERROR(args, ctx, ev) {
    if (args.length !== 2) return err('#VALUE!');
    const v = ev(args[0]);
    return isError(v) ? ev(args[1]) ?? 0 : v;
  },
  IFNA(args, ctx, ev) {
    if (args.length !== 2) return err('#VALUE!');
    const v = ev(args[0]);
    return isError(v) && v.code === '#N/A' ? ev(args[1]) ?? 0 : v;
  },
  AND: logical((vals) => vals.every(Boolean)),
  OR: logical((vals) => vals.some(Boolean)),
  XOR: logical((vals) => vals.filter(Boolean).length % 2 === 1),
  NOT: fixed('b', 1, (b) => !b),
  TRUE: (args) => (args.length ? err('#VALUE!') : true),
  FALSE: (args) => (args.length ? err('#VALUE!') : false),
  CHOOSE(args, ctx, ev) {
    if (args.length < 2) return err('#VALUE!');
    const i = toNumber(scalar(ev(args[0]), ctx), ctx);
    if (isError(i)) return i;
    const k = Math.trunc(i);
    return k < 1 || k >= args.length ? err('#VALUE!') : ev(args[k]) ?? 0;
  },

  // ---- Information ----
  ISBLANK: info((v) => v == null),
  ISNUMBER: info(isNum),
  ISTEXT: info((v) => typeof v === 'string'),
  ISLOGICAL: info((v) => typeof v === 'boolean'),
  ISERROR: info(isError),
  ISERR: info((v) => isError(v) && v.code !== '#N/A'),
  ISNA: info((v) => isError(v) && v.code === '#N/A'),
  ISEVEN: fixed('n', 1, (n) => Math.trunc(n) % 2 === 0),
  ISODD: fixed('n', 1, (n) => Math.abs(Math.trunc(n) % 2) === 1),
  NA: (args) => (args.length ? err('#VALUE!') : err('#N/A')),
  N: fixed('v', 1, (v) => (isNum(v) ? v : v === true ? 1 : 0)),
  T: fixed('v', 1, (v) => (typeof v === 'string' ? v : '')),
  ROW(args, ctx, ev, node) {
    if (!args.length) return (ctx.cur?.r ?? 0) + 1;
    const a = args[0];
    if (a.type === 'cell') return a.row + 1;
    if (a.type === 'range') return a.from.row + 1;
    return err('#VALUE!');
  },
  COLUMN(args, ctx) {
    if (!args.length) return (ctx.cur?.c ?? 0) + 1;
    const a = args[0];
    if (a.type === 'cell') return a.col + 1;
    if (a.type === 'range') return a.from.col + 1;
    if (a.type === 'cols') return a.c1 + 1;
    return err('#VALUE!');
  },
  ROWS(args, ctx, ev) {
    const r = args.length === 1 ? ev(args[0]) : null;
    return r instanceof Range ? r.rows : args.length === 1 && !isError(r) ? 1 : err('#VALUE!');
  },
  COLUMNS(args, ctx, ev) {
    const r = args.length === 1 ? ev(args[0]) : null;
    return r instanceof Range ? r.cols : args.length === 1 && !isError(r) ? 1 : err('#VALUE!');
  },

  // ---- Lookup ----
  VLOOKUP: tableLookup('v'),
  HLOOKUP: tableLookup('h'),
  MATCH(args, ctx, ev) {
    if (args.length < 2 || args.length > 3) return err('#VALUE!');
    const key = lookupKey(args[0], ctx, ev);
    if (isError(key)) return key;
    const range = rangeArg(args[1], ev);
    const values = range && vector(range, ctx);
    if (!values) return err('#N/A');
    const type = args[2] ? toNumber(scalar(ev(args[2]), ctx), ctx) : 1;
    if (isError(type)) return type;
    const i = type === 0 ? exactIndex(values, key, ctx) : approxIndex(values, key, ctx, type > 0 ? 1 : -1);
    return i < 0 ? err('#N/A') : i + 1;
  },
  XMATCH(args, ctx, ev) {
    if (args.length < 2 || args.length > 4) return err('#VALUE!');
    const key = lookupKey(args[0], ctx, ev);
    if (isError(key)) return key;
    const range = rangeArg(args[1], ev);
    const values = range && vector(range, ctx);
    if (!values) return err('#VALUE!');
    const mode = args[2] && args[2].type !== 'empty' ? toNumber(scalar(ev(args[2]), ctx), ctx) : 0;
    const search = args[3] ? toNumber(scalar(ev(args[3]), ctx), ctx) : 1;
    if (isError(mode) || isError(search)) return err('#VALUE!');
    const i = xIndex(values, key, ctx, mode, search);
    return i < 0 ? err('#N/A') : i + 1;
  },
  XLOOKUP(args, ctx, ev) {
    if (args.length < 3 || args.length > 6) return err('#VALUE!');
    const key = lookupKey(args[0], ctx, ev);
    if (isError(key)) return key;
    const look = rangeArg(args[1], ev);
    const ret = rangeArg(args[2], ev);
    const values = look && vector(look, ctx);
    if (!values || !ret) return err('#VALUE!');
    const mode = args[4] && args[4].type !== 'empty' ? toNumber(scalar(ev(args[4]), ctx), ctx) : 0;
    const search = args[5] ? toNumber(scalar(ev(args[5]), ctx), ctx) : 1;
    if (isError(mode) || isError(search)) return err('#VALUE!');
    const i = xIndex(values, key, ctx, mode, search);
    if (i < 0) return args[3] && args[3].type !== 'empty' ? ev(args[3]) ?? 0 : err('#N/A');
    if (look.cols === 1) {
      if (ret.cols === 1) return ret.at(ctx, i, 0);
      return new Range(ret.r1 + i, ret.c1, ret.r1 + i, ret.c2, ret.sheet);
    }
    if (ret.rows === 1) return ret.at(ctx, 0, i);
    return new Range(ret.r1, ret.c1 + i, ret.r2, ret.c1 + i, ret.sheet);
  },
  INDEX(args, ctx, ev) {
    if (args.length < 2 || args.length > 3) return err('#VALUE!');
    const range = rangeArg(args[0], ev);
    if (!range) return err('#VALUE!');
    let row = toNumber(scalar(ev(args[1]), ctx), ctx);
    let col = args[2] && args[2].type !== 'empty' ? toNumber(scalar(ev(args[2]), ctx), ctx) : null;
    if (isError(row)) return row;
    if (isError(col)) return col;
    // A single row: the only index is the column.
    if (col == null && range.rows === 1 && range.cols > 1) [row, col] = [1, row];
    col ??= 1;
    row = Math.trunc(row);
    col = Math.trunc(col);
    if (row < 0 || col < 0 || row > range.rows || col > range.cols) return err('#REF!');
    if (row === 0 && col === 0) return range;
    if (row === 0) return new Range(range.r1, range.c1 + col - 1, range.r2, range.c1 + col - 1, range.sheet);
    if (col === 0) return new Range(range.r1 + row - 1, range.c1, range.r1 + row - 1, range.c2, range.sheet);
    return range.at(ctx, row - 1, col - 1);
  },

  // ---- Math ----
  ROUND: fixed('nn', 1, (n, d) => round(n, Math.trunc(d))),
  ROUNDUP: fixed('nn', 1, (n, d) => round(n, Math.trunc(d), Math.ceil)),
  ROUNDDOWN: fixed('nn', 1, (n, d) => round(n, Math.trunc(d), Math.floor)),
  TRUNC: fixed('nn', 1, (n, d) => round(n, Math.trunc(d), Math.floor)),
  INT: fixed('n', 1, (n) => Math.floor(n)),
  ABS: fixed('n', 1, (n) => Math.abs(n)),
  SIGN: fixed('n', 1, (n) => Math.sign(n)),
  MOD: fixed('nn', 2, (n, d) => (d === 0 ? err('#DIV/0!') : n - d * Math.floor(n / d))),
  QUOTIENT: fixed('nn', 2, (n, d) => (d === 0 ? err('#DIV/0!') : Math.trunc(n / d))),
  CEILING: fixed('nn', 1, (n, s) => (s === 0 ? 0 : n > 0 && s < 0 ? err('#NUM!') : Number((Math.ceil(Number((n / s).toPrecision(15))) * s).toPrecision(15))), [0, 1]),
  FLOOR: fixed('nn', 1, (n, s) => (s === 0 ? err('#DIV/0!') : n > 0 && s < 0 ? err('#NUM!') : Number((Math.floor(Number((n / s).toPrecision(15))) * s).toPrecision(15))), [0, 1]),
  MROUND: fixed('nn', 2, (n, m) => (m === 0 ? 0 : Math.sign(n) !== Math.sign(m) && n !== 0 ? err('#NUM!') : round(n / m, 0) * m)),
  SQRT: fixed('n', 1, (n) => (n < 0 ? err('#NUM!') : Math.sqrt(n))),
  POWER: fixed('nn', 2, (a, b) => a ** b),
  EXP: fixed('n', 1, (n) => Math.exp(n)),
  LN: fixed('n', 1, (n) => (n <= 0 ? err('#NUM!') : Math.log(n))),
  LOG: fixed('nn', 1, (n, b) => (n <= 0 || b <= 0 || b === 1 ? err('#NUM!') : Math.log(n) / Math.log(b)), [0, 10]),
  LOG10: fixed('n', 1, (n) => (n <= 0 ? err('#NUM!') : Math.log10(n))),
  PI: (args) => (args.length ? err('#VALUE!') : Math.PI),
  RAND: (args) => (args.length ? err('#VALUE!') : Math.random()),
  RANDBETWEEN: fixed('nn', 2, (a, b) => (a > b ? err('#NUM!') : Math.ceil(a) + Math.floor(Math.random() * (Math.floor(b) - Math.ceil(a) + 1)))),

  // ---- Text ----
  CONCAT: concat,
  CONCATENATE: concat,
  TEXTJOIN(args, ctx, ev) {
    if (args.length < 3) return err('#VALUE!');
    const sep = toText(scalar(ev(args[0]), ctx), ctx);
    const skip = toBool(scalar(ev(args[1]), ctx), ctx);
    if (isError(sep)) return sep;
    if (isError(skip)) return skip;
    const parts = [];
    for (const { v } of flat(args.slice(2), ctx, ev)) {
      const t = toText(v, ctx);
      if (isError(t)) return t;
      if (!(skip && t === '')) parts.push(t);
    }
    return parts.join(sep);
  },
  LEN: text1((t) => [...t].length),
  UPPER: text1((t) => t.toLocaleUpperCase()),
  LOWER: text1((t) => t.toLocaleLowerCase()),
  PROPER: text1((t) => t.toLocaleLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase())),
  TRIM: text1((t) => t.replace(/ +/g, ' ').trim()),
  CLEAN: text1((t) => t.replace(/[\u0000-\u001f]/g, '')),
  LEFT: fixed('tn', 1, (t, n) => (n < 0 ? err('#VALUE!') : [...t].slice(0, n).join('')), ['', 1]),
  RIGHT: fixed('tn', 1, (t, n) => (n < 0 ? err('#VALUE!') : n === 0 ? '' : [...t].slice(-n).join('')), ['', 1]),
  MID: fixed('tnn', 3, (t, start, n) => (start < 1 || n < 0 ? err('#VALUE!') : [...t].slice(start - 1, start - 1 + n).join(''))),
  REPT: fixed('tn', 2, (t, n) => (n < 0 ? err('#VALUE!') : t.repeat(Math.trunc(n)))),
  EXACT: fixed('tt', 2, (a, b) => a === b),
  SUBSTITUTE: fixed('tttn', 3, (t, from, to, nth) => {
    if (!from) return t;
    if (!nth) return t.split(from).join(to);
    let i = -1;
    for (let k = 0; k < nth; k += 1) {
      i = t.indexOf(from, i + 1);
      if (i < 0) return t;
    }
    return t.slice(0, i) + to + t.slice(i + from.length);
  }),
  REPLACE: fixed('tnnt', 4, (t, start, n, by) => (start < 1 || n < 0 ? err('#VALUE!') : t.slice(0, start - 1) + by + t.slice(start - 1 + n))),
  FIND: fixed('ttn', 2, (find, t, start) => {
    const i = t.indexOf(find, start - 1);
    return start < 1 || i < 0 ? err('#VALUE!') : i + 1;
  }, ['', '', 1]),
  SEARCH: fixed('ttn', 2, (find, t, start) => {
    if (start < 1) return err('#VALUE!');
    const re = new RegExp(wildcard(find).source.slice(1, -1), 'is');
    const m = re.exec(t.slice(start - 1));
    return m ? m.index + start : err('#VALUE!');
  }, ['', '', 1]),
  CHAR: fixed('n', 1, (n) => (n < 1 || n > 65535 ? err('#VALUE!') : String.fromCharCode(n))),
  CODE: fixed('t', 1, (t) => (t ? t.codePointAt(0) : err('#VALUE!'))),
  TEXT: fixed('vt', 2, (v, code, ctx) => {
    if (typeof v === 'string') {
      const n = parseNumber(v, ctx.lang);
      return n === null ? v : formatCode(n, code, ctx.lang);
    }
    return formatCode(v === true ? 1 : v === false ? 0 : v ?? 0, code, ctx.lang);
  }),
  VALUE: fixed('v', 1, (v, ctx) => {
    if (isNum(v)) return v;
    const s = String(v ?? '').trim();
    const n = parseNumber(s, ctx.lang) ?? parseDate(s, ctx.lang) ?? parseTime(s);
    return n === null ? err('#VALUE!') : n;
  }),

  // ---- Dates and times ----
  TODAY: (args, ctx) => (args.length ? err('#VALUE!') : todaySerial(ctx.now())),
  NOW(args, ctx) {
    if (args.length) return err('#VALUE!');
    const d = ctx.now();
    return todaySerial(d) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
  },
  DATE: fixed('nnn', 3, (y, m, d) => {
    const yy = Math.trunc(y) < 1900 ? Math.trunc(y) + 1900 : Math.trunc(y);
    const s = dateToSerial(yy, Math.trunc(m), Math.trunc(d));
    return s < 0 ? err('#NUM!') : s;
  }),
  TIME: fixed('nnn', 3, (h, m, s) => {
    const t = (Math.trunc(h) * 3600 + Math.trunc(m) * 60 + Math.trunc(s)) / 86400;
    return t < 0 ? err('#NUM!') : t - Math.floor(t);
  }),
  YEAR: fixed('n', 1, (n) => ymd(n).y),
  MONTH: fixed('n', 1, (n) => ymd(n).m),
  DAY: fixed('n', 1, (n) => ymd(n).d),
  HOUR: fixed('n', 1, (n) => timeParts(n).h),
  MINUTE: fixed('n', 1, (n) => timeParts(n).m),
  SECOND: fixed('n', 1, (n) => timeParts(n).s),
  WEEKDAY: fixed('nn', 1, (n, type) => {
    const w = dayOfWeek(n);
    if (type === 1) return w + 1;
    if (type === 2) return ((w + 6) % 7) + 1;
    if (type === 3) return (w + 6) % 7;
    return err('#NUM!');
  }, [0, 1]),
  WEEKNUM: fixed('nn', 1, (n, type) => {
    if (type === 21) return isoWeek(n);
    const start = type === 2 || type === 11 ? 1 : 0; // week starts Monday or Sunday
    const { y } = ymd(n);
    const jan1 = dateToSerial(y, 1, 1);
    const offset = (dayOfWeek(jan1) - start + 7) % 7;
    return Math.floor((Math.floor(n) - jan1 + offset) / 7) + 1;
  }, [0, 1]),
  ISOWEEKNUM: fixed('n', 1, (n) => isoWeek(n)),
  EDATE: fixed('nn', 2, (s, m) => addMonths(s, m)),
  EOMONTH: fixed('nn', 2, (s, m) => {
    const d = ymd(addMonths(dateToSerial(ymd(s).y, ymd(s).m, 1), m));
    return dateToSerial(d.y, d.m, lastDay(d.y, d.m));
  }),
  DAYS: fixed('nn', 2, (end, start) => Math.floor(end) - Math.floor(start)),
  DATEDIF: fixed('nnt', 3, (start, end, unit) => {
    if (start > end) return err('#NUM!');
    const a = ymd(start);
    const b = ymd(end);
    let months = (b.y - a.y) * 12 + (b.m - a.m);
    if (b.d < a.d) months -= 1;
    switch (unit.toUpperCase()) {
      case 'Y':
        return Math.floor(months / 12);
      case 'M':
        return months;
      case 'D':
        return Math.floor(end) - Math.floor(start);
      case 'YM':
        return months % 12;
      case 'MD':
        return b.d >= a.d ? b.d - a.d : Math.floor(end) - addMonths(Math.floor(start), months);
      case 'YD': {
        const shifted = addMonths(Math.floor(start), Math.floor(months / 12) * 12);
        return Math.floor(end) - shifted;
      }
      default:
        return err('#NUM!');
    }
  }),
  NETWORKDAYS(args, ctx, ev) {
    if (args.length < 2 || args.length > 3) return err('#VALUE!');
    const a = toNumber(scalar(ev(args[0]), ctx), ctx);
    const b = toNumber(scalar(ev(args[1]), ctx), ctx);
    if (isError(a)) return a;
    if (isError(b)) return b;
    const hol = holidaySet(args[2], ctx, ev);
    const [lo, hi, sign] = a <= b ? [Math.floor(a), Math.floor(b), 1] : [Math.floor(b), Math.floor(a), -1];
    let n = 0;
    for (let d = lo; d <= hi; d += 1) if (isWorkday(d, hol)) n += 1;
    return n * sign;
  },
  WORKDAY(args, ctx, ev) {
    if (args.length < 2 || args.length > 3) return err('#VALUE!');
    const start = toNumber(scalar(ev(args[0]), ctx), ctx);
    const days = toNumber(scalar(ev(args[1]), ctx), ctx);
    if (isError(start)) return start;
    if (isError(days)) return days;
    const hol = holidaySet(args[2], ctx, ev);
    let d = Math.floor(start);
    let left = Math.trunc(days);
    const step = left < 0 ? -1 : 1;
    while (left !== 0) {
      d += step;
      if (isWorkday(d, hol)) left -= step;
    }
    return d;
  },
  DATEVALUE: fixed('t', 1, (t, ctx) => {
    const s = t.trim();
    const d = parseDate(s, ctx.lang) ?? parseDate(s.split(' ')[0], ctx.lang);
    return d === null ? err('#VALUE!') : d;
  }),
  TIMEVALUE: fixed('t', 1, (t) => {
    const v = parseTime(t.trim().split(' ').pop());
    return v === null ? err('#VALUE!') : v;
  }),

  // ---- Finance ----
  PMT: fixed('nnnnn', 3, (r, n, pv, fv, type) => pmtOf(r, n, pv, fv, type ? 1 : 0)),
  FV: fixed('nnnnn', 3, (r, n, pmt, pv, type) => fvOf(r, n, pmt, pv, type ? 1 : 0)),
  PV: fixed('nnnnn', 3, (r, n, pmt, fv, type) => {
    const t = type ? 1 : 0;
    if (r === 0) return -(fv + pmt * n);
    const g = (1 + r) ** n;
    return -(fv + (pmt * (1 + r * t) * (g - 1)) / r) / g;
  }),
  IPMT: fixed('nnnnnn', 4, (r, per, n, pv, fv, type) => ipmtOf(r, per, n, pv, fv, type ? 1 : 0)),
  PPMT: fixed('nnnnnn', 4, (r, per, n, pv, fv, type) => {
    const t = type ? 1 : 0;
    const p = pmtOf(r, n, pv, fv, t);
    const i = ipmtOf(r, per, n, pv, fv, t);
    return isError(p) ? p : isError(i) ? i : p - i;
  }),
  NPV(args, ctx, ev) {
    if (args.length < 2) return err('#VALUE!');
    const r = toNumber(scalar(ev(args[0]), ctx), ctx);
    if (isError(r)) return r;
    const ns = numbers(args.slice(1), ctx, ev);
    if (isError(ns)) return ns;
    return ns.reduce((acc, v, i) => acc + v / (1 + r) ** (i + 1), 0);
  },
};

// Excel's newer names for the same functions.
FUNCTIONS['STDEV.S'] = FUNCTIONS.STDEV;
FUNCTIONS['VAR.S'] = FUNCTIONS.VAR;
FUNCTIONS['CEILING.MATH'] = FUNCTIONS.CEILING;
FUNCTIONS['FLOOR.MATH'] = FUNCTIONS.FLOOR;

function kth(dir) {
  return (args, ctx, ev) => {
    if (args.length !== 2) return err('#VALUE!');
    const ns = numbers([args[0]], ctx, ev);
    if (isError(ns)) return ns;
    const k = toNumber(scalar(ev(args[1]), ctx), ctx);
    if (isError(k)) return k;
    const i = Math.ceil(k) - 1;
    if (i < 0 || i >= ns.length) return err('#NUM!');
    return [...ns].sort((a, b) => (a - b) * dir)[i];
  };
}

function rank(args, ctx, ev) {
  if (args.length < 2 || args.length > 3) return err('#VALUE!');
  const v = toNumber(scalar(ev(args[0]), ctx), ctx);
  if (isError(v)) return v;
  const ns = numbers([args[1]], ctx, ev);
  if (isError(ns)) return ns;
  const asc = args[2] ? toBool(scalar(ev(args[2]), ctx), ctx) : false;
  if (!ns.includes(v)) return err('#N/A');
  return ns.filter((x) => (asc ? x < v : x > v)).length + 1;
}

function ifs(f) {
  return (args, ctx, ev) => {
    if (args.length < 3 || args.length % 2 === 0) return err('#VALUE!');
    const target = rangeArg(args[0], ev);
    if (!target) return err('#VALUE!');
    const ns = [];
    const e = eachMatching(target, args.slice(1), ctx, ev, (v) => isNum(v) && ns.push(v));
    return e || f(ns);
  };
}

function logical(f) {
  return (args, ctx, ev) => {
    const vals = [];
    for (const { v, fromRange } of flat(args, ctx, ev)) {
      if (isError(v)) return v;
      if (v == null || (fromRange && typeof v === 'string')) continue;
      const b = toBool(v, ctx);
      if (isError(b)) return b;
      vals.push(b);
    }
    return vals.length ? f(vals) : err('#VALUE!');
  };
}

function info(test) {
  return (args, ctx, ev) => {
    if (args.length !== 1) return err('#VALUE!');
    const v = scalar(ev(args[0]), ctx);
    return test(v);
  };
}

function tableLookup(dir) {
  return (args, ctx, ev) => {
    if (args.length < 3 || args.length > 4) return err('#VALUE!');
    const key = lookupKey(args[0], ctx, ev);
    if (isError(key)) return key;
    const table = rangeArg(args[1], ev);
    if (!table) return err('#VALUE!');
    const idx = toNumber(scalar(ev(args[2]), ctx), ctx);
    if (isError(idx)) return idx;
    const approx = args[3] && args[3].type !== 'empty' ? toBool(scalar(ev(args[3]), ctx), ctx) : true;
    if (isError(approx)) return approx;
    const k = Math.trunc(idx);
    if (k < 1) return err('#VALUE!');
    if (k > (dir === 'v' ? table.cols : table.rows)) return err('#REF!');
    const first = dir === 'v' ? new Range(table.r1, table.c1, table.r2, table.c1, table.sheet) : new Range(table.r1, table.c1, table.r1, table.c2, table.sheet);
    const values = vector(first, ctx);
    const i = approx ? approxIndex(values, key, ctx) : exactIndex(values, key, ctx);
    if (i < 0) return err('#N/A');
    return dir === 'v' ? table.at(ctx, i, k - 1) : table.at(ctx, k - 1, i);
  };
}

/** Every function name, for autocompletion and tests. */
export const FUNCTION_NAMES = Object.keys(FUNCTIONS).sort();
