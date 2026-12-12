import { describe, it, expect } from 'vitest';
import { computeGaps } from '../modules/doc/rich/pagination';

// A4-like page of 1000 px, 100 px margins, 800 px of content, 20 px between sheets.
const L = { pageHeight: 1000, gap: 20, marginTop: 100, contentHeight: 800 };
const stack = (heights, forced = []) => {
  let y = L.marginTop;
  return heights.map((h, i) => {
    const u = { pos: i, top: y, bottom: y + h, forced: forced.includes(i) };
    y += h;
    return u;
  });
};

describe('pagination', () => {
  it('keeps one page when the content fits', () => {
    expect(computeGaps(stack([300, 300, 200]), L)).toEqual({ gaps: [], pages: 1 });
  });

  it('moves a block that crosses the bottom to the next page', () => {
    const { gaps, pages } = computeGaps(stack([300, 300, 300]), L);
    // Third block starts at 700: it is pushed to the next page's content top (1020 + 100).
    expect(gaps).toEqual([{ pos: 2, height: 1120 - 700 }]);
    expect(pages).toBe(2);
  });

  it('honours page breaks and never pushes the first block of a page', () => {
    const { gaps, pages } = computeGaps(stack([100, 100], [1]), L);
    expect(gaps).toEqual([{ pos: 1, height: 1120 - 200 }]);
    expect(pages).toBe(2);
    expect(computeGaps(stack([1500]), L).gaps).toEqual([]);
  });

  it('lets a block taller than a page flow on, and counts its pages', () => {
    const { gaps, pages } = computeGaps(stack([100, 2000, 50]), L);
    expect(gaps[0]).toEqual({ pos: 1, height: 1120 - 200 });
    expect(pages).toBe(4);
  });
});
