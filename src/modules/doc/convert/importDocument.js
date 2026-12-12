/**
 * Opening a Word (.docx) or web page (.html) file in the Text module: converted to Markdown
 * through the editor's own schema, so what is kept is exactly what the editor supports.
 * The original file is not modified; the result is a new .md document.
 */
import { Editor } from '@tiptap/core';
import { docExtensions } from '../extensions';
import { serializeDoc } from '../markdownReadable';
import { imageFileToDataUrl, stripRemoteImages } from '../images';

const BROWSER_IMAGES = /^image\/(png|jpe?g|gif|webp|svg\+xml|bmp|avif)$/;

/** Re-encode embedded images like inserted ones (downscaled, WebP); drop formats browsers cannot show (EMF, WMF…). */
async function shrinkImages(html) {
  if (!/<img/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const img of doc.querySelectorAll('img')) {
    const src = img.getAttribute('src') || '';
    const m = /^data:([^;,]+);base64,/.exec(src);
    if (!m || !BROWSER_IMAGES.test(m[1])) {
      img.remove();
      continue;
    }
    try {
      const blob = await (await fetch(src)).blob();
      img.setAttribute('src', await imageFileToDataUrl(new File([blob], 'image', { type: m[1] })));
    } catch {
      /* keep the original data URI */
    }
  }
  return doc.body.innerHTML;
}

/** Word document → HTML (mammoth, loaded on demand). */
export async function docxToHtml(bytes) {
  const { default: mammoth } = await import('mammoth/mammoth.browser.js');
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const { value } = await mammoth.convertToHtml(
    { arrayBuffer: buffer },
    {
      styleMap: [
        "p[style-name='Quote'] => blockquote > p:fresh",
        "p[style-name='Intense Quote'] => blockquote > p:fresh",
        "p[style-name='Code'] => pre:separator('\\n')",
        "p[style-name='HTML Preformatted'] => pre:separator('\\n')",
        "p[style-name='Source Code'] => pre:separator('\\n')",
      ],
    }
  );
  return unboldHeaders(value);
}

/** Header cells written in bold (as Word users do) are headers already: drop the redundant bold. */
function unboldHeaders(html) {
  if (!/<table/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('table').forEach((table) => {
    const first = table.querySelector('tr');
    first?.querySelectorAll('th, td').forEach((cell) => {
      cell.querySelectorAll('p').forEach((p) => {
        const kids = [...p.childNodes].filter((k) => k.nodeType !== 3 || k.textContent.trim());
        if (kids.length === 1 && kids[0].nodeName === 'STRONG') kids[0].replaceWith(...kids[0].childNodes);
      });
    });
  });
  return doc.body.innerHTML;
}

/** Web page → its body, without scripts, styles or remote images. */
export function cleanHtml(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  doc.querySelectorAll('script, style, noscript, iframe, object, embed, template, link, meta').forEach((n) => n.remove());
  return stripRemoteImages(doc.body.innerHTML);
}

/** HTML → Markdown through the Text module's schema. */
export function htmlToMarkdown(html) {
  const editor = new Editor({ extensions: docExtensions(), content: html, injectCSS: false });
  try {
    return serializeDoc(editor);
  } finally {
    editor.destroy();
  }
}

/**
 * @param kind 'docx' | 'html'
 * @param content Uint8Array (docx) or string (html)
 * @returns Markdown
 */
export async function importDocument(kind, content, { shrink = true } = {}) {
  let html = kind === 'docx' ? await docxToHtml(content) : cleanHtml(content);
  if (shrink) html = await shrinkImages(html);
  return htmlToMarkdown(html);
}

/**
 * Word or web page → a new OpenDocument text (the Text module's native format).
 * @returns Uint8Array (.odt)
 */
export async function importAsOdt(kind, content) {
  const [{ richExtensions }, { writeOdt }, { prepareImages }] = await Promise.all([import('../rich/extensions'), import('../rich/odt/write'), import('../rich/odt/images')]);
  let html = kind === 'docx' ? await docxToHtml(content) : cleanHtml(content);
  html = await shrinkImages(html);
  const editor = new Editor({ extensions: richExtensions(), content: html, injectCSS: false });
  try {
    const json = editor.getJSON();
    const lang = (document.documentElement.lang || 'en').slice(0, 2);
    return writeOdt(json, { images: await prepareImages(json), lang });
  } finally {
    editor.destroy();
  }
}
