import { describe, expect, it } from 'vitest';
import { Sheet } from '../modules/sheet/model/engine';
import { Book } from '../modules/sheet/model/book';
import { canonicalize, localize, moveRows, renameSheetRefs } from '../modules/sheet/model/formula/rewrite';
import { dateToSerial, formatCode, formatNumber, displayValue } from '../modules/sheet/model/values';
import { FUNCTION_NAMES } from '../modules/sheet/model/formula/functions';
import { FR_NAMES } from '../modules/sheet/model/formula/names';

// Data on sheet "Data": a small sales table.
//    A        B        C      D            E
// 1  City     Product  Qty    Date         Price
// 2  Nantes   apple    10     2026-01-15   1.5
// 3  Rennes   pear    20     2026-02-20   2
// 4  Nantes   pear    30     2026-03-05   2.5
// 5  Brest    apple    40     2026-03-31   1
// 6  Rennes   kiwi              ''         3
const DATA = [
  ['City', 'Product', 'Qty', 'Date', 'Price'],
  ['Nantes', 'apple', '10', '2026-01-15', '1.5'],
  ['Rennes', 'pear', '20', '2026-02-20', '2'],
  ['Nantes', 'pear', '30', '2026-03-05', '2.5'],
  ['Brest', 'apple', '40', '2026-03-31', '1'],
  ['Rennes', 'kiwi', '', '', '3'],
];
const NOW = () => new Date(2026, 11, 10, 14, 30, 0);

function makeBook(lang = 'en') {
  const data = new Sheet({ name: 'Data', rows: DATA.map((r) => [...r]) });
  const calc = new Sheet({ name: 'Calc', rows: [] });
  const other = new Sheet({ name: 'Mon budget', rows: [['100', '200']] });
  return new Book({ sheets: [data, calc, other], lang, now: NOW, names: { Prices: '=Data!$E$2:$E$6', Rate: '=Calc!$Z$1' } });
}

/** Formula written in Data!H1 (same sheet as the data). */
function run(formula, lang = 'en') {
  const book = makeBook(lang);
  const s = book.byName('Data');
  s.setRaw(0, 7, lang === 'en' ? formula : canonicalize(formula, lang));
  const v = s.cell(0, 7).value;
  return v && typeof v === 'object' && 'code' in v ? v.code : v;
}

const check = (got, expected) => {
  if (typeof expected === 'number') expect(got).toBeCloseTo(expected, 6);
  else expect(got).toBe(expected);
};

const D = (y, m, d) => dateToSerial(y, m, d);

describe('functions', () => {
  it.each([
    // Aggregates
    ['=SUM(C2:C6)', 100],
    ['=SUM(C:C)', 100],
    ['=AVERAGE(C2:C6)', 25],
    ['=MIN(C2:C6)', 10],
    ['=MAX(C2:C6,55)', 55],
    ['=PRODUCT(2,3,4)', 24],
    ['=MEDIAN(C2:C5)', 25],
    ['=MEDIAN(1,3,2)', 2],
    ['=STDEV(2,4,4,4,5,5,7,9)', 2.138089935],
    ['=STDEV.S(2,4,4,4,5,5,7,9)', 2.138089935],
    ['=STDEV.P(2,4,4,4,5,5,7,9)', 2],
    ['=VAR.P(2,4,4,4,5,5,7,9)', 4],
    ['=VAR(1,2,3,4)', 1.666666667],
    ['=COUNT(A1:E6)', 13],
    ['=COUNTA(A2:A6)', 5],
    ['=COUNTBLANK(C2:D6)', 2],
    ['=LARGE(C2:C6,2)', 30],
    ['=SMALL(C2:C6,1)', 10],
    ['=SMALL(C2:C6,9)', '#NUM!'],
    ['=RANK(30,C2:C5)', 2],
    ['=RANK(30,C2:C5,1)', 3],
    ['=RANK.EQ(99,C2:C5)', '#N/A'],
    ['=SUMPRODUCT(C2:C5,E2:E5)', 15 + 40 + 75 + 40],
    // Conditional aggregates
    ['=COUNTIF(A2:A6,"Nantes")', 2],
    ['=COUNTIF(A2:A6,"N*")', 2],
    ['=COUNTIF(A2:A6,"<>Nantes")', 3],
    ['=COUNTIF(C2:C6,">=20")', 3],
    ['=COUNTIF(C2:C6,"")', 1],
    ['=COUNTIFS(A2:A6,"Nantes",B2:B6,"pear")', 1],
    ['=COUNTIFS(C2:C6,">10",C2:C6,"<40")', 2],
    ['=SUMIF(A2:A6,"Rennes",C2:C6)', 20],
    ['=SUMIF(C2:C6,">15")', 90],
    ['=SUMIFS(C2:C6,B2:B6,"apple",A2:A6,"Brest")', 40],
    ['=SUMIFS(C2:C6,D2:D6,">=2026-02-01",D2:D6,"<2026-03-31")', 50],
    ['=AVERAGEIF(B2:B6,"pear",C2:C6)', 25],
    ['=AVERAGEIF(B2:B6,"melon",C2:C6)', '#DIV/0!'],
    ['=AVERAGEIFS(E2:E6,A2:A6,"Rennes")', 2.5],
    ['=MAXIFS(C2:C6,B2:B6,"apple")', 40],
    ['=MINIFS(C2:C6,B2:B6,"apple")', 10],
    ['=SUMIFS(C2:C6,B2:B3,"apple")', '#VALUE!'],
    // Logic
    ['=IF(C2>5,"big","small")', 'big'],
    ['=IF(C2>50,"big")', false],
    ['=IF(C2>50,,1)', 1],
    ['=IFS(C2>50,"a",C2>5,"b")', 'b'],
    ['=IFS(C2>50,"a")', '#N/A'],
    ['=SWITCH(A3,"Nantes",1,"Rennes",2,0)', 2],
    ['=SWITCH(A6,"Nantes",1,"Brest",3)', '#N/A'],
    ['=SWITCH(9,1,"a","default")', 'default'],
    ['=IFERROR(1/0,"none")', 'none'],
    ['=IFNA(VLOOKUP("Lyon",A2:C6,3,FALSE),"?")', '?'],
    ['=IFNA(1/0,"?")', '#DIV/0!'],
    ['=AND(C2>5,C3>5)', true],
    ['=OR(C2>50,C3>50)', false],
    ['=XOR(TRUE,FALSE,TRUE)', false],
    ['=XOR(TRUE,FALSE)', true],
    ['=NOT(C2=10)', false],
    ['=TRUE()', true],
    ['=CHOOSE(2,"a","b","c")', 'b'],
    ['=CHOOSE(4,"a","b","c")', '#VALUE!'],
    // Information
    ['=ISBLANK(C6)', true],
    ['=ISBLANK(A6)', false],
    ['=ISNUMBER(C2)', true],
    ['=ISTEXT(A2)', true],
    ['=ISLOGICAL(TRUE)', true],
    ['=ISERROR(1/0)', true],
    ['=ISERR(NA())', false],
    ['=ISNA(NA())', true],
    ['=ISEVEN(4)', true],
    ['=ISODD(-3)', true],
    ['=N("x")', 0],
    ['=T(5)', ''],
    ['=ROW(C5)', 5],
    ['=ROW()', 1],
    ['=COLUMN()', 8],
    ['=COLUMN(D2:E3)', 4],
    ['=ROWS(A1:E6)', 6],
    ['=COLUMNS(A1:E6)', 5],
    // Lookup
    ['=VLOOKUP("Brest",A2:E6,3,FALSE)', 40],
    ['=VLOOKUP("R*",A2:E6,2,FALSE)', 'pear'],
    ['=VLOOKUP("Lyon",A2:E6,2,FALSE)', '#N/A'],
    ['=VLOOKUP("Brest",A2:E6,9,FALSE)', '#REF!'],
    ['=VLOOKUP(25,C2:E5,3)', 2],
    ['=VLOOKUP(5,C2:E5,3)', '#N/A'],
    ['=HLOOKUP("Qty",A1:E3,2,FALSE)', 10],
    ['=MATCH("Brest",A2:A6,0)', 4],
    ['=MATCH(35,C2:C5,1)', 3],
    ['=MATCH(35,C2:C5)', 3],
    ['=MATCH("x",A2:A6,0)', '#N/A'],
    ['=INDEX(A2:E6,3,2)', 'pear'],
    ['=INDEX(C2:C6,4)', 40],
    ['=INDEX(A1:E1,3)', 'Qty'],
    ['=INDEX(A2:E6,9,1)', '#REF!'],
    ['=SUM(INDEX(C2:E6,0,1))', 100],
    ['=INDEX(A2:E6,MATCH("Brest",A2:A6,0),5)', 1],
    ['=XLOOKUP("Brest",A2:A6,C2:C6)', 40],
    ['=XLOOKUP("Rennes",A2:A6,C2:C6,0,0,-1)', 0],
    ['=XLOOKUP("Lyon",A2:A6,C2:C6,"absent")', 'absent'],
    ['=XLOOKUP("Lyon",A2:A6,C2:C6)', '#N/A'],
    ['=XLOOKUP(25,C2:C5,A2:A5,,-1)', 'Rennes'],
    ['=XLOOKUP(25,C2:C5,A2:A5,,1)', 'Nantes'],
    ['=SUM(XLOOKUP("Nantes",A2:A6,C2:E6))', 10 + D(2026, 1, 15) + 1.5],
    ['=XMATCH("pear",B2:B6)', 2],
    ['=XMATCH("pear",B2:B6,0,-1)', 3],
    // Math
    ['=ROUND(2.345,2)', 2.35],
    ['=ROUND(-2.5,0)', -3],
    ['=ROUND(1234,-2)', 1200],
    ['=ROUNDUP(2.341,2)', 2.35],
    ['=ROUNDUP(-2.1,0)', -3],
    ['=ROUNDDOWN(2.349,2)', 2.34],
    ['=TRUNC(-2.9)', -2],
    ['=INT(-2.1)', -3],
    ['=ABS(-3)', 3],
    ['=SIGN(-7)', -1],
    ['=MOD(10,3)', 1],
    ['=MOD(-10,3)', 2],
    ['=MOD(5,0)', '#DIV/0!'],
    ['=QUOTIENT(10,3)', 3],
    ['=CEILING(4.1,0.5)', 4.5],
    ['=CEILING(12)', 12],
    ['=FLOOR(4.9,2)', 4],
    ['=MROUND(17,5)', 15],
    ['=MROUND(18,5)', 20],
    ['=SQRT(16)', 4],
    ['=SQRT(-1)', '#NUM!'],
    ['=POWER(2,10)', 1024],
    ['=EXP(0)', 1],
    ['=LN(EXP(2))', 2],
    ['=LOG(1000)', 3],
    ['=LOG(8,2)', 3],
    ['=LOG10(0.01)', -2],
    ['=PI()', Math.PI],
    ['=RANDBETWEEN(3,3)', 3],
    ['=AND(RAND()>=0,RAND()<1)', true],
    // Text
    ['=CONCAT(A2,"-",B2)', 'Nantes-apple'],
    ['=CONCATENATE("a",1,TRUE)', 'a1TRUE'],
    ['=TEXTJOIN(", ",TRUE,A2:A4,"",B6)', 'Nantes, Rennes, Nantes, kiwi'],
    ['=TEXTJOIN("/",FALSE,"a","","b")', 'a//b'],
    ['=LEN("été")', 3],
    ['=UPPER("é")', 'É'],
    ['=LOWER("ÉTÉ")', 'été'],
    ['=PROPER("jean-pierre DUPONT")', 'Jean-Pierre Dupont'],
    ['=TRIM("  a   b ")', 'a b'],
    ['=LEFT("Bonjour",3)', 'Bon'],
    ['=LEFT("Bonjour")', 'B'],
    ['=RIGHT("Bonjour",4)', 'jour'],
    ['=MID("Bonjour",4,2)', 'jo'],
    ['=REPT("ab",3)', 'ababab'],
    ['=EXACT("a","A")', false],
    ['=SUBSTITUTE("a-b-c","-","/")', 'a/b/c'],
    ['=SUBSTITUTE("a-b-c","-","/",2)', 'a-b/c'],
    ['=REPLACE("abcdef",2,3,"X")', 'aXef'],
    ['=FIND("o","Bonjour")', 2],
    ['=FIND("O","Bonjour")', '#VALUE!'],
    ['=FIND("o","Bonjour",3)', 5],
    ['=SEARCH("O","Bonjour")', 2],
    ['=SEARCH("j?u","Bonjour")', 4],
    ['=CHAR(65)', 'A'],
    ['=CODE("A")', 65],
    ['=TEXT(1234.567,"#,##0.00")', '1,234.57'],
    ['=TEXT(0.256,"0.0%")', '25.6%'],
    ['=TEXT(42,"000")', '042'],
    ['=TEXT(D2,"yyyy-mm-dd")', '2026-01-15'],
    ['=TEXT(D2,"dd/mm/yy")', '15/01/26'],
    ['=TEXT(D2,"mmmm")', 'January'],
    ['=TEXT(0.5,"hh:mm")', '12:00'],
    ['=TEXT(-5,"0;(0)")', '(5)'],
    ['=VALUE("12.5")', 12.5],
    ['=VALUE("abc")', '#VALUE!'],
    ['=VALUE("12:30")', 0.5208333333],
    // Dates
    ['=TODAY()', D(2026, 12, 10)],
    ['=INT(NOW())', D(2026, 12, 10)],
    ['=DATE(2026,2,30)', D(2026, 3, 2)],
    ['=DATE(2026,13,1)', D(2027, 1, 1)],
    ['=DATE(26,1,1)', D(1926, 1, 1)],
    ['=TIME(12,30,0)', 0.5208333333],
    ['=YEAR(D2)', 2026],
    ['=MONTH(D3)', 2],
    ['=DAY(D5)', 31],
    ['=HOUR(NOW())', 14],
    ['=MINUTE(NOW())', 30],
    ['=SECOND(TIME(1,2,3))', 3],
    ['=WEEKDAY(D2)', 5],
    ['=WEEKDAY(D2,2)', 4],
    ['=WEEKDAY(D2,3)', 3],
    ['=WEEKNUM(D2)', 3],
    ['=WEEKNUM(DATE(2026,1,4),2)', 1],
    ['=ISOWEEKNUM(DATE(2026,1,1))', 1],
    ['=ISOWEEKNUM(DATE(2027,1,1))', 53],
    ['=EDATE(DATE(2026,1,31),1)', D(2026, 2, 28)],
    ['=EDATE(DATE(2026,3,31),-1)', D(2026, 2, 28)],
    ['=EOMONTH(D2,0)', D(2026, 1, 31)],
    ['=EOMONTH(D2,1)', D(2026, 2, 28)],
    ['=DAYS(D5,D2)', 75],
    ['=DATEDIF(D2,D5,"D")', 75],
    ['=DATEDIF(DATE(2000,5,10),DATE(2026,5,9),"Y")', 25],
    ['=DATEDIF(DATE(2026,1,31),DATE(2026,3,1),"M")', 1],
    ['=DATEDIF(DATE(2026,1,15),DATE(2026,3,10),"MD")', 23],
    ['=DATEDIF(D5,D2,"D")', '#NUM!'],
    ['=NETWORKDAYS(DATE(2026,12,7),DATE(2026,12,13))', 5],
    ['=NETWORKDAYS(DATE(2026,12,7),DATE(2026,12,13),DATE(2026,12,8))', 4],
    ['=WORKDAY(DATE(2026,12,11),1)', D(2026, 12, 14)],
    ['=WORKDAY(DATE(2026,12,14),-1)', D(2026, 12, 11)],
    ['=DATEVALUE("2026-12-10")', D(2026, 12, 10)],
    ['=TIMEVALUE("18:00")', 0.75],
    ['=D3-D2', 36],
    // Finance
    ['=PMT(0.1,2,1000)', -576.1904762],
    ['=PMT(0,10,1000)', -100],
    ['=FV(0.05,10,-100)', 1257.789254],
    ['=PV(0.05,10,-100)', 772.1734929],
    ['=IPMT(0.1,1,2,1000)', -100],
    ['=PPMT(0.1,1,2,1000)', -476.1904762],
    ['=NPV(0.1,100,100)', 173.553719],
    // Errors
    ['=1/0', '#DIV/0!'],
    ['="a"*2', '#VALUE!'],
    ['=FOO(1)', '#NAME?'],
    ['=UnknownName', '#NAME?'],
    ['=H1+1', '#CIRC!'],
    ['=SUM(', '#ERROR!'],
  ])('%s', (formula, expected) => check(run(formula), expected));
});

describe('French', () => {
  it.each([
    ['=SOMME(C2:C6;5)', 105],
    ['=MOYENNE.SI(B2:B6;"pear";C2:C6)', 25],
    ['=NB.SI.ENS(A2:A6;"Nantes";B2:B6;"pear")', 1],
    ['=SOMME.SI.ENS(C2:C6;B2:B6;"apple")', 50],
    ['=RECHERCHEV("Brest";A2:E6;3;FAUX)', 40],
    ['=RECHERCHEX("Brest";A2:A6;C2:C6)', 40],
    ['=INDEX(A2:E6;EQUIV("Brest";A2:A6;0);2)', 'apple'],
    ['=SI.CONDITIONS(C2>50;"a";VRAI;"b")', 'b'],
    ['=ARRONDI.SUP(2,341;2)', 2.35],
    ['=ANNEE(D2)', 2026],
    ['=JOURSEM(D2;2)', 4],
    ['=FIN.MOIS(D2;0)', D(2026, 1, 31)],
    ['=NB.JOURS.OUVRES(DATE(2026;12;7);DATE(2026;12;13))', 5],
    ['=GAUCHE("Bonjour";3)', 'Bon'],
    ['=STXT("Bonjour";4;2)', 'jo'],
    ['=SUBSTITUE("a-b";"-";"/")', 'a/b'],
    ['=TEXTE(1234,5;"# ##0,00")', '1 234,50'],
    ['=TEXTE(D2;"jj/mm/aaaa")', '15/01/2026'],
    ['=JOINDRE.TEXTE(", ";VRAI;A2:A3)', 'Nantes, Rennes'],
    ['=VPM(0,1;2;1000)', -576.1904762],
    ['=SIERREUR(1/0;"x")', 'x'],
    ['=ESTVIDE(C6)', true],
  ])('%s', (formula, expected) => check(run(formula, 'fr'), expected));

  it('has a French name for every function', () => {
    const missing = FUNCTION_NAMES.filter((n) => !FR_NAMES[n]);
    expect(missing).toEqual([]);
  });

  it('shows formulas in French', () => {
    expect(localize('=VLOOKUP(A1,Data!A:C,2,FALSE)', 'fr')).toBe('=RECHERCHEV(A1;Data!A:C;2;FAUX)');
    expect(localize("=SUM('My budget'!A1:B1)", 'fr')).toBe("=SOMME('My budget'!A1:B1)");
  });
});

describe('sheets and names', () => {
  const calc = (formula) => {
    const book = makeBook();
    const s = book.byName('Calc');
    s.setRaw(0, 0, formula);
    const v = s.cell(0, 0).value;
    return v && typeof v === 'object' && 'code' in v ? v.code : v;
  };
  it.each([
    ['=Data!C2*2', 20],
    ['=SUM(Data!C2:C6)', 100],
    ['=SUM(Data!C:C)', 100],
    ["=SUM('Mon budget'!A1:B1)", 300],
    ['=VLOOKUP("Brest",Data!A2:E6,5,FALSE)', 1],
    ['=SUMIF(Data!A2:A6,"Nantes",Data!C2:C6)', 40],
    ['=SUM(Prices)', 10],
    ['=MAX(prices)', 3],
    ['=Rate', 0],
    ['=Nowhere!A1', '#REF!'],
    ['=Data!A2:C2', '#VALUE!'],
  ])('%s', (formula, expected) => check(calc(formula), expected));

  it('recomputes across sheets', () => {
    const book = makeBook();
    const calcSheet = book.byName('Calc');
    calcSheet.setRaw(0, 0, '=SUM(Data!C2:C6)');
    expect(calcSheet.value(0, 0)).toBe(100);
    book.byName('Data').setRaw(5, 2, '50');
    expect(calcSheet.value(0, 0)).toBe(150);
  });

  it('detects cycles between sheets', () => {
    const book = makeBook();
    book.byName('Calc').setRaw(0, 0, '=Data!H1');
    book.byName('Data').setRaw(0, 7, '=Calc!A1');
    expect(book.byName('Calc').value(0, 0).code).toBe('#CIRC!');
  });

  it('follows rows inserted in another sheet', () => {
    const book = makeBook();
    const calcSheet = book.byName('Calc');
    calcSheet.setRaw(0, 0, '=SUM(Data!C2:C6)+C2');
    book.byName('Data').insertRows(1, 2);
    expect(calcSheet.raw(0, 0)).toBe('=SUM(Data!C4:C8)+C2');
    expect(calcSheet.value(0, 0)).toBe(100);
    expect(book.names.Prices).toBe('=Data!$E$4:$E$8');
  });

  it('renames and deletes sheets in formulas', () => {
    expect(renameSheetRefs('=Data!A1+SUM(Data!B1:B3)', 'data', 'Sales 2026')).toBe("='Sales 2026'!A1+SUM('Sales 2026'!B1:B3)");
    expect(renameSheetRefs('=Data!A1+1', 'Data', null)).toBe('=#REF!+1');
    expect(renameSheetRefs('=SUM(Data!B1:B3)', 'Data', null)).toBe('=SUM(#REF!)');
    const book = makeBook();
    book.byName('Calc').setRaw(0, 0, '=Data!C2');
    book.renameSheet(book.byName('Data'), 'Sales');
    expect(book.byName('Calc').raw(0, 0)).toBe('=Sales!C2');
    expect(book.byName('Calc').value(0, 0)).toBe(10);
    book.removeSheet(book.byName('Sales'));
    expect(book.byName('Calc').value(0, 0).code).toBe('#REF!');
  });

  it('scopes row moves to the sheet that changed', () => {
    const scope = { sheet: 'Data', self: 'Calc' };
    expect(moveRows('=A5+Data!A5', 2, 1, scope)).toBe('=A5+Data!A6');
    expect(moveRows('=A5+Calc!A5', 2, 1, { sheet: 'Calc', self: 'Calc' })).toBe('=A6+Calc!A6');
  });
});

describe('number formats', () => {
  it.each([
    [1234.5, 'number', 'en', undefined, '1,234.50'],
    [1234.5, 'number', 'en', 0, '1,235'],
    [1234.5, 'integer', 'fr', undefined, '1 235'],
    [0.1234, 'percent', 'en', 1, '12.3%'],
    [12, 'currency-eur', 'fr', undefined, '12,00 €'],
    [12, 'currency-gbp', 'en', 0, '£12'],
    [12345, 'scientific', 'en', 2, '1.23E+04'],
    [D(2026, 12, 10), 'date', 'fr', undefined, '10/12/2026'],
    [D(2026, 12, 10), 'date-long', 'en', undefined, 'December 10, 2026'],
    [0.75, 'time', 'fr', undefined, '18:00'],
  ])('%s as %s (%s)', (n, fmt, lang, dec, expected) => {
    expect(formatNumber(n, fmt, lang, dec).replace(/[  ]/g, ' ')).toBe(expected);
  });

  it('formats codes', () => {
    expect(formatCode(1234.5, '0.0 "kg"', 'en')).toBe('1234.5 kg');
    expect(formatCode(0, '0;-0;"zéro"', 'fr')).toBe('zéro');
    expect(formatCode(D(2026, 12, 10), 'dddd d mmmm yyyy', 'fr')).toBe('jeudi 10 décembre 2026');
  });

  it('reads times', () => {
    const s = new Sheet({ rows: [['8:30', '2026-12-10 18:00', '=A1*24']] });
    expect(s.value(0, 0)).toBeCloseTo(8.5 / 24);
    expect(s.value(0, 1)).toBeCloseTo(D(2026, 12, 10) + 0.75);
    expect(s.value(0, 2)).toBeCloseTo(8.5);
    expect(displayValue(s.cell(0, 0), 'auto', 'fr')).toBe('8:30');
  });
});
