import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useT } from '../i18n/I18nProvider';
import { useDocumentStore } from '../core/documentStore';
import { MODULES } from '../core/modules';
import * as files from '../storage/files';
import { toast } from '../ui/toastStore';
import { useShare } from './useShare';


/** File actions shared by the home page, the File menu and the drop zone. */
export function useFileActions() {
  const { t } = useT();
  const navigate = useNavigate();
  const { invite } = useShare();

  const reportError = useCallback(
    (e) => {
      if (e?.code === 'unsupported') toast(t('toast.unsupported', { name: e.name }), { tone: 'error' });
      else if (e?.code === 'unreadable') {
        console.error(e.cause);
        toast(t('toast.unreadable', { name: e.name }), { tone: 'error', duration: 10000 });
      } else if (e?.code === 'not-yet') toast(t('toast.not-yet', { name: e.name, milestone: e.milestone }), { tone: 'error' });
      else if (e?.code === 'permission-denied' || e?.name === 'NotAllowedError')
        toast(t('toast.permission-denied'), { tone: 'error' });
      else {
        console.error(e);
        toast(t('toast.error', { message: e?.message || String(e) }), { tone: 'error' });
      }
    },
    [t]
  );

  /** Make a record the current document and show it. */
  const show = useCallback(
    async (record) => {
      const store = useDocumentStore.getState();
      await store.flush();
      await store.adopt(record);
      navigate(`${MODULES[record.module].path}?id=${record.id}`);
      if (record.importedFrom) toast(t('toast.imported', { name: record.importedFrom, md: record.name }), { duration: 12000 });
    },
    [navigate, t]
  );

  const openFile = useCallback(async () => {
    try {
      const record = await files.pickAndRead();
      if (record) await show(record);
    } catch (e) {
      reportError(e);
    }
  }, [show, reportError]);

  const openDropped = useCallback(
    async (file, handlePromise) => {
      try {
        await show(await files.readDropped(file, handlePromise));
      } catch (e) {
        reportError(e);
      }
    },
    [show, reportError]
  );

  /** Reopen a recent entry; re-reads the file from disk when it has no unsaved changes. */
  const openRecent = useCallback(
    async (record) => {
      let next = record;
      try {
        next = await files.refreshFromDisk(record);
        if (next !== record) next = { ...next, updatedAt: Date.now() };
      } catch {
        toast(t('toast.disk-changed-unavailable'));
      }
      const store = useDocumentStore.getState();
      await store.flush();
      // adopt() replaces any copy of this document still held in memory.
      await store.adopt(next);
      navigate(`${MODULES[next.module].path}?id=${next.id}`);
    },
    [navigate, t]
  );

  const newDocument = useCallback(
    async (module) => {
      await useDocumentStore.getState().flush();
      navigate(MODULES[module].path);
    },
    [navigate]
  );

  const save = useCallback(
    async ({ as = false } = {}) => {
      try {
        const store = useDocumentStore.getState();
        const result = await store.save({ as });
        if (result !== 'saved') return;
        const { lastSavedTo, doc } = useDocumentStore.getState();
        if (lastSavedTo === 'download') toast(t('toast.saved-download', { name: doc.name }), { tone: 'ok', duration: 7000 });
        else toast(t('toast.saved-disk', { name: doc.name }), { tone: 'ok', duration: 2500 });
        invite();
      } catch (e) {
        reportError(e);
      }
    },
    [t, reportError, invite]
  );

  /** Open the template gallery (`module` preselects a tab). */
  const newFromTemplate = useCallback(
    async (module) => {
      await useDocumentStore.getState().flush();
      navigate(module ? `/templates?module=${module}` : '/templates');
    },
    [navigate]
  );

  return { openFile, openDropped, openRecent, newDocument, newFromTemplate, show, save, reportError };
}
