/**
 * AST evaluation. ctx: { value(row, col), rowCount, lang, now() }.
 * Values: number | string | boolean | null (empty) | FormulaError | Range.
 */
import { FormulaError, err, isError, parseNumber, formatNumber } from '../values';
import { FUNCTIONS } from './functions';

export class Range {
  /** @param sheet the sheet it points to (null: the formula's own sheet) */
  constructor(r1, c1, r2, c2, sheet = null) {
    Object.assign(this, { r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2), sheet });
  }
  src(ctx) {
    return this.sheet || ctx;
  }
  /** Last row worth reading (whole columns stop at the data). */
  lastRow(ctx) {
    return Math.min(this.r2, this.src(ctx).rowCount - 1);
  }
  get rows() {
    return this.r2 - this.r1 + 1;
  }
  get cols() {
    return this.c2 - this.c1 + 1;
  }
  /** Value at offset (i, j) inside the range. */
  at(ctx, i, j) {
    return this.src(ctx).value(this.r1 + i, this.c1 + j);
  }
  /** Row-major values. */
  *values(ctx) {
    const src = this.src(ctx);
    const r2 = this.lastRow(ctx);
    for (let r = this.r1; r <= r2; r += 1) for (let c = this.c1; c <= this.c2; c += 1) yield src.value(r, c);
  }
}

/** Sheet a reference node points to; undefined when that sheet does not exist. */
function target(node, ctx) {
  if (!node.sheet) return null;
  return ctx.sheetRef?.(node.sheet) ?? undefined;
}

export function toNumber(v, ctx) {
  if (isError(v)) return v;
  if (v == null) return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof Range) return err('#VALUE!');
  const n = parseNumber(String(v), ctx.lang);
  return n === null ? err('#VALUE!') : n;
}

export function toText(v, ctx) {
  if (isError(v)) return v;
  if (v == null) return '';
  if (typeof v === 'boolean') return ctx.lang === 'fr' ? (v ? 'VRAI' : 'FAUX') : v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return formatNumber(v, 'auto', ctx.lang);
  if (v instanceof Range) return err('#VALUE!');
  return String(v);
}

export function toBool(v, ctx) {
  if (isError(v)) return v;
  if (v == null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  const up = String(v).toUpperCase();
  if (up === 'TRUE' || up === 'VRAI') return true;
  if (up === 'FALSE' || up === 'FAUX') return false;
  return err('#VALUE!');
}

const rank = (v) => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);

/** Excel ordering: numbers < text < booleans; text is case-insensitive. */
export function compare(a, b, ctx) {
  if (a == null) a = typeof b === 'string' ? '' : 0;
  if (b == null) b = typeof a === 'string' ? '' : 0;
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (typeof a === 'string') return a.localeCompare(b, ctx.lang, { sensitivity: 'base' });
  return a === b ? 0 : a < b ? -1 : 1;
}

/** A range used where one value is expected. */
const scalar = (v) => (v instanceof Range ? err('#VALUE!') : v);

const finite = (n) => (Number.isFinite(n) ? n : err('#NUM!'));

export function evaluate(node, ctx) {
  const ev = (n) => evaluate(n, ctx);
  switch (node.type) {
    case 'num':
    case 'str':
    case 'bool':
      return node.v;
    case 'empty':
      return null;
    case 'error':
      return new FormulaError(node.v);
    case 'name': {
      const named = ctx.named?.(node.v);
      return named === undefined ? err('#NAME?') : named;
    }
    case 'cell': {
      if (node.row < 0 || node.col < 0) return err('#REF!');
      const t = target(node, ctx);
      if (t === undefined) return err('#REF!');
      return (t || ctx).value(node.row, node.col);
    }
    case 'range': {
      const t = target(node.from, ctx);
      if (t === undefined) return err('#REF!');
      return new Range(node.from.row, node.from.col, node.to.row, node.to.col, t);
    }
    case 'cols': {
      const t = target(node, ctx);
      if (t === undefined) return err('#REF!');
      return new Range(0, node.c1, Number.MAX_SAFE_INTEGER, node.c2, t);
    }
    case 'unary': {
      const n = toNumber(scalar(ev(node.arg)), ctx);
      if (isError(n)) return n;
      return node.op === '-' ? -n : n;
    }
    case 'percent': {
      const n = toNumber(scalar(ev(node.arg)), ctx);
      return isError(n) ? n : n / 100;
    }
    case 'binary': {
      const l = scalar(ev(node.left));
      if (isError(l)) return l;
      const r = scalar(ev(node.right));
      if (isError(r)) return r;
      if (node.op === '&') {
        const a = toText(l, ctx);
        const b = toText(r, ctx);
        return isError(a) ? a : isError(b) ? b : a + b;
      }
      if (['=', '<>', '<', '>', '<=', '>='].includes(node.op)) {
        const c = compare(l, r, ctx);
        return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[node.op];
      }
      const a = toNumber(l, ctx);
      if (isError(a)) return a;
      const b = toNumber(r, ctx);
      if (isError(b)) return b;
      switch (node.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return b === 0 ? err('#DIV/0!') : a / b;
        case '^':
          return finite(a ** b);
        default:
          return err('#VALUE!');
      }
    }
    case 'call': {
      const fn = FUNCTIONS[node.name];
      if (!fn) return err('#NAME?');
      const out = fn(node.args, ctx, ev, node);
      return typeof out === 'number' ? finite(out) : out;
    }
    default:
      return err('#VALUE!');
  }
}
