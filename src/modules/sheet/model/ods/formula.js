/**
 * Formulas between the canonical (Excel A1) form and OpenFormula, the form of .ods files:
 *   =SUM(A1:B2,Feuille2!C3,TRUE)  ⇄  of:=SUM([.A1:.B2];[$Feuille2.C3];TRUE())
 */
import { tokenize } from '../formula/tokenizer';
import { fromOdfName, toOdfName } from '../formula/names';

const MAX_ROW = 1048576;
const plainSheet = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Sheet name in an ODF address ($Feuille2, $'Mon budget'). */
export const odfSheet = (name) => (plainSheet.test(name) ? name : `'${name.replace(/'/g, "''")}'`);
/** Sheet name in a canonical formula. */
const a1Sheet = (name) => (/^[A-Za-z_À-ſ][A-Za-z0-9_À-ſ]*$/.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`);

/** "$'Mon budget'.$A$1" → { sheet, cell } */
function splitAddress(part) {
  let p = part.trim();
  let sheet = '';
  if (p.startsWith('$')) p = p.slice(1);
  if (p.startsWith("'")) {
    let i = 1;
    for (; i < p.length; i += 1) {
      if (p[i] === "'") {
        if (p[i + 1] === "'") i += 1;
        else break;
      }
    }
    sheet = p.slice(1, i).replace(/''/g, "'");
    p = p.slice(i + 1);
  } else {
    const dot = p.lastIndexOf('.');
    sheet = p.slice(0, Math.max(dot, 0));
    p = p.slice(dot);
  }
  return { sheet, cell: p.replace(/^\./, '') };
}

/** "[.A$1:.B2]" contents → canonical reference. */
function refToA1(ref) {
  const parts = ref.split(':');
  const first = splitAddress(parts[0]);
  const out = [];
  parts.forEach((part, i) => {
    const { sheet, cell } = i === 0 ? first : splitAddress(part);
    const prefix = sheet && (i === 0 || sheet !== first.sheet) ? `${a1Sheet(sheet)}!` : '';
    out.push(prefix + cell);
  });
  // Whole columns: A$1:A$1048576 → A:A
  const m = /^(.*!)?(\$?[A-Z]+)\$?1:(\$?[A-Z]+)\$?1048576$/.exec(out.join(':'));
  if (m) return `${m[1] || ''}${m[2]}:${m[3]}`;
  return out.join(':');
}

/** OpenFormula (with or without the "of:=" prefix) → canonical body (without "="). */
export function odfToA1(formula) {
  const body = formula.replace(/^(of:|msoxl:)?=/, '');
  let out = '';
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < body.length && !(body[j] === '"' && body[j + 1] !== '"')) j += body[j] === '"' ? 2 : 1;
      out += body.slice(i, j + 1);
      i = j;
    } else if (ch === '[') {
      const close = body.indexOf(']', i);
      out += refToA1(body.slice(i + 1, close === -1 ? body.length : close));
      i = close === -1 ? body.length : close;
    } else if (ch === ';') out += ',';
    else if (/[A-Za-z_]/.test(ch) && !/[A-Za-z0-9_.$]/.test(body[i - 1] || '')) {
      const m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(body.slice(i));
      const name = m[0];
      const after = body.slice(i + name.length);
      if (/^\s*\(/.test(after)) {
        const canon = fromOdfName(name);
        // TRUE() / FALSE() are constants in canonical form.
        const empty = /^\s*\(\s*\)/.exec(after);
        if ((canon === 'TRUE' || canon === 'FALSE') && empty) {
          out += canon;
          i += name.length + empty[0].length - 1;
          continue;
        }
        out += canon;
      } else out += name;
      i += name.length - 1;
    } else out += ch;
  }
  return out;
}

const isColName = (v) => /^[A-Z]{1,3}$/.test(v);

/** Canonical formula ("=...") → OpenFormula ("of:=..."). */
export function a1ToOdf(raw) {
  let tokens;
  try {
    tokens = tokenize(raw.slice(1), { semicolon: false });
  } catch {
    return null;
  }
  const cellText = (t) => `${t.absC ? '$' : ''}${t.col}${t.absR ? '$' : ''}${t.row}`;
  let out = '';
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    out += t.pre;
    let sheet = null;
    let k = i;
    if (t.t === 'sheet') {
      sheet = t.v;
      k = i + 1;
    }
    const ref = tokens[k];
    const sheetPart = (s) => (s ? `$${odfSheet(s)}` : '');
    if (ref && ref.t === 'cell' && (sheet || t.t === 'cell')) {
      let text = `${sheetPart(sheet)}.${cellText(ref)}`;
      let end = k;
      if (tokens[k + 1]?.t === 'op' && tokens[k + 1].v === ':') {
        let j = k + 2;
        let sheet2 = null;
        if (tokens[j]?.t === 'sheet') sheet2 = tokens[j++].v;
        if (tokens[j]?.t === 'cell') {
          text += `:${sheet2 && sheet2 !== sheet ? sheetPart(sheet2) : ''}.${cellText(tokens[j])}`;
          end = j;
        }
      }
      out += `[${text}]`;
      i = end;
      continue;
    }
    if (ref && ref.t === 'name' && isColName(ref.v) && tokens[k + 1]?.t === 'op' && tokens[k + 1].v === ':' && tokens[k + 2]?.t === 'name' && isColName(tokens[k + 2].v)) {
      const a = tokens[k + 2];
      out += `[${sheetPart(sheet)}.${ref.abs ? '$' : ''}${ref.v}$1:.${a.abs ? '$' : ''}${a.v}$${MAX_ROW}]`;
      i = k + 2;
      continue;
    }
    if (t.t === 'sheet') {
      // A sheet prefix that does not precede a reference: keep the text.
      out += t.text;
      continue;
    }
    if (t.t === 'name') {
      const isCall = tokens[i + 1]?.t === 'op' && tokens[i + 1].v === '(';
      if (isCall) out += toOdfName(t.v);
      else if (t.v === 'TRUE' || t.v === 'FALSE') out += `${t.v}()`;
      else out += t.text;
      continue;
    }
    if (t.t === 'sep') out += ';';
    else out += t.text;
  }
  return `of:=${out}${tokens.trail || ''}`;
}

/** "Data!$E$2:$E$6" (canonical, without "=") → "$Data.$E$2:.$E$6"; null when not a plain range. */
export function rangeToOdfAddress(ref, defaultSheet) {
  const m = /^(?:(?:'((?:[^']|'')+)'|([^!'"]+))!)?(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?$/.exec(ref.replace(/^=/, ''));
  if (!m) return null;
  const sheet = (m[1] ?? m[2] ?? defaultSheet).replace(/''/g, "'");
  return `$${odfSheet(sheet)}.${m[3]}${m[4] ? `:.${m[4]}` : ''}`;
}

/** "$Data.$E$2:.$E$6" → "Data!$E$2:$E$6" */
export const odfAddressToRange = (address) => refToA1(address);
