/**
 * Map block: an image anyone can see, plus the map's data to edit it again in EoGIS.
 *
 *   <!-- eogis:map BASE64(deflate(GeoJSON)) -->
 *   ![caption](data:image/webp;base64,…)
 *
 * Outside EoGIS the comment is invisible and the image shows. When the data is
 * too large, only the image is written (it opens as an ordinary image).
 */
import { Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { MapEmbedView } from './MapEmbedView';

const TOKEN = /^<!-- eogis:map ([A-Za-z0-9+/=]*) -->[ \t]*\r?\n!\[((?:[^\]\\\n]|\\.)*)\]\(([^)\s]+)\)[ \t]*(?:\r?\n|$)/;

const escapeAlt = (s) => s.replace(/[\\\]\[]/g, '\\$&').replace(/\n/g, ' ');
const unescapeAlt = (s) => s.replace(/\\(.)/g, '$1');

export const MapEmbed = Node.create({
  name: 'eogisMap',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: null, rendered: false },
      alt: { default: '', rendered: false },
      data: { default: null, rendered: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-eogis-map]',
        getAttrs: (el) => {
          const img = el.querySelector('img');
          return { src: img?.getAttribute('src') || null, alt: img?.getAttribute('alt') || '', data: el.getAttribute('data-eogis-map') || null };
        },
      },
    ];
  },

  renderHTML({ node }) {
    return ['figure', { class: 'eogis-map', 'data-eogis-map': node.attrs.data || '' }, ['img', { src: node.attrs.src, alt: node.attrs.alt }]];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MapEmbedView);
  },

  markdownTokenName: 'eogisMap',
  markdownTokenizer: {
    name: 'eogisMap',
    level: 'block',
    start: (src) => src.indexOf('<!-- eogis:map '),
    tokenize: (src) => {
      const m = TOKEN.exec(src);
      if (!m) return undefined;
      return { type: 'eogisMap', raw: m[0], data: m[1] || null, alt: unescapeAlt(m[2]), src: m[3] };
    },
  },
  parseMarkdown: (token) => ({ type: 'eogisMap', attrs: { data: token.data, alt: token.alt, src: token.src } }),
  renderMarkdown: (node) => {
    const { data, alt, src } = node.attrs;
    const img = `![${escapeAlt(alt || '')}](${src})`;
    return data ? `<!-- eogis:map ${data} -->\n${img}` : img;
  },
});
