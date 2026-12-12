/**
 * Token-level rewriting of formulas (canonical form "=..."):
 *  - references: insert/delete rows/columns, copy, sort (relative refs move with the cell)
 *  - language: canonical ⇄ what the user sees and types (=SOMME(A1;2,5) in French)
 */
import { quoteSheet, tokenize, usesSemicolons } from './tokenizer';
import { parse } from './parser';
import { canonicalName, localName } from './names';
import { colIndex, colName } from '../address';

const isColName = (v) => /^[A-Z]{1,3}$/.test(v);
const emit = (tokens) => tokens.map((t) => t.pre + t.text).join('') + (tokens.trail || '');

/** Marks name tokens that are the ends of a column range (A:A). */
function columnRangeEnds(tokens) {
  const ends = new Set();
  tokens.forEach((t, i) => {
    const colon = tokens[i + 1];
    const other = tokens[i + 2];
    if (t.t === 'name' && isColName(t.v) && colon?.t === 'op' && colon.v === ':' && other?.t === 'name' && isColName(other.v)) {
      ends.add(i);
      ends.add(i + 2);
    }
  });
  return ends;
}

/** Sheet each reference token points to (its prefix, or the prefix of the range start). */
function refSheets(tokens) {
  const out = [];
  tokens.forEach((t, i) => {
    if (t.t !== 'cell' && t.t !== 'name') return;
    if (tokens[i - 1]?.t === 'sheet') out[i] = tokens[i - 1].v;
    else if (tokens[i - 1]?.t === 'op' && tokens[i - 1].v === ':' && out[i - 2] !== undefined) out[i] = out[i - 2];
    else if (tokens[i - 1]?.t === 'sheet' && tokens[i - 2]?.t === 'op') out[i] = tokens[i - 1].v;
  });
  return out;
}

const same = (a, b) => a != null && b != null && a.toLocaleLowerCase() === b.toLocaleLowerCase();

/**
 * @param raw canonical formula "=..."
 * @param mapCell ({row, col, absR, absC, sheet}) → {row, col} | null (null → #REF!)
 * @param mapCol ({col, abs, sheet}) → col | null, for column ranges (defaults to mapCell on row 0)
 */
export function transformRefs(raw, mapCell, mapCol) {
  if (!raw || raw[0] !== '=') return raw;
  let tokens;
  try {
    tokens = tokenize(raw.slice(1), { semicolon: false });
  } catch {
    return raw;
  }
  const colEnds = columnRangeEnds(tokens);
  const sheets = refSheets(tokens);
  let changed = false;
  tokens.forEach((t, i) => {
    const sheet = sheets[i] ?? null;
    if (t.t === 'cell') {
      const res = mapCell({ row: t.row - 1, col: colIndex(t.col), absR: t.absR, absC: t.absC, sheet });
      const text = res && res.row >= 0 && res.col >= 0 ? `${t.absC ? '$' : ''}${colName(res.col)}${t.absR ? '$' : ''}${res.row + 1}` : '#REF!';
      if (text !== t.text) {
        t.text = text;
        changed = true;
      }
    } else if (colEnds.has(i)) {
      const c = mapCol ? mapCol({ col: colIndex(t.v), abs: !!t.abs, sheet }) : mapCell({ row: 0, col: colIndex(t.v), absR: true, absC: !!t.abs, sheet })?.col;
      const text = c == null || c < 0 ? '#REF!' : `${t.abs ? '$' : ''}${colName(c)}`;
      if (text !== t.text) {
        t.text = text;
        changed = true;
      }
    }
  });
  return changed ? `=${emit(tokens)}` : raw;
}

/** Copy/move semantics: relative references follow the cell. */
export const shiftFormula = (raw, dRow, dCol) =>
  dRow === 0 && dCol === 0
    ? raw
    : transformRefs(
        raw,
        ({ row, col, absR, absC }) => ({ row: absR ? row : row + dRow, col: absC ? col : col + dCol }),
        ({ col, abs }) => (abs ? col : col + dCol)
      );

/**
 * Whether a reference is about the sheet being changed.
 * scope: { sheet: name of the changed sheet, self: name of the formula's sheet } (absent: every reference).
 */
const inScope = (scope, refSheet) => !scope || same(refSheet ?? scope.self, scope.sheet);

/** Rows [at, at+count) inserted (count > 0) or deleted (count < 0). */
export function moveRows(raw, at, count, scope) {
  return transformRefs(
    raw,
    ({ row, col, sheet }) => {
      if (!inScope(scope, sheet) || row < at) return { row, col };
      if (count < 0 && row < at - count) return null;
      return { row: row + count, col };
    },
    ({ col }) => col
  );
}

export function moveCols(raw, at, count, scope) {
  const map = (col) => (col < at ? col : count < 0 && col < at - count ? null : col + count);
  return transformRefs(
    raw,
    ({ row, col, sheet }) => {
      if (!inScope(scope, sheet)) return { row, col };
      const c = map(col);
      return c == null ? null : { row, col: c };
    },
    ({ col, sheet }) => (inScope(scope, sheet) ? map(col) : col)
  );
}

/** A sheet was renamed (to = new name) or deleted (to = null: its references become #REF!). */
export function renameSheetRefs(raw, from, to) {
  if (!raw || raw[0] !== '=' || !raw.includes('!')) return raw;
  let tokens;
  try {
    tokens = tokenize(raw.slice(1), { semicolon: false });
  } catch {
    return raw;
  }
  let changed = false;
  tokens.forEach((t, i) => {
    if (t.t !== 'sheet' || !same(t.v, from)) return;
    changed = true;
    if (to != null) {
      t.text = `${quoteSheet(to)}!`;
      return;
    }
    // Deleted: "Feuille2!A1:B2" → "#REF!"
    t.text = '';
    const ref = tokens[i + 1];
    if (ref) ref.text = '#REF!';
    if (tokens[i + 2]?.t === 'op' && tokens[i + 2].v === ':') {
      tokens[i + 2].text = '';
      let k = i + 3;
      if (tokens[k]?.t === 'sheet') tokens[k++].text = '';
      if (tokens[k]) tokens[k].text = '';
    }
  });
  return changed ? `=${emit(tokens)}` : raw;
}

// ---- Language ----

function emitWith(tokens, { semicolon, names }) {
  const nameAt = (i) => {
    const t = tokens[i];
    const isCall = tokens[i + 1]?.t === 'op' && tokens[i + 1].v === '(';
    const canon = canonicalName(t.v);
    if (isCall || canon === 'TRUE' || canon === 'FALSE') return names(canon);
    return t.text;
  };
  return (
    tokens
      .map((t, i) => {
        let text = t.text;
        if (t.t === 'sep') text = semicolon ? ';' : ',';
        else if (t.t === 'num') text = semicolon ? t.text.replace('.', ',') : t.text.replace(',', '.');
        else if (t.t === 'name') text = nameAt(i);
        else if (t.t === 'cell') text = t.text.toUpperCase();
        return t.pre + text;
      })
      .join('') + (tokens.trail || '')
  );
}

/**
 * What the user typed → canonical. French input uses ";" and "," decimals, but a
 * formula written the English way is accepted too.
 * @returns canonical "=..." (unchanged if it does not parse: the cell then shows an error)
 */
export function canonicalize(input, lang) {
  if (!input || input[0] !== '=') return input;
  const body = input.slice(1);
  const modes = lang === 'fr' || usesSemicolons(body) ? [true, false] : [false, true];
  for (const semicolon of modes) {
    try {
      parse(body, { semicolon });
      return `=${emitWith(tokenize(body, { semicolon }), { semicolon: false, names: (n) => n })}`;
    } catch {
      /* try the other convention */
    }
  }
  return input;
}

/** Canonical → as shown in the formula bar. */
export function localize(raw, lang) {
  if (!raw || raw[0] !== '=' || lang !== 'fr') return raw;
  try {
    return `=${emitWith(tokenize(raw.slice(1), { semicolon: false }), { semicolon: true, names: (n) => localName(n, lang) })}`;
  } catch {
    return raw;
  }
}
