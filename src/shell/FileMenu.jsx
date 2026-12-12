import { useState } from 'react';
import { useT } from '../i18n/I18nProvider';
import { useDocumentStore } from '../core/documentStore';
import { Menu } from '../ui/Menu';
import { PromptDialog } from '../ui/PromptDialog';
import { toast } from '../ui/toastStore';
import { useFileActions } from './useFileActions';
import { ExportDialog } from './ExportDialog';
import { useExportStore } from '../core/exporters';
import { useShare } from './useShare';
import { useIsPhone } from '../ui/useIsPhone';
import { useTheme } from '../theme/useTheme';
import { LANGUAGES } from '../i18n/languages';
import { EllipsisVertical } from 'lucide-react';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? '⌘' : 'Ctrl+';

/** The single File menu, identical in every module. */
/** phone: an icon-only ⋮ button (phone top bar). */
export function FileMenu({ phone: phoneBar = false }) {
  const { t, language, setLanguage } = useT();
  const phone = useIsPhone();
  const { isDark, toggleTheme } = useTheme();
  const doc = useDocumentStore((s) => s.doc);
  const rename = useDocumentStore((s) => s.rename);
  const { openFile, newDocument, newFromTemplate, save } = useFileActions();
  const { shareSite } = useShare();
  const [renaming, setRenaming] = useState(false);
  const [exporting, setExporting] = useState(false);
  const canExport = useExportStore((s) => s.exporters.length > 0);

  const items = [
    { label: t('file.new'), onSelect: () => newDocument(doc.module) },
    { label: t('file.new-from-template'), onSelect: () => newFromTemplate(doc.module) },
    { label: t('file.open'), shortcut: `${mod}O`, onSelect: openFile },
    'separator',
    { label: t('file.save'), shortcut: `${mod}S`, onSelect: () => save() },
    { label: t('file.save-as'), shortcut: isMac ? '⇧⌘S' : 'Ctrl+Shift+S', onSelect: () => save({ as: true }) },
    { label: t('file.export'), disabled: !canExport, onSelect: () => setExporting(true) },
    'separator',
    { label: t('file.rename'), onSelect: () => setRenaming(true) },
    { label: t('file.print'), shortcut: `${mod}P`, onSelect: () => window.print() },
    'separator',
    { label: t('share.menu'), onSelect: shareSite },
  ];
  // On phones the header has no room for the language and theme: they come here.
  if (phone) {
    const other = LANGUAGES.find((l) => l.code !== language);
    items.push('separator', { label: isDark ? t('header.theme-light') : t('header.theme-dark'), onSelect: toggleTheme });
    if (other) items.push({ label: other.label, hint: other.code.toUpperCase(), onSelect: () => setLanguage(other.code) });
  }

  return (
    <>
      {phoneBar ? (
        <Menu label={<EllipsisVertical size={21} aria-hidden />} ariaLabel={t('file.menu')} items={items} align="end" chevron={false} buttonClassName="icon-btn h-10 w-10 shrink-0" />
      ) : (
        <Menu label={t('file.menu')} items={items} align="end" />
      )}
      <ExportDialog open={exporting} onClose={() => setExporting(false)} />
      <PromptDialog
        open={renaming}
        title={t('file.rename-title')}
        label={t('file.rename-label')}
        initialValue={doc?.name ?? ''}
        selectBaseName
        confirmLabel={t('file.confirm')}
        cancelLabel={t('file.cancel')}
        onCancel={() => setRenaming(false)}
        onConfirm={async (name) => {
          setRenaming(false);
          const outcome = await rename(name);
          if (outcome === 'detached') toast(t('toast.renamed-detached'));
        }}
      />
    </>
  );
}
