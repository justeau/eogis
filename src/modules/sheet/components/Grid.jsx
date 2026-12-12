import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { mediaDrop } from '../../media/drop';
import { useSheetStore, ROW_H, DEFAULT_W } from '../sheetStore';
import { colName } from '../model/address';
import { displayValue } from '../model/values';
import { fontCss } from '../../doc/rich/fonts';
import { useT } from '../../../i18n/I18nProvider';
import { CellLayer } from './CellLayer';
import { CellEditor } from './CellEditor';
import { ContextMenu } from './ContextMenu';
import { useGridKeyboard } from './useGridKeyboard';
import { useHeaderMenus } from './useHeaderMenus';
import { PT } from './cellView';
import { useIsPhone } from '../../../ui/useIsPhone';
import { PHONE_ENTRY_ID } from '../phone/SheetPhone';

const ChartLayer = lazy(() => import('./ChartLayer'));
const HEAD_H = 24;
/** On phones the grid is enlarged (CSS zoom), for fingers and small screens. Pointer math divides by it. */
const PHONE_ZOOM = 1.3;

/** Indices [from, to) of the lines intersecting [p, p + size) (p relative to pos[origin]). */
function visible(pos, origin, end, p, size) {
  const base = pos[origin];
  let lo = origin;
  let hi = end - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pos[mid + 1] - base <= p) lo = mid + 1;
    else hi = mid;
  }
  const out = [];
  for (let i = lo; i < end && pos[i] - base < p + size; i += 1) out.push(i);
  return out;
}

const range = (a, b) => {
  const out = [];
  for (let i = a; i < b; i += 1) out.push(i);
  return out;
};

/** Prefix sums: pos[i] = start of line i. */
function prefix(n, size) {
  const pos = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) pos[i + 1] = pos[i] + size(i);
  return pos;
}

export function Grid() {
  const store = useSheetStore();
  const { sheet, book, version, sel, editing, view, chartSel } = store;
  const { t } = useT();
  const rootRef = useRef(null);
  const bodyRef = useRef(null);
  const [scroll, setScroll] = useState({ x: 0, y: 0, w: 800, h: 600 });
  const [menu, setMenu] = useState(null);
  const z = useIsPhone() ? PHONE_ZOOM : 1;

  const nRows = store.viewRowCount();
  const nCols = store.colCountShown();
  const dataRow = useCallback((r) => (view ? view[r] ?? -1 : r), [view]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lefts = useMemo(() => prefix(nCols, (c) => sheet.colWidths[c] ?? DEFAULT_W), [nCols, sheet, version]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tops = useMemo(() => prefix(nRows, (r) => sheet.rowHeights[view ? view[r] : r] ?? ROW_H), [nRows, sheet, view, version]);
  const fr = Math.min(sheet.freeze?.rows || 0, nRows - 1);
  const fc = Math.min(sheet.freeze?.cols || 0, nCols - 1);
  const rowHeadW = 16 + 8 * String(nRows).length;
  const defaults = book.defaults || { font: 'Calibri', size: 11 };
  const geo = useMemo(() => ({ lefts, tops, dataRow, merges: view ? null : sheet.merges, defaults }), [lefts, tops, dataRow, view, sheet.merges, defaults]);

  // Track scroll position and viewport size of the body.
  useLayoutEffect(() => {
    const el = bodyRef.current;
    const update = () => setScroll({ x: el.scrollLeft, y: el.scrollTop, w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, []);

  // Another sheet: back to its top-left corner.
  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTo(0, 0);
  }, [sheet]);

  const bodyRows = visible(tops, fr, nRows, scroll.y, scroll.h + 1);
  const bodyCols = visible(lefts, fc, nCols, scroll.x, scroll.w + 1);
  const sel_ = store.range();
  const active = { r: sel.r, c: sel.c };

  /** Keep the active cell visible (keyboard navigation). */
  const reveal = useCallback(
    (r, c) => {
      const el = bodyRef.current;
      if (!el) return;
      if (r >= fr) {
        const top = tops[r] - tops[fr];
        const bottom = tops[r + 1] - tops[fr];
        if (top < el.scrollTop) el.scrollTop = top;
        else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
      }
      if (c >= fc) {
        const left = lefts[c] - lefts[fc];
        const right = lefts[c + 1] - lefts[fc];
        if (left < el.scrollLeft) el.scrollLeft = left;
        else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth;
      }
    },
    [fr, fc, lefts, tops]
  );

  const pageRows = Math.max(1, Math.floor(scroll.h / ROW_H) - 1);
  const onKeyDown = useGridKeyboard({ reveal, pageRows, rootRef });
  const headerMenus = useHeaderMenus();

  // ---- Mouse selection ----
  const dragging = useRef(null);
  const cellFromPoint = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest?.('[data-cell]');
    return el ? { r: Number(el.dataset.r), c: Number(el.dataset.c) } : null;
  };

  const onCellMouseDown = (e) => {
    if (e.button !== 0) return;
    const target = e.target.closest('[data-cell]');
    if (!target || e.target.closest('textarea')) return;
    e.preventDefault();
    const r = Number(target.dataset.r);
    const c = Number(target.dataset.c);
    const st = useSheetStore.getState();
    // Phones: a tap on the active cell types into the entry bar above the keyboard.
    const again = z !== 1 && !st.editing && st.sel.r === r && st.sel.c === c && !e.shiftKey;
    if (st.editing) st.commitEdit();
    st.select(r, c, e.shiftKey);
    if (again) {
      document.getElementById(PHONE_ENTRY_ID)?.focus();
      return;
    }
    rootRef.current?.focus();
    dragging.current = { kind: 'cells' };
  };

  const onHeaderMouseDown = (e, kind, index) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const st = useSheetStore.getState();
    if (st.editing) st.commitEdit();
    const { sel: s } = st;
    if (kind === 'col') {
      const from = e.shiftKey ? s.c : index;
      st.selectBlock(0, from, nRows - 1, index);
    } else {
      const from = e.shiftKey ? s.r : index;
      st.selectBlock(from, 0, index, nCols - 1);
    }
    rootRef.current?.focus();
    dragging.current = { kind, from: kind === 'col' ? (e.shiftKey ? s.c : index) : e.shiftKey ? s.r : index };
  };

  useEffect(() => {
    const onMove = (e) => {
      const d = dragging.current;
      if (!d) return;
      const el = bodyRef.current;
      const rect = el.getBoundingClientRect();
      // Auto-scroll when dragging past the edges.
      if (e.clientY > rect.bottom) el.scrollTop += 20;
      else if (e.clientY < rect.top && d.kind !== 'col') el.scrollTop -= 20;
      if (e.clientX > rect.right) el.scrollLeft += 20;
      else if (e.clientX < rect.left && d.kind !== 'row') el.scrollLeft -= 20;
      const root = rootRef.current.getBoundingClientRect();
      const x = Math.min(Math.max(e.clientX, root.left + (rowHeadW + 1) * z), rect.right - 1);
      const y = Math.min(Math.max(e.clientY, root.top + (HEAD_H + 1) * z), rect.bottom - 1);
      const hit = cellFromPoint(d.kind === 'row' ? root.left + (rowHeadW + 2) * z : x, d.kind === 'col' ? root.top + (HEAD_H + 2) * z : y);
      if (!hit) return;
      const st = useSheetStore.getState();
      if (d.kind === 'cells') st.select(hit.r, hit.c, true);
      else if (d.kind === 'col') st.selectBlock(0, d.from, nRows - 1, hit.c);
      else st.selectBlock(d.from, 0, hit.r, nCols - 1);
    };
    const onUp = () => {
      dragging.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [nRows, nCols, rowHeadW, z]);

  const onDoubleClick = (e) => {
    const target = e.target.closest('[data-cell]');
    if (!target || z !== 1) return;
    const st = useSheetStore.getState();
    st.select(Number(target.dataset.r), Number(target.dataset.c));
    st.startEdit('full', st.displayRaw());
  };

  // ---- Column and row resize (one undo step per drag) ----
  const startResize = (e, kind, i) => {
    e.preventDefault();
    e.stopPropagation();
    const st = useSheetStore.getState();
    const before = st.layoutSnapshot();
    const p0 = kind === 'col' ? e.clientX : e.clientY;
    const s0 = kind === 'col' ? lefts[i + 1] - lefts[i] : tops[i + 1] - tops[i];
    const dr = dataRow(i);
    let moved = false;
    const move = (ev) => {
      moved = true;
      const size = s0 + ((kind === 'col' ? ev.clientX : ev.clientY) - p0) / z;
      if (kind === 'col') st.setColWidth(i, size, true);
      else st.setRowHeight(dr, size, true);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (moved) useSheetStore.getState().commitResize(before);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // Merged active cell: the editor covers the whole block.
  const am = !view ? sheet.merges.find((m) => m.r1 === sel.r && m.c1 === sel.c) : null;
  const editorW = am ? lefts[am.c2 + 1] - lefts[am.c1] : lefts[sel.c + 1] - lefts[sel.c];
  const editor = editing && editing.origin === 'cell' ? <CellEditor width={editorW} style={sheet.style(dataRow(sel.r), sel.c)} defaults={defaults} /> : null;

  const layer = (rows, cols, originRow, originCol, domain) => (
    <CellLayer sheet={sheet} version={version} rows={rows} cols={cols} originRow={originRow} originCol={originCol} geo={geo} domain={domain} range={sel_} active={active} editor={editor} />
  );

  const inSel = (kind, i) => (kind === 'col' ? i >= sel_.c1 && i <= sel_.c2 : i >= sel_.r1 && i <= sel_.r2);
  const colHeader = (c) => (
    <div
      key={c}
      className={`sheet-colhead ${inSel('col', c) ? 'is-selected' : ''} ${store.filter?.col === c ? 'is-filtered' : ''}`}
      style={{ left: lefts[c] - lefts[c < fc ? 0 : fc], width: lefts[c + 1] - lefts[c] }}
      onMouseDown={(e) => onHeaderMouseDown(e, 'col', c)}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!inSel('col', c) || sel_.r2 - sel_.r1 + 1 < nRows) useSheetStore.getState().selectBlock(0, c, nRows - 1, c);
        setMenu({ x: e.clientX / z, y: e.clientY / z, items: headerMenus.column(c) });
      }}
    >
      {colName(c)}
      <span className="sheet-resize" onMouseDown={(e) => startResize(e, 'col', c)} />
    </div>
  );
  const rowHeader = (r, originRow) => {
    const dr = dataRow(r);
    return (
      <div
        key={r}
        className={`sheet-rowhead ${inSel('row', r) ? 'is-selected' : ''}`}
        style={{ top: tops[r] - tops[originRow], height: tops[r + 1] - tops[r], width: rowHeadW }}
        onMouseDown={(e) => onHeaderMouseDown(e, 'row', r)}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!inSel('row', r) || sel_.c2 - sel_.c1 + 1 < nCols) useSheetStore.getState().selectBlock(r, 0, r, nCols - 1);
          setMenu({ x: e.clientX / z, y: e.clientY / z, items: headerMenus.row(r) });
        }}
      >
        {dr >= 0 ? dr + 1 : ''}
        <span className="sheet-resize-row" onMouseDown={(e) => startResize(e, 'row', r)} />
      </div>
    );
  };

  const frozenColW = lefts[fc];
  const frozenRowH = tops[fr];
  const bodyW = lefts[nCols] - lefts[fc];
  const bodyH = tops[nRows] - tops[fr];
  const all = { r1: 0, r2: nRows - 1, c1: 0, c2: nCols - 1 };
  const frozenRows = range(0, fr);
  const frozenCols = range(0, fc);
  const fontStyle = { fontFamily: fontCss(defaults.font), fontSize: `${defaults.size * PT}px` };

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      // A virtualized canvas of cells, not a DOM table: screen readers get the active cell
      // through the live region below rather than a role="grid" without rows.
      role="application"
      aria-roledescription={t('sheet.grid')}
      aria-label={t('sheet.grid-label')}
      aria-describedby="sheet-active-cell"
      onKeyDown={onKeyDown}
      className="sheet-grid"
      style={{
        gridTemplateColumns: `${rowHeadW}px ${frozenColW}px minmax(0, 1fr)`,
        gridTemplateRows: `${HEAD_H}px ${frozenRowH}px minmax(0, 1fr)`,
        ...(z !== 1 && { zoom: z }),
      }}
    >
      {/* Row 1: headers */}
      <div className="sheet-corner" onMouseDown={() => useSheetStore.getState().selectBlock(0, 0, nRows - 1, nCols - 1)} />
      <div className="sheet-pane">{frozenCols.map(colHeader)}</div>
      <div className="sheet-pane">
        <div className="sheet-layer" style={{ transform: `translateX(${-scroll.x}px)` }}>
          {bodyCols.map(colHeader)}
        </div>
      </div>

      {/* Row 2: frozen rows */}
      <div className="sheet-pane">{frozenRows.map((r) => rowHeader(r, 0))}</div>
      <div className="sheet-pane sheet-cells" style={fontStyle} onMouseDown={onCellMouseDown} onDoubleClick={onDoubleClick}>
        {fr && fc ? layer(frozenRows, frozenCols, 0, 0, { r1: 0, r2: fr - 1, c1: 0, c2: fc - 1 }) : null}
      </div>
      <div className="sheet-pane sheet-cells" style={fontStyle} onMouseDown={onCellMouseDown} onDoubleClick={onDoubleClick}>
        <div className="sheet-layer" style={{ transform: `translateX(${-scroll.x}px)` }}>
          {fr ? layer(frozenRows, bodyCols, 0, fc, { r1: 0, r2: fr - 1, c1: fc, c2: all.c2 }) : null}
        </div>
      </div>

      {/* Row 3: body */}
      <div className="sheet-pane">
        <div className="sheet-layer" style={{ transform: `translateY(${-scroll.y}px)` }}>
          {bodyRows.map((r) => rowHeader(r, fr))}
        </div>
      </div>
      <div className="sheet-pane sheet-cells" style={fontStyle} onMouseDown={onCellMouseDown} onDoubleClick={onDoubleClick}>
        <div className="sheet-layer" style={{ transform: `translateY(${-scroll.y}px)` }}>
          {fc ? layer(bodyRows, frozenCols, fr, 0, { r1: fr, r2: all.r2, c1: 0, c2: fc - 1 }) : null}
        </div>
      </div>
      <div
        ref={bodyRef}
        className="sheet-body sheet-cells"
        style={fontStyle}
        onMouseDown={onCellMouseDown}
        onDoubleClick={onDoubleClick}
        onDragOver={(e) => !view && mediaDrop.accepts(e) && e.preventDefault()}
        onDrop={(e) => {
          const m = !view && mediaDrop.read(e);
          if (!m) return;
          e.preventDefault();
          // Drop point → anchor cell and offset (body coordinates start after the frozen panes).
          const box = bodyRef.current.getBoundingClientRect();
          const x = (e.clientX - box.left) / z + bodyRef.current.scrollLeft + lefts[fc];
          const y = (e.clientY - box.top) / z + bodyRef.current.scrollTop + tops[fr];
          const c = Math.max(0, lefts.findIndex((v, i) => lefts[i + 1] > x));
          const r = Math.max(0, tops.findIndex((v, i) => tops[i + 1] > y));
          useSheetStore.getState().insertImage(m, { r, c, dx: Math.round(x - lefts[c]), dy: Math.round(y - tops[r]) });
        }}
      >
        <div className="relative" style={{ width: bodyW, height: bodyH }}>
          {layer(bodyRows, bodyCols, fr, fc, { r1: fr, r2: all.r2, c1: fc, c2: all.c2 })}
          {!view && sheet.charts.length > 0 && (
            <Suspense fallback={null}>
              <ChartLayer sheet={sheet} version={version} lefts={lefts} tops={tops} originRow={fr} originCol={fc} selected={chartSel} zoom={z} />
            </Suspense>
          )}
        </div>
      </div>
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
      <ActiveCellAnnouncer t={t} sheet={sheet} version={version} r={dataRow(sel.r)} c={sel.c} />
    </div>
  );
}

/** Tells screen readers which cell is active and what it shows ("B3, 320 000"). */
function ActiveCellAnnouncer({ t, sheet, version, r, c }) {
  const text = useMemo(() => {
    if (r < 0) return '';
    const cell = sheet.cell(r, c);
    const shown = displayValue(cell, sheet.numFmt(r, c), sheet.lang, sheet.style(r, c)?.dec);
    const formula = cell.kind === 'formula' ? `, ${t('sheet.formula-bar')} ${cell.raw}` : '';
    return `${colName(c)}${r + 1}, ${shown === '' ? t('sheet.cell-empty') : shown}${formula}`;
    // version: the cell's content changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, version, r, c, t]);
  return (
    <div id="sheet-active-cell" className="sr-only" aria-live="polite" aria-atomic="true">
      {text}
    </div>
  );
}
