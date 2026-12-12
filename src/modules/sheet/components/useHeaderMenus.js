import { useT } from '../../../i18n/I18nProvider';
import { useSheetStore } from '../sheetStore';
import { colName } from '../model/address';

/** Right-click menus of column and row headers. */
export function useHeaderMenus() {
  const { t } = useT();
  const st = () => useSheetStore.getState();

  const column = (c) => {
    const { c1, c2 } = st().range();
    const [from, to] = c >= c1 && c <= c2 ? [c1, c2] : [c, c];
    const n = to - from + 1;
    const filtering = !!st().filter;
    return [
      { label: t('sheet.sort-asc'), onSelect: () => st().sort(c, 1), disabled: filtering },
      { label: t('sheet.sort-desc'), onSelect: () => st().sort(c, -1), disabled: filtering },
      { label: t('sheet.filter-column', { col: colName(c) }), onSelect: () => st().openFilterPrompt(c) },
      'separator',
      { label: t('sheet.insert-col-left'), onSelect: () => st().insertCols(from, 1), disabled: filtering },
      { label: t('sheet.insert-col-right'), onSelect: () => st().insertCols(to + 1, 1), disabled: filtering },
      { label: t(n > 1 ? 'sheet.delete-cols' : 'sheet.delete-col', { count: n }), onSelect: () => st().deleteCols(from, n), disabled: filtering },
    ];
  };

  const row = (r) => {
    const { r1, r2 } = st().range();
    const [from, to] = r >= r1 && r <= r2 ? [r1, r2] : [r, r];
    const n = to - from + 1;
    const filtering = !!st().filter;
    return [
      { label: t('sheet.insert-row-above'), onSelect: () => st().insertRows(from, 1), disabled: filtering },
      { label: t('sheet.insert-row-below'), onSelect: () => st().insertRows(to + 1, 1), disabled: filtering },
      { label: t(n > 1 ? 'sheet.delete-rows' : 'sheet.delete-row', { count: n }), onSelect: () => st().deleteRows(from, n), disabled: filtering },
    ];
  };

  return { column, row };
}
