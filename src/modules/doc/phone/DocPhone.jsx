import { useEffect, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Superscript,
  Subscript,
  Check,
  Undo2,
  Redo2,
  Pencil,
  List,
  ListOrdered,
  ListChecks,
  Plus,
  Keyboard,
  KeyboardOff,
  Link2,
  Search,
  FileCog,
  CaseSensitive,
  RemoveFormatting,
  ListIndentDecrease,
  ListIndentIncrease,
  Rows3,
  Columns3,
  TableCellsMerge,
  TableCellsSplit,
  Trash2,
  Heading,
} from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { ActionBar, Action } from '../../../phone/ActionBar';
import { Fab, Picker, Row, Seg, Sheet, SheetLabel, Stepper, Swatches, Tiles } from '../../../phone/Sheet';
import { TopActions, TopButton } from '../../../phone/TopActions';
import { ALIGN_ICONS, LINE_HEIGHTS, useRichFormat } from '../rich/Toolbar';
import { BASE, HIGHLIGHTS } from '../rich/ColorPicker';
import { BLOCKS } from '../blocks';

const INSERT = ['image', 'media', 'table', 'table-file', 'map', 'map-existing', 'divider', 'toc', 'page-break', 'columns', 'quote', 'code'];

/**
 * The text editor on phones: the document opens for reading; "Edit" makes it editable and shows a
 * bar of five actions above the keyboard; formatting and insertion are in bottom sheets.
 */
export function DocPhone({ editor, onLink, onFind, onPageSetup, onStyles, blockCtx }) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [sheet, setSheet] = useState(null); // 'format' | 'insert'
  const [focused, setFocused] = useState(false);
  const f = useRichFormat(editor);
  const { s, chain } = f;

  // Reading first; the computer layout (a wider window) is always editable.
  useEffect(() => {
    editor.setEditable(editing);
    return () => editor.setEditable(true);
  }, [editor, editing]);

  useEffect(() => {
    const on = () => setFocused(true);
    const off = () => setFocused(false);
    editor.on('focus', on);
    editor.on('blur', off);
    return () => {
      editor.off('focus', on);
      editor.off('blur', off);
    };
  }, [editor]);

  // While a sheet is open the text keeps its selection but the keyboard stays down.
  useEffect(() => {
    const dom = editor.view.dom;
    if (sheet) dom.setAttribute('inputmode', 'none');
    else dom.removeAttribute('inputmode');
  }, [editor, sheet]);

  const startEditing = () => {
    setEditing(true);
    requestAnimationFrame(() => editor.commands.focus());
  };
  const done = () => {
    setSheet(null);
    editor.commands.blur();
    setEditing(false);
  };
  const close = () => setSheet(null);
  const then = (fn) => () => {
    setSheet(null);
    fn();
  };

  const formatTabs = [
    { id: 'text', label: t('phone.tab.text') },
    { id: 'paragraph', label: t('phone.tab.paragraph') },
    ...(s.table ? [{ id: 'table', label: t('doc.table') }] : []),
    { id: 'document', label: t('phone.tab.document') },
  ];
  const sizeStep = (d) => {
    const i = f.sizes.indexOf(f.effSize);
    const n = f.sizes[Math.max(0, Math.min(f.sizes.length - 1, (i < 0 ? 0 : i) + d))];
    f.setSize(n);
  };
  const lh = s.lineHeight || (s.heading ? 1.2 : f.styles.normal.lineHeight);

  return (
    <>
      <TopActions>
        {editing ? (
          <>
            <TopButton icon={Undo2} label={t('doc.undo')} disabled={!s.canUndo} onClick={() => chain().undo().run()} />
            <TopButton icon={Redo2} label={t('doc.redo')} disabled={!s.canRedo} onClick={() => chain().redo().run()} />
            <TopButton icon={Check} label={t('phone.done')} onClick={done} className="text-brand-dark dark:text-brand" />
          </>
        ) : (
          <TopButton icon={Search} label={t('doc.find')} onClick={onFind} />
        )}
      </TopActions>

      {editing ? (
        <ActionBar>
          <Action text="Aa" label={t('phone.format')} active={sheet === 'format'} onClick={() => setSheet('format')} />
          <Action icon={Bold} label={t('doc.bold')} active={s.bold} onClick={() => chain().toggleBold().run()} />
          <Action icon={List} label={t('phone.list')} active={s.bullet} onClick={() => chain().toggleBulletList().run()} />
          <Action icon={Plus} label={t('doc.insert')} active={sheet === 'insert'} onClick={() => setSheet('insert')} />
          <Action icon={focused ? KeyboardOff : Keyboard} label={t('phone.keyboard')} onClick={() => (focused ? editor.commands.blur() : editor.commands.focus())} />
        </ActionBar>
      ) : (
        <Fab icon={Pencil} label={t('phone.edit')} onClick={startEditing} />
      )}

      <Sheet open={sheet === 'format'} title={t('phone.format')} tabs={formatTabs} onClose={close}>
        {(tab) =>
          tab === 'text' ? (
            <>
              <Seg
                items={[
                  { id: 'b', icon: Bold, label: t('doc.bold'), active: s.bold, onClick: () => chain().toggleBold().run() },
                  { id: 'i', icon: Italic, label: t('doc.italic'), active: s.italic, onClick: () => chain().toggleItalic().run() },
                  { id: 'u', icon: Underline, label: t('doc.underline'), active: s.underline, onClick: () => chain().toggleUnderline().run() },
                  { id: 's', icon: Strikethrough, label: t('doc.strike'), active: s.strike, onClick: () => chain().toggleStrike().run() },
                  { id: 'sup', icon: Superscript, label: t('doc.superscript'), active: s.sup, onClick: () => chain().unsetSubscript().toggleSuperscript().run() },
                  { id: 'sub', icon: Subscript, label: t('doc.subscript'), active: s.sub, onClick: () => chain().unsetSuperscript().toggleSubscript().run() },
                ]}
              />
              <Row label={t('doc.font')}>
                <Picker value={f.effFont} onChange={f.setFont} label={t('doc.font')} options={f.fonts.map((x) => ({ value: x, label: x }))} />
              </Row>
              <Row label={t('doc.font-size')}>
                <Stepper value={String(f.effSize).replace('.', t('number.decimal'))} onMinus={() => sizeStep(-1)} onPlus={() => sizeStep(1)} minusLabel={t('phone.smaller')} plusLabel={t('phone.larger')} />
              </Row>
              <SheetLabel>{t('doc.text-color')}</SheetLabel>
              <Swatches colors={BASE} value={s.color} noneLabel={t('doc.color-auto')} customLabel={t('doc.color-custom')} onPick={(c) => (c ? chain().setColor(c).run() : chain().unsetColor().run())} />
              <SheetLabel>{t('doc.highlight')}</SheetLabel>
              <Swatches colors={HIGHLIGHTS.slice(0, 6)} value={s.highlight} noneLabel={t('doc.highlight-none')} customLabel={t('doc.color-custom')} onPick={(c) => (c ? chain().setHighlight({ color: c }).run() : chain().unsetHighlight().run())} />
              <button type="button" className="btn-outline mt-4 h-12 w-full" onClick={() => chain().unsetAllMarks().setParagraphFormat({ textAlign: null, lineHeight: null, indent: null, firstLine: null, spaceBefore: null, spaceAfter: null }).run()}>
                <RemoveFormatting size={18} aria-hidden />
                {t('doc.clear-format')}
              </button>
            </>
          ) : tab === 'paragraph' ? (
            <>
              <SheetLabel>{t('doc.style')}</SheetLabel>
              <div className="mb-3 grid grid-cols-3 gap-2">
                {[
                  ['p', t('doc.style.paragraph')],
                  ['h1', t('doc.style.heading', { level: 1 })],
                  ['h2', t('doc.style.heading', { level: 2 })],
                  ['h3', t('doc.style.heading', { level: 3 })],
                  ['quote', t('doc.quote')],
                  ['code', t('doc.code-block')],
                ].map(([v, label]) => (
                  <button key={v} type="button" className={`flex h-12 items-center justify-center gap-1 rounded-xl px-1 text-sm ${(v === 'quote' ? s.quote : f.style === v) ? 'bg-brand/15 font-semibold text-brand-dark dark:text-brand' : 'bg-neutral-100 dark:bg-neutral-800'}`} onClick={() => f.setStyle(v)}>
                    {v.startsWith('h') && <Heading size={14} aria-hidden />}
                    {label}
                  </button>
                ))}
              </div>
              <SheetLabel>{t('doc.align')}</SheetLabel>
              <Seg items={['left', 'center', 'right', 'justify'].map((a) => ({ id: a, icon: ALIGN_ICONS[a], label: t(`doc.align.${a}`), active: s.align === a, onClick: () => chain().setTextAlign(a).run() }))} />
              <SheetLabel>{t('phone.lists')}</SheetLabel>
              <Seg
                items={[
                  { id: 'bullet', icon: List, label: t('doc.bullet-list'), active: s.bullet, onClick: () => chain().toggleBulletList().run() },
                  { id: 'ordered', icon: ListOrdered, label: t('doc.ordered-list'), active: s.ordered, onClick: () => chain().toggleOrderedList().run() },
                  { id: 'task', icon: ListChecks, label: t('doc.task-list'), active: s.task, onClick: () => chain().toggleTaskList().run() },
                  { id: 'out', icon: ListIndentDecrease, label: t('doc.outdent'), onClick: () => chain().indent(-1).run() },
                  { id: 'in', icon: ListIndentIncrease, label: t('doc.indent'), onClick: () => chain().indent(1).run() },
                ]}
              />
              <Row label={t('doc.line-spacing')}>
                <Picker value={String(LINE_HEIGHTS.find((v) => Math.abs(lh - v) < 0.01) ?? lh)} onChange={(v) => chain().setParagraphFormat({ lineHeight: Number(v) }).run()} label={t('doc.line-spacing')} options={[...new Set([...LINE_HEIGHTS, lh])].sort((a, b) => a - b).map((v) => ({ value: String(v), label: String(v).replace('.', t('number.decimal')) }))} />
              </Row>
            </>
          ) : tab === 'table' ? (
            <>
              <Tiles
                items={[
                  { id: 'rb', icon: Rows3, label: t('doc.table.add-row-before'), onClick: () => chain().addRowBefore().run() },
                  { id: 'ra', icon: Rows3, label: t('doc.table.add-row'), onClick: () => chain().addRowAfter().run() },
                  { id: 'cb', icon: Columns3, label: t('doc.table.add-column-before'), onClick: () => chain().addColumnBefore().run() },
                  { id: 'ca', icon: Columns3, label: t('doc.table.add-column'), onClick: () => chain().addColumnAfter().run() },
                  { id: 'h', icon: Rows3, label: t('doc.table.toggle-header'), onClick: () => chain().toggleHeaderRow().run() },
                  { id: 'm', icon: TableCellsMerge, label: t('doc.table.merge'), disabled: !s.canMerge, onClick: () => chain().mergeCells().run() },
                  { id: 's', icon: TableCellsSplit, label: t('doc.table.split'), disabled: !s.canSplit, onClick: () => chain().splitCell().run() },
                  { id: 'dr', icon: Trash2, label: t('doc.table.delete-row'), danger: true, onClick: () => chain().deleteRow().run() },
                  { id: 'dc', icon: Trash2, label: t('doc.table.delete-column'), danger: true, onClick: () => chain().deleteColumn().run() },
                  { id: 'dt', icon: Trash2, label: t('doc.table.delete-table'), danger: true, onClick: then(() => chain().deleteTable().run()) },
                ]}
              />
              <SheetLabel>{t('doc.table.cell-color')}</SheetLabel>
              <Swatches colors={['#f2f2f2', '#d9ead3', '#cfe2f3', '#fff2cc', '#f4cccc', '#e4d7f0']} value={s.cellBg} noneLabel={t('doc.highlight-none')} customLabel={t('doc.color-custom')} onPick={(c) => chain().setCellAttribute('background', c).run()} />
              <Row label={t('doc.table.borders')}>
                <Picker value={s.borders} onChange={(b) => chain().updateAttributes('table', { borders: b }).run()} label={t('doc.table.borders')} options={['all', 'horizontal', 'outer', 'none'].map((b) => ({ value: b, label: t(`doc.table.borders.${b}`) }))} />
              </Row>
            </>
          ) : (
            <Tiles
              items={[
                { id: 'find', icon: Search, label: t('doc.find'), onClick: then(onFind) },
                { id: 'link', icon: Link2, label: t('doc.link'), active: s.link, onClick: then(onLink) },
                { id: 'page', icon: FileCog, label: t('doc.page-setup'), onClick: then(onPageSetup) },
                { id: 'styles', icon: CaseSensitive, label: t('doc.styles'), onClick: then(onStyles) },
              ]}
            />
          )
        }
      </Sheet>

      <Sheet open={sheet === 'insert'} title={t('doc.insert')} onClose={close}>
        <Tiles
          items={[
            { id: 'link', icon: Link2, label: t('doc.link'), onClick: then(onLink) },
            ...INSERT.map((id) => BLOCKS.find((b) => b.id === id)).map((b) => ({ id: b.id, icon: b.icon, label: t(b.key), onClick: then(() => b.run(editor, blockCtx)) })),
          ]}
        />
      </Sheet>
    </>
  );
}
