import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Link2, Mail, Share2, X } from 'lucide-react';
import { useT } from '../i18n/I18nProvider';
import { qrSvg } from '../ui/qr';
import { PromptDialog } from '../ui/PromptDialog';
import { BRAND_ICONS } from './brandIcons';
import { mailLink, mastodonLink, networkLinks, useShareStore } from './share';

const MASTODON_KEY = 'eogis.mastodon';

function BrandIcon({ id }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden dangerouslySetInnerHTML={{ __html: BRAND_ICONS[id] }} />;
}

/** "Share EoGIS": the system share sheet, a link to copy, e-mail, networks and a QR code. */
export default function ShareDialog() {
  const { t } = useT();
  const { target, close } = useShareStore();
  const ref = useRef(null);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const dlg = ref.current;
    if (target && !dlg.open) dlg.showModal();
    else if (!target && dlg.open) dlg.close();
    setCopied(false);
  }, [target]);

  const links = useMemo(() => (target ? networkLinks(target) : []), [target]);
  const qr = useMemo(() => (target ? qrSvg(target.url) : ''), [target]);
  const qrUrl = qr ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}` : null;

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const nativeShare = async () => {
    try {
      await navigator.share({ title: target.title, text: target.text, url: target.url });
    } catch {} // cancelled
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(target.url);
      setCopied(true);
    } catch {
      window.prompt(t('share.copy'), target.url);
    }
  };
  const openMastodon = (server) => {
    const href = mastodonLink(server, target);
    if (!href) return;
    try {
      localStorage.setItem(MASTODON_KEY, server);
    } catch {}
    setAsking(false);
    window.open(href, '_blank', 'noopener,noreferrer');
  };
  const savedServer = () => {
    try {
      return localStorage.getItem(MASTODON_KEY) || '';
    } catch {
      return '';
    }
  };

  return (
    <>
      <dialog
        ref={ref}
        aria-labelledby="share-title"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => e.target === e.currentTarget && close()}
        className="surface m-auto w-[min(36rem,94vw)] max-w-none p-0 text-inherit shadow-xl backdrop:bg-black/50"
      >
        {target && (
          <div className="flex max-h-[90vh] flex-col gap-4 overflow-auto p-5">
            <div className="flex items-start justify-between gap-2">
              <h2 id="share-title" className="text-lg font-semibold">
                {target.heading || t('share.title')}
              </h2>
              <button type="button" className="icon-btn h-8 w-8 shrink-0" onClick={close} aria-label={t('share.close')} title={t('share.close')}>
                <X size={16} />
              </button>
            </div>
            <p className="text-sm muted">{target.intro || t('share.intro')}</p>
            <blockquote className="rounded-lg border border-neutral-200 p-3 text-sm dark:border-neutral-700">
              {target.text}
              <br />
              <span className="break-all text-brand-dark dark:text-brand">{target.url}</span>
            </blockquote>

            <div className="flex flex-wrap gap-2">
              {canShare && (
                <button type="button" className="btn-primary" onClick={nativeShare}>
                  <Share2 size={16} aria-hidden />
                  {t('share.native')}
                </button>
              )}
              <button type="button" className={canShare ? 'btn-outline' : 'btn-primary'} onClick={copy}>
                {copied ? <Check size={16} aria-hidden /> : <Link2 size={16} aria-hidden />}
                {copied ? t('share.copied') : t('share.copy')}
              </button>
              <a className="btn-outline" href={mailLink({ subject: target.subject || t('share.subject'), body: `${target.text}\n\n${target.url}` })}>
                <Mail size={16} aria-hidden />
                {t('share.email')}
              </a>
            </div>

            <section aria-labelledby="share-networks">
              <h3 id="share-networks" className="mb-2 text-sm font-semibold">
                {t('share.networks')}
              </h3>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {links.map((l) => (
                  <li key={l.id}>
                    {l.href ? (
                      <a className="btn-outline w-full justify-start" href={l.href} target="_blank" rel="noopener noreferrer" data-network={l.id}>
                        <BrandIcon id={l.id} />
                        {l.name}
                      </a>
                    ) : (
                      <button type="button" className="btn-outline w-full justify-start" onClick={() => setAsking(true)} data-network={l.id}>
                        <BrandIcon id={l.id} />
                        {l.name}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs muted">{t('share.privacy')}</p>
            </section>

            <section aria-labelledby="share-qr" className="flex items-center gap-4">
              <img src={qrUrl} alt={t('share.qr-alt', { url: target.url })} width="112" height="112" className="shrink-0 rounded-sm bg-white" />
              <div className="flex flex-col items-start gap-2">
                <h3 id="share-qr" className="text-sm font-semibold">
                  {t('share.qr')}
                </h3>
                <p className="text-xs muted">{t('share.qr-hint')}</p>
                <a className="btn-outline px-2.5 py-1.5 text-sm" href={qrUrl} download="eogis-qr.svg">
                  <Download size={16} aria-hidden />
                  {t('share.qr-download')}
                </a>
              </div>
            </section>
          </div>
        )}
      </dialog>
      <PromptDialog
        open={asking}
        title={t('share.mastodon-title')}
        label={t('share.mastodon-label')}
        hint={t('share.mastodon-hint')}
        initialValue={asking ? savedServer() : ''}
        confirmLabel={t('share.mastodon-go')}
        cancelLabel={t('share.cancel')}
        onConfirm={openMastodon}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
