import { useEffect, useRef, useState } from 'react';
import { useT } from '../../../i18n/I18nProvider';
import { useSheetStore } from '../sheetStore';
import { cellName, parseRangeName, rangeName } from '../model/address';

/** Name box (address, type one to jump) + the raw content of the active cell. */
export function FormulaBar() {
  const { t } = useT();
  const sel = useSheetStore((s) => s.sel);
  const editing = useSheetStore((s) => s.editing);
  const version = useSheetStore((s) => s.version);
  const st = () => useSheetStore.getState();
  const range = st().range();
  const address = range.r1 === range.r2 && range.c1 === range.c2 ? cellName(st().dataRow(sel.r), sel.c) : rangeName({ ...range, r1: st().dataRow(range.r1), r2: st().dataRow(range.r2) });
  const [name, setName] = useState(address);
  const inputRef = useRef(null);
  useEffect(() => setName(address), [address]);
  void version;

  const value = editing ? editing.value : st().displayRaw();
  const focusGrid = () => document.querySelector('.sheet-grid')?.focus();

  return (
    <div className="no-print flex h-9 shrink-0 items-center gap-2 border-b border-neutral-200 px-2 dark:border-neutral-800">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const r = parseRangeName(name);
            if (r && !st().filter) {
              st().selectBlock(r.r1, r.c1, r.r2, r.c2);
              focusGrid();
            } else setName(address);
          } else if (e.key === 'Escape') {
            setName(address);
            focusGrid();
          }
        }}
        aria-label={t('sheet.name-box')}
        className="h-7 w-24 rounded-md border border-neutral-300 bg-transparent px-2 font-mono text-xs dark:border-neutral-700"
      />
      <span className="select-none font-serif text-sm italic muted" aria-hidden>
        fx
      </span>
      <input
        ref={inputRef}
        value={value}
        onFocus={() => {
          if (!st().editing) st().startEdit('full', st().displayRaw(), 'bar');
        }}
        onChange={(e) => {
          if (!st().editing) st().startEdit('full', e.target.value, 'bar');
          else st().setEditValue(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            st().commitEdit('enter');
            focusGrid();
          } else if (e.key === 'Escape') {
            st().cancelEdit();
            focusGrid();
          } else if (e.key === 'Tab') {
            e.preventDefault();
            st().commitEdit('tab');
            focusGrid();
          }
        }}
        onBlur={() => {
          if (useSheetStore.getState().editing?.origin === 'bar') st().commitEdit();
        }}
        aria-label={t('sheet.formula-bar')}
        spellCheck={false}
        className="h-7 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 font-mono text-sm hover:border-neutral-300 focus:border-neutral-300 dark:hover:border-neutral-700 dark:focus:border-neutral-700"
      />
    </div>
  );
}
