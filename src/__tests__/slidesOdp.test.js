// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8, zipSync, strToU8 } from 'fflate';
import { writeOdp } from '../modules/slides/model/odp/write';
import { readOdp } from '../modules/slides/model/odp/read';
import { applyTheme, chartObject, groupObject, imageObject, lineObject, mapObject, newDeck, newSlide, resizeDeck, shapeObject, tableObject, textDoc, textObject, themeOf } from '../modules/slides/model/deck';

// OFFICE_OUT=dir writes the files there (checked by hand in LibreOffice / PowerPoint).
const keep = async (name, data) => {
  if (!process.env.OFFICE_OUT) return;
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${process.env.OFFICE_OUT}/${name}`, data);
};

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAIUlEQVR4nGOUTTnBAAOnBYrhbCYGHIB0CRZkcykzCqcEAHjxA/eeFPZUAAAAAElFTkSuQmCC';

function sampleDeck() {
  let deck = newDeck('Review 2026', 'Field team', { theme: 'ocean' });
  const theme = themeOf(deck);
  const s2 = newSlide(deck, 'content');
  s2.objects[0].doc = textDoc('Key figures');
  s2.objects[1].doc = {
    type: 'doc',
    content: [
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '12 sites ' }, { type: 'text', text: 'visited', marks: [{ type: 'bold' }, { type: 'textStyle', attrs: { color: '#c00000', fontSize: 28, fontFamily: 'Lora' } }] }] }] }] },
      { type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: 'Lien', marks: [{ type: 'link', attrs: { href: 'https://eogis.com' } }, { type: 'italic' }] }] },
    ],
  };
  s2.transition = { type: 'fade', duration: 0.6 };
  s2.notes = 'Thank everyone.\nThen the figures.';
  const s3 = newSlide(deck, 'blank');
  const star = shapeObject('star5', 100, 100, 200, 180, theme);
  star.rot = 30;
  star.doc = textDoc('Top');
  star.stroke = { color: '#000000', width: 2, dash: 'dash' };
  s3.objects.push(star);
  s3.objects.push(lineObject(400, 100, 700, 300, theme));
  s3.objects.push(imageObject(PNG, 800, 80, 200, 200, 'Logo'));
  s3.objects.push(mapObject(PNG, 800, 320, 300, 200, 'Map', 'eJwDAAAAAAE='));
  const tb = tableObject(80, 380, 600, 3, 2, theme);
  tb.rows[0][0].text = 'Site';
  tb.rows[0][1].text = 'Visites';
  tb.rows[1][0].text = 'Nantes';
  tb.rows[1][1].text = '120';
  s3.objects.push(tb);
  s3.background = { type: 'gradient', from: '#ffffff', to: '#cce0ff', angle: 90 };
  const s4 = newSlide(deck, 'title-only');
  s4.objects.push(chartObject(100, 150, 600, 400, { labels: ['T1', 'T2', 'T3'], series: [{ name: 'Sales', values: [3, 5, 8] }, { name: 'Costs', values: [2, 2, 4] }], title: 'Results' }));
  s4.objects.push(groupObject([shapeObject('ellipse', 800, 200, 100, 100, theme), textObject(800, 320, 200, 60, { doc: textDoc('Caption') })]));
  s4.background = { type: 'color', color: '#fff7e6' };
  s4.transition = { type: 'push', duration: 1 };
  deck.slides.push(s2, s3, s4);
  deck.masters[0].objects.push(shapeObject('rect', 0, 700, 1280, 20, theme));
  return deck;
}

// Comparable view of a deck: ids dropped, numbers rounded.
function norm(x) {
  if (Array.isArray(x)) return x.map(norm);
  if (x && typeof x === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(x)) {
      if (k === 'id' || k === 'master' || v === undefined) continue;
      out[k] = k === 'marks' ? norm([...v].sort((a, b) => a.type.localeCompare(b.type))) : norm(v);
    }
    return out;
  }
  if (typeof x === 'number') return Math.round(x);
  return x;
}

describe('presentation .odp', () => {
  it('round-trips every kind of object', async () => {
    const deck = sampleDeck();
    const bytes = writeOdp(deck, { title: 'Review' });
    await keep('slides-eogis.odp', bytes);
    const { deck: back, title } = readOdp(bytes);
    expect(title).toBe('Review');
    expect(back.size).toBe('16:9');
    expect(back.numbers).toBe(true);
    expect(norm(back.theme)).toEqual(norm(deck.theme));
    expect(back.slides).toHaveLength(4);
    expect(norm(back.masters[0].objects)).toEqual(norm(deck.masters[0].objects));
    expect(norm(back.masters[0].background)).toEqual(norm(deck.masters[0].background));
    for (let i = 0; i < deck.slides.length; i += 1) {
      expect(norm(back.slides[i].objects)).toEqual(norm(deck.slides[i].objects));
      expect(norm(back.slides[i].background)).toEqual(norm(deck.slides[i].background));
      expect(back.slides[i].notes).toBe(deck.slides[i].notes);
      expect(norm(back.slides[i].transition)).toEqual(norm(deck.slides[i].transition));
    }
    // Stable: a second round gives the same file content.
    const again = readOdp(writeOdp(back, { title: 'Review' })).deck;
    expect(norm(again.slides)).toEqual(norm(back.slides));
  });

  it('writes a valid package (mimetype first, manifest, chart object)', () => {
    const files = unzipSync(writeOdp(sampleDeck()));
    expect(Object.keys(files)[0]).toBe('mimetype');
    expect(strFromU8(files.mimetype)).toBe('application/vnd.oasis.opendocument.presentation');
    const manifest = strFromU8(files['META-INF/manifest.xml']);
    expect(manifest).toContain('Object 1/content.xml');
    for (const name of ['content.xml', 'styles.xml', 'Object 1/content.xml']) {
      const doc = new DOMParser().parseFromString(strFromU8(files[name]), 'application/xml');
      expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
    }
  });

  it('4:3 and theme change', () => {
    const deck = resizeDeck(applyTheme(sampleDeck(), 'slate'), '4:3');
    const { deck: back } = readOdp(writeOdp(deck));
    expect(back.size).toBe('4:3');
    expect(back.theme.name).toBe('slate');
    expect(back.masters[0].background.type).toBe('gradient');
  });

  it('reads files of other programs and keeps what it does not edit', () => {
    const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:smil="urn:oasis:names:tc:opendocument:xmlns:smil-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:dr3d="urn:oasis:names:tc:opendocument:xmlns:dr3d:1.0"';
    const styles = `<?xml version="1.0"?><office:document-styles ${NS}><office:styles><style:style style:name="Default-title" style:family="presentation"><style:text-properties fo:font-size="44pt" style:font-name="Liberation Sans"/></style:style></office:styles><office:automatic-styles><style:page-layout style:name="PM1"><style:page-layout-properties fo:page-width="28cm" fo:page-height="15.75cm"/></style:page-layout><style:style style:name="Mdp1" style:family="drawing-page"><style:drawing-page-properties draw:fill="solid" draw:fill-color="#1c1c1c"/></style:style></office:automatic-styles><office:master-styles><style:master-page style:name="Dark" style:page-layout-name="PM1" draw:style-name="Mdp1"><draw:frame presentation:class="title" svg:x="1cm" svg:y="1cm" svg:width="20cm" svg:height="3cm"><draw:text-box/></draw:frame></style:master-page></office:master-styles></office:document-styles>`;
    const content = `<?xml version="1.0"?><office:document-content ${NS}><office:automatic-styles><style:style style:name="pr1" style:family="presentation" style:parent-style-name="Default-title"><style:graphic-properties draw:textarea-vertical-align="middle"/></style:style><style:style style:name="gr1" style:family="graphic"><style:graphic-properties draw:fill="solid" draw:fill-color="#ff0000"/></style:style><style:style style:name="dp1" style:family="drawing-page"><style:drawing-page-properties smil:type="barWipe" smil:subtype="leftToRight" presentation:transition-speed="slow"/></style:style><style:style style:name="P1" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/></style:style></office:automatic-styles><office:body><office:presentation><draw:page draw:name="p1" draw:style-name="dp1" draw:master-page-name="Dark"><draw:frame presentation:style-name="pr1" presentation:class="title" svg:x="1cm" svg:y="1cm" svg:width="26cm" svg:height="3cm"><draw:text-box><text:p text:style-name="P1">Hello<text:s text:c="2"/>world</text:p></draw:text-box></draw:frame><draw:custom-shape draw:style-name="gr1" svg:x="2cm" svg:y="5cm" svg:width="4cm" svg:height="4cm"><text:p/><draw:enhanced-geometry draw:type="mso-spt100" draw:enhanced-path="M 0 0 L ?f1 0 Z N"/></draw:custom-shape><dr3d:scene draw:style-name="gr1" svg:x="8cm" svg:y="5cm" svg:width="4cm" svg:height="4cm"/></draw:page></office:presentation></office:body></office:document-content>`;
    const bytes = zipSync({ mimetype: strToU8('application/vnd.oasis.opendocument.presentation'), 'content.xml': strToU8(content), 'styles.xml': strToU8(styles) });
    const { deck } = readOdp(bytes);
    expect(deck.size).toBe('16:9');
    expect(deck.masters[0].name).toBe('Dark');
    expect(deck.masters[0].objects).toHaveLength(0); // master placeholders are not drawn
    expect(deck.theme.name).toBe('dark');
    const [title, shape] = deck.slides[0].objects;
    expect(title.role).toBe('title');
    expect(title.style.size).toBeCloseTo(44 * (1280 / (28 * 96 / 2.54)), 0);
    expect(title.style.valign).toBe('middle');
    expect(title.doc.content[0]).toEqual({ type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: 'Hello  world' }] });
    expect(shape.type).toBe('kept');
    expect(deck.slides[0].transition.type).toBe('wipe');
    // Kept elements come back with their style.
    const out = strFromU8(unzipSync(writeOdp(deck))['content.xml']);
    expect(out).toContain('draw:enhanced-path="M 0 0 L ?f1 0 Z N"');
    expect(out).toContain('style:name="gr1"');
    expect(out).toContain('<dr3d:scene');
  });
});

// ODP_IN=file.odp: reads a file saved by another program (LibreOffice, PowerPoint) and prints what was understood.
describe.runIf(process.env.ODP_IN)('presentation from another program', () => {
  it('reads it', async () => {
    const { readFileSync } = await import('node:fs');
    const { deck } = readOdp(new Uint8Array(readFileSync(process.env.ODP_IN)));
    const view = deck.slides.map((s) => ({ bg: s.background, tr: s.transition, notes: s.notes, objects: s.objects.map((o) => `${o.type}${o.kind ? `:${o.kind}` : ''}${o.role ? `(${o.role})` : ''} ${Math.round(o.x ?? o.x1)},${Math.round(o.y ?? o.y1)} ${o.doc ? JSON.stringify(o.doc).slice(0, 160) : ''} ${o.style ? JSON.stringify(o.style) : ''}`) }));
    console.log(JSON.stringify({ size: deck.size, theme: deck.theme, numbers: deck.numbers, masters: deck.masters.map((m) => ({ name: m.name, bg: m.background, n: m.objects.length })), slides: view }, null, 1));
    if (process.env.OFFICE_OUT) await keep('reread.odp', writeOdp(deck));
  });
});
