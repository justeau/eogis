import { describe, expect, it } from 'vitest';
import { Sheet } from '../modules/sheet/model/engine';
import { canonicalize } from '../modules/sheet/model/formula/rewrite';

// A1:B4 = data; formulas go to D1 and are read back.
const DATA = [
  ['10', 'apple'],
  ['20', 'pear'],
  ['30', 'apple'],
  ['', 'TRUE'],
];

function run(formula, lang = 'en') {
  const sheet = new Sheet({ rows: DATA.map((r) => [...r]), lang });
  sheet.setRaw(0, 3, lang === 'en' ? formula : canonicalize(formula, lang));
  const v = sheet.cell(0, 3).value;
  return v && typeof v === 'object' && 'code' in v ? v.code : v;
}

describe('formula catalogue', () => {
  it.each([
    ['=1+2*3', 7],
    ['=(1+2)*3', 9],
    ['=2^3^2', 64],
    ['=-2^2', 4],
    ['=50%', 0.5],
    ['=10/4', 2.5],
    ['=1/0', '#DIV/0!'],
    ['="a"&"b"&1', 'ab1'],
    ['=A1+A2', 30],
    ['=SUM(A1:A4)', 60],
    ['=SUM(A:A)', 60],
    ['=AVERAGE(A1:A3)', 20],
    ['=MIN(A1:A3)', 10],
    ['=MAX(A1:A3)', 30],
    ['=COUNT(A1:B4)', 3],
    ['=COUNTA(A1:B4)', 7],
    ['=IF(A1>5,"big","small")', 'big'],
    ['=IF(A1>50,"big")', false],
    ['=IFERROR(1/0,"none")', 'none'],
    ['=AND(A1>5,A2>5)', true],
    ['=OR(A1>50,A2>50)', false],
    ['=NOT(A1=10)', false],
    ['=ROUND(2.345,2)', 2.35],
    ['=ROUND(1234,-2)', 1200],
    ['=ABS(-3)', 3],
    ['=CONCAT(B1,"-",B2)', 'apple-pear'],
    ['=LEN(B1)', 5],
    ['=UPPER(B2)', 'PEAR'],
    ['=LOWER("ÉTÉ")', 'été'],
    ['=COUNTIF(B1:B3,"apple")', 2],
    ['=COUNTIF(A1:A3,">15")', 2],
    ['=SUMIF(B1:B3,"apple",A1:A3)', 40],
    ['=A1="10"', false],
    ['=B1<B2', true],
    ['=Z99', 0],
    ['=FOO(1)', '#NAME?'],
    ['=D1+1', '#CIRC!'],
  ])('%s → %s', (formula, expected) => {
    const got = run(formula);
    if (typeof expected === 'number') expect(got).toBeCloseTo(expected, 10);
    else expect(got).toBe(expected);
  });

  it.each([
    ['=SOMME(A1:A3;5)', 65],
    ['=MOYENNE(A1:A3)', 20],
    ['=SI(A1>5;"oui";"non")', 'oui'],
    ['=ARRONDI(2,345;2)', 2.35],
    ['=NB.SI(B1:B3;"apple")', 2],
    ['=SOMME.SI(B1:B3;"apple";A1:A3)', 40],
  ])('French: %s → %s', (formula, expected) => {
    const got = run(formula, 'fr');
    if (typeof expected === 'number') expect(got).toBeCloseTo(expected, 10);
    else expect(got).toBe(expected);
  });
});
