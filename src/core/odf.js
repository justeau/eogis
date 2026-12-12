/** Shared helpers of the OpenDocument readers and writers (text and spreadsheet). */
export const NS = {
  office: 'urn:oasis:names:tc:opendocument:xmlns:office:1.0',
  style: 'urn:oasis:names:tc:opendocument:xmlns:style:1.0',
  text: 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
  table: 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
  draw: 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0',
  fo: 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0',
  xlink: 'http://www.w3.org/1999/xlink',
  dc: 'http://purl.org/dc/elements/1.1/',
  meta: 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0',
  number: 'urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0',
  svg: 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0',
  loext: 'urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0',
  manifest: 'urn:oasis:names:tc:opendocument:xmlns:manifest:1.0',
  chart: 'urn:oasis:names:tc:opendocument:xmlns:chart:1.0',
  config: 'urn:oasis:names:tc:opendocument:xmlns:config:1.0',
  of: 'urn:oasis:names:tc:opendocument:xmlns:of:1.2',
  tableooo: 'http://openoffice.org/2009/table',
  calcext: 'urn:org:documentfoundation:names:experimental:calc:xmlns:calcext:1.0',
  presentation: 'urn:oasis:names:tc:opendocument:xmlns:presentation:1.0',
  smil: 'urn:oasis:names:tc:opendocument:xmlns:smil-compatible:1.0',
  anim: 'urn:oasis:names:tc:opendocument:xmlns:animation:1.0',
};

export const NS_DECL = Object.entries(NS)
  .filter(([p]) => p !== 'manifest')
  .map(([p, uri]) => `xmlns:${p}="${uri}"`)
  .join(' ');

export const ODT_MIME = 'application/vnd.oasis.opendocument.text';
export const ODS_MIME = 'application/vnd.oasis.opendocument.spreadsheet';
export const ODC_MIME = 'application/vnd.oasis.opendocument.chart';
export const ODP_MIME = 'application/vnd.oasis.opendocument.presentation';

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Text with OpenDocument whitespace: runs of spaces → <text:s/>, tabs → <text:tab/>. */
export function textXml(s, atStart = false) {
  let x = esc(s)
    .replace(/\t/g, '<text:tab/>')
    .replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`);
  if (atStart) x = x.replace(/^ /, '<text:s/>');
  return x;
}

/** Attribute in a namespace. */
export const attr = (el, ns, name) => el?.getAttributeNS?.(NS[ns], name) ?? null;

/** Element children (optionally only those of one namespace / local name). */
export function kids(el, ns, name) {
  const out = [];
  for (let c = el?.firstChild; c; c = c.nextSibling) {
    if (c.nodeType !== 1) continue;
    if (ns && c.namespaceURI !== NS[ns]) continue;
    if (name && c.localName !== name) continue;
    out.push(c);
  }
  return out;
}

export const kid = (el, ns, name) => kids(el, ns, name)[0] || null;

export const is = (el, ns, name) => el?.nodeType === 1 && el.namespaceURI === NS[ns] && el.localName === name;
