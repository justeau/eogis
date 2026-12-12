/**
 * A workbook: ordered sheets, references between them ("Budget!B4"), named ranges.
 * Changing any sheet clears every computed value (formulas may read other sheets).
 */
import { Sheet } from './engine';
import { renameSheetRefs } from './formula/rewrite';
import { evaluate } from './formula/evaluate';
import { parse } from './formula/parser';
import { err } from './values';

export class Book {
  constructor({ sheets = [], lang = 'en', now = () => new Date(), names = {}, active = 0 } = {}) {
    this.sheets = [];
    this.lang = lang;
    this.now = now;
    /** name → canonical formula of what it points to ("=Feuille1!$A$1:$B$9") */
    this.names = { ...names };
    this.evaluating = new Set();
    this.version = 0;
    this.active = active;
    this.namedAsts = new Map();
    sheets.forEach((s) => this.attach(s));
  }

  attach(sheet, index = this.sheets.length) {
    sheet.book = this;
    sheet.lang = this.lang;
    sheet.now = this.now;
    this.sheets.splice(index, 0, sheet);
    this.invalidate();
    return sheet;
  }

  byName(name) {
    const low = String(name).toLocaleLowerCase();
    return this.sheets.find((s) => s.name.toLocaleLowerCase() === low) ?? null;
  }

  setLang(lang) {
    this.lang = lang;
    for (const s of this.sheets) s.lang = lang;
    this.invalidate();
  }

  invalidate() {
    this.version += 1;
    this.namedAsts.clear();
    for (const s of this.sheets) s.clearCache();
  }

  /** Value of a named range seen from `from` (a Range, or a value). undefined when unknown. */
  named(name, from) {
    const key = Object.keys(this.names).find((k) => k.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (!key) return undefined;
    let ast = this.namedAsts.get(key);
    if (!ast) {
      try {
        ast = parse(this.names[key].replace(/^=/, ''), { semicolon: false });
      } catch {
        ast = null;
      }
      this.namedAsts.set(key, ast);
    }
    return ast ? evaluate(ast, from) : err('#NAME?');
  }

  /** A name not used yet: "Feuille2", "Feuille3"… */
  uniqueName(base) {
    let n = this.sheets.length + 1;
    let name = `${base}${n}`;
    while (this.byName(name)) name = `${base}${(n += 1)}`;
    return name;
  }

  static validName(name) {
    return !!name && name.length <= 100 && !/[[\]*?:/\\]/.test(name) && name[0] !== "'" && name[name.length - 1] !== "'";
  }

  addSheet(name, index = this.sheets.length, init = {}) {
    return this.attach(new Sheet({ name, lang: this.lang, now: this.now, ...init }), index);
  }

  /** Every formula and name of the book through fn. */
  rewriteAll(fn) {
    for (const s of this.sheets) s.rows.forEach((row) => row.forEach((raw, c) => raw[0] === '=' && (row[c] = fn(raw))));
    for (const [k, v] of Object.entries(this.names)) this.names[k] = fn(v);
    this.invalidate();
  }

  renameSheet(sheet, name) {
    const old = sheet.name;
    sheet.name = name;
    this.rewriteAll((raw) => renameSheetRefs(raw, old, name));
  }

  /** @returns { index, sheet } for undo */
  removeSheet(sheet) {
    const index = this.sheets.indexOf(sheet);
    this.sheets.splice(index, 1);
    this.rewriteAll((raw) => renameSheetRefs(raw, sheet.name, null));
    if (this.active >= this.sheets.length) this.active = this.sheets.length - 1;
    return { index, sheet };
  }

  moveSheet(sheet, to) {
    const from = this.sheets.indexOf(sheet);
    this.sheets.splice(from, 1);
    this.sheets.splice(to, 0, sheet);
    this.invalidate();
  }
}

/** A book with a single sheet. */
export function singleSheetBook(sheet, opts = {}) {
  return new Book({ sheets: [sheet], lang: sheet.lang, now: sheet.now, ...opts });
}
