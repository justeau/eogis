/** Editing inside an object: rich text of a text box or shape, cells of a table. */
import { useEffect, useRef } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { useT } from '../../../i18n/I18nProvider';
import { useSlidesStore } from '../slidesStore';
import { slideTextExtensions } from '../textExtensions';
import { PAD, textBase } from './objects';

/** Rich text editor placed exactly over a text box or a shape (same fonts and padding). */
export function TextBoxEditor({ o, theme, placeholder }) {
  const { t } = useT();
  const id = o.id;
  const editor = useEditor(
    {
      extensions: slideTextExtensions({ placeholder }),
      content: o.doc || { type: 'doc', content: [{ type: 'paragraph' }] },
      injectCSS: false,
      shouldRerenderOnTransaction: false,
      autofocus: 'end',
      editorProps: {
        attributes: { class: 'so-editor', 'aria-label': t('slides.text-box'), 'aria-multiline': 'true', role: 'textbox', spellcheck: 'true' },
        handleKeyDown: (view, e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            useSlidesStore.getState().stopEditing();
            requestAnimationFrame(() => document.querySelector('.edit-canvas')?.focus());
            return true;
          }
          return false;
        },
      },
      onUpdate: ({ editor: ed }) => useSlidesStore.getState().updateObject(id, { doc: ed.getJSON() }, `text:${id}`),
    },
    [id]
  );

  useEffect(() => {
    if (!editor) return undefined;
    useSlidesStore.setState({ textEditor: editor });
    // A key typed on the selected object starts editing it: that character goes in.
    const pending = useSlidesStore.getState().pendingText;
    if (pending) {
      useSlidesStore.setState({ pendingText: null });
      editor.chain().focus('end').insertContent(pending).run();
    }
    return () => {
      if (useSlidesStore.getState().textEditor === editor) useSlidesStore.setState({ textEditor: null });
    };
  }, [editor]);

  const base = textBase(o, theme);
  const shape = o.type === 'shape';
  return (
    <div
      className="so so-text so-editing"
      style={{ left: o.x, top: o.y, width: o.w, height: o.h, transform: o.rot ? `rotate(${o.rot}deg)` : undefined, ...base, padding: `${PAD.y}px ${PAD.x}px`, border: !shape && o.stroke?.width ? `${o.stroke.width}px solid transparent` : undefined }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <EditorContent editor={editor} className="contents" />
    </div>
  );
}

/** Cells of a table as text areas (Tab / Shift+Tab move between cells). */
export function TableEditor({ o, theme }) {
  const { t } = useT();
  const ref = useRef(null);
  const update = (r, c, text) => {
    useSlidesStore.getState().updateObject(o.id, (x) => ({ rows: x.rows.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? { ...cell, text } : cell)) : row)) }), `cell:${o.id}:${r}:${c}`);
  };
  useEffect(() => {
    const first = ref.current?.querySelector('textarea');
    first?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.id]);
  const rowH = o.h / Math.max(1, o.rows.length);
  return (
    <div
      ref={ref}
      className="so so-table so-editing"
      style={{ left: o.x, top: o.y, width: o.w, height: o.h, transform: o.rot ? `rotate(${o.rot}deg)` : undefined }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          useSlidesStore.getState().stopEditing();
          requestAnimationFrame(() => document.querySelector('.edit-canvas')?.focus());
        }
      }}
    >
      <table style={{ fontSize: `${o.style?.size || 16}pt`, color: theme.colors.text }}>
        <colgroup>
          {o.cols.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <tbody>
          {o.rows.map((row, r) => (
            <tr key={r} style={{ height: rowH }}>
              {row.map((cell, c) => (
                <td key={c} style={{ borderColor: theme.colors.muted, background: o.header && r === 0 ? o.accent : undefined }}>
                  <textarea
                    aria-label={t('slides.table-cell', { row: r + 1, col: c + 1 })}
                    value={cell.text || ''}
                    onChange={(e) => update(r, c, e.target.value)}
                    style={{ color: o.header && r === 0 ? '#ffffff' : theme.colors.text, fontWeight: o.header && r === 0 ? 700 : undefined, textAlign: cell.align || undefined }}
                    onFocus={() => useSlidesStore.setState({ tableCell: { id: o.id, r, c } })}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
