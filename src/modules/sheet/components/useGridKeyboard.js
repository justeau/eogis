import { useCallback, useEffect } from 'react';
import { useSheetStore } from '../sheetStore';
import { displayValue } from '../model/values';
import { fromTsv, toTsv } from '../model/csv';
import { canonicalize, shiftFormula } from '../model/formula/rewrite';

const MAX_CLIPBOARD_CELLS = 1_000_000;
// Last copy made in this tab: pasting it back keeps formulas instead of values.
let lastCopy = null;

/** Keyboard navigation and clipboard of the grid. */
export function useGridKeyboard({ reveal, pageRows, rootRef }) {
  const onKeyDown = useCallback(
    (e) => {
      if (e.target !== rootRef.current) return; // keys typed in the cell editor
      const st = useSheetStore.getState();
      const { sel, sheet } = st;
      const mod = e.ctrlKey || e.metaKey;
      const lastRow = Math.max(0, sheet.rowCount - 1);
      const lastCol = Math.max(0, sheet.colCount - 1);
      const go = (r, c, extend = e.shiftKey) => {
        e.preventDefault();
        st.select(r, c, extend);
        const s = useSheetStore.getState().sel;
        reveal(extend ? s.r2 : s.r, extend ? s.c2 : s.c);
      };
      const cur = e.shiftKey ? { r: sel.r2, c: sel.c2 } : { r: sel.r, c: sel.c };

      // A selected chart: Delete removes it, Escape goes back to the cells.
      if (st.chartSel) {
        if (e.key === 'Delete' || e.key === 'Backspace') return e.preventDefault(), st.deleteChart(st.chartSel);
        if (e.key === 'Escape') return e.preventDefault(), st.selectChart(null);
        if (e.key === 'Enter') return e.preventDefault(), st.openDialog('chart');
      }

      if (mod && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) return e.preventDefault(), st.undo();
        if ((k === 'z' && e.shiftKey) || k === 'y') return e.preventDefault(), st.redo();
        if (k === 'a') return e.preventDefault(), st.selectBlock(0, 0, st.viewRowCount() - 1, st.colCountShown() - 1);
        if (k === 'd') return e.preventDefault(), st.fill('down');
        if (k === 'r') return e.preventDefault(), st.fill('right');
        if (k === 'b' || k === 'i' || k === 'u') {
          e.preventDefault();
          const key = { b: 'bold', i: 'italic', u: 'underline' }[k];
          const on = !st.sheet.style(st.dataRow(sel.r), sel.c)?.[key];
          return st.setStyle({ [key]: on || null });
        }
        if (k === 'pagedown' || k === 'pageup') {
          e.preventDefault();
          const { book } = st;
          return st.switchSheet(Math.max(0, Math.min(book.sheets.length - 1, book.active + (k === 'pagedown' ? 1 : -1))));
        }
        if (e.key === 'ArrowDown') return go(cur.r >= lastRow ? st.viewRowCount() - 1 : lastRow, cur.c);
        if (e.key === 'ArrowUp') return go(0, cur.c);
        if (e.key === 'ArrowRight') return go(cur.r, cur.c >= lastCol ? st.colCountShown() - 1 : lastCol);
        if (e.key === 'ArrowLeft') return go(cur.r, 0);
        if (e.key === 'Home') return go(0, 0);
        if (e.key === 'End') return go(lastRow, lastCol);
        return;
      }
      switch (e.key) {
        case 'ArrowDown':
          return go(cur.r + 1, cur.c);
        case 'ArrowUp':
          return go(cur.r - 1, cur.c);
        case 'ArrowRight':
          return go(cur.r, cur.c + 1);
        case 'ArrowLeft':
          return go(cur.r, cur.c - 1);
        case 'PageDown':
          return go(cur.r + pageRows, cur.c);
        case 'PageUp':
          return go(cur.r - pageRows, cur.c);
        case 'Home':
          return go(cur.r, 0);
        case 'End':
          return go(cur.r, Math.max(0, (sheet.rows[st.dataRow(cur.r)]?.length ?? 1) - 1));
        case 'Tab': {
          e.preventDefault();
          st.tab(e.shiftKey ? -1 : 1);
          const s = useSheetStore.getState().sel;
          return reveal(s.r, s.c);
        }
        case 'Enter':
        case 'F2':
          e.preventDefault();
          return st.startEdit('full', st.displayRaw());
        case 'Delete':
        case 'Backspace':
          e.preventDefault();
          return st.clearSelection();
        default:
          if (e.key.length === 1 && !e.altKey) {
            e.preventDefault();
            st.startEdit('quick', e.key);
          }
      }
    },
    [reveal, pageRows, rootRef]
  );

  // Clipboard: tab-separated text, understood by Excel, LibreOffice and Google Sheets.
  useEffect(() => {
    const active = () => document.activeElement === rootRef.current && !useSheetStore.getState().editing;
    const onCopy = (e, cut = false) => {
      if (!active()) return;
      const st = useSheetStore.getState();
      const { sheet } = st;
      const { r1, c1 } = st.range();
      const r2 = Math.min(st.range().r2, st.viewRowCount() - 1);
      const c2 = Math.min(st.range().c2, Math.max(c1, sheet.colCount - 1));
      if ((r2 - r1 + 1) * (c2 - c1 + 1) > MAX_CLIPBOARD_CELLS) return;
      const shown = [];
      const raws = [];
      for (let r = r1; r <= r2; r += 1) {
        const dr = st.dataRow(r);
        const srow = [];
        const rrow = [];
        for (let c = c1; c <= c2; c += 1) {
          srow.push(dr < 0 ? '' : displayValue(sheet.cell(dr, c), sheet.numFmt(dr, c), sheet.lang, sheet.style(dr, c)?.dec));
          rrow.push(dr < 0 ? '' : sheet.raw(dr, c));
        }
        shown.push(srow);
        raws.push(rrow);
      }
      const tsv = toTsv(shown);
      e.clipboardData.setData('text/plain', tsv);
      e.preventDefault();
      lastCopy = { tsv, raws, r1, c1, cut };
    };
    const onPaste = (e) => {
      if (!active()) return;
      const text = e.clipboardData.getData('text/plain');
      if (!text) return;
      e.preventDefault();
      const st = useSheetStore.getState();
      const { r1, c1, r2, c2 } = st.range();
      let grid;
      const blocks = [];
      if (lastCopy && lastCopy.tsv === text) {
        const { raws, cut } = lastCopy;
        const dr = r1 - lastCopy.r1;
        const dc = c1 - lastCopy.c1;
        // Copy: relative references follow; cut: formulas move unchanged.
        grid = raws.map((row) => row.map((raw) => (raw[0] === '=' && !cut ? shiftFormula(raw, dr, dc) : raw)));
        if (cut) {
          blocks.push({ r: lastCopy.r1, c: lastCopy.c1, grid: raws.map((row) => row.map(() => '')) });
          lastCopy = null;
        }
      } else {
        // Text from elsewhere: formulas are written in the UI language.
        const { lang } = st.sheet;
        grid = fromTsv(text).map((row) => row.map((v) => (v[0] === '=' ? canonicalize(v, lang) : v)));
      }
      if (grid.length * (grid[0]?.length ?? 0) > MAX_CLIPBOARD_CELLS) return;
      // One value pasted on a larger selection fills it.
      if (grid.length === 1 && grid[0].length === 1 && (r2 > r1 || c2 > c1)) {
        const v = grid[0][0];
        grid = [];
        for (let r = r1; r <= r2; r += 1) {
          const row = [];
          for (let c = c1; c <= c2; c += 1) row.push(v[0] === '=' ? shiftFormula(v, r - r1, c - c1) : v);
          grid.push(row);
        }
      }
      blocks.push({ r: r1, c: c1, grid });
      st.writeBlocks(blocks);
      st.selectBlock(r1, c1, r1 + grid.length - 1, c1 + Math.max(...grid.map((r) => r.length)) - 1);
    };
    const copy = (e) => onCopy(e);
    const cut = (e) => onCopy(e, true);
    document.addEventListener('copy', copy);
    document.addEventListener('cut', cut);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('copy', copy);
      document.removeEventListener('cut', cut);
      document.removeEventListener('paste', onPaste);
    };
  }, [rootRef]);

  return onKeyDown;
}
