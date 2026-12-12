import { useEditorState } from "@tiptap/react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  ImagePlus,
  Undo2,
  Redo2,
  Play,
  MonitorSpeaker,
  Trash2,
  Type,
  Square,
  Minus,
  MoveRight,
  Table,
  ChartColumn,
  Map as MapIcon,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Baseline,
  Highlighter,
  PaintBucket,
  PenLine,
  Layers,
  Plus,
  Image as ImageIcon,
  Shapes,
} from "lucide-react";
import { mediaColor, recolorMedia } from "../../media/library";
import { useT } from "../../../i18n/I18nProvider";
import { Menu } from "../../../ui/Menu";
import { ColorPicker } from "../../doc/rich/ColorPicker";
import { FONTS } from "../../doc/rich/fonts";
import {
  LAYOUTS,
  SIZES,
  THEME_NAMES,
  TRANSITIONS,
  masterOf,
  themeOf,
} from "../model/deck";
import { SHAPE_KINDS } from "../model/shapes";
import { useSlidesStore } from "../slidesStore";
import { More, ToolbarFrame } from "../../../ui/PhoneToolbar";

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);
const kbd = (k) => (isMac ? `⌘${k}` : `Ctrl+${k}`);
export const SLIDE_FONT_SIZES = [
  10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 72, 96,
];
const SELECT =
  "h-8 shrink-0 rounded-md border border-neutral-200 bg-transparent px-2 text-sm dark:border-neutral-700 dark:bg-neutral-900";
const TEXT_TYPES = new Set(["text", "shape"]);

function Btn({ icon: Icon, label, shortcut, active, disabled, onClick, text }) {
  return (
    <button
      type="button"
      className={`${text ? "btn-ghost h-8 px-2" : "icon-btn h-8 w-8"} shrink-0 ${active ? "bg-neutral-200 text-neutral-900 dark:bg-neutral-700 dark:text-white" : ""}`}
      aria-label={label}
      aria-pressed={active ?? undefined}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon size={17} aria-hidden />
      {text && <span className="hidden 2xl:inline">{label}</span>}
    </button>
  );
}

const Sep = () => (
  <span
    className="mx-1 h-5 shrink-0 border-s border-neutral-200 dark:border-neutral-700"
    aria-hidden
  />
);

function FontSelects({ font, size, onFont, onSize }) {
  const { t } = useT();
  const fonts = FONTS.map((f) => f.name);
  if (font && !fonts.includes(font)) fonts.unshift(font);
  const sizes = [...SLIDE_FONT_SIZES];
  if (size && !sizes.includes(size)) sizes.push(size);
  sizes.sort((a, b) => a - b);
  return (
    <>
      <select
        value={font || ""}
        onChange={(e) => onFont(e.target.value)}
        aria-label={t("doc.font")}
        className={`${SELECT} w-36`}
      >
        {!font && <option value="">—</option>}
        {fonts.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </select>
      <select
        value={size || ""}
        onChange={(e) => onSize(Number(e.target.value))}
        aria-label={t("doc.font-size")}
        className={`${SELECT} w-[4.5rem]`}
      >
        {!size && <option value="">—</option>}
        {sizes.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </>
  );
}

const NO_TEXT = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  bullet: false,
  ordered: false,
  align: "left",
  font: null,
  size: null,
  color: null,
  highlight: null,
};

/** Character and paragraph formatting of the text being edited. */
function TextTools({ editor, o, theme }) {
  const { t } = useT();
  const s =
    useEditorState({
      editor,
      selector: ({ editor: e }) => {
        if (!e) return NO_TEXT;
        const ts = e.getAttributes("textStyle");
        return {
          bold: e.isActive("bold"),
          italic: e.isActive("italic"),
          underline: e.isActive("underline"),
          strike: e.isActive("strike"),
          bullet: e.isActive("bulletList"),
          ordered: e.isActive("orderedList"),
          align:
            ["center", "right", "justify"].find((a) =>
              e.isActive({ textAlign: a }),
            ) || "left",
          font: ts.fontFamily || null,
          size: ts.fontSize || null,
          color: ts.color || null,
          highlight: e.getAttributes("highlight").color || null,
        };
      },
    }) || NO_TEXT;
  const run = (fn) => fn(editor.chain().focus()).run();
  const baseFont =
    o.style?.font ||
    (o.role === "title" ? theme.fonts.heading : theme.fonts.body);
  const ALIGN_ICONS = {
    left: AlignLeft,
    center: AlignCenter,
    right: AlignRight,
    justify: AlignJustify,
  };
  return (
    <>
      <FontSelects
        font={s.font || baseFont}
        size={s.size || o.style?.size}
        onFont={(f) => run((c) => c.setFontFamily(f))}
        onSize={(n) => run((c) => c.setFontSize(n))}
      />
      <Btn
        icon={Bold}
        label={t("doc.bold")}
        shortcut={kbd("B")}
        active={s.bold}
        onClick={() => run((c) => c.toggleBold())}
      />
      <Btn
        icon={Italic}
        label={t("doc.italic")}
        shortcut={kbd("I")}
        active={s.italic}
        onClick={() => run((c) => c.toggleItalic())}
      />
      <Btn
        icon={Underline}
        label={t("doc.underline")}
        shortcut={kbd("U")}
        active={s.underline}
        onClick={() => run((c) => c.toggleUnderline())}
      />
      <Btn
        icon={Strikethrough}
        label={t("doc.strike")}
        active={s.strike}
        onClick={() => run((c) => c.toggleStrike())}
      />
      <ColorPicker
        icon={Baseline}
        label={t("doc.text-color")}
        value={s.color}
        autoLabel={t("doc.color-auto")}
        customLabel={t("doc.color-custom")}
        onPick={(c) => run((x) => (c ? x.setColor(c) : x.unsetColor()))}
      />
      <ColorPicker
        icon={Highlighter}
        label={t("doc.highlight")}
        palette="highlight"
        value={s.highlight}
        autoLabel={t("doc.highlight-none")}
        customLabel={t("doc.color-custom")}
        onPick={(c) =>
          run((x) => (c ? x.setHighlight({ color: c }) : x.unsetHighlight()))
        }
      />
      <Sep />
      {["left", "center", "right", "justify"].map((a) => (
        <Btn
          key={a}
          icon={ALIGN_ICONS[a]}
          label={t(`doc.align.${a}`)}
          active={s.align === a}
          onClick={() => run((c) => c.setTextAlign(a))}
        />
      ))}
      <Btn
        icon={List}
        label={t("doc.bullet-list")}
        active={s.bullet}
        onClick={() => run((c) => c.toggleBulletList())}
      />
      <Btn
        icon={ListOrdered}
        label={t("doc.ordered-list")}
        active={s.ordered}
        onClick={() => run((c) => c.toggleOrderedList())}
      />
    </>
  );
}

/** Formatting of the selected objects (whole boxes, as a whole). */
function ObjectTools({ sel, theme, onAlt }) {
  const { t } = useT();
  const st = useSlidesStore.getState();
  const first = sel[0];
  const flat = sel.flatMap((o) => (o.type === "group" ? o.children : [o]));
  const texts = flat.filter((o) => TEXT_TYPES.has(o.type));
  const fillable = flat.filter((o) => o.type === "text" || o.type === "shape");
  const lines = flat.filter((o) => o.type === "line");
  const strokable = flat.filter(
    (o) => o.type !== "table" && o.type !== "kept" && o.type !== "group",
  );
  const tx = texts[0];
  const setStyle = (patch) =>
    st.updateSelected((o) =>
      TEXT_TYPES.has(o.type) ? { style: { ...o.style, ...patch } } : null,
    );
  const ALIGN_ICONS = {
    left: AlignLeft,
    center: AlignCenter,
    right: AlignRight,
    justify: AlignJustify,
  };
  const strokeOf = (o) =>
    o.stroke || { color: theme.colors.text, width: 0, dash: "solid" };
  const setStroke = (patch) =>
    st.updateSelected((o) =>
      o.type === "table" || o.type === "kept"
        ? null
        : {
            stroke: { ...strokeOf(o), width: strokeOf(o).width || 2, ...patch },
          },
    );
  const stroke = strokable[0] ? strokeOf(strokable[0]) : null;
  return (
    <>
      {tx && (
        <>
          <FontSelects
            font={
              tx.style?.font ||
              (tx.role === "title" ? theme.fonts.heading : theme.fonts.body)
            }
            size={tx.style?.size}
            onFont={(f) => setStyle({ font: f })}
            onSize={(n) => setStyle({ size: n })}
          />
          <Btn
            icon={Bold}
            label={t("doc.bold")}
            active={!!tx.style?.bold}
            onClick={() => setStyle({ bold: !tx.style?.bold })}
          />
          <Btn
            icon={Italic}
            label={t("doc.italic")}
            active={!!tx.style?.italic}
            onClick={() => setStyle({ italic: !tx.style?.italic })}
          />
          <ColorPicker
            icon={Baseline}
            label={t("doc.text-color")}
            value={tx.style?.color || null}
            autoLabel={t("doc.color-auto")}
            customLabel={t("doc.color-custom")}
            onPick={(c) => setStyle({ color: c || undefined })}
          />
          {["left", "center", "right"].map((a) => (
            <Btn
              key={a}
              icon={ALIGN_ICONS[a]}
              label={t(`doc.align.${a}`)}
              active={(tx.style?.align || "left") === a}
              onClick={() => setStyle({ align: a })}
            />
          ))}
          <Menu
            label={t(`sheet.valign.${tx.style?.valign || "top"}`)}
            ariaLabel={`${t("sheet.valign")} : ${t(`sheet.valign.${tx.style?.valign || "top"}`)}`}
            buttonClassName={`${SELECT} flex items-center gap-1`}
            items={["top", "middle", "bottom"].map((v) => ({
              label: t(`sheet.valign.${v}`),
              onSelect: () => setStyle({ valign: v }),
            }))}
          />
          <Sep />
        </>
      )}
      {fillable.length > 0 && (
        <ColorPicker
          icon={PaintBucket}
          label={t("slides.fill")}
          value={typeof fillable[0].fill === "string" ? fillable[0].fill : null}
          autoLabel={t("slides.no-fill")}
          customLabel={t("doc.color-custom")}
          onPick={(c) =>
            st.updateSelected((o) =>
              o.type === "text" || o.type === "shape" ? { fill: c } : null,
            )
          }
        />
      )}
      {stroke && (
        <>
          <ColorPicker
            icon={PenLine}
            label={t("slides.line-color")}
            value={stroke.width ? stroke.color : null}
            autoLabel={t("slides.no-line")}
            customLabel={t("doc.color-custom")}
            onPick={(c) =>
              c
                ? setStroke({ color: c })
                : st.updateSelected((o) =>
                    o.type === "line"
                      ? null
                      : o.type === "table" || o.type === "kept"
                        ? null
                        : { stroke: null },
                  )
            }
          />
          <Menu
            label={t("slides.line-style")}
            ariaLabel={t("slides.line-style")}
            buttonClassName={`${SELECT} flex items-center gap-1`}
            items={[
              ...[1, 2, 3, 4, 6, 8, 12].map((w) => ({
                label: `${w} px${stroke.width === w ? " ✓" : ""}`,
                onSelect: () => setStroke({ width: w }),
              })),
              "separator",
              ...["solid", "dash", "dot"].map((d) => ({
                label: `${t(`slides.dash.${d}`)}${(stroke.dash || "solid") === d ? " ✓" : ""}`,
                onSelect: () => setStroke({ dash: d }),
              })),
              ...(lines.length
                ? [
                    "separator",
                    ...[
                      ["none", "none"],
                      ["none", "arrow"],
                      ["arrow", "arrow"],
                      ["arrow", "none"],
                    ].map(([a, b]) => ({
                      label: t(`slides.arrows.${a}-${b}`),
                      onSelect: () =>
                        st.updateSelected((o) =>
                          o.type === "line" ? { start: a, end: b } : null,
                        ),
                    })),
                  ]
                : []),
            ]}
          />
        </>
      )}
      {first.type === "table" && sel.length === 1 && <TableTools o={first} />}
      {sel.length === 1 && first.type === "image" && mediaColor(first.src) && (
        <ColorPicker
          icon={PaintBucket}
          label={t("media.recolor")}
          value={mediaColor(first.src)}
          customLabel={t("doc.color-custom")}
          onPick={(c) =>
            c &&
            st.updateObject(
              first.id,
              (o) => ({ src: recolorMedia(o.src, c) || o.src }),
              `recolor:${first.id}`,
            )
          }
        />
      )}
      {sel.length === 1 && ["image", "map", "chart"].includes(first.type) && (
        <Btn
          icon={ImageIcon}
          text
          label={t("slides.alt-text")}
          onClick={() => onAlt(first)}
        />
      )}
    </>
  );
}

function TableTools({ o }) {
  const { t } = useT();
  const st = useSlidesStore.getState();
  const cell = useSlidesStore((s) =>
    s.tableCell?.id === o.id ? s.tableCell : null,
  );
  const r = cell?.r ?? o.rows.length - 1;
  const c = cell?.c ?? o.cols.length - 1;
  const up = (fn) => st.updateObject(o.id, fn);
  const rowH = o.h / o.rows.length;
  return (
    <>
      <Menu
        label={t("doc.table")}
        ariaLabel={t("doc.table")}
        buttonClassName={`${SELECT} flex items-center gap-1`}
        items={[
          {
            label: t("doc.table.add-row"),
            onSelect: () =>
              up((x) => ({
                rows: [
                  ...x.rows.slice(0, r + 1),
                  x.cols.map(() => ({ text: "" })),
                  ...x.rows.slice(r + 1),
                ],
                h: x.h + rowH,
              })),
          },
          {
            label: t("doc.table.add-column"),
            onSelect: () =>
              up((x) => ({
                rows: x.rows.map((row) => [
                  ...row.slice(0, c + 1),
                  { text: "" },
                  ...row.slice(c + 1),
                ]),
                cols: [
                  ...x.cols.slice(0, c + 1),
                  x.cols[c],
                  ...x.cols.slice(c + 1),
                ],
                w: x.w + x.cols[c],
              })),
          },
          {
            label: t("doc.table.delete-row"),
            disabled: o.rows.length < 2,
            onSelect: () =>
              up((x) => ({
                rows: x.rows.filter((_, i) => i !== r),
                h: x.h - rowH,
              })),
          },
          {
            label: t("doc.table.delete-column"),
            disabled: o.cols.length < 2,
            onSelect: () =>
              up((x) => ({
                rows: x.rows.map((row) => row.filter((_, i) => i !== c)),
                cols: x.cols.filter((_, i) => i !== c),
                w: x.w - x.cols[c],
              })),
          },
          "separator",
          {
            label: `${t("doc.table.toggle-header")}${o.header ? " ✓" : ""}`,
            onSelect: () => up((x) => ({ header: !x.header })),
          },
        ]}
      />
      <ColorPicker
        icon={PaintBucket}
        label={t("slides.table-color")}
        value={o.accent}
        autoLabel={t("doc.color-auto")}
        customLabel={t("doc.color-custom")}
        onPick={(col) => col && up(() => ({ accent: col }))}
      />
    </>
  );
}

/** The arrange menu: order, alignment, distribution, grouping. */
function ArrangeMenu({ sel, slideBox }) {
  const { t } = useT();
  const st = useSlidesStore.getState();
  const n = sel.length;
  return (
    <Menu
      label={<Layers size={16} aria-hidden />}
      ariaLabel={t("slides.arrange")}
      buttonClassName="icon-btn h-8 w-auto gap-0.5 px-1.5"
      items={[
        { label: t("slides.order.front"), onSelect: () => st.arrange("front") },
        {
          label: t("slides.order.forward"),
          onSelect: () => st.arrange("forward"),
        },
        {
          label: t("slides.order.backward"),
          onSelect: () => st.arrange("backward"),
        },
        { label: t("slides.order.back"), onSelect: () => st.arrange("back") },
        "separator",
        ...["left", "center", "right", "top", "middle", "bottom"].map((a) => ({
          label: t(`slides.align.${a}`),
          hint: n === 1 ? t("slides.align.to-slide") : undefined,
          onSelect: () => st.align(a, slideBox),
        })),
        {
          label: t("slides.distribute.h"),
          disabled: n < 3,
          onSelect: () => st.distribute("h"),
        },
        {
          label: t("slides.distribute.v"),
          disabled: n < 3,
          onSelect: () => st.distribute("v"),
        },
        "separator",
        {
          label: t("slides.group"),
          shortcut: kbd("G"),
          disabled: n < 2,
          onSelect: () => st.group(),
        },
        {
          label: t("slides.ungroup"),
          shortcut: kbd("⇧G"),
          disabled: !sel.some((o) => o.type === "group"),
          onSelect: () => st.ungroup(),
        },
      ]}
    />
  );
}

export function SlidesToolbar({ insert, onPresent, onSpeaker, onAlt }) {
  const { t } = useT();
  const deck = useSlidesStore((s) => s.deck);
  const current = useSlidesStore((s) => s.current);
  const selIds = useSlidesStore((s) => s.sel);
  const masterMode = useSlidesStore((s) => s.masterMode);
  const textEditor = useSlidesStore((s) => s.textEditor);
  const editing = useSlidesStore((s) => s.editing);
  const canUndo = useSlidesStore((s) => s.past.length > 0);
  const canRedo = useSlidesStore((s) => s.future.length > 0);
  const st = useSlidesStore.getState();
  const slide = deck.slides[current];
  const theme = themeOf(deck);
  const list = masterMode ? masterOf(deck, slide).objects : slide.objects;
  const ids = new Set(selIds);
  const sel = list.filter((o) => ids.has(o.id));
  const edited = editing
    ? [...list, ...list.flatMap((o) => o.children || [])].find(
        (o) => o.id === editing,
      )
    : null;
  const { w, h } = SIZES[deck.size] || SIZES["16:9"];
  const slideBox = { x: 0, y: 0, w, h };

  return (
    // One row: the editing tools scroll sideways when the window is narrow; the deck menus and
    // "Present" stay in view at the end.
    <ToolbarFrame
      className="no-print flex h-11 shrink-0 items-center gap-0.5 whitespace-nowrap border-b border-neutral-200 px-3 dark:border-neutral-800"
      role="toolbar"
      aria-label={t("slides.toolbar")}
    >
      <div className="toolbar-scroll flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
        <Btn
          icon={Undo2}
          label={t("doc.undo")}
          shortcut={kbd("Z")}
          disabled={!canUndo}
          onClick={() => st.undo()}
        />
        <Btn
          icon={Redo2}
          label={t("doc.redo")}
          shortcut={kbd("Y")}
          disabled={!canRedo}
          onClick={() => st.redo()}
        />
        <Sep />
        <Menu
          label={
            <>
              <Plus size={16} aria-hidden />
              <span className="hidden xl:inline">{t("slides.add")}</span>
            </>
          }
          ariaLabel={t("slides.add-menu")}
          buttonClassName="btn-ghost h-8 px-2"
          items={LAYOUTS.map((l) => ({
            label: t(`slides.layout.${l}`),
            onSelect: () => insert.slide(l),
          }))}
        />
        <Sep />
        <Btn
          icon={Type}
          label={t("slides.insert.text")}
          onClick={insert.text}
        />
        <Btn icon={ImagePlus} label={t("doc.image")} onClick={insert.image} />
        <More>
        <Btn icon={Shapes} label={t("media.insert")} onClick={insert.media} />
        <Menu
          label={<Square size={16} aria-hidden />}
          ariaLabel={t("slides.insert.shape")}
          buttonClassName="icon-btn h-8 w-auto gap-0.5 px-1.5"
          items={SHAPE_KINDS.map((k) => ({
            label: t(`slides.shape.${k}`),
            onSelect: () => insert.shape(k),
          }))}
        />
        <Btn
          icon={Minus}
          label={t("slides.insert.line")}
          onClick={() => insert.line("none")}
        />
        <Btn
          icon={MoveRight}
          label={t("slides.insert.arrow")}
          onClick={() => insert.line("arrow")}
        />
        <Btn icon={Table} label={t("doc.table")} onClick={insert.table} />
        <Btn
          icon={ChartColumn}
          label={t("slides.insert.chart")}
          onClick={insert.chart}
        />
        <Menu
          label={<MapIcon size={16} aria-hidden />}
          ariaLabel={t("slides.insert.map")}
          buttonClassName="icon-btn h-8 w-auto gap-0.5 px-1.5"
          items={[
            { label: t("embed.map.new"), onSelect: insert.map },
            { label: t("embed.map.existing"), onSelect: insert.existingMap },
          ]}
        />
        </More>
        {(sel.length > 0 || edited) && <Sep />}
        {edited && textEditor && TEXT_TYPES.has(edited.type) ? (
          <TextTools editor={textEditor} o={edited} theme={theme} />
        ) : (
          sel.length > 0 && (
            <ObjectTools sel={sel} theme={theme} onAlt={onAlt} />
          )
        )}
        {sel.length > 0 && (
          <>
            <ArrangeMenu sel={sel} slideBox={slideBox} />
            <Btn
              icon={Trash2}
              label={t("slides.delete-object")}
              shortcut={t("slides.key-delete")}
              onClick={() => st.removeSelected()}
            />
          </>
        )}
      </div>
      <More>
        <Sep />
        <SlideMenus deck={deck} slide={slide} />
        <Sep />
        <Btn
          icon={MonitorSpeaker}
          text
          label={t("slides.speaker")}
          onClick={onSpeaker}
        />
      </More>
      <button
        type="button"
        className="btn-primary h-8 shrink-0 bg-mod-slides-ink hover:bg-mod-slides-ink/90"
        title={`${t("slides.present")} (F5)`}
        onClick={onPresent}
      >
        <Play size={15} aria-hidden />
        <span>{t("slides.present")}</span>
      </button>
    </ToolbarFrame>
  );
}

/** Design of the slide and the deck: background, transition, theme, size, masters. */
function SlideMenus({ deck, slide }) {
  const { t } = useT();
  const st = useSlidesStore.getState();
  const masterMode = useSlidesStore((s) => s.masterMode);
  const tr = slide.transition?.type || "none";
  const master = masterOf(deck, slide);
  const mname = (m, i) =>
    m.name && m.name !== "Default"
      ? m.name
      : t("slides.master-n", { n: i + 1 });
  return (
    <>
      <Menu
        label={t("slides.design")}
        ariaLabel={t("slides.design")}
        buttonClassName="btn-ghost h-8 px-2"
        items={[
          {
            label: t("slides.background"),
            onSelect: () => st.openDialog({ type: "background" }),
          },
          "separator",
          ...THEME_NAMES.map((n) => ({
            label: `${t(`slides.theme.${n}`)}${deck.theme?.name === n ? " ✓" : ""}`,
            onSelect: () => st.setTheme(n),
          })),
          "separator",
          ...Object.keys(SIZES).map((s) => ({
            label: `${t(`slides.size.${s.replace(":", "-")}`)}${deck.size === s ? " ✓" : ""}`,
            onSelect: () => st.setSize(s),
          })),
          "separator",
          {
            label: `${t("slides.numbers")}${deck.numbers ? " ✓" : ""}`,
            onSelect: () => st.setDeck({ numbers: !deck.numbers }),
          },
        ]}
      />
      <Menu
        label={t("slides.transition")}
        ariaLabel={`${t("slides.transition")} : ${t(`slides.transition.${tr}`)}`}
        buttonClassName="btn-ghost h-8 px-2"
        items={[
          ...TRANSITIONS.map((x) => ({
            label: `${t(`slides.transition.${x}`)}${tr === x ? " ✓" : ""}`,
            onSelect: () =>
              st.setTransition(
                x === "none"
                  ? null
                  : { type: x, duration: slide.transition?.duration || 0.6 },
              ),
          })),
          "separator",
          ...[
            ["fast", 0.3],
            ["medium", 0.6],
            ["slow", 1.2],
          ].map(([k, d]) => ({
            label: `${t(`slides.speed.${k}`)}${slide.transition?.duration === d ? " ✓" : ""}`,
            disabled: !slide.transition,
            onSelect: () =>
              st.setTransition({ ...slide.transition, duration: d }),
          })),
          "separator",
          {
            label: t("slides.transition-all"),
            onSelect: () => st.setTransition(slide.transition, true),
          },
        ]}
      />
      <Menu
        label={t("slides.master")}
        ariaLabel={t("slides.master")}
        buttonClassName={`btn-ghost h-8 px-2 ${masterMode ? "bg-neutral-200 dark:bg-neutral-700" : ""}`}
        items={[
          {
            label: masterMode
              ? t("slides.master-close")
              : t("slides.master-edit"),
            onSelect: () => st.setMasterMode(!masterMode),
          },
          {
            label: t("slides.master-new"),
            onSelect: () =>
              st.newMaster(
                t("slides.master-n", { n: deck.masters.length + 1 }),
              ),
          },
          "separator",
          ...deck.masters.map((m, i) => ({
            label: `${mname(m, i)}${m.id === master.id ? " ✓" : ""}`,
            onSelect: () => st.applyMaster(m.id),
          })),
          {
            label: t("slides.master-apply-all"),
            onSelect: () => st.applyMaster(master.id, true),
          },
        ]}
      />
    </>
  );
}
