import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/I18nProvider';
import { useDocumentStore } from '../core/documentStore';
import { EXPORT_MIME, useExportStore } from '../core/exporters';
import { baseName } from '../core/fileTypes';
import { exportFile } from '../storage/files';
import { toast } from '../ui/toastStore';
import { useShare } from './useShare';

/** File › Export…: the formats of the open editor; the document itself is not changed. */
export function ExportDialog({ open, onClose }) {
  const { t } = useT();
  const { invite } = useShare();
  const exporters = useExportStore((s) => s.exporters);
  const ref = useRef(null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    const dlg = ref.current;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  const run = async (x) => {
    if (x.print) {
      onClose();
      // Let the dialog close before the print dialog takes over.
      setTimeout(() => window.print(), 50);
      return;
    }
    setBusy(x.id);
    try {
      const blob = await x.run();
      const name = `${baseName(useDocumentStore.getState().doc.name)}.${x.ext}`;
      const result = await exportFile(name, blob, { mime: x.mime || EXPORT_MIME[x.ext], ext: x.ext });
      if (result) {
        onClose();
        toast(t(result.provider === 'download' ? 'export.done-download' : 'export.done', { name: result.name || name }), { tone: 'ok', duration: 5000 });
        invite();
      }
    } catch (e) {
      console.error(e);
      toast(t('export.error', { message: e?.message || String(e) }), { tone: 'error', duration: 10000 });
    } finally {
      setBusy(null);
    }
  };

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="surface w-full max-w-md p-0 text-inherit shadow-xl backdrop:bg-black/40"
    >
      {open && (
        <div className="p-5">
          <h2 className="mb-1 text-base font-semibold">{t('export.title')}</h2>
          <p className="mb-4 text-sm muted">{t('export.intro')}</p>
          <div className="flex flex-col gap-2">
            {exporters.map((x) => (
              <button key={x.id} type="button" className="btn-outline justify-between text-start" disabled={!!busy} onClick={() => run(x)}>
                <span>
                  <span className="block">{busy === x.id ? t('export.working') : x.label}</span>
                  {x.hint && <span className="block text-xs font-normal muted">{x.hint}</span>}
                </span>
                <span className="text-xs opacity-80">{x.print ? 'PDF' : `.${x.ext}`}</span>
              </button>
            ))}
          </div>
          <div className="mt-5 flex justify-end">
            <button type="button" className="btn-ghost" onClick={onClose} disabled={!!busy}>
              {t('file.cancel')}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
