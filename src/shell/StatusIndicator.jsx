import { useT } from '../i18n/I18nProvider';
import { documentStatus, useDocumentStore } from '../core/documentStore';

const TONES = {
  muted: 'muted',
  warn: 'text-amber-600 dark:text-amber-400',
  ok: 'text-brand-dark dark:text-brand',
};

export function StatusIndicator() {
  const { t } = useT();
  const state = useDocumentStore();
  const status = documentStatus(state);
  if (!status) return null;
  return (
    <span className={`hidden truncate text-xs md:inline ${TONES[status.tone]}`} role="status">
      {t(status.key)}
    </span>
  );
}
