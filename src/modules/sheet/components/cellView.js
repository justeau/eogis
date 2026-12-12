/**
 * What a cell shows and how: text, CSS of the font, colours, alignment and borders.
 * Shared by the grid and the printed sheet.
 */
import { displayValue, isError } from '../model/values';
import { fontCss } from '../../doc/rich/fonts';

export const PT = 96 / 72;

/** "0.74pt solid #000000" → CSS border ("1px solid #000000"), or null. */
export function borderCss(b) {
  if (!b) return null;
  const m = /^([\d.]+)(pt|px|cm|mm|in)?\s+(\w+)\s+(#[0-9a-f]{3,8}|\w+)/i.exec(b.trim());
  if (!m) return null;
  const n = Number(m[1]) * ({ pt: PT, px: 1, cm: 37.8, mm: 3.78, in: 96 }[m[2] || 'pt'] || PT);
  const style = ['solid', 'dashed', 'dotted', 'double'].includes(m[3]) ? m[3] : 'solid';
  const w = style === 'double' ? 3 : n <= 1.4 ? 1 : n <= 2.4 ? 2 : 3;
  return `${w}px ${style} ${m[4]}`;
}

/** Border width in px (to inset the content). */
export const borderWidth = (css) => (css ? Number.parseInt(css, 10) || 1 : 0);

/**
 * @returns {{ text, kind: 'num'|'bool'|'error'|'text'|'', st: style, cond: conditional style, align }}
 */
export function cellView(sheet, r, c) {
  const cell = sheet.cell(r, c);
  const own = sheet.style(r, c);
  const cond = sheet.condStyle(r, c);
  const st = cond ? { ...(own || {}), ...cond } : own;
  let text = '';
  let kind = '';
  if (cell.kind !== 'empty') {
    const fmt = sheet.numFmt(r, c);
    text = displayValue(cell, cell.isDate && fmt === 'auto' && cell.kind === 'formula' ? 'date' : fmt, sheet.lang, st?.dec);
    if (isError(cell.value)) kind = 'error';
    else if (typeof cell.value === 'number') kind = 'num';
    else if (typeof cell.value === 'boolean') kind = 'bool';
    else kind = 'text';
  }
  const align = st?.align || (kind === 'num' ? 'right' : kind === 'bool' || kind === 'error' ? 'center' : 'left');
  return { text, kind, st, align };
}

/** CSS of the cell box and its text. */
export function cellCss(st, align, defaults) {
  const css = {};
  if (!st) return css;
  if (st.font && st.font !== defaults?.font) css.fontFamily = fontCss(st.font);
  if (st.size && st.size !== defaults?.size) css.fontSize = `${st.size * PT}px`;
  if (st.bold) css.fontWeight = 700;
  if (st.italic) css.fontStyle = 'italic';
  const deco = [st.underline && 'underline', st.strike && 'line-through'].filter(Boolean);
  if (deco.length) css.textDecoration = deco.join(' ');
  if (st.color) css.color = st.color;
  if (st.bg) css.background = st.bg;
  if (st.indent) css[align === 'right' ? 'paddingRight' : 'paddingLeft'] = 6 + st.indent * 13;
  return css;
}

export const VALIGN = { top: 'flex-start', middle: 'center', bottom: 'flex-end' };
export const HALIGN = { left: 'flex-start', center: 'center', right: 'flex-end', justify: 'flex-start' };
