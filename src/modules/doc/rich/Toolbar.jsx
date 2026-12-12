import { useEditorState } from '@tiptap/react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Superscript,
  Subscript,
  Baseline,
  Highlighter,
  RemoveFormatting,
  Link2,
  List,
  ListOrdered,
  ListChecks,
  ListIndentDecrease,
  ListIndentIncrease,
  TextAlignStart,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignJustify,
  UnfoldVertical,
  Undo2,
  Redo2,
  Search,
  Plus,
  FileCog,
  CaseSensitive,
  Rows3,
  Columns3,
  Trash2,
  TableCellsMerge,
  TableCellsSplit,
  PaintBucket,
  Grid2x2,
} from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { Menu } from '../../../ui/Menu';
import { ColorPicker } from './ColorPicker';
import { FONTS, FONT_SIZES } from './fonts';
import { resolveStyles } from './page';
import { BLOCKS } from '../blocks';
import { mediaColor, recolorMedia } from '../../media/library';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const kbd = (k) => (isMac ? `⌘${k}` : `Ctrl+${k}`);

export function Btn({ icon: Icon, label, shortcut, active, disabled, onClick }) {
  return (
    <button
      type="button"
      className={`icon-btn h-8 w-8 shrink-0 ${active ? 'bg-neutral-200 text-neutral-900 dark:bg-neutral-700 dark:text-white' : ''}`}
      aria-label={label}
      aria-pressed={active ?? undefined}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon size={17} aria-hidden />
    </button>
  );
}

export const Sep = () => <span className="mx-1 h-5 shrink-0 border-s border-neutral-200 dark:border-neutral-700" aria-hidden />;

const selectCls = 'h-8 shrink-0 rounded-md border-0 bg-transparent py-0 ps-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800';
export const ALIGN_ICONS = { left: TextAlignStart, center: TextAlignCenter, right: TextAlignEnd, justify: TextAlignJustify };
export const LINE_HEIGHTS = [1, 1.15, 1.5, 2, 2.5, 3];
const check = (on) => (on ? '✓' : undefined);

/** Formatting state at the cursor and the commands that depend on it (computer toolbar, phone sheets). */
export function useRichFormat(editor) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const ts = e.getAttributes('textStyle');
      const para = e.isActive('heading') ? e.getAttributes('heading') : e.getAttributes('paragraph');
      return {
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
        bold: e.isActive('bold'),
        italic: e.isActive('italic'),
        underline: e.isActive('underline'),
        strike: e.isActive('strike'),
        sup: e.isActive('superscript'),
        sub: e.isActive('subscript'),
        link: e.isActive('link'),
        bullet: e.isActive('bulletList'),
        ordered: e.isActive('orderedList'),
        task: e.isActive('taskList'),
        table: e.isActive('table'),
        image: e.isActive('image'),
        imageAlign: e.getAttributes('image').align || 'left',
        imageColor: e.isActive('image') ? mediaColor(e.getAttributes('image').src) : null,
        heading: [1, 2, 3, 4, 5, 6].find((l) => e.isActive('heading', { level: l })) ?? 0,
        codeBlock: e.isActive('codeBlock'),
        quote: e.isActive('blockquote'),
        font: ts.fontFamily || null,
        size: ts.fontSize || null,
        color: ts.color || null,
        highlight: e.getAttributes('highlight').color || null,
        align: para.textAlign || 'left',
        lineHeight: para.lineHeight || null,
        spaceBefore: para.spaceBefore,
        spaceAfter: para.spaceAfter,
        styles: e.state.doc.attrs.styles,
        cellBg: e.isActive('table') ? e.getAttributes('tableCell').background || e.getAttributes('tableHeader').background || null : null,
        borders: e.isActive('table') ? e.getAttributes('table').borders || 'all' : 'all',
        canMerge: e.isActive('table') && e.can().mergeCells(),
        canSplit: e.isActive('table') && e.can().splitCell(),
      };
    },
  });
  const styles = resolveStyles(s.styles);
  const blockStyle = s.heading ? styles[`h${s.heading}`] : styles.normal;
  const effFont = s.font || blockStyle.font || styles.normal.font;
  const effSize = s.size || blockStyle.size;
  const chain = () => editor.chain().focus();

  const style = s.codeBlock ? 'code' : s.heading ? `h${s.heading}` : 'p';
  const setStyle = (v) => {
    if (v === 'p') chain().setParagraph().run();
    else if (v === 'code') chain().toggleCodeBlock().run();
    else if (v === 'quote') chain().toggleBlockquote().run();
    else chain().setHeading({ level: Number(v.slice(1)) }).run();
  };

  const setFont = (name) => {
    if (!name || name === (blockStyle.font || styles.normal.font)) chain().unsetFontFamily().run();
    else chain().setFontFamily(name).run();
  };
  const setSize = (v) => {
    const n = Number(v);
    if (!n || n === blockStyle.size) chain().unsetFontSize().run();
    else chain().setFontSize(n).run();
  };

  const fonts = FONTS.map((f) => f.name);
  if (effFont && !fonts.includes(effFont)) fonts.unshift(effFont);
  const sizes = [...FONT_SIZES];
  if (effSize && !sizes.includes(effSize)) sizes.push(effSize);
  sizes.sort((a, b) => a - b);
  return { s, styles, blockStyle, effFont, effSize, chain, style, setStyle, setFont, setSize, fonts, sizes };
}

export function RichToolbar({ editor, onLink, onFind, onPageSetup, onStyles, blockCtx }) {
  const { t } = useT();
  const { s, styles, chain, style, setStyle, effFont, setFont, effSize, setSize, fonts, sizes } = useRichFormat(editor);

  const insertItems = [
    ...BLOCKS.filter((b) => ['image', 'media', 'table', 'table-file', 'map', 'map-existing'].includes(b.id)).map((b) => ({ label: t(b.key), onSelect: () => b.run(editor, blockCtx) })),
    'separator',
    { label: t('doc.insert.toc'), onSelect: () => chain().insertTableOfContents().run() },
    { label: t('doc.insert.page-break'), shortcut: isMac ? '⌘↵' : 'Ctrl+Enter', onSelect: () => chain().setPageBreak().run() },
    { label: t('doc.insert.columns-2'), onSelect: () => chain().setColumns(2).run() },
    { label: t('doc.insert.columns-3'), onSelect: () => chain().setColumns(3).run() },
    ...(editor.isActive('columns') ? [{ label: t('doc.insert.columns-1'), onSelect: () => chain().setColumns(1).run() }] : []),
    'separator',
    ...BLOCKS.filter((b) => ['quote', 'divider', 'code'].includes(b.id)).map((b) => ({ label: t(b.key), onSelect: () => b.run(editor, blockCtx) })),
  ];

  const AlignIcon = ALIGN_ICONS[s.align] || TextAlignStart;
  const lh = s.lineHeight || (s.heading ? 1.2 : styles.normal.lineHeight);

  return (
    <>
      <Btn icon={Undo2} label={t('doc.undo')} shortcut={kbd('Z')} disabled={!s.canUndo} onClick={() => chain().undo().run()} />
      <Btn icon={Redo2} label={t('doc.redo')} shortcut={kbd('Y')} disabled={!s.canRedo} onClick={() => chain().redo().run()} />
      <Sep />
      <select value={style} onChange={(e) => setStyle(e.target.value)} aria-label={t('doc.style')} className={`${selectCls} w-28 pe-7`}>
        <option value="p">{t('doc.style.paragraph')}</option>
        {[1, 2, 3, 4, 5, 6].map((l) => (
          <option key={l} value={`h${l}`}>
            {t('doc.style.heading', { level: l })}
          </option>
        ))}
        <option value="quote">{t('doc.quote')}</option>
        <option value="code">{t('doc.code-block')}</option>
      </select>
      <select value={effFont} onChange={(e) => setFont(e.target.value)} aria-label={t('doc.font')} className={`${selectCls} w-36 pe-7`}>
        {fonts.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </select>
      <select value={effSize} onChange={(e) => setSize(e.target.value)} aria-label={t('doc.font-size')} className={`${selectCls} w-[4.5rem] pe-6`}>
        {sizes.map((n) => (
          <option key={n} value={n}>
            {String(n).replace('.', t('number.decimal'))}
          </option>
        ))}
      </select>
      <Sep />
      <Btn icon={Bold} label={t('doc.bold')} shortcut={kbd('B')} active={s.bold} onClick={() => chain().toggleBold().run()} />
      <Btn icon={Italic} label={t('doc.italic')} shortcut={kbd('I')} active={s.italic} onClick={() => chain().toggleItalic().run()} />
      <Btn icon={Underline} label={t('doc.underline')} shortcut={kbd('U')} active={s.underline} onClick={() => chain().toggleUnderline().run()} />
      <Btn icon={Strikethrough} label={t('doc.strike')} shortcut={isMac ? '⇧⌘X' : 'Ctrl+Shift+X'} active={s.strike} onClick={() => chain().toggleStrike().run()} />
      <Btn icon={Superscript} label={t('doc.superscript')} active={s.sup} onClick={() => chain().unsetSubscript().toggleSuperscript().run()} />
      <Btn icon={Subscript} label={t('doc.subscript')} active={s.sub} onClick={() => chain().unsetSuperscript().toggleSubscript().run()} />
      <ColorPicker icon={Baseline} label={t('doc.text-color')} value={s.color} autoLabel={t('doc.color-auto')} customLabel={t('doc.color-custom')} onPick={(c) => (c ? chain().setColor(c).run() : chain().unsetColor().run())} />
      <ColorPicker icon={Highlighter} palette="highlight" label={t('doc.highlight')} value={s.highlight} autoLabel={t('doc.highlight-none')} customLabel={t('doc.color-custom')} onPick={(c) => (c ? chain().setHighlight({ color: c }).run() : chain().unsetHighlight().run())} />
      <Btn icon={RemoveFormatting} label={t('doc.clear-format')} onClick={() => chain().unsetAllMarks().setParagraphFormat({ textAlign: null, lineHeight: null, indent: null, firstLine: null, spaceBefore: null, spaceAfter: null }).run()} />
      <Sep />
      <Menu
        label={<AlignIcon size={17} aria-hidden />}
        ariaLabel={t('doc.align')}
        buttonClassName="btn-ghost h-8 shrink-0 gap-0.5 px-1.5 py-0"
        items={['left', 'center', 'right', 'justify'].map((a) => {
          const I = ALIGN_ICONS[a];
          return {
            label: (
              <span className="flex items-center gap-2">
                <I size={16} aria-hidden />
                {t(`doc.align.${a}`)}
              </span>
            ),
            hint: check(s.align === a),
            onSelect: () => chain().setTextAlign(a).run(),
          };
        })}
      />
      <Menu
        label={<UnfoldVertical size={17} aria-hidden />}
        ariaLabel={t('doc.line-spacing')}
        buttonClassName="btn-ghost h-8 shrink-0 gap-0.5 px-1.5 py-0"
        items={[
          ...LINE_HEIGHTS.map((v) => ({ label: String(v).replace('.', t('number.decimal')), hint: check(Math.abs(lh - v) < 0.01), onSelect: () => chain().setParagraphFormat({ lineHeight: v }).run() })),
          'separator',
          s.spaceBefore ? { label: t('doc.space-before-remove'), onSelect: () => chain().setParagraphFormat({ spaceBefore: 0 }).run() } : { label: t('doc.space-before-add'), onSelect: () => chain().setParagraphFormat({ spaceBefore: 12 }).run() },
          s.spaceAfter === 0 ? { label: t('doc.space-after-add'), onSelect: () => chain().setParagraphFormat({ spaceAfter: null }).run() } : { label: t('doc.space-after-remove'), onSelect: () => chain().setParagraphFormat({ spaceAfter: 0 }).run() },
        ]}
      />
      <Btn icon={ListIndentDecrease} label={t('doc.outdent')} shortcut={kbd('[')} onClick={() => chain().indent(-1).run()} />
      <Btn icon={ListIndentIncrease} label={t('doc.indent')} shortcut={kbd(']')} onClick={() => chain().indent(1).run()} />
      <Sep />
      <Btn icon={List} label={t('doc.bullet-list')} active={s.bullet} onClick={() => chain().toggleBulletList().run()} />
      <Btn icon={ListOrdered} label={t('doc.ordered-list')} active={s.ordered} onClick={() => chain().toggleOrderedList().run()} />
      <Btn icon={ListChecks} label={t('doc.task-list')} active={s.task} onClick={() => chain().toggleTaskList().run()} />
      <Btn icon={Link2} label={t('doc.link')} shortcut={kbd('K')} active={s.link} onClick={onLink} />
      <Sep />
      <Menu
        label={
          <>
            <Plus size={16} aria-hidden />
            <span className="hidden sm:inline">{t('doc.insert')}</span>
          </>
        }
        ariaLabel={t('doc.insert')}
        items={insertItems}
        buttonClassName="btn-ghost h-8 shrink-0 px-2 py-0"
      />
      <Btn icon={FileCog} label={t('doc.page-setup')} onClick={onPageSetup} />
      <Btn icon={CaseSensitive} label={t('doc.styles')} onClick={onStyles} />
      {s.table && (
        <>
          <Sep />
          <Menu
            label={<Rows3 size={16} aria-hidden />}
            ariaLabel={t('doc.table.rows')}
            buttonClassName="btn-ghost h-8 shrink-0 gap-0.5 px-1.5 py-0"
            items={[
              { label: t('doc.table.add-row-before'), onSelect: () => chain().addRowBefore().run() },
              { label: t('doc.table.add-row'), onSelect: () => chain().addRowAfter().run() },
              { label: t('doc.table.toggle-header'), onSelect: () => chain().toggleHeaderRow().run() },
            ]}
          />
          <Menu
            label={<Columns3 size={16} aria-hidden />}
            ariaLabel={t('doc.table.columns')}
            buttonClassName="btn-ghost h-8 shrink-0 gap-0.5 px-1.5 py-0"
            items={[
              { label: t('doc.table.add-column-before'), onSelect: () => chain().addColumnBefore().run() },
              { label: t('doc.table.add-column'), onSelect: () => chain().addColumnAfter().run() },
            ]}
          />
          <Btn icon={TableCellsMerge} label={t('doc.table.merge')} disabled={!s.canMerge} onClick={() => chain().mergeCells().run()} />
          <Btn icon={TableCellsSplit} label={t('doc.table.split')} disabled={!s.canSplit} onClick={() => chain().splitCell().run()} />
          <ColorPicker icon={PaintBucket} label={t('doc.table.cell-color')} value={s.cellBg} autoLabel={t('doc.highlight-none')} customLabel={t('doc.color-custom')} onPick={(c) => chain().setCellAttribute('background', c).run()} />
          <Menu
            label={<Grid2x2 size={16} aria-hidden />}
            ariaLabel={t('doc.table.borders')}
            buttonClassName="btn-ghost h-8 shrink-0 gap-0.5 px-1.5 py-0"
            items={['all', 'horizontal', 'outer', 'none'].map((b) => ({ label: t(`doc.table.borders.${b}`), hint: check(s.borders === b), onSelect: () => chain().updateAttributes('table', { borders: b }).run() }))}
          />
          <Menu
            label={<Trash2 size={16} aria-hidden />}
            ariaLabel={t('doc.table.delete')}
            items={[
              { label: t('doc.table.delete-row'), onSelect: () => chain().deleteRow().run() },
              { label: t('doc.table.delete-column'), onSelect: () => chain().deleteColumn().run() },
              'separator',
              { label: t('doc.table.delete-table'), onSelect: () => chain().deleteTable().run() },
            ]}
            buttonClassName="btn-ghost h-8 shrink-0 gap-0.5 px-1.5 py-0"
          />
        </>
      )}
      {s.image && (
        <>
          <Sep />
          {['left', 'center', 'right'].map((a) => (
            <Btn key={a} icon={ALIGN_ICONS[a]} label={t(`doc.image.align-${a}`)} active={s.imageAlign === a} onClick={() => chain().updateAttributes('image', { align: a }).run()} />
          ))}
          {s.imageColor && <ColorPicker icon={PaintBucket} label={t('media.recolor')} value={s.imageColor} customLabel={t('doc.color-custom')} onPick={(c) => c && chain().updateAttributes('image', { src: recolorMedia(editor.getAttributes('image').src, c) || editor.getAttributes('image').src }).run()} />}
        </>
      )}
      <span className="ms-auto" />
      <Btn icon={Search} label={t('doc.find')} shortcut={kbd('F')} onClick={onFind} />
    </>
  );
}
