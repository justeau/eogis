import { useMemo } from 'react';
import { useT } from '../../../i18n/I18nProvider';
import { useSheetStore } from '../sheetStore';
import { formatNumber } from '../model/values';

const LIMIT = 200_000;

/** Count / sum / average of the selected numbers, like other spreadsheets. */
export function StatusBar() {
  const { t } = useT();
  const { sheet, version, sel, filter, view } = useSheetStore();
  const stats = useMemo(() => {
    const st = useSheetStore.getState();
    const { r1, c1 } = st.range();
    const r2 = Math.min(st.range().r2, st.viewRowCount() - 1, view ? view.length - 1 : sheet.rowCount - 1);
    const c2 = Math.min(st.range().c2, sheet.colCount - 1);
    if ((r2 - r1 + 1) * (c2 - c1 + 1) > LIMIT || r2 < r1 || c2 < c1) return null;
    let count = 0;
    let nums = 0;
    let sum = 0;
    for (let r = r1; r <= r2; r += 1) {
      const dr = st.dataRow(r);
      for (let c = c1; c <= c2; c += 1) {
        const cell = sheet.cell(dr, c);
        if (cell.kind === 'empty') continue;
        count += 1;
        if (typeof cell.value === 'number') {
          nums += 1;
          sum += cell.value;
        }
      }
    }
    return { count, nums, sum };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, version, sel, view]);

  const fmt = (n) => formatNumber(n, 'auto', sheet.lang);
  return (
    <div className="no-print flex h-7 shrink-0 items-center gap-4 border-t border-neutral-200 px-3 text-xs muted dark:border-neutral-800">
      {filter && <span className="text-mod-sheet">{t('sheet.filtered', { shown: view.length - useSheetStore.getState().headerRows() })}</span>}
      <span className="ms-auto" />
      {stats && stats.count > 1 && (
        <>
          <span>{t('sheet.stat.count', { n: stats.count })}</span>
          {stats.nums > 0 && <span>{t('sheet.stat.sum', { n: fmt(stats.sum) })}</span>}
          {stats.nums > 0 && <span>{t('sheet.stat.average', { n: fmt(stats.sum / stats.nums) })}</span>}
        </>
      )}
      <span>{t('sheet.rows', { n: sheet.rowCount })}</span>
    </div>
  );
}
