import { describe, expect, it } from 'vitest';
import { qrMatrix, qrSvg } from '../ui/qr';

// An independent reader: it finds the format, removes the mask, checks every block's
// Reed-Solomon code and reads the text back.
const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const EXP = [];
const LOG = [];
for (let i = 0, x = 1; i < 255; i++, x = (x << 1) ^ (x & 0x80 ? 0x11d : 0)) {
  EXP[i] = x & 0xff;
  LOG[x & 0xff] = i;
}
const gmul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function formatFor(ec, mask) {
  const data = (ec << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  return ((data << 10) | rem) ^ 0x5412;
}

function read(m) {
  const size = m.length;
  const ver = (size - 17) / 4;
  let fmt = 0;
  const at = (x, y) => (m[y][x] ? 1 : 0);
  const bits = [...[0, 1, 2, 3, 4, 5].map((i) => at(8, i)), at(8, 7), at(8, 8), at(7, 8), ...[9, 10, 11, 12, 13, 14].map((i) => at(14 - i, 8))];
  bits.forEach((b, i) => (fmt |= b << i));
  let found = null;
  for (let ec = 0; ec < 4; ec++) for (let mask = 0; mask < 8; mask++) if (formatFor(ec, mask) === fmt) found = { ec, mask };
  expect(found, 'format information').not.toBeNull();
  expect(found.ec, 'level M').toBe(0);

  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const box = (x0, y0, x1, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fn[y][x] = true;
  };
  box(0, 0, 8, 8);
  box(size - 8, 0, size - 1, 8);
  box(0, size - 8, 8, size - 1);
  box(6, 0, 6, size - 1);
  box(0, 6, size - 1, 6);
  // Alignment patterns everywhere on the grid except over the three finders.
  const nearFinder = (x, y) => (x < 9 && y < 9) || (x > size - 9 && y < 9) || (x < 9 && y > size - 9);
  for (const ax of ALIGN[ver]) for (const ay of ALIGN[ver]) if (!nearFinder(ax, ay)) box(ax - 2, ay - 2, ax + 2, ay + 2);
  if (ver >= 7) {
    box(size - 11, 0, size - 9, 5);
    box(0, size - 11, 5, size - 9);
  }
  const maskAt = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ][found.mask];

  const stream = [];
  let upward = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right -= 1;
    for (let k = 0; k < size; k++) {
      const y = upward ? size - 1 - k : k;
      for (const x of [right, right - 1]) if (!fn[y][x]) stream.push(at(x, y) ^ (maskAt(x, y) ? 1 : 0));
    }
    upward = !upward;
  }
  const raw = [];
  for (let i = 0; i + 8 <= stream.length; i += 8) raw.push(stream.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

  const n = BLOCKS[ver];
  const e = ECC[ver];
  const shortTotal = Math.floor(raw.length / n);
  const longCount = raw.length % n;
  const lengths = Array.from({ length: n }, (_, i) => shortTotal - e + (i >= n - longCount ? 1 : 0));
  const blocks = lengths.map(() => ({ data: [], ecc: [] }));
  let k = 0;
  for (let i = 0; i < Math.max(...lengths); i++) blocks.forEach((b, j) => i < lengths[j] && b.data.push(raw[k++]));
  for (let i = 0; i < e; i++) blocks.forEach((b) => b.ecc.push(raw[k++]));
  expect(k, 'every codeword read').toBe(raw.length);
  for (const b of blocks) {
    const cw = [...b.data, ...b.ecc];
    for (let j = 0; j < e; j++) {
      let s = 0;
      for (const c of cw) s = gmul(s, EXP[j]) ^ c;
      expect(s, 'Reed-Solomon syndrome').toBe(0);
    }
  }
  const data = blocks.flatMap((b) => b.data);
  const bitsOut = data.flatMap((byte) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (byte >>> i) & 1));
  let p = 0;
  const take = (len) => {
    let v = 0;
    for (let i = 0; i < len; i++) v = (v << 1) | bitsOut[p++];
    return v;
  };
  expect(take(4), 'byte mode').toBe(0b0100);
  const count = take(ver < 10 ? 8 : 16);
  const bytes = Array.from({ length: count }, () => take(8));
  return { ver, text: new TextDecoder().decode(new Uint8Array(bytes)) };
}

describe('QR code', () => {
  const cases = [
    'https://eogis.com/',
    'https://eogis.com/templates?t=slides/pitch-deck&lang=fr',
    `https://eogis.com/?msg=${'é'.repeat(30)}${'x'.repeat(50)}`,
    'https://eogis.com/' + 'a'.repeat(140),
    'https://eogis.com/' + 'b'.repeat(190),
  ];
  for (const text of cases) {
    it(`reads back ${text.length} characters`, () => {
      const m = qrMatrix(text);
      const { text: back } = read(m);
      expect(back).toBe(text);
    });
  }

  it('picks the smallest version, up to 10', () => {
    expect(read(qrMatrix('https://eogis.com/')).ver).toBe(2);
    expect(read(qrMatrix('x'.repeat(150))).ver).toBe(8);
    expect(read(qrMatrix('x'.repeat(210))).ver).toBe(10);
    expect(() => qrMatrix('x'.repeat(300))).toThrow();
  });

  it('draws an SVG with a quiet zone', () => {
    const svg = qrSvg('https://eogis.com/');
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 33 33"/);
    expect(svg).toContain('M4 4h1v1h-1z'); // top-left finder corner
  });
});
