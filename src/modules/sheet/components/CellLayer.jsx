import { memo } from 'react';
import { cellView, cellCss, borderCss, VALIGN, HALIGN } from './cellView';

const MAX_SPILL_COLS = 30;

/**
 * Absolutely positioned cells of one pane, plus the part of the selection that falls in it.
 * rows/cols: view indices to render; originRow/originCol: index drawn at (0, 0);
 * domain: rows/cols this pane owns (to clip the selection and merged cells).
 * geo: { lefts, tops, dataRow, merges (null while filtering), defaults }
 */
export const CellLayer = memo(function CellLayer({ sheet, version, rows, cols, originRow, originCol, geo, domain, range, active, editor }) {
  void version; // re-render when the sheet changes
  const { lefts, tops, dataRow, merges, defaults } = geo;
  const x = (c) => lefts[c] - lefts[originCol];
  const y = (r) => tops[r] - tops[originRow];
  const W = (c1, c2) => lefts[c2 + 1] - lefts[c1];
  const H = (r1, r2) => tops[r2 + 1] - tops[r1];

  const cells = [];
  const rFirst = rows[0];
  const rLast = rows[rows.length - 1];
  const cFirst = cols[0];
  const cLast = cols[cols.length - 1];

  // Merged cells drawn here (their anchor is in this pane), and the cells they hide.
  const covered = new Set();
  const shownMerges = [];
  if (merges && rows.length && cols.length) {
    for (const m of merges) {
      if (m.r2 < rFirst || m.r1 > rLast || m.c2 < cFirst || m.c1 > cLast) continue;
      for (let r = Math.max(m.r1, rFirst); r <= Math.min(m.r2, rLast); r += 1) for (let c = Math.max(m.c1, cFirst); c <= Math.min(m.c2, cLast); c += 1) covered.add(r * 32768 + c);
      // Drawn in every pane it crosses (frozen panes cut it like other programs do).
      if (m.r2 >= domain.r1 && m.r1 <= domain.r2 && m.c2 >= domain.c1 && m.c1 <= domain.c2) shownMerges.push(m);
    }
  }

  const renderCell = (r, c, w, h, extra = {}) => {
    const dr = dataRow(r);
    let view = { text: '', kind: '', st: null, align: 'left' };
    if (dr >= 0) view = cellView(sheet, dr, c);
    const { text, kind, st, align } = view;
    const style = { left: x(c), top: y(r), width: w, height: h, ...cellCss(st, align, defaults) };
    const bb = borderCss(st?.bb);
    const br = borderCss(st?.br);
    if (bb) style.borderBottom = bb;
    if (br) style.borderRight = br;
    const shadows = [];
    // Top and left borders, unless the neighbour already draws the same edge.
    const bt = borderCss(st?.bt);
    const bl = borderCss(st?.bl);
    if (bt && !(dr > 0 && sheet.style(dr - 1, c)?.bb)) shadows.push(`inset 0 ${Number.parseInt(bt, 10)}px 0 ${bt.split(' ').pop()}`);
    if (bl && !(c > 0 && dr >= 0 && sheet.style(dr, c - 1)?.br)) shadows.push(`inset ${Number.parseInt(bl, 10)}px 0 0 ${bl.split(' ').pop()}`);
    if (shadows.length) style.boxShadow = shadows.join(', ');
    if (extra.noLine && !br) style.borderRightColor = 'transparent';
    style.alignItems = VALIGN[st?.valign] || 'flex-end';
    const wrap = !!st?.wrap;
    if (!wrap) style.justifyContent = HALIGN[align];
    let cls = 'cell';
    if (kind === 'error') cls += ' cell-error';
    else if (kind === 'num') cls += ' cell-num';
    if (wrap) cls += ' cell-wrap';
    if (extra.spill) cls += ' cell-spill';
    return (
      <div key={`${r}:${c}`} data-cell="" data-r={r} data-c={c} className={cls} style={style}>
        {text !== '' && (
          <span className="cell-text" style={{ textAlign: align, width: extra.spill ? extra.spill - 8 : undefined }}>
            {text}
          </span>
        )}
      </div>
    );
  };

  for (const r of rows) {
    const dr = dataRow(r);
    const h = H(r, r);
    let noLineUntil = -1;
    for (const c of cols) {
      if (covered.has(r * 32768 + c)) continue;
      // Left-aligned text runs over the empty cells on its right.
      let spill = 0;
      if (dr >= 0 && c >= noLineUntil) {
        const raw = sheet.raw(dr, c);
        if (raw && raw[0] !== '=') {
          const st = sheet.style(dr, c);
          if (!st?.wrap && (!st?.align || st.align === 'left')) {
            let end = c;
            while (end < c + MAX_SPILL_COLS && end + 1 < lefts.length - 1 && sheet.raw(dr, end + 1) === '' && !covered.has(r * 32768 + end + 1) && !sheet.style(dr, end + 1)?.bg && !(merges && sheet.mergeAt(dr, end + 1))) end += 1;
            if (end > c) {
              const len = raw.length * 7;
              if (len > W(c, c) - 8) {
                // Only as far as the text needs.
                let stop = c;
                while (stop < end && W(c, stop) - 8 < len) stop += 1;
                spill = W(c, stop);
                noLineUntil = stop;
              }
            }
          }
        }
      }
      cells.push(renderCell(r, c, W(c, c), h, { spill, noLine: c < noLineUntil }));
    }
  }
  for (const m of shownMerges) cells.push(renderCell(m.r1, m.c1, W(m.c1, m.c2), H(m.r1, m.r2)));

  // Selection clipped to this pane.
  let selection = null;
  const r1 = Math.max(range.r1, domain.r1);
  const r2 = Math.min(range.r2, domain.r2);
  const c1 = Math.max(range.c1, domain.c1);
  const c2 = Math.min(range.c2, domain.c2);
  if (r1 <= r2 && c1 <= c2) {
    selection = <div className="sheet-selection" style={{ left: x(c1), top: y(r1), width: W(c1, c2), height: H(r1, r2) }} />;
  }
  const activeHere = active.r >= domain.r1 && active.r <= domain.r2 && active.c >= domain.c1 && active.c <= domain.c2;
  const am = activeHere && merges ? merges.find((m) => m.r1 === active.r && m.c1 === active.c) : null;

  return (
    <>
      {cells}
      {selection}
      {activeHere && (
        <div
          className="sheet-active"
          style={{ left: x(active.c), top: y(active.r), width: am ? W(am.c1, am.c2) : W(active.c, active.c), height: am ? H(am.r1, am.r2) : H(active.r, active.r) }}
        >
          {editor}
        </div>
      )}
    </>
  );
});
