/**
 * Formula tokenizer. Works on the text after "=".
 * Two conventions: canonical (argument separator ",", decimal ".") and
 * semicolon (";" separates arguments, "," is the decimal mark: =SOMME(A1;2,5)).
 * Each token keeps the whitespace before it (`pre`) so formulas can be rewritten faithfully.
 */
const CELL = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(.])/;
const NAME = /^[A-Za-z_À-ſ][A-Za-z0-9_.'À-ſ]*/;
// Sheet prefix of a reference: Feuille2!A1, 'Budget 2026'!B2
const SHEET = /^(?:'((?:[^']|'')+)'|([A-Za-z_À-ſ][A-Za-z0-9_.À-ſ]*))!/;

/** Sheet name as written in a formula (quoted when needed). */
export const quoteSheet = (name) => (/^[A-Za-z_À-ſ][A-Za-z0-9_À-ſ]*$/.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`);

export function usesSemicolons(src) {
  let inStr = false;
  for (const ch of src) {
    if (ch === '"') inStr = !inStr;
    else if (ch === ';' && !inStr) return true;
  }
  return false;
}

export function tokenize(src, { semicolon = usesSemicolons(src) } = {}) {
  const tokens = [];
  let i = 0;
  let pre = '';
  const push = (tok) => {
    tokens.push({ ...tok, pre });
    pre = '';
  };
  const number = semicolon ? /^(\d+(,\d*)?|,\d+)([eE][+-]?\d+)?/ : /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/;
  while (i < src.length) {
    const rest = src.slice(i);
    const ch = src[i];
    if (/\s/.test(ch)) {
      pre += ch;
      i += 1;
      continue;
    }
    let m;
    if (ch === '"') {
      let j = i + 1;
      let s = '';
      for (;;) {
        if (j >= src.length) throw new SyntaxError('unterminated string');
        if (src[j] === '"') {
          if (src[j + 1] === '"') {
            s += '"';
            j += 2;
            continue;
          }
          break;
        }
        s += src[j];
        j += 1;
      }
      push({ t: 'str', v: s, text: src.slice(i, j + 1) });
      i = j + 1;
    } else if ((m = SHEET.exec(rest))) {
      push({ t: 'sheet', v: m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2], text: m[0] });
      i += m[0].length;
    } else if ((m = CELL.exec(rest))) {
      push({
        t: 'cell',
        absC: m[1] === '$',
        col: m[2].toUpperCase(),
        absR: m[3] === '$',
        row: Number(m[4]),
        text: m[0],
      });
      i += m[0].length;
    } else if ((m = number.exec(rest))) {
      push({ t: 'num', v: Number(m[0].replace(',', '.')), text: m[0] });
      i += m[0].length;
    } else if (ch === '#') {
      m = /^#[A-Z0-9/]+[!?]?/i.exec(rest);
      if (!m) throw new SyntaxError('bad error literal');
      push({ t: 'errlit', v: m[0].toUpperCase(), text: m[0] });
      i += m[0].length;
    } else if (ch === '$' && /^\$[A-Za-z]{1,3}(?![A-Za-z0-9_(.$])/.test(rest)) {
      // Absolute column of a column range: $A:$A
      m = /^\$([A-Za-z]{1,3})/.exec(rest);
      push({ t: 'name', v: m[1].toUpperCase(), abs: true, text: m[0] });
      i += m[0].length;
    } else if ((m = NAME.exec(rest))) {
      push({ t: 'name', v: m[0].toUpperCase(), text: m[0] });
      i += m[0].length;
    } else if ((m = /^(<>|<=|>=|[-+*/^&=<>%():])/.exec(rest))) {
      push({ t: 'op', v: m[0], text: m[0] });
      i += m[0].length;
    } else if (ch === (semicolon ? ';' : ',')) {
      push({ t: 'sep', text: ch });
      i += 1;
    } else {
      throw new SyntaxError(`unexpected character ${ch}`);
    }
  }
  tokens.trail = pre;
  return tokens;
}
