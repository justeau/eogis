/**
 * Character and paragraph formatting of the rich Text module.
 * Values are stored in document units (font name, pt, cm, hex colours) and turned into CSS
 * only when rendered, so the file writers never parse CSS.
 */
import { Extension } from '@tiptap/core';
import { canonicalFont, firstFamily, fontCss } from './fonts';
import { PX_PER_PT, round, toCm, toPt } from './page';

const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

/** Font name and size on the textStyle mark. */
export const TextFormat = Extension.create({
  name: 'textFormat',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          fontFamily: {
            default: null,
            parseHTML: (el) => canonicalFont(firstFamily(el.style.fontFamily)) || null,
            renderHTML: (a) => (a.fontFamily ? { style: `font-family: ${fontCss(a.fontFamily)}` } : {}),
          },
          fontSize: {
            default: null,
            parseHTML: (el) => {
              const s = el.style.fontSize;
              if (!s) return null;
              const pt = toPt(s);
              return pt && pt > 0 ? pt : null;
            },
            renderHTML: (a) => (a.fontSize ? { style: `font-size: ${a.fontSize}pt` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setFontFamily:
        (fontFamily) =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontFamily }).run(),
      unsetFontFamily:
        () =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontFamily: null }).removeEmptyTextStyle().run(),
      setFontSize:
        (fontSize) =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontSize }).run(),
      unsetFontSize:
        () =>
        ({ chain }) =>
          chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run(),
    };
  },
});

export const PARAGRAPH_TYPES = ['paragraph', 'heading'];

/**
 * Line spacing (multiple), indents (cm), spacing before/after (pt).
 * Spacing is rendered as padding: in the page view block margins must not collapse,
 * so the height of each block is exactly what pagination measures.
 */
export const ParagraphFormat = Extension.create({
  name: 'paragraphFormat',
  addGlobalAttributes() {
    return [
      {
        types: PARAGRAPH_TYPES,
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => {
              const v = el.style.lineHeight;
              if (!v || v === 'normal') return null;
              if (v.endsWith('%')) return round(parseFloat(v) / 100);
              const n = Number(v);
              return Number.isFinite(n) && n > 0 && n < 5 ? n : null;
            },
            renderHTML: (a) => (a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {}),
          },
          indent: {
            default: null,
            parseHTML: (el) => {
              const cm = toCm(el.style.marginLeft || el.style.paddingLeft);
              return cm && cm > 0.05 ? round(cm) : null;
            },
            renderHTML: (a) => (a.indent ? { style: `margin-inline-start: ${a.indent}cm` } : {}),
          },
          firstLine: {
            default: null,
            parseHTML: (el) => {
              const cm = toCm(el.style.textIndent);
              return cm && Math.abs(cm) > 0.05 ? round(cm) : null;
            },
            renderHTML: (a) => (a.firstLine ? { style: `text-indent: ${a.firstLine}cm` } : {}),
          },
          spaceBefore: {
            default: null,
            parseHTML: (el) => num(toPt(el.style.marginTop)),
            renderHTML: (a) => (a.spaceBefore != null ? { style: `padding-top: ${a.spaceBefore * PX_PER_PT}px` } : {}),
          },
          spaceAfter: {
            default: null,
            parseHTML: (el) => num(toPt(el.style.marginBottom)),
            renderHTML: (a) => (a.spaceAfter != null ? { style: `padding-bottom: ${a.spaceAfter * PX_PER_PT}px` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setParagraphFormat:
        (attrs) =>
        ({ commands }) =>
          PARAGRAPH_TYPES.map((t) => commands.updateAttributes(t, attrs)).some(Boolean),
      /** Indent by 1.25 cm (lists: one level deeper). */
      indent:
        (direction = 1) =>
        ({ editor, chain, state, tr }) => {
          if (editor.isActive('listItem')) return direction > 0 ? chain().sinkListItem('listItem').run() : chain().liftListItem('listItem').run();
          if (editor.isActive('taskItem')) return direction > 0 ? chain().sinkListItem('taskItem').run() : chain().liftListItem('taskItem').run();
          const { from, to } = state.selection;
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (!PARAGRAPH_TYPES.includes(node.type.name)) return true;
            const next = round(Math.max(0, (node.attrs.indent || 0) + direction * 1.25));
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next || null });
            return false;
          });
          return true;
        },
    };
  },
  addKeyboardShortcuts() {
    return {
      // Tab in a paragraph indents; in lists and tables TipTap's own handling applies first.
      'Mod-]': () => this.editor.commands.indent(1),
      'Mod-[': () => this.editor.commands.indent(-1),
    };
  },
});
