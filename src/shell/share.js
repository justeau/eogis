/**
 * Sharing EoGIS: the dialog's state, the links to the networks, and the one-time invitation.
 * The links are plain addresses: no script, button or pixel of a network is ever loaded,
 * and nothing leaves the site before the user clicks one.
 */
import { create } from 'zustand';

export const SITE_URL = 'https://eogis.com/';

/** The address to share: the site, or a page of it, with the language of its preview card. */
export function shareUrl(path = '/', params = {}, lang = 'fr') {
  const url = new URL(path, SITE_URL);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (lang !== 'fr') url.searchParams.set('lang', lang);
  return url.href;
}

const enc = encodeURIComponent;

/** Share addresses of the networks, in display order. Mastodon needs the user's server. */
export function networkLinks({ url, text, title }) {
  const both = `${text} ${url}`;
  return [
    { id: 'whatsapp', name: 'WhatsApp', href: `https://wa.me/?text=${enc(both)}` },
    { id: 'telegram', name: 'Telegram', href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
    { id: 'facebook', name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { id: 'linkedin', name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
    { id: 'x', name: 'X', href: `https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}` },
    { id: 'bluesky', name: 'Bluesky', href: `https://bsky.app/intent/compose?text=${enc(both)}` },
    { id: 'mastodon', name: 'Mastodon', href: null },
    { id: 'reddit', name: 'Reddit', href: `https://www.reddit.com/submit?url=${enc(url)}&title=${enc(title)}` },
  ];
}

/** A Mastodon server name typed by the user ("mastodon.social", "https://piaille.fr/") → its share address. */
export function mastodonLink(server, { url, text }) {
  const host = String(server || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^@?[^@/]*@/, '') // "@name@server" → "server"
    .replace(/\/.*$/, '')
    .toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
  return `https://${host}/share?text=${enc(`${text} ${url}`)}`;
}

export const mailLink = ({ subject, body }) => `mailto:?subject=${enc(subject)}&body=${enc(body)}`;

/** The dialog: opened from the header, the footer, a template or the invitation. */
export const useShareStore = create((set) => ({
  target: null, // { url, title, text, heading }
  open: (target) => set({ target }),
  close: () => set({ target: null }),
}));

// ---- One-time invitation, after a few documents saved or exported ----

const INVITE_KEY = 'eogis.share-invite';
export const INVITE_AFTER = 3;

/**
 * Counts one success; returns true once, at the third, if the invitation was never shown.
 * Nothing is counted any more afterwards.
 */
export function countSuccess(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(INVITE_KEY);
    if (raw === 'done') return false;
    const n = (Number(raw) || 0) + 1;
    if (n >= INVITE_AFTER) {
      storage.setItem(INVITE_KEY, 'done');
      return true;
    }
    storage.setItem(INVITE_KEY, String(n));
  } catch {}
  return false;
}
