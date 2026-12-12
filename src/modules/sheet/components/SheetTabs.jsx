import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { PromptDialog } from '../../../ui/PromptDialog';
import { toast } from '../../../ui/toastStore';
import { useSheetStore } from '../sheetStore';
import { Book } from '../model/book';
import { ContextMenu } from './ContextMenu';

const TAB_COLORS = [null, '#c00000', '#e36c09', '#f2b800', '#00a651', '#0070c0', '#7030a0', '#7f7f7f'];

/** Sheet tabs: click to show, double-click to rename, right-click for more. */
export function SheetTabs() {
  const { t } = useT();
  const { book, sheet, version } = useSheetStore();
  void version;
  const [menu, setMenu] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const st = () => useSheetStore.getState();
  const index = book.sheets.indexOf(sheet);
  const many = book.sheets.length > 1;

  const items = (i) => [
    { label: t('sheet.tabs.rename'), onSelect: () => setRenaming(i) },
    { label: t('sheet.tabs.duplicate'), onSelect: () => st().duplicateSheet(i, t('sheet.tabs.copy')) },
    { label: t('sheet.tabs.move-left'), onSelect: () => st().moveSheet(i, i - 1), disabled: i === 0 },
    { label: t('sheet.tabs.move-right'), onSelect: () => st().moveSheet(i, i + 1), disabled: i === book.sheets.length - 1 },
    'separator',
    ...TAB_COLORS.map((c) => ({ label: `${book.sheets[i].tabColor === c ? '✓ ' : ''}${c ? t('sheet.tabs.color', { color: c }) : t('sheet.tabs.no-color')}`, onSelect: () => st().setTabColor(i, c) })),
    'separator',
    { label: t('sheet.tabs.delete'), onSelect: () => st().removeSheet(i), disabled: !many },
  ];

  return (
    <div className="no-print flex h-8 shrink-0 items-stretch gap-0.5 overflow-x-auto border-t border-neutral-200 px-1 dark:border-neutral-800">
      <button type="button" className="icon-btn my-0.5 h-7 w-7 shrink-0" aria-label={t('sheet.tabs.add')} title={t('sheet.tabs.add')} onClick={() => {
          st().addSheet(t('sheet.sheet-name'));
          document.querySelector('.sheet-grid')?.focus();
        }}>
        <Plus size={16} />
      </button>
      <div role="tablist" aria-label={t('sheet.tabs.label')} className="flex items-stretch gap-0.5">
        {book.sheets.map((s, i) => (
          <button
            key={s.uid}
            type="button"
            role="tab"
            aria-selected={i === index}
            className={`sheet-tab ${i === index ? 'is-active' : ''} ${s.hidden ? 'italic opacity-60' : ''}`}
            style={s.tabColor ? { boxShadow: `inset 0 ${i === index ? -3 : -2}px 0 ${s.tabColor}` } : undefined}
            onClick={() => {
              st().switchSheet(i);
              document.querySelector('.sheet-grid')?.focus();
            }}
            onDoubleClick={() => setRenaming(i)}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ x: e.clientX, y: e.clientY, items: items(i) });
            }}
            onKeyDown={(e) => {
              if (e.key === 'F2') setRenaming(i);
              else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                const next = Math.max(0, Math.min(book.sheets.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1)));
                st().switchSheet(next);
                requestAnimationFrame(() => document.querySelectorAll('.sheet-tab')[next]?.focus());
              }
            }}
          >
            {s.name}
          </button>
        ))}
      </div>
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
      <PromptDialog
        open={renaming != null}
        title={t('sheet.tabs.rename')}
        label={t('sheet.tabs.name')}
        hint={t('sheet.tabs.name-hint')}
        initialValue={renaming != null ? book.sheets[renaming]?.name : ''}
        confirmLabel={t('file.confirm')}
        cancelLabel={t('file.cancel')}
        onCancel={() => setRenaming(null)}
        onConfirm={(name) => {
          const i = renaming;
          const other = book.byName(name);
          if (!Book.validName(name) || (other && other !== book.sheets[i])) {
            toast(t('sheet.tabs.name-invalid'), { tone: 'error' });
            return;
          }
          setRenaming(null);
          st().renameSheet(i, name);
        }}
      />
    </div>
  );
}
