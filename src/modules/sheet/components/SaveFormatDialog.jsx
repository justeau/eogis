import { useEffect, useRef } from 'react';
import { useT } from '../../../i18n/I18nProvider';

/**
 * Asked when saving to a format that would lose part of the workbook
 * (CSV: one sheet, values only; xlsx: no cell styles, conditional formats or charts).
 * loss: 'sheets' | 'formulas' | 'formats' | 'layout'; ext: format being saved to.
 * onChoose('ods' | 'xlsx' | 'csv' | 'tsv' | 'cancel')
 */
export function SaveFormatDialog({ open, loss, ext, onChoose }) {
  const { t } = useT();
  const ref = useRef(null);
  useEffect(() => {
    const dlg = ref.current;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  const csv = ext === 'csv' || ext === 'tsv';
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onChoose('cancel');
      }}
      className="surface w-full max-w-lg p-0 text-inherit shadow-xl backdrop:bg-black/40"
    >
      <div className="p-5">
        <h2 className="mb-2 text-base font-semibold">{t('sheet.save.title')}</h2>
        <p className="mb-5 text-sm muted">{t(`sheet.save.${loss || 'formats'}`)}</p>
        <div className="flex flex-col gap-2">
          <button type="button" className="btn-primary justify-between" autoFocus onClick={() => onChoose('ods')}>
            {t('sheet.save.ods')}
            <span className="text-xs opacity-80">.ods</span>
          </button>
          {csv && loss !== 'layout' && (
            <button type="button" className="btn-outline justify-between" onClick={() => onChoose('xlsx')}>
              {t('sheet.save.xlsx')}
              <span className="text-xs muted">.xlsx</span>
            </button>
          )}
          <button type="button" className="btn-outline justify-between" onClick={() => onChoose(ext)}>
            {t(csv ? 'sheet.save.csv' : 'sheet.save.keep-xlsx')}
            <span className="text-xs muted">.{ext}</span>
          </button>
        </div>
        <div className="mt-4 flex justify-end">
          <button type="button" className="btn-ghost" onClick={() => onChoose('cancel')}>
            {t('file.cancel')}
          </button>
        </div>
      </div>
    </dialog>
  );
}
