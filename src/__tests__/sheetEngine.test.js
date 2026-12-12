import { describe, expect, it } from 'vitest';
import { Sheet } from '../modules/sheet/model/engine';
import { interpret, parseNumber, parseDate, dateToSerial, displayValue } from '../modules/sheet/model/values';
import { canonicalize, localize, shiftFormula, moveRows, moveCols } from '../modules/sheet/model/formula/rewrite';
import { colName, colIndex, parseRangeName } from '../modules/sheet/model/address';
import { parseCsv, serializeCsv, fromTsv, toTsv } from '../modules/sheet/model/csv';

const sheet = (rows, lang = 'en') => new Sheet({ rows: rows.map((r) => [...r]), lang, now: () => new Date(2026, 11, 9, 12, 0, 0) });
const val = (s, a) => {
  const m = /^([A-Z]+)(\d+)$/.exec(a);
  const v = s.value(Number(m[2]) - 1, colIndex(m[1]));
  return v?.code ?? v;
};

describe('addresses', () => {
  it('converts columns', () => {
    expect([0, 25, 26, 701, 702].map(colName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
    expect(colIndex('AA')).toBe(26);
    expect(parseRangeName('C3:A1')).toEqual({ r1: 0, c1: 0, r2: 2, c2: 2 });
  });
});

describe('input interpretation', () => {
  it('reads numbers in both conventions', () => {
    expect(parseNumber('3,5', 'en')).toBe(3.5);
    expect(parseNumber('3.5', 'fr')).toBe(3.5);
    expect(parseNumber('1,234', 'en')).toBe(1234);
    expect(parseNumber('1,234', 'fr')).toBe(1.234);
    expect(parseNumber('1 234,50', 'fr')).toBe(1234.5);
    expect(parseNumber('1.234,5', 'en')).toBe(1234.5);
    expect(parseNumber('1,234.5', 'fr')).toBe(1234.5);
    expect(parseNumber('12 %', 'fr')).toBeCloseTo(0.12);
    expect(parseNumber('12 €', 'fr')).toBe(12);
    expect(parseNumber('-$3.50', 'en')).toBe(null);
    expect(parseNumber('$-3.50', 'en')).toBe(-3.5);
    expect(parseNumber('12 34', 'fr')).toBe(null);
    expect(parseNumber('abc', 'fr')).toBe(null);
    expect(parseNumber('1.2.3', 'en')).toBe(null);
  });
  it('reads dates and booleans', () => {
    expect(parseDate('2026-12-09', 'en')).toBe(dateToSerial(2026, 12, 9));
    expect(parseDate('09/12/2026', 'fr')).toBe(dateToSerial(2026, 12, 9));
    expect(parseDate('12/09/2026', 'en')).toBe(dateToSerial(2026, 12, 9));
    expect(parseDate('31/02/2026', 'fr')).toBe(null);
    expect(dateToSerial(1900, 3, 1)).toBe(61); // same serials as Excel/LibreOffice
    expect(interpret('VRAI', 'fr').value).toBe(true);
    expect(interpret("'0123", 'fr')).toEqual({ kind: 'text', value: '0123' });
    expect(interpret('0123', 'fr', 'text')).toEqual({ kind: 'text', value: '0123' });
  });
  it('displays values', () => {
    expect(displayValue({ raw: '3,50', kind: 'number', value: 3.5 }, 'auto', 'fr')).toBe('3,50');
    expect(displayValue({ raw: '=A1', kind: 'formula', value: 0.1 + 0.2 }, 'auto', 'fr')).toBe('0,3');
    expect(displayValue({ raw: '=A1', kind: 'formula', value: 1234.5 }, 'number', 'fr')).toBe('1 234,50');
    expect(displayValue({ raw: '0.125', kind: 'number', value: 0.125 }, 'percent', 'en')).toBe('12.5%');
    expect(displayValue({ raw: '=A1', kind: 'formula', value: true }, 'auto', 'fr')).toBe('VRAI');
  });
});

describe('formulas', () => {
  const s = sheet([
    ['City', 'Pop', 'Share'],
    ['Nantes', '320000', '=B2/B$5'],
    ['Rennes', '225000', '=B3/B$5'],
    ['Brest', '140000', '=B4/B$5'],
    ['Total', '=SUM(B2:B4)', '=SUM(C2:C4)'],
  ]);
  it('computes references, ranges and functions', () => {
    expect(val(s, 'B5')).toBe(685000);
    expect(val(s, 'C5')).toBeCloseTo(1);
    expect(val(s, 'C2')).toBeCloseTo(320000 / 685000);
  });
  it('follows operator precedence like Excel', () => {
    const t = sheet([['=1+2*3', '=-2^2', '=2^3^2', '=10%', '=1+50%', '="a"&1+1', '=1<2', '=(1+2)*3']]);
    expect(['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1'].map((a) => val(t, a))).toEqual([7, 4, 64, 0.1, 1.5, 'a2', true, 9]);
  });
  it('implements the function list', () => {
    const t = sheet([
      ['1', '2', 'x', '', 'TRUE'],
      ['=AVERAGE(A1:E1)', '=COUNT(A1:E1)', '=COUNTA(A1:E1)', '=MIN(A1:B1)', '=MAX(A1:B1,7)'],
      ['=IF(A1>0,"pos","neg")', '=AND(A1,B1)', '=OR(0,FALSE)', '=NOT(A1)', '=ROUND(2.675,2)'],
      ['=CONCAT(A1:C1)', '=CONCATENATE("a","b")', '=ABS(-3)', '=IFERROR(1/0,"z")', '=LEN("été")'],
      ['=UPPER("é")', '=COUNTIF(A1:E1,">1")', '=SUMIF(A1:B1,">1")', '=SUM(A:A)', '=TODAY()'],
    ]);
    expect(['A2', 'B2', 'C2', 'D2', 'E2'].map((a) => val(t, a))).toEqual([1.5, 2, 4, 1, 7]);
    expect(['A3', 'B3', 'C3', 'D3', 'E3'].map((a) => val(t, a))).toEqual(['pos', true, false, false, 2.68]);
    expect(['A4', 'B4', 'C4', 'D4', 'E4'].map((a) => val(t, a))).toEqual(['12x', 'ab', 3, 'z', 3]);
    expect(['A5', 'B5', 'C5'].map((a) => val(t, a))).toEqual(['É', 1, 2]);
    expect(val(t, 'E5')).toBe(dateToSerial(2026, 12, 9));
    expect(t.cell(4, 4).isDate).toBe(true);
  });
  it('reports errors', () => {
    const t = sheet([['=1/0', '=A1+1', '=FOO(1)', '="a"*2', '=E1', '=D1', '=SUM(', '=SUM(A1)']]);
    expect(['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1'].map((a) => val(t, a))).toEqual([
      '#DIV/0!', '#DIV/0!', '#NAME?', '#VALUE!', '#CIRC!', '#VALUE!', '#ERROR!', '#DIV/0!',
    ]);
    const cycle = sheet([['=B1', '=A1']]);
    expect([val(cycle, 'A1'), val(cycle, 'B1')]).toEqual(['#CIRC!', '#CIRC!']);
  });
  it('survives long dependency chains', () => {
    const rows = [['1']];
    for (let r = 1; r < 20000; r += 1) rows.push([`=A${r}+1`]);
    const t = sheet(rows);
    expect(t.value(19999, 0)).toBe(20000);
  });
  it('uses dates in arithmetic', () => {
    const t = sheet([['2026-12-09', '=A1+1', '=B1-A1']]);
    expect(t.cell(0, 1).isDate).toBe(true);
    expect(t.cell(0, 2).isDate).toBe(false);
    expect(val(t, 'C1')).toBe(1);
  });
});

describe('language', () => {
  it('canonicalizes French input', () => {
    expect(canonicalize('=SOMME(A1;A2)', 'fr')).toBe('=SUM(A1,A2)');
    expect(canonicalize('=ARRONDI(2,5;0)', 'fr')).toBe('=ROUND(2.5,0)');
    expect(canonicalize('=arrondi(2,5)', 'fr')).toBe('=ROUND(2.5)');
    expect(canonicalize('=SUM(a1,2)', 'fr')).toBe('=SUM(A1,2)');
    expect(canonicalize('=SI(A1>0;"oui; non";FAUX)', 'fr')).toBe('=IF(A1>0,"oui; non",FALSE)');
    expect(canonicalize('=NB.SI(A:A;">5")', 'fr')).toBe('=COUNTIF(A:A,">5")');
    expect(canonicalize('=SUM(', 'fr')).toBe('=SUM(');
  });
  it('localizes for display', () => {
    expect(localize('=SUM(A1,2.5)', 'fr')).toBe('=SOMME(A1;2,5)');
    expect(localize('=IF(TRUE,"a,b",1)', 'fr')).toBe('=SI(VRAI;"a,b";1)');
    expect(localize('=SUM(A1,2.5)', 'en')).toBe('=SUM(A1,2.5)');
  });
});

describe('reference rewriting', () => {
  it('shifts relative references only', () => {
    expect(shiftFormula('=A1+$B$2+C$3+$D4', 2, 1)).toBe('=B3+$B$2+D$3+$D6');
    expect(shiftFormula('=SUM(A:A)+A1', 0, 1)).toBe('=SUM(B:B)+B1');
    expect(shiftFormula('=A1', -1, 0)).toBe('=#REF!');
  });
  it('follows inserted and deleted rows/columns', () => {
    expect(moveRows('=SUM(A1:A10)+A11', 5, 2)).toBe('=SUM(A1:A12)+A13');
    expect(moveRows('=A5+A6+A7', 4, -1)).toBe('=#REF!+A5+A6');
    expect(moveCols('=B1+SUM(C:C)', 1, 1)).toBe('=C1+SUM(D:D)');
  });
  it('keeps formulas consistent when the sheet changes', () => {
    const t = sheet([['1'], ['2'], ['=SUM(A1:A2)']]);
    t.insertRows(1, 1);
    t.setRaw(1, 0, '10');
    expect(t.raw(3, 0)).toBe('=SUM(A1:A3)');
    expect(t.value(3, 0)).toBe(13);
    const snap = t.snapshotFormulas();
    t.deleteRows(0, 1);
    expect(t.raw(2, 0)).toBe('=SUM(#REF!:A2)');
    const removed = t.spliceRows(0, 0, [['1']]);
    expect(removed).toEqual([]);
    t.restoreFormulas(snap);
    expect(t.value(3, 0)).toBe(13);
  });
  it('sorts rows and moves their formulas', () => {
    const t = sheet([['b', '2', '=B1*10'], ['a', '1', '=B2*10'], ['', '9'], ['c', '3', '=B4*10']]);
    const order = t.sortRows(0, 3, 0, 1);
    expect(t.rows.map((r) => r[0] ?? '')).toEqual(['a', 'b', 'c', '']);
    expect([t.value(0, 2), t.value(1, 2), t.value(2, 2)]).toEqual([10, 20, 30]);
    t.unpermuteRows(0, order);
    expect(t.rows.map((r) => r[0] ?? '')).toEqual(['b', 'a', '', 'c']);
    expect(t.raw(0, 2)).toBe('=B1*10');
  });
});

describe('CSV', () => {
  it('round-trips files byte for byte', () => {
    const files = [
      'a,b,c\r\n1,2,3\r\n',
      '﻿Ville;Pop\nNantes;320000\nSaint-Étienne;170 000\n',
      'a;"b;c"\n1;2\n',
      'a\tb\n1\t2\n',
      'x,"quoted, comma","multi\nline","say ""hi"""\n',
      'a,b,,\n1,,,\n',
      'single\nline',
    ];
    for (const text of files) {
      const { rows, meta, width } = parseCsv(text);
      expect(serializeCsv(new Sheet({ rows }), meta, width)).toBe(text);
    }
  });
  it('writes values of formulas in the file convention', () => {
    const { rows, meta } = parseCsv('a;b\n1,5;=A2*2\n');
    expect(serializeCsv(new Sheet({ rows, lang: 'fr' }), meta)).toBe('a;b\n1,5;3\n');
  });
  it('exchanges tab-separated text with other spreadsheets', () => {
    expect(fromTsv('a\tb\r\n1\t2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(fromTsv('single')).toEqual([['single']]);
    expect(toTsv([['a\tb', 'c']])).toBe('"a\tb"\tc');
  });
});

describe('display', () => {
  it('shows file decimals with the language separator', async () => {
    const { displayValue, interpret } = await import('../modules/sheet/model/values');
    const cell = (raw) => ({ raw, ...interpret(raw, 'fr') });
    expect(displayValue(cell('1200.5'), 'auto', 'fr')).toBe('1200,5');
    expect(displayValue(cell('1 200,50'), 'auto', 'fr')).toBe('1 200,50');
    expect(displayValue(cell('1200.5'), 'auto', 'en')).toBe('1200.5');
  });
});
