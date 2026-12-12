/** A1-style addresses. Rows and columns are 0-based internally. */

export function colName(c) {
  let s = '';
  let n = c + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function colIndex(name) {
  let n = 0;
  for (const ch of name.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export const cellName = (r, c) => `${colName(c)}${r + 1}`;

/** "B12" → { row: 11, col: 1 }; null if not an address. */
export function parseCellName(s) {
  const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(String(s).trim());
  if (!m) return null;
  const row = Number(m[2]) - 1;
  return row < 0 ? null : { row, col: colIndex(m[1]) };
}

/** "A1:C3" or "B2" → normalized { r1, c1, r2, c2 }; null if invalid. */
export function parseRangeName(s) {
  const [a, b] = String(s).split(':');
  const p = parseCellName(a);
  const q = b === undefined ? p : parseCellName(b);
  if (!p || !q) return null;
  return {
    r1: Math.min(p.row, q.row),
    c1: Math.min(p.col, q.col),
    r2: Math.max(p.row, q.row),
    c2: Math.max(p.col, q.col),
  };
}

export const rangeName = ({ r1, c1, r2, c2 }) =>
  r1 === r2 && c1 === c2 ? cellName(r1, c1) : `${cellName(r1, c1)}:${cellName(r2, c2)}`;
