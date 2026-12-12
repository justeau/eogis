import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { useT } from '../i18n/I18nProvider';
import { useDocumentStore } from '../core/documentStore';
import { FileMenu } from '../shell/FileMenu';
import { usePhoneStore } from './phoneStore';

/** Phone top bar of the editors: back, file name, the module's buttons, then the ⋮ menu. */
export function PhoneTopBar() {
  const { t } = useT();
  const doc = useDocumentStore((s) => s.doc);
  const setSlot = usePhoneStore((s) => s.setSlot);
  return (
    <header className="no-print flex h-14 shrink-0 items-center gap-1 border-b border-neutral-200 px-1.5 dark:border-neutral-800">
      <Link to="/" className="icon-btn h-10 w-10 shrink-0" aria-label={t('header.home')} title={t('header.home')}>
        <ArrowLeft size={21} aria-hidden />
      </Link>
      <h1 className="min-w-0 flex-1 truncate px-1 text-[15px] font-semibold" title={doc.name}>
        {doc.dirty && <span className="text-amber-500">● </span>}
        {doc.name.replace(/\.[^.]+$/, '')}
      </h1>
      <div ref={setSlot} className="flex shrink-0 items-center" />
      <FileMenu phone />
    </header>
  );
}
