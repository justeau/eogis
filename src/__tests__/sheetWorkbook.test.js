// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { writeFileSync, readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { Sheet } from '../modules/sheet/model/engine';
import { Book } from '../modules/sheet/model/book';
import { readSpreadsheet, writeSpreadsheet } from '../modules/sheet/model/spreadsheet';
import { odfToA1, a1ToOdf } from '../modules/sheet/model/ods/formula';
import { resolvePrint } from '../modules/sheet/model/print';

/** A workbook using everything the editor manages. */
function richBook() {
  const sales = new Sheet({
    name: 'Sales 2026',
    rows: [
      ['Sales report'],
      ['City', 'Pop', 'Share', 'Date', 'Code', 'Time'],
      ['Nantes', '320000', '=B3/SUM(B$3:B$4)', '2026-12-09', "'0044", '8:30'],
      ['Rennes', '225000', '=B4/SUM(B$3:B$4)', '', 'TRUE', '2026-12-10 18:00'],
      ['Total', '=SUM(B3:B4)', '=IF(B5>0,"ok","ko")', '=TODAY()', 'two\nlines'],
    ],
    colFormats: [],
  });
  sales.merges = [{ r1: 0, c1: 0, r2: 0, c2: 5 }];
  sales.setCellStyle(0, 0, { font: 'Montserrat', size: 16, bold: true, color: '#1f3864', align: 'center', valign: 'middle' });
  for (let c = 0; c < 6; c += 1) sales.setCellStyle(1, c, { bold: true, bg: '#dde9f7', bb: '0.74pt solid #000000', ...(c ? { align: 'right' } : {}) });
  sales.setCellStyle(2, 1, { fmt: 'integer' });
  sales.setCellStyle(3, 1, { fmt: 'number', dec: 1, italic: true, underline: true, strike: true });
  sales.setCellStyle(2, 2, { fmt: 'percent', dec: 1 });
  sales.setCellStyle(3, 2, { fmt: 'percent', dec: 1 });
  sales.setCellStyle(4, 1, { fmt: 'currency-eur', bt: '1.75pt double #c00000' });
  sales.setCellStyle(4, 4, { wrap: true, valign: 'top' });
  sales.setCellStyle(2, 3, { fmt: 'date-long' });
  sales.setCellStyle(2, 5, { fmt: 'time' });
  sales.colStyles[0] = { font: 'Arial' };
  // Clean the column default into the merged title (the title has its own font).
  sales.colWidths = { 0: 160, 3: 130 };
  sales.rowHeights = { 0: 40 };
  sales.freeze = { rows: 2, cols: 1 };
  sales.cond = [
    { range: 'B3:B4', type: 'gt', a: '250000', style: { bg: '#c6efce', color: '#006100' } },
    { range: 'C3:C4', type: 'between', a: '0.1', b: '0.5', style: { bold: true } },
    { range: 'A3:A4', type: 'contains', a: 'nan', style: { color: '#9c0006' } },
    { range: 'B3:F4', type: 'formula', a: '=MOD(ROW(),2)=0', style: { bg: '#f2f2f2' } },
  ];
  sales.charts = [{ id: 'c1', type: 'bar', range: 'A2:B4', title: 'Population', anchor: { r: 6, c: 1, dx: 4, dy: 3 }, w: 420, h: 260, legend: true }];
  sales.print = { paper: 'A4', orientation: 'landscape', margins: { top: 1, right: 1.5, bottom: 1, left: 1.5 }, fit: 'width', gridlines: true, headings: false, center: true, repeatRows: 2, header: { left: '{sheet}', center: '', right: '{date}' }, footer: { left: '', center: 'Page {page} / {pages}', right: '' } };
  sales.tabColor = '#22c55e';
  const summary = new Sheet({ name: 'Résumé', rows: [['Total', "='Sales 2026'!B5"], ['Nantes', '=VLOOKUP("Nantes",Cities,2,FALSE)'], ['Max', '=XLOOKUP(MAX(Pops),Pops,\'Sales 2026\'!A3:A4)']] });
  const book = new Book({ sheets: [sales, summary], active: 1, names: { Cities: "='Sales 2026'!$A$3:$B$4", Pops: "='Sales 2026'!$B$3:$B$4" }, now: () => new Date(2026, 11, 10) });
  return book;
}

const strip = (sheet) => ({
  name: sheet.name,
  rows: sheet.rows,
  styles: sheet.styles.map((r) => (r ? r.map((s) => s || null) : null)),
  colStyles: sheet.colStyles,
  colWidths: sheet.colWidths,
  rowHeights: sheet.rowHeights,
  merges: sheet.merges,
  freeze: sheet.freeze,
  cond: sheet.cond.map(({ _r, ...rule }) => rule),
  charts: sheet.charts.map(({ id, ...ch }) => ch),
  print: resolvePrint(sheet.print),
  tabColor: sheet.tabColor,
});

/** Same content, ignoring trailing empty entries of sparse arrays. */
const norm = (x) => JSON.parse(JSON.stringify(x, (k, v) => (Array.isArray(v) ? trim(v) : v)));
function trim(a) {
  const out = a.map((v) => (v === undefined ? null : v));
  while (out.length && (out[out.length - 1] === null || (Array.isArray(out[out.length - 1]) && !out[out.length - 1].length))) out.pop();
  return out;
}

describe('ods', () => {
  it('round-trips everything the editor manages', async () => {
    const book = richBook();
    const bytes = await writeSpreadsheet(book, 'ods', { title: 'Sales', lang: 'fr' });
    if (process.env.ODS_OUT) writeFileSync(`${process.env.ODS_OUT}/eogis-sample.ods`, bytes);
    const { book: back, title } = await readSpreadsheet(bytes);
    expect(title).toBe('Sales');
    expect(back.sheets.map((s) => s.name)).toEqual(['Sales 2026', 'Résumé']);
    expect(back.active).toBe(1);
    expect(back.names).toEqual(book.names);
    for (let i = 0; i < 2; i += 1) expect(norm(strip(back.sheets[i]))).toEqual(norm(strip(book.sheets[i])));
    back.now = () => new Date(2026, 11, 10);
    expect(back.sheets[1].value(0, 1)).toBe(545000);
    expect(back.sheets[1].value(1, 1)).toBe(320000);
    expect(back.sheets[1].value(2, 1)).toBe('Nantes');
  });

  it('is stable: writing what was read gives the same file content', async () => {
    const once = await writeSpreadsheet(richBook(), 'ods', { lang: 'fr' });
    const { book } = await readSpreadsheet(once);
    const twice = await writeSpreadsheet(book, 'ods', { lang: 'fr' });
    const { book: again } = await readSpreadsheet(twice);
    for (let i = 0; i < 2; i += 1) expect(norm(strip(again.sheets[i]))).toEqual(norm(strip(book.sheets[i])));
  });

  it('keeps comments, drawings and validations it does not edit', async () => {
    const book = richBook();
    book.sheets[0].setCellStyle(2, 0, { note: '<office:annotation xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><text:p>A remark</text:p></office:annotation>' });
    book.kept = { validations: '<table:content-validations xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"><table:content-validation table:name="val1" table:condition="of:cell-content-is-in-list(&quot;a&quot;;&quot;b&quot;)"/></table:content-validations>' };
    book.sheets[0].setCellStyle(3, 0, { validation: 'val1' });
    const { book: back } = await readSpreadsheet(await writeSpreadsheet(book, 'ods'));
    expect(back.sheets[0].cellStyle(2, 0).note).toContain('A remark');
    expect(back.sheets[0].cellStyle(3, 0).validation).toBe('val1');
    expect(back.kept.validations).toContain('cell-content-is-in-list');
  });

  it('reads files from other programs', async () => {
    if (!process.env.ODS_IN) return;
    const { book } = await readSpreadsheet(new Uint8Array(readFileSync(process.env.ODS_IN)));
    writeFileSync(`${process.env.ODS_IN}.json`, JSON.stringify({ names: book.names, sheets: book.sheets.map(strip) }, null, 1));
  });
});

describe('xlsx', () => {
  it('keeps sheets, values, formulas, formats, merges, sizes, names and panes', async () => {
    const book = richBook();
    const bytes = await writeSpreadsheet(book, 'xlsx');
    if (process.env.ODS_OUT) writeFileSync(`${process.env.ODS_OUT}/eogis-sample.xlsx`, bytes);
    const { book: back } = await readSpreadsheet(bytes);
    expect(back.sheets.map((s) => s.name)).toEqual(['Sales 2026', 'Résumé']);
    const [a, b] = [book.sheets[0], back.sheets[0]];
    expect(b.rows).toEqual(a.rows.map((r) => r.map((v) => (v === '=TODAY()' ? v : v))));
    expect(b.merges).toEqual(a.merges);
    expect(b.colWidths).toEqual(a.colWidths);
    expect(b.rowHeights).toEqual(a.rowHeights);
    expect(b.freeze).toEqual(a.freeze);
    expect(b.cellStyle(2, 2)).toMatchObject({ fmt: 'percent', dec: 1 });
    expect(b.cellStyle(4, 1)).toMatchObject({ fmt: 'currency-eur' });
    expect(b.cellStyle(2, 3)).toMatchObject({ fmt: 'date-long' });
    expect(back.names).toEqual(book.names);
    expect(back.sheets[1].raw(2, 1)).toBe("=XLOOKUP(MAX(Pops),Pops,'Sales 2026'!A3:A4)");
    expect(back.sheets[1].value(2, 1)).toBe('Nantes');
  });

  it('keeps pictures, maps and native charts, linked to their cells', async () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwnwEIAAz+Af8fwG6rAAAAAElFTkSuQmCC';
    const WEBP = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
    const sheet = new Sheet({ name: "Ventes d'été", rows: [['Ville', 'Ventes', 'Stock'], ['Nantes', '120', '30'], ['Rennes', '80', '45'], ['Brest', '60', '20']] });
    sheet.charts = [
      { id: 'c1', type: 'bar', range: 'A1:C4', title: 'Ventes par ville', anchor: { r: 0, c: 4, dx: 12, dy: 0 }, w: 480, h: 288, legend: true },
      { id: 'c2', type: 'pie', range: 'A1:B4', title: '', anchor: { r: 16, c: 4, dx: 0, dy: 0 }, w: 320, h: 240, legend: false },
      { id: 'c3', type: 'barh', range: 'A1:B4', title: 'Horizontal', anchor: { r: 16, c: 10, dx: 0, dy: 0 }, w: 320, h: 240, legend: true },
      { id: 'c4', type: 'line', range: 'A1:C4', title: 'Lignes', anchor: { r: 30, c: 4, dx: 0, dy: 0 }, w: 320, h: 240, legend: true },
      { id: 'c5', type: 'area', range: 'A1:C4', title: 'Aires', anchor: { r: 30, c: 10, dx: 0, dy: 0 }, w: 320, h: 240, legend: true },
      { id: 'i1', type: 'image', src: PNG, alt: 'Logo', anchor: { r: 6, c: 0, dx: 4, dy: 4 }, w: 64, h: 32 },
      { id: 'm1', type: 'map', src: WEBP, alt: 'Corse', data: 'eJzLSM3JyVcozy/KSQEAGgQEXQ==', anchor: { r: 9, c: 1, dx: 0, dy: 2 }, w: 200, h: 120 },
    ];
    const book = new Book({ sheets: [sheet, new Sheet({ name: 'Vide' })] });
    const copy = new Map([[WEBP, { bytes: Uint8Array.from(atob(PNG.split(',')[1]), (c) => c.charCodeAt(0)), mime: 'image/png', ext: 'png' }]]);
    const bytes = await writeSpreadsheet(book, 'xlsx', { images: copy });
    if (process.env.ODS_OUT) writeFileSync(`${process.env.ODS_OUT}/eogis-drawings.xlsx`, bytes);
    const files = unzipSync(bytes);
    const chart1 = strFromU8(files['xl/charts/chart1.xml']);
    expect(chart1).toContain('<c:barDir val="col"/>');
    expect(chart1).toContain("<c:f>'Ventes d''été'!$A$2:$A$4</c:f>");
    expect(chart1).toContain("<c:f>'Ventes d''été'!$C$2:$C$4</c:f>");
    expect(chart1).toContain('<c:pt idx="0"><c:v>120</c:v></c:pt>');
    expect(strFromU8(files['xl/worksheets/sheet1.xml'])).toMatch(/<drawing r:id="rIdE1"\/><\/worksheet>|<drawing r:id="rIdE1"\/>/);
    expect(files['xl/worksheets/sheet2.xml'] && strFromU8(files['xl/worksheets/sheet2.xml'])).not.toContain('<drawing');
    expect(Object.keys(files).filter((f) => f.startsWith('xl/media/'))).toEqual(['xl/media/image1.png', 'xl/media/image2.png']);
    const types = strFromU8(files['[Content_Types].xml']);
    expect(types).toContain('<Default Extension="png" ContentType="image/png"/>');
    expect(types).toContain('/xl/drawings/drawing1.xml');

    const { book: back } = await readSpreadsheet(bytes);
    const objs = back.sheets[0].charts;
    expect(objs.map((o) => o.type)).toEqual(['bar', 'pie', 'barh', 'line', 'area', 'image', 'map']);
    expect(objs[0]).toMatchObject({ range: 'A1:C4', title: 'Ventes par ville', legend: true, anchor: { r: 0, c: 4, dx: 12, dy: 0 }, w: 480, h: 288 });
    expect(objs[1]).toMatchObject({ range: 'A1:B4', title: '', legend: false });
    expect(objs[5]).toMatchObject({ alt: 'Logo', anchor: { r: 6, c: 0, dx: 4, dy: 4 }, w: 64, h: 32, src: PNG });
    expect(objs[6]).toMatchObject({ alt: 'Corse', data: 'eJzLSM3JyVcozy/KSQEAGgQEXQ==', w: 200, h: 120 });
    expect(objs[6].src).toMatch(/^data:image\/png;base64,/);
    expect(back.sheets[1].charts).toEqual([]);
  });
});

describe('ODF formulas', () => {
  it('converts to A1 notation and back', () => {
    expect(odfToA1('of:=[.A1]/SUM([.A$1:.$B2])')).toBe('A1/SUM(A$1:$B2)');
    expect(odfToA1('of:=IF([.A1]>0;"a;[b]";1)')).toBe('IF(A1>0,"a;[b]",1)');
    expect(odfToA1("of:=[$'Sheet 2'.C3]+[$Data.A1:.B2]")).toBe("'Sheet 2'!C3+Data!A1:B2");
    expect(odfToA1('of:=COM.MICROSOFT.XLOOKUP([.A1];[.B:.B];[.C$1:.C$1048576])')).toBe('XLOOKUP(A1,B:B,C:C)');
    expect(odfToA1('of:=IF(TRUE();1;FALSE())')).toBe('IF(TRUE,1,FALSE)');
    for (const f of ['=SUM(A1:B2,Feuille2!C3,TRUE)', "=SUM('Mon budget'!A$1:B2)*2", '=IFS(A1>0,"a;b",TRUE,"c")', '=XLOOKUP(A1,Data!A:A,Data!$B:$B)', '=Prices*2', '=-A1%', '=CONCAT("x""y",A1)']) {
      expect(`=${odfToA1(a1ToOdf(f))}`).toBe(f);
    }
  });
});
