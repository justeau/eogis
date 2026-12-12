import { useLayoutEffect, useRef } from 'react';
import { useSheetStore } from '../sheetStore';
import { cellCss } from './cellView';

const focusGrid = () => document.querySelector('.sheet-grid')?.focus();

/** In-cell editor. "quick" mode (started by typing): arrow keys commit and move. */
export function CellEditor({ width, style, defaults }) {
  const editing = useSheetStore((s) => s.editing);
  const ref = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);

  if (!editing) return null;
  const st = () => useSheetStore.getState();

  const onKeyDown = (e) => {
    const moves = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (e.key === 'Enter' && e.altKey) {
      // Line break inside the cell.
      e.preventDefault();
      const el = ref.current;
      const v = el.value;
      const pos = el.selectionStart;
      st().setEditValue(`${v.slice(0, pos)}\n${v.slice(el.selectionEnd)}`);
      requestAnimationFrame(() => el.setSelectionRange(pos + 1, pos + 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      st().commitEdit(e.shiftKey ? 'shift-enter' : 'enter');
      focusGrid();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      st().commitEdit(e.shiftKey ? 'shift-tab' : 'tab');
      focusGrid();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      st().cancelEdit();
      focusGrid();
    } else if (editing.mode === 'quick' && moves[e.key]) {
      e.preventDefault();
      st().commitEdit(moves[e.key]);
      focusGrid();
    }
    e.stopPropagation();
  };

  const chars = Math.max(...editing.value.split('\n').map((l) => l.length));
  // Same font as the cell, but always readable (no fill, default colour).
  const { background: _bg, color: _color, paddingLeft: _pl, paddingRight: _pr, ...font } = cellCss(style, 'left', defaults);
  return (
    <textarea
      ref={ref}
      className="sheet-editor"
      value={editing.value}
      spellCheck={false}
      rows={1}
      onChange={(e) => st().setEditValue(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => {
        // Clicking elsewhere (toolbar, another cell) commits.
        if (useSheetStore.getState().editing?.origin === 'cell') st().commitEdit();
      }}
      style={{ ...font, minWidth: width, width: Math.max(width, chars * 8 + 16) }}
    />
  );
}
