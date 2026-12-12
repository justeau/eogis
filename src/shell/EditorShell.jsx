import { useEffect } from 'react';
import { useT } from '../i18n/I18nProvider';
import { useDocumentStore } from '../core/documentStore';
import { MODULES } from '../core/modules';
import { Header } from './Header';
import { FileMenu } from './FileMenu';
import { StatusIndicator } from './StatusIndicator';
import { useFileActions } from './useFileActions';
import { useIsPhone } from '../ui/useIsPhone';
import { PhoneTopBar } from '../phone/PhoneTopBar';

/** Common frame of every editor: header with file name, status and File menu, plus shortcuts. */
export function EditorShell({ children, toolbar }) {
  const { t } = useT();
  const doc = useDocumentStore((s) => s.doc);
  const { openFile, save } = useFileActions();
  const Icon = MODULES[doc.module].icon;
  const phone = useIsPhone();

  // Keyboard shortcuts (Ctrl+N is reserved by browsers and cannot be overridden).
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        save({ as: e.shiftKey });
      } else if (k === 'o' && !e.shiftKey) {
        e.preventDefault();
        openFile();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, openFile]);

  // Flush the autosave when the tab is hidden; warn only if a draft has not reached IndexedDB yet.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') useDocumentStore.getState().flush();
    };
    const onBeforeUnload = (e) => {
      if (useDocumentStore.getState().hasPendingAutosave()) {
        useDocumentStore.getState().flush();
        e.preventDefault();
        e.returnValue = '';
      }
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  useEffect(() => {
    document.title = `${doc.dirty ? '● ' : ''}${doc.name} · EoGIS`;
    return () => {
      document.title = 'EoGIS';
    };
  }, [doc.name, doc.dirty]);

  return (
    <div className="editor-root flex h-dvh flex-col">
      {phone ? (
        <PhoneTopBar />
      ) : (
        <Header>
          <span className="mx-1 h-6 border-s border-neutral-200 dark:border-neutral-800" aria-hidden />
          <Icon size={18} className={`shrink-0 ${MODULES[doc.module].color}`} aria-label={t(`module.${doc.module}`)} />
          <h1 className="min-w-0 truncate text-sm font-medium" title={doc.name}>
            {doc.dirty && <span className="text-amber-500">● </span>}
            {doc.name}
          </h1>
          <StatusIndicator />
          <div className="ms-auto flex items-center">
            <FileMenu />
          </div>
        </Header>
      )}
      {toolbar && (
        <div className="no-print flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b border-neutral-200 px-3 dark:border-neutral-800">
          {toolbar}
        </div>
      )}
      <main id="content" className="min-h-0 flex-1">
        {children}
      </main>
    </div>
  );
}
