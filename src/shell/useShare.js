import { useCallback } from 'react';
import { useT } from '../i18n/I18nProvider';
import { toast } from '../ui/toastStore';
import { countSuccess, shareUrl, useShareStore } from './share';

/** Opens the share dialog for the site, or for one template. */
export function useShare() {
  const { t, language } = useT();
  const open = useShareStore((s) => s.open);
  const shareSite = useCallback(() => open({ url: shareUrl('/', {}, language), title: 'EoGIS', text: t('share.message') }), [open, t, language]);
  const shareTemplate = useCallback(
    (tpl, lang) =>
      open({
        url: shareUrl('/templates', { t: tpl.id }, lang),
        title: tpl.title[lang],
        text: t('share.template-message', { title: tpl.title[lang] }),
        subject: tpl.title[lang],
        heading: t('share.template-title'),
        intro: t('share.template-intro'),
      }),
    [open, t]
  );
  // After a document is saved or exported: once in a browser's life, an invitation to share.
  const invite = useCallback(() => {
    if (countSuccess()) toast(t('share.invite'), { duration: 15000, action: { label: t('share.invite-action'), onClick: shareSite } });
  }, [t, shareSite]);
  return { shareSite, shareTemplate, invite };
}
