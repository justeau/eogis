/**
 * Pratt parser: tokens → AST.
 * Precedence (Excel): comparison < & < + - < * / < ^ < unary - < % < range ":".
 */
import { tokenize } from './tokenizer';
import { colIndex } from '../address';
import { canonicalName } from './names';

const BINARY = {
  '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1,
  '&': 2,
  '+': 3, '-': 3,
  '*': 4, '/': 4,
  '^': 5,
};
// Unary minus binds tighter than any binary operator: -2^2 = 4, as in Excel.
const UNARY = 6;

const isColName = (v) => /^[A-Z]{1,3}$/.test(v);

export function parse(src, opts) {
  const tokens = tokenize(src, opts);
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  const expect = (t, v) => {
    const tok = next();
    if (!tok || tok.t !== t || (v && tok.v !== v)) throw new SyntaxError(`expected ${v || t}`);
    return tok;
  };

  const cellNode = (tok, sheet) => ({
    type: 'cell',
    row: tok.row - 1,
    col: colIndex(tok.col),
    absR: tok.absR,
    absC: tok.absC,
    ...(sheet ? { sheet } : {}),
  });

  /** A cell, or a range "A1:B2" / "A1:Feuille2!B2", after an optional sheet prefix. */
  function reference(first, sheet) {
    const a = cellNode(first, sheet);
    if (peek()?.t === 'op' && peek().v === ':') {
      const t1 = tokens[i + 1];
      const t2 = tokens[i + 2];
      if (t1?.t === 'cell') {
        next();
        return { type: 'range', from: a, to: cellNode(next(), sheet) };
      }
      if (t1?.t === 'sheet' && t2?.t === 'cell') {
        next();
        next();
        return { type: 'range', from: a, to: cellNode(next(), sheet) };
      }
    }
    return a;
  }

  function columns(tok, sheet) {
    next();
    const end = next();
    return { type: 'cols', c1: colIndex(tok.v), c2: colIndex(end.v), abs1: !!tok.abs, abs2: !!end.abs, ...(sheet ? { sheet } : {}) };
  }
  const isColRange = (tok) => isColName(tok.v) && peek()?.t === 'op' && peek().v === ':' && tokens[i + 1]?.t === 'name' && isColName(tokens[i + 1].v);

  function primary() {
    const tok = next();
    if (!tok) throw new SyntaxError('unexpected end');
    switch (tok.t) {
      case 'num':
        return { type: 'num', v: tok.v };
      case 'str':
        return { type: 'str', v: tok.v };
      case 'errlit':
        return { type: 'error', v: tok.v };
      case 'cell':
        return reference(tok);
      case 'sheet': {
        const target = next();
        if (target?.t === 'cell') return reference(target, tok.v);
        if (target?.t === 'name' && isColRange(target)) return columns(target, tok.v);
        throw new SyntaxError('expected a reference');
      }
      case 'name': {
        // Column range A:A
        if (isColRange(tok)) return columns(tok);
        if (peek()?.t === 'op' && peek().v === '(') {
          next();
          const args = [];
          if (!(peek()?.t === 'op' && peek().v === ')')) {
            for (;;) {
              // Empty argument: =IF(A1,,2)
              if (peek()?.t === 'sep' || (peek()?.t === 'op' && peek().v === ')')) args.push({ type: 'empty' });
              else args.push(expr(0));
              if (peek()?.t === 'sep') {
                next();
                continue;
              }
              break;
            }
          }
          expect('op', ')');
          return { type: 'call', name: canonicalName(tok.v), args };
        }
        const name = canonicalName(tok.v);
        if (name === 'TRUE' || name === 'FALSE') return { type: 'bool', v: name === 'TRUE' };
        return { type: 'name', v: tok.v };
      }
      case 'op':
        if (tok.v === '(') {
          const e = expr(0);
          expect('op', ')');
          return e;
        }
        if (tok.v === '-' || tok.v === '+') return { type: 'unary', op: tok.v, arg: expr(UNARY) };
        throw new SyntaxError(`unexpected ${tok.v}`);
      default:
        throw new SyntaxError('unexpected token');
    }
  }

  /** Binary operators are left-associative (Excel computes 2^3^2 as 64). */
  function expr(minPrec) {
    let left = primary();
    for (;;) {
      const tok = peek();
      if (!tok || tok.t !== 'op') break;
      if (tok.v === '%') {
        next();
        left = { type: 'percent', arg: left };
        continue;
      }
      const prec = BINARY[tok.v];
      if (prec === undefined || prec < minPrec) break;
      next();
      left = { type: 'binary', op: tok.v, left, right: expr(prec + 1) };
    }
    return left;
  }

  const ast = expr(0);
  if (i < tokens.length) throw new SyntaxError('unexpected trailing input');
  return ast;
}
