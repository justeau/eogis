// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8, zipSync, strToU8 } from 'fflate';
import { deckFromMarp } from '../modules/slides/model/fromMarp';
import { chartObject, lineObject, shapeObject, themeOf } from '../modules/slides/model/deck';
import { toPptx } from '../modules/slides/convert/toPptx';
import { readPptx } from '../modules/slides/model/pptx/read';
import { writeOdp } from '../modules/slides/model/odp/write';
import { readOdp } from '../modules/slides/model/odp/read';
import { toHtmlDeck } from '../modules/slides/convert/toHtml';
import { Sheet } from '../modules/sheet/model/engine';
import { Book } from '../modules/sheet/model/book';
import { writeSpreadsheet } from '../modules/sheet/model/spreadsheet';

const bytesOf = (blob) =>
  new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result));
    r.readAsArrayBuffer(blob);
  });

// OFFICE_OUT=dir writes the files there (checked by hand in LibreOffice / Office).
const keep = async (name, data) => {
  if (!process.env.OFFICE_OUT) return;
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${process.env.OFFICE_OUT}/${name}`, data);
};

const DECK = `---
marp: true
eogis: slides
eogis-theme: dark
eogis-accent: '#ff8800'
---

<!-- _class: lead invert -->

# Review 2026

Field team

---

## Key figures

- 12 sites
- 340 visites
  - dont 40 **nouvelles**

<!--
Insister sur le budget.
-->

---

<!-- _class: cols invert -->

## Deux colonnes

Gauche, premier point.

Droite, second point.

---

## Tableau

| City   | People    |
| ------ | --------- |
| Nantes | 320 000   |
`;

/** The Markdown deck converted, plus a shape, an arrow, a chart and a transition. */
function richDeck() {
  const deck = deckFromMarp(DECK);
  const theme = themeOf(deck);
  const star = { ...shapeObject('star5', 900, 200, 200, 200, theme), rot: 15, doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Star' }] }] } };
  deck.slides[1].objects.push(star, lineObject(100, 650, 500, 650, theme, 'arrow'), chartObject(700, 380, 500, 300, { labels: ['A', 'B'], series: [{ name: 'Visits', values: [3, 5] }], title: 'Attendance' }));
  deck.slides[1].transition = { type: 'push', duration: 1.2 };
  return deck;
}

describe('Markdown presentations', () => {
  it('become slides of objects: title, body, table, theme and notes', () => {
    const deck = deckFromMarp(DECK);
    expect(deck.slides).toHaveLength(4);
    expect(deck.theme.name).toBe('dark');
    expect(deck.theme.colors.accent).toBe('#ff8800');
    const texts = (s) => s.objects.filter((o) => o.type === 'text').map((o) => JSON.stringify(o.doc));
    expect(deck.slides[0].objects.find((o) => o.role === 'title').doc.content[0].content[0].text).toBe('Review 2026');
    expect(texts(deck.slides[1]).join()).toContain('nouvelles');
    expect(deck.slides[1].notes).toBe('Insister sur le budget.');
    expect(texts(deck.slides[2]).join()).toContain('Droite, second point.');
    const table = deck.slides[3].objects.find((o) => o.type === 'table');
    expect(table.rows[1].map((c) => c.text)).toEqual(['Nantes', '320 000']);
    expect(table.header).toBe(true);
  });
});

describe('PowerPoint export', () => {
  it('writes native objects: text, shapes, arrows, tables, charts, notes and transitions', async () => {
    const blob = await toPptx(richDeck(), { title: 'Review' });
    const bytes = await bytesOf(blob);
    await keep('presentation.pptx', bytes);
    const files = unzipSync(bytes);
    const slides = Object.keys(files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    expect(slides).toHaveLength(4);
    const xml = (n) => strFromU8(files[`ppt/slides/slide${n}.xml`]);
    for (const n of [1, 2, 3, 4]) expect(new DOMParser().parseFromString(xml(n), 'application/xml').getElementsByTagName('parsererror')).toHaveLength(0);
    expect(xml(1)).toContain('Review 2026');
    expect(xml(1)).toContain(themeOf(deckFromMarp(DECK)).colors.bg.slice(1).toUpperCase()); // dark background
    expect(xml(2)).toContain('dont 40 ');
    expect(xml(2)).toContain('prst="star5"');
    expect(xml(2)).toContain('rot="900000"');
    expect(xml(2)).toMatch(/<a:tailEnd type="triangle"/);
    expect(xml(2)).toContain('<p:transition spd="slow"><p:push dir="l"/></p:transition>');
    expect(Object.keys(files).some((f) => /^ppt\/charts\/chart\d+\.xml$/.test(f))).toBe(true);
    expect(xml(3)).toContain('Droite, second point.');
    expect(xml(4)).toContain('<a:tbl>');
    // One paragraph-properties element per paragraph, first (pptxgenjs writes one per run).
    for (const n of [1, 2, 3, 4]) for (const p of xml(n).match(/<a:p>[\s\S]*?<\/a:p>/g)) expect((p.match(/<a:pPr\b/g) || []).length).toBeLessThanOrEqual(1);
    expect(xml(2)).toMatch(/<a:p><a:pPr [^>]*lvl="1"[^>]*>.*?<a:buChar[^]*?dont 40 [^]*?nouvelles<\/a:t>/);
    const notes = Object.keys(files).filter((f) => /notesSlide\d+\.xml$/.test(f)).map((f) => strFromU8(files[f]));
    expect(notes.some((x) => x.includes('Insister sur le budget.'))).toBe(true);
  });
});

describe('PowerPoint import', () => {
  it('reads an exported deck back: text, roles, lists, shapes, arrows, charts, tables, notes, transitions, theme', async () => {
    const source = richDeck();
    const bytes = await bytesOf(await toPptx(source, { title: 'Review' }));
    const { deck, title } = readPptx(bytes);
    expect(title).toBe('Review');
    expect(deck.size).toBe('16:9');
    expect(deck.slides).toHaveLength(4);
    const all = (s) => JSON.stringify(s.objects);
    expect(all(deck.slides[0])).toContain('Review 2026');
    const bg = (s) => s.background || deck.masters.find((m) => m.id === s.master).background;
    expect(bg(deck.slides[0])).toEqual({ type: 'color', color: themeOf(source).colors.bg });
    const s2 = deck.slides[1];
    const star = s2.objects.find((o) => o.kind === 'star5');
    expect(star).toMatchObject({ type: 'shape', x: 900, y: 200, w: 200, h: 200, rot: 15 });
    expect(JSON.stringify(star.doc)).toContain('Star');
    expect(s2.objects.find((o) => o.type === 'line')).toMatchObject({ x1: 100, y1: 650, x2: 500, y2: 650, end: 'arrow', start: 'none' });
    expect(s2.objects.find((o) => o.type === 'chart')).toMatchObject({ chart: { kind: 'bar', title: 'Attendance', legend: true }, labels: ['A', 'B'], series: [{ name: 'Visits', values: [3, 5] }] });
    expect(JSON.stringify(s2.objects)).toMatch(/"bulletList".*dont 40 /);
    expect(s2.transition).toMatchObject({ type: 'push' });
    expect(s2.notes).toBe('Insister sur le budget.');
    const table = deck.slides[3].objects.find((o) => o.type === 'table');
    expect(table.rows[1].map((c) => c.text)).toEqual(['Nantes', '320 000']);
    // Saved as .odp and read again.
    const again = readOdp(writeOdp(deck, { title })).deck;
    expect(again.slides).toHaveLength(4);
    expect(JSON.stringify(again.slides[1].objects)).toContain('Attendance');
  });
});

/** A small package laid out as PowerPoint writes it: placeholders inherit from layout and master. */
function powerPointPackage() {
  const NSP = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const rels = (list) => `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target, ext]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"${ext ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
  const xfrm = (x, y, w, h) => `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`;
  const ph = (type, idx, body = '', geo = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${idx + 2}" name="${type}"/><p:cNvSpPr/><p:nvPr><p:ph type="${type}"${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr>${geo}</p:spPr>${body}</p:sp>`;
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEUVR4nGP4z8DwnwEIAAz+Af8fwG6rAAAAAElFTkSuQmCC';
  const files = {
    'ppt/presentation.xml': `<p:presentation ${NSP}><p:sldMasterIdLst><p:sldMasterId id="1" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:defaultTextStyle><a:lvl1pPr><a:defRPr sz="1800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:defaultTextStyle></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'slide', 'slides/slide1.xml']]),
    'ppt/theme/theme1.xml': `<a:theme ${NSP} name="Office"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="0E2841"/></a:dk2><a:lt2><a:srgbClr val="E8E8E8"/></a:lt2><a:accent1><a:srgbClr val="156082"/></a:accent1><a:accent2><a:srgbClr val="E97132"/></a:accent2></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Aptos Display"/></a:majorFont><a:minorFont><a:latin typeface="Aptos"/></a:minorFont></a:fontScheme><a:fmtScheme><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`,
    'ppt/slideMasters/slideMaster1.xml': `<p:sldMaster ${NSP}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg2"/></p:bgRef></p:bg><p:spTree>${ph('title', 0, '<p:txBody><a:bodyPr anchor="b"/><a:p/></p:txBody>', xfrm(838200, 365125, 10515600, 1325563))}${ph('body', 1, '<p:txBody><a:bodyPr/><a:p/></p:txBody>', xfrm(838200, 1825625, 10515600, 4351338))}${ph('sldNum', 12, '', xfrm(8610600, 6356350, 2743200, 365125))}<p:sp><p:nvSpPr><p:cNvPr id="20" name="Band"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(0, 6705600, 12192000, 152400)}<a:prstGeom prst="rect"/><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:spPr></p:sp></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2"/><p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="4400"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr marL="228600"><a:buChar char="•"/><a:defRPr sz="2800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr><a:lvl2pPr marL="685800"><a:buChar char="–"/><a:defRPr sz="2400"/></a:lvl2pPr></p:bodyStyle></p:txStyles></p:sldMaster>`,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([['rId1', 'theme', '../theme/theme1.xml'], ['rId2', 'slideLayout', '../slideLayouts/slideLayout1.xml']]),
    'ppt/slideLayouts/slideLayout1.xml': `<p:sldLayout ${NSP}><p:cSld name="Title and Content"><p:spTree>${ph('title', 0, '<p:txBody><a:bodyPr/><a:p/></p:txBody>')}${ph('body', 1, '<p:txBody><a:bodyPr/><a:p/></p:txBody>')}</p:spTree></p:cSld></p:sldLayout>`,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]),
    'ppt/slides/slide1.xml': `<p:sld ${NSP}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${ph('title', 0, '<p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="fr-FR"/><a:t>Bilan annuel</a:t></a:r></a:p></p:txBody>')}${ph('body', 1, '<p:txBody><a:bodyPr><a:normAutofit fontScale="50000"/></a:bodyPr><a:p><a:r><a:rPr lang="fr-FR"/><a:t>Premier point</a:t></a:r></a:p><a:p><a:pPr lvl="1"/><a:r><a:rPr lang="fr-FR" b="1"><a:hlinkClick r:id="rId9"/></a:rPr><a:t>Détail</a:t></a:r></a:p></p:txBody>')}${ph('sldNum', 12, '<p:txBody><a:bodyPr/><a:p><a:fld type="slidenum"><a:t>1</a:t></a:fld></a:p></p:txBody>')}<p:grpSp><p:nvGrpSpPr><p:cNvPr id="30" name="Group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="952500" y="952500"/><a:ext cx="1905000" cy="952500"/><a:chOff x="0" y="0"/><a:chExt cx="3810000" cy="1905000"/></a:xfrm></p:grpSpPr><p:sp><p:nvSpPr><p:cNvPr id="31" name="Oval"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(0, 0, 1905000, 1905000)}<a:prstGeom prst="ellipse"/></p:spPr><p:style><a:lnRef idx="2"><a:schemeClr val="accent1"><a:shade val="50000"/></a:schemeClr></a:lnRef><a:fillRef idx="1"><a:schemeClr val="accent2"/></a:fillRef><a:fontRef idx="minor"><a:schemeClr val="lt1"/></a:fontRef></p:style><p:txBody><a:bodyPr anchor="ctr"/><a:p><a:r><a:rPr lang="fr-FR"/><a:t>Rond</a:t></a:r></a:p></p:txBody></p:sp><p:pic><p:nvPicPr><p:cNvPr id="32" name="Logo" descr="Logo EoGIS"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId3"/></p:blipFill><p:spPr>${xfrm(1905000, 0, 1905000, 1905000)}</p:spPr></p:pic></p:grpSp><p:sp><p:nvSpPr><p:cNvPr id="40" name="Cloud"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(9525000, 952500, 952500, 952500)}<a:prstGeom prst="cloud"/><a:solidFill><a:srgbClr val="FF0000"><a:lumMod val="50000"/></a:srgbClr></a:solidFill></p:spPr></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr><mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice Requires="p14"><p:transition spd="slow" p14:dur="1500" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"><p:wipe dir="r"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="slow"><p:wipe dir="r"/></p:transition></mc:Fallback></mc:AlternateContent></p:sld>`,
    'ppt/slides/_rels/slide1.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId3', 'image', '../media/image1.png'], ['rId9', 'hyperlink', 'https://eogis.com/', true]]),
    'ppt/media/image1.png': Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0)),
    'docProps/core.xml': '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Bilan</dc:title></cp:coreProperties>',
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])));
}

describe('PowerPoint import (PowerPoint layout)', () => {
  it('resolves placeholders, text styles, theme colours, groups, pictures and backgrounds through layout and master', () => {
    const { deck, title } = readPptx(powerPointPackage());
    expect(title).toBe('Bilan');
    expect(deck.theme.fonts).toEqual({ heading: 'Aptos Display', body: 'Aptos' });
    expect(deck.theme.colors).toMatchObject({ accent: '#156082', accent2: '#e97132' });
    expect(deck.numbers).toBe(true);
    const [master] = deck.masters;
    expect(master.name).toBe('Title and Content');
    expect(master.background).toEqual({ type: 'color', color: '#e8e8e8' });
    expect(master.objects).toEqual([expect.objectContaining({ type: 'shape', kind: 'rect', fill: '#156082', x: 0, y: 704, w: 1280, h: 16 })]);
    const [s] = deck.slides;
    expect(s.transition).toEqual({ type: 'wipe', duration: 1.5 });
    const titleObj = s.objects.find((o) => o.role === 'title');
    expect(titleObj).toMatchObject({ x: 88, y: 38.33, w: 1104, style: { size: 44, color: '#0e2841', valign: 'bottom' } });
    expect(titleObj.style.font).toBeUndefined(); // the theme's heading font
    const body = s.objects.find((o) => o.role === 'body');
    expect(body).toMatchObject({ x: 88, y: 191.67, style: { size: 14 } });
    expect(body.doc.content[0].type).toBe('bulletList');
    const detail = body.doc.content[0].content[0].content[1].content[0].content[0].content[0];
    expect(detail.text).toBe('Détail');
    expect(detail.marks).toEqual(expect.arrayContaining([{ type: 'bold' }, { type: 'link', attrs: { href: 'https://eogis.com/' } }, { type: 'textStyle', attrs: { fontFamily: null, fontSize: 12, color: null } }]));
    expect(s.objects.some((o) => /sldNum|^1$/.test(JSON.stringify(o.doc || '')))).toBe(false);
    const group = s.objects.find((o) => o.type === 'group');
    expect(group.children[0]).toMatchObject({ type: 'shape', kind: 'ellipse', x: 100, y: 100, w: 100, h: 100, fill: '#e97132', style: { color: '#ffffff', valign: 'middle' } });
    expect(group.children[0].stroke.color).toBe('#0b3041');
    expect(group.children[1]).toMatchObject({ type: 'image', x: 200, y: 100, w: 100, h: 100, alt: 'Logo EoGIS' });
    expect(group.children[1].src).toMatch(/^data:image\/png;base64,/);
    expect(s.objects.find((o) => o.kind === 'rect' && o.fill === '#800000')).toBeTruthy(); // unknown shape: a rectangle
  });
});

describe('standalone HTML presentation', () => {
  it('holds every slide, its objects, the notes as comments and the viewer script', async () => {
    const html = toHtmlDeck(richDeck(), { title: 'Review <2026>', lang: 'fr' });
    await keep('presentation.html', html);
    expect(html.match(/<section class="frame"/g)).toHaveLength(4);
    expect(html).toContain('<title>Review &lt;2026&gt;</title>');
    expect(html).toContain('Review 2026');
    expect(html).toContain('Droite, second point.');
    expect(html).toContain('data-tr="push" data-dur="1.2"');
    expect(html).toContain('<!-- Insister sur le budget. -->');
    expect(html).toContain("addEventListener('keydown'");
    expect(html).toContain('var W = 1280, H = 720');
  });
});

describe('spreadsheet files for LibreOffice', () => {
  it.each(['xlsx', 'ods'])('writes %s', async (bookType) => {
    const sheet = new Sheet({ rows: [['Product', 'Price', 'Qty', 'Total'], ['Apples', '1.5', '4', '=B2*C2'], ['Pears', '2', '3', '=B3*C3'], ['', '', 'Sum', '=SUM(D2:D3)']], colFormats: ['auto', 'currency-eur'] });
    sheet.name = 'Sheet 1';
    const bytes = await writeSpreadsheet(new Book({ sheets: [sheet] }), bookType);
    await keep(`classeur.${bookType}`, bytes);
    expect(bytes.length).toBeGreaterThan(1000);
  });
});
