import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { useT } from '../i18n/I18nProvider';
import { useDocumentStore } from '../core/documentStore';
import { toast } from '../ui/toastStore';

/** Registers the service worker and offers a reload when a new version is available. */
export function UpdatePrompt() {
  const { t } = useT();
  useEffect(() => {
    const update = registerSW({
      onNeedRefresh() {
        toast(t('update.available'), {
          duration: 0,
          action: {
            label: t('update.reload'),
            onClick: async () => {
              await useDocumentStore.getState().flush();
              update(true);
            },
          },
        });
      },
    });
    // Register once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
