import { useEffect, useState } from 'react';
import { useEditorState } from '@tiptap/react';
import {
  Undo2,
  Redo2,
  Play,
  Plus,
  Type,
  LayoutGrid,
  GalleryHorizontal,
  Image as ImageIcon,
  Shapes,
  Square,
  Minus,
  MoveRight,
  Table,
  ChartColumn,
  Map as MapIcon,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  ArrowUpToLine,
  FoldVertical,
  ArrowDownToLine,
  BringToFront,
  SendToBack,
  ArrowUp,
  ArrowDown,
  Group,
  Ungroup,
  Trash2,
  Copy,
  ChevronLeft,
  ChevronRight,
  PaintBucket,
  Hash,
  LayoutTemplate,
  ScanText,
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  Check,
} from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { ActionBar, Action } from '../../../phone/ActionBar';
import { Picker, Row, Seg, Sheet, SheetLabel, Stepper, Swatches, Tiles } from '../../../phone/Sheet';
import { TopActions, TopButton } from '../../../phone/TopActions';
import { BASE, HIGHLIGHTS } from '../../doc/rich/ColorPicker';
import { FONTS } from '../../doc/rich/fonts';
import { LAYOUTS, SIZES, THEME_NAMES, TRANSITIONS, masterOf, themeOf } from '../model/deck';
import { SHAPE_KINDS } from '../model/shapes';
import { useSlidesStore } from '../slidesStore';
import { SLIDE_FONT_SIZES } from '../components/SlidesToolbar';

const TEXT_TYPES = new Set(['text', 'shape']);
const FILLS = ['#ffffff', '#f2f2f2', '#d9ead3', '#cfe2f3', '#fff2cc', '#f4cccc', '#0f766e', '#1f3864', '#c2410c', '#111827'];
const step = (list, cur, d) => {
  const sorted = [...new Set([...list, cur].filter(Boolean))].sort((a, b) => a - b);
  const i = sorted.indexOf(cur);
  return sorted[Math.max(0, Math.min(sorted.length - 1, (i < 0 ? 0 : i) + d))];
};

/** Text being typed in a box: formatting of the selected characters. */
function TextFormat({ editor, o, theme }) {
  const { t } = useT();
  const s =
    useEditorState({
      editor,
      selector: ({ editor: e }) => {
        const ts = e.getAttributes('textStyle');
        return {
          bold: e.isActive('bold'),
          italic: e.isActive('italic'),
          underline: e.isActive('underline'),
          strike: e.isActive('strike'),
          bullet: e.isActive('bulletList'),
          ordered: e.isActive('orderedList'),
          align: ['center', 'right', 'justify'].find((a) => e.isActive({ textAlign: a })) || 'left',
          font: ts.fontFamily || null,
          size: ts.fontSize || null,
          color: ts.color || null,
          highlight: e.getAttributes('highlight').color || null,
        };
      },
    }) || {};
  const run = (fn) => fn(editor.chain().focus()).run();
  const font = s.font || o.style?.font || (o.role === 'title' ? theme.fonts.heading : theme.fonts.body);
  const size = s.size || o.style?.size || 24;
  const fonts = FONTS.map((f) => f.name);
  if (!fonts.includes(font)) fonts.unshift(font);
  return (
    <>
      <Seg
        items={[
          { id: 'b', icon: Bold, label: t('doc.bold'), active: s.bold, onClick: () => run((c) => c.toggleBold()) },
          { id: 'i', icon: Italic, label: t('doc.italic'), active: s.italic, onClick: () => run((c) => c.toggleItalic()) },
          { id: 'u', icon: Underline, label: t('doc.underline'), active: s.underline, onClick: () => run((c) => c.toggleUnderline()) },
          { id: 's', icon: Strikethrough, label: t('doc.strike'), active: s.strike, onClick: () => run((c) => c.toggleStrike()) },
        ]}
      />
      <Row label={t('doc.font')}>
        <Picker value={font} onChange={(f) => run((c) => c.setFontFamily(f))} label={t('doc.font')} options={fonts.map((x) => ({ value: x, label: x }))} />
      </Row>
      <Row label={t('doc.font-size')}>
        <Stepper value={size} onMinus={() => run((c) => c.setFontSize(step(SLIDE_FONT_SIZES, size, -1)))} onPlus={() => run((c) => c.setFontSize(step(SLIDE_FONT_SIZES, size, 1)))} minusLabel={t('phone.smaller')} plusLabel={t('phone.larger')} />
      </Row>
      <SheetLabel>{t('doc.align')}</SheetLabel>
      <Seg
        items={[
          ...[
            ['left', AlignLeft],
            ['center', AlignCenter],
            ['right', AlignRight],
            ['justify', AlignJustify],
          ].map(([a, icon]) => ({ id: a, icon, label: t(`doc.align.${a}`), active: s.align === a, onClick: () => run((c) => c.setTextAlign(a)) })),
          { id: 'ul', icon: List, label: t('doc.bullet-list'), active: s.bullet, onClick: () => run((c) => c.toggleBulletList()) },
          { id: 'ol', icon: ListOrdered, label: t('doc.ordered-list'), active: s.ordered, onClick: () => run((c) => c.toggleOrderedList()) },
        ]}
      />
      <SheetLabel>{t('doc.text-color')}</SheetLabel>
      <Swatches colors={BASE} value={s.color} noneLabel={t('doc.color-auto')} customLabel={t('doc.color-custom')} onPick={(c) => run((x) => (c ? x.setColor(c) : x.unsetColor()))} />
      <SheetLabel>{t('doc.highlight')}</SheetLabel>
      <Swatches colors={HIGHLIGHTS.slice(0, 6)} value={s.highlight} noneLabel={t('doc.highlight-none')} customLabel={t('doc.color-custom')} onPick={(c) => run((x) => (c ? x.setHighlight({ color: c }) : x.unsetHighlight()))} />
    </>
  );
}

/**
 * Slides on phones: the slide fills the width with the thumbnails below; swiping changes slide;
 * a tap selects an object and a double tap types into a text box. Five actions at the bottom.
 */
export function SlidesPhone({ insert, onPresent, onAlt }) {
  const { t } = useT();
  const deck = useSlidesStore((s) => s.deck);
  const current = useSlidesStore((s) => s.current);
  const selIds = useSlidesStore((s) => s.sel);
  const masterMode = useSlidesStore((s) => s.masterMode);
  const textEditor = useSlidesStore((s) => s.textEditor);
  const editingId = useSlidesStore((s) => s.editing);
  const canUndo = useSlidesStore((s) => s.past.length > 0);
  const canRedo = useSlidesStore((s) => s.future.length > 0);
  const st = useSlidesStore.getState();
  const [open, setOpen] = useState(null); // 'slide' | 'insert' | 'format' | 'slides'
  const slide = deck.slides[current];
  const theme = themeOf(deck);
  const list = masterMode ? masterOf(deck, slide).objects : slide.objects;
  const ids = new Set(selIds);
  const sel = list.filter((o) => ids.has(o.id));
  const edited = editingId ? [...list, ...list.flatMap((o) => o.children || [])].find((o) => o.id === editingId) : null;
  const { w, h } = SIZES[deck.size] || SIZES['16:9'];
  const slideBox = { x: 0, y: 0, w, h };
  const n = deck.slides.length;

  // Swipe sideways over the slide (not over an object) for the next or previous slide.
  useEffect(() => {
    const stage = document.querySelector('.slides-stage');
    if (!stage) return undefined;
    let start = null;
    const down = (e) => {
      start = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, time: Date.now() } : null;
    };
    const up = (e) => {
      if (!start) return;
      const tch = e.changedTouches[0];
      const dx = tch.clientX - start.x;
      const dy = tch.clientY - start.y;
      const s = useSlidesStore.getState();
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy) && Date.now() - start.time < 700 && !s.sel.length && !s.editing && !s.masterMode) {
        s.go(Math.max(0, Math.min(s.deck.slides.length - 1, s.current + (dx < 0 ? 1 : -1))));
      }
      start = null;
    };
    stage.addEventListener('touchstart', down, { passive: true });
    stage.addEventListener('touchend', up, { passive: true });
    return () => {
      stage.removeEventListener('touchstart', down);
      stage.removeEventListener('touchend', up);
    };
  }, []);

  const close = () => setOpen(null);
  const then = (fn) => () => {
    setOpen(null);
    fn();
  };

  // Object formatting.
  const flat = sel.flatMap((o) => (o.type === 'group' ? o.children : [o]));
  const tx = flat.find((o) => TEXT_TYPES.has(o.type));
  const fillable = flat.filter((o) => o.type === 'text' || o.type === 'shape');
  const lines = flat.filter((o) => o.type === 'line');
  const strokable = flat.filter((o) => o.type !== 'table' && o.type !== 'kept' && o.type !== 'group');
  const strokeOf = (o) => o.stroke || { color: theme.colors.text, width: 0, dash: 'solid' };
  const stroke = strokable[0] ? strokeOf(strokable[0]) : null;
  const setBox = (patch) => st.updateSelected((o) => (TEXT_TYPES.has(o.type) ? { style: { ...o.style, ...patch } } : null));
  const setStroke = (patch) => st.updateSelected((o) => (o.type === 'table' || o.type === 'kept' ? null : { stroke: { ...strokeOf(o), width: strokeOf(o).width || 2, ...patch } }));
  const first = sel[0];
  const boxFont = tx ? tx.style?.font || (tx.role === 'title' ? theme.fonts.heading : theme.fonts.body) : null;
  const boxSize = tx?.style?.size || 24;
  const typing = edited && textEditor && TEXT_TYPES.has(edited.type);

  const formatTabs = typing
    ? [{ id: 'text', label: t('phone.tab.text') }]
    : sel.length
      ? [...(tx ? [{ id: 'box', label: t('phone.tab.text') }] : []), { id: 'object', label: t('phone.slides.object') }, { id: 'arrange', label: t('slides.arrange') }]
      : [{ id: 'slide', label: t('phone.slides.slide') }];
  const tr = slide.transition?.type || 'none';

  return (
    <>
      <TopActions>
        <TopButton icon={Undo2} label={t('doc.undo')} disabled={!canUndo} onClick={() => st.undo()} />
        <TopButton icon={Redo2} label={t('doc.redo')} disabled={!canRedo} onClick={() => st.redo()} />
        {typing ? (
          <TopButton icon={Check} label={t('phone.done')} onClick={() => st.stopEditing()} className="text-brand-dark dark:text-brand" />
        ) : (
          <TopButton icon={Play} label={t('slides.present')} onClick={onPresent} className="text-mod-slides-ink" />
        )}
      </TopActions>

      <ActionBar>
        <Action icon={Plus} label={t('phone.slides.new')} active={open === 'slide'} onClick={() => setOpen('slide')} />
        <Action icon={Type} label={t('phone.tab.text')} onClick={() => insert.text()} />
        <Action icon={LayoutGrid} label={t('doc.insert')} active={open === 'insert'} onClick={() => setOpen('insert')} />
        <Action text="Aa" label={t('phone.format')} active={open === 'format'} onClick={() => setOpen('format')} />
        <Action icon={GalleryHorizontal} label={t('phone.slides.slides')} active={open === 'slides'} onClick={() => setOpen('slides')} />
      </ActionBar>

      <Sheet open={open === 'slide'} title={t('slides.add-menu')} onClose={close}>
        <div className="grid grid-cols-2 gap-2">
          {LAYOUTS.map((l) => (
            <button key={l} type="button" className="h-14 rounded-xl bg-neutral-100 px-2 text-sm dark:bg-neutral-800" onClick={then(() => insert.slide(l))}>
              {t(`slides.layout.${l}`)}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={open === 'insert'} title={t('doc.insert')} onClose={close}>
        <Tiles
          items={[
            { id: 'text', icon: Type, label: t('slides.insert.text'), onClick: then(insert.text) },
            { id: 'image', icon: ImageIcon, label: t('doc.image'), onClick: then(insert.image) },
            { id: 'media', icon: Shapes, label: t('media.insert'), onClick: then(insert.media) },
            { id: 'table', icon: Table, label: t('doc.table'), onClick: then(insert.table) },
            { id: 'chart', icon: ChartColumn, label: t('slides.insert.chart'), onClick: then(insert.chart) },
            { id: 'map', icon: MapIcon, label: t('embed.map.new'), onClick: then(insert.map) },
            { id: 'map2', icon: MapIcon, label: t('embed.map.existing'), onClick: then(insert.existingMap) },
            { id: 'line', icon: Minus, label: t('slides.insert.line'), onClick: then(() => insert.line('none')) },
            { id: 'arrow', icon: MoveRight, label: t('slides.insert.arrow'), onClick: then(() => insert.line('arrow')) },
          ]}
        />
        <SheetLabel>{t('slides.insert.shape')}</SheetLabel>
        <Tiles items={SHAPE_KINDS.map((k) => ({ id: k, icon: Square, label: t(`slides.shape.${k}`), onClick: then(() => insert.shape(k)) }))} />
      </Sheet>

      <Sheet open={open === 'format'} title={t('phone.format')} tabs={formatTabs} onClose={close}>
        {(tab) =>
          tab === 'text' && typing ? (
            <TextFormat editor={textEditor} o={edited} theme={theme} />
          ) : tab === 'box' && tx ? (
            <>
              <Seg
                items={[
                  { id: 'b', icon: Bold, label: t('doc.bold'), active: !!tx.style?.bold, onClick: () => setBox({ bold: !tx.style?.bold }) },
                  { id: 'i', icon: Italic, label: t('doc.italic'), active: !!tx.style?.italic, onClick: () => setBox({ italic: !tx.style?.italic }) },
                ]}
              />
              <Row label={t('doc.font')}>
                <Picker value={boxFont} onChange={(f) => setBox({ font: f })} label={t('doc.font')} options={[...new Set([boxFont, ...FONTS.map((f) => f.name)])].map((x) => ({ value: x, label: x }))} />
              </Row>
              <Row label={t('doc.font-size')}>
                <Stepper value={boxSize} onMinus={() => setBox({ size: step(SLIDE_FONT_SIZES, boxSize, -1) })} onPlus={() => setBox({ size: step(SLIDE_FONT_SIZES, boxSize, 1) })} minusLabel={t('phone.smaller')} plusLabel={t('phone.larger')} />
              </Row>
              <SheetLabel>{t('doc.align')}</SheetLabel>
              <Seg
                items={[
                  ...[
                    ['left', AlignLeft],
                    ['center', AlignCenter],
                    ['right', AlignRight],
                  ].map(([a, icon]) => ({ id: a, icon, label: t(`doc.align.${a}`), active: (tx.style?.align || 'left') === a, onClick: () => setBox({ align: a }) })),
                  ...[
                    ['top', ArrowUpToLine],
                    ['middle', FoldVertical],
                    ['bottom', ArrowDownToLine],
                  ].map(([v, icon]) => ({ id: v, icon, label: t(`sheet.valign.${v}`), active: (tx.style?.valign || 'top') === v, onClick: () => setBox({ valign: v }) })),
                ]}
              />
              <SheetLabel>{t('doc.text-color')}</SheetLabel>
              <Swatches colors={BASE} value={tx.style?.color || null} noneLabel={t('doc.color-auto')} customLabel={t('doc.color-custom')} onPick={(c) => setBox({ color: c || undefined })} />
            </>
          ) : tab === 'object' ? (
            <>
              {fillable.length > 0 && (
                <>
                  <SheetLabel>{t('slides.fill')}</SheetLabel>
                  <Swatches colors={FILLS} value={typeof fillable[0].fill === 'string' ? fillable[0].fill : null} noneLabel={t('slides.no-fill')} customLabel={t('doc.color-custom')} onPick={(c) => st.updateSelected((o) => (o.type === 'text' || o.type === 'shape' ? { fill: c } : null))} />
                </>
              )}
              {stroke && (
                <>
                  <SheetLabel>{t('slides.line-color')}</SheetLabel>
                  <Swatches
                    colors={BASE}
                    value={stroke.width ? stroke.color : null}
                    noneLabel={t('slides.no-line')}
                    customLabel={t('doc.color-custom')}
                    onPick={(c) => (c ? setStroke({ color: c }) : st.updateSelected((o) => (o.type === 'line' || o.type === 'table' || o.type === 'kept' ? null : { stroke: null })))}
                  />
                  <Row label={t('slides.line-style')}>
                    <Picker value={String(stroke.width || 2)} onChange={(v) => setStroke({ width: Number(v) })} label={t('slides.line-style')} options={[1, 2, 3, 4, 6, 8, 12].map((x) => ({ value: String(x), label: `${x} px` }))} />
                    <Picker value={stroke.dash || 'solid'} onChange={(d) => setStroke({ dash: d })} label={t('slides.line-style')} options={['solid', 'dash', 'dot'].map((d) => ({ value: d, label: t(`slides.dash.${d}`) }))} />
                  </Row>
                  {lines.length > 0 && (
                    <Row label={t('slides.insert.arrow')}>
                      <Picker
                        value={`${lines[0].start || 'none'}-${lines[0].end || 'none'}`}
                        onChange={(v) => {
                          const [a, b] = v.split('-');
                          st.updateSelected((o) => (o.type === 'line' ? { start: a, end: b } : null));
                        }}
                        label={t('slides.insert.arrow')}
                        options={['none-none', 'none-arrow', 'arrow-arrow', 'arrow-none'].map((v) => ({ value: v, label: t(`slides.arrows.${v}`) }))}
                      />
                    </Row>
                  )}
                </>
              )}
              {sel.length === 1 && ['image', 'map', 'chart'].includes(first.type) && (
                <div className="mt-3">
                  <Tiles items={[{ id: 'alt', icon: ScanText, label: t('slides.alt-text'), onClick: then(() => onAlt(first)) }]} />
                </div>
              )}
            </>
          ) : tab === 'arrange' ? (
            <>
              <Tiles
                items={[
                  { id: 'front', icon: BringToFront, label: t('slides.order.front'), onClick: () => st.arrange('front') },
                  { id: 'fw', icon: ArrowUp, label: t('slides.order.forward'), onClick: () => st.arrange('forward') },
                  { id: 'bw', icon: ArrowDown, label: t('slides.order.backward'), onClick: () => st.arrange('backward') },
                  { id: 'back', icon: SendToBack, label: t('slides.order.back'), onClick: () => st.arrange('back') },
                  { id: 'ch', icon: AlignHorizontalJustifyCenter, label: t('slides.align.center'), onClick: () => st.align('center', slideBox) },
                  { id: 'cv', icon: AlignVerticalJustifyCenter, label: t('slides.align.middle'), onClick: () => st.align('middle', slideBox) },
                  { id: 'group', icon: Group, label: t('slides.group'), disabled: sel.length < 2, onClick: () => st.group() },
                  { id: 'ungroup', icon: Ungroup, label: t('slides.ungroup'), disabled: !sel.some((o) => o.type === 'group'), onClick: () => st.ungroup() },
                  { id: 'dup', icon: Copy, label: t('phone.duplicate'), onClick: () => st.duplicateSelected() },
                  { id: 'del', icon: Trash2, label: t('slides.delete-object'), danger: true, onClick: then(() => st.removeSelected()) },
                ]}
              />
            </>
          ) : (
            <>
              <p className="mb-3 text-sm muted">{t('phone.slides.select-hint')}</p>
              <Tiles
                items={[
                  { id: 'bg', icon: PaintBucket, label: t('slides.background'), onClick: then(() => st.openDialog({ type: 'background' })) },
                  { id: 'master', icon: LayoutTemplate, label: masterMode ? t('slides.master-close') : t('slides.master-edit'), active: masterMode, onClick: then(() => st.setMasterMode(!masterMode)) },
                ]}
              />
              <Row label={t('slides.transition')}>
                <Picker value={tr} onChange={(x) => st.setTransition(x === 'none' ? null : { type: x, duration: slide.transition?.duration || 0.6 })} label={t('slides.transition')} options={TRANSITIONS.map((x) => ({ value: x, label: t(`slides.transition.${x}`) }))} />
              </Row>
            </>
          )
        }
      </Sheet>

      <Sheet open={open === 'slides'} title={t('phone.slides.slide-n', { n: current + 1, count: n })} tabs={[{ id: 'this', label: t('phone.slides.slide') }, { id: 'deck', label: t('slides.design') }]} onClose={close}>
        {(tab) =>
          tab === 'this' ? (
            <>
              <Tiles
                items={[
                  { id: 'prev', icon: ChevronLeft, label: t('phone.slides.move-before'), disabled: current === 0, onClick: () => st.move(current, current - 1) },
                  { id: 'next', icon: ChevronRight, label: t('phone.slides.move-after'), disabled: current === n - 1, onClick: () => st.move(current, current + 1) },
                  { id: 'dup', icon: Copy, label: t('phone.duplicate'), onClick: () => st.duplicate(current) },
                  { id: 'del', icon: Trash2, label: t('phone.slides.delete'), danger: true, disabled: n < 2, onClick: () => st.remove(current) },
                ]}
              />
              <SheetLabel>{t('slides.notes')}</SheetLabel>
              <textarea
                className="block h-28 w-full rounded-xl border border-neutral-200 bg-transparent p-3 text-base dark:border-neutral-700"
                placeholder={t('slides.notes-placeholder')}
                value={slide.notes}
                onChange={(e) => st.setSlide({ notes: e.target.value }, `notes:${slide.id}`)}
              />
            </>
          ) : (
            <>
              <Row label={t('phone.slides.theme')}>
                <Picker value={deck.theme?.name || ''} onChange={(x) => st.setTheme(x)} label={t('phone.slides.theme')} options={THEME_NAMES.map((x) => ({ value: x, label: t(`slides.theme.${x}`) }))} />
              </Row>
              <Row label={t('phone.slides.size')}>
                <Picker value={deck.size} onChange={(x) => st.setSize(x)} label={t('phone.slides.size')} options={Object.keys(SIZES).map((x) => ({ value: x, label: t(`slides.size.${x.replace(':', '-')}`) }))} />
              </Row>
              <div className="mt-3">
                <Tiles
                  items={[
                    { id: 'bg', icon: PaintBucket, label: t('slides.background'), onClick: then(() => st.openDialog({ type: 'background' })) },
                    { id: 'num', icon: Hash, label: t('slides.numbers'), active: !!deck.numbers, onClick: () => st.setDeck({ numbers: !deck.numbers }) },
                    { id: 'all', icon: GalleryHorizontal, label: t('slides.transition-all'), onClick: () => st.setTransition(slide.transition, true) },
                  ]}
                />
              </div>
            </>
          )
        }
      </Sheet>
    </>
  );
}
