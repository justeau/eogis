import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useT } from '../../i18n/I18nProvider';
import { registerContentSource, registerNameHint, registerSaveGuard, useDocumentStore } from '../../core/documentStore';
import { registerExporters } from '../../core/exporters';
import { baseName, extensionOf } from '../../core/fileTypes';
import { toast } from '../../ui/toastStore';
import { PromptDialog } from '../../ui/PromptDialog';
import { imageFileToDataUrl, isImageFile, pickImage } from '../doc/images';
import { chartObject, imageObject, lineObject, mapObject, newDeck, plainText, shapeObject, sizeOf, tableObject, textObject, themeOf, textDoc } from './model/deck';
import { readOdp } from './model/odp/read';
import { writeOdp } from './model/odp/write';
import { prepareDeckImages } from './model/odp/images';
import { loadCharts } from './components/chartImage';
import { imageSize } from './model/imageSize';
import { useSlidesStore } from './slidesStore';
import { SlideRail } from './components/SlideRail';
import { SlideCanvas } from './components/SlideCanvas';
import { SlidesToolbar } from './components/SlidesToolbar';
import { SlideView } from './components/SlideView';
import { Presenter } from './components/Presenter';
import { SpeakerView, openSpeakerWindow } from './components/SpeakerWindow';
import { BackgroundDialog, ChartDialog } from './components/SlideDialogs';
import { MapEmbedHost } from '../embeds/MapEmbedHost';
import { embedDialogOpen, useEmbedStore } from '../embeds/embedStore';
import { MediaHost } from '../media/MediaHost';
import { openMedia } from '../media/mediaStore';
import { chooseExistingMap } from '../embeds/existingMap';
import { mediaDrop } from '../media/drop';
import '../doc/rich/fonts.css';
import './slides.css';
import { useIsPhone } from '../../ui/useIsPhone';
import { SlidesPhone } from './phone/SlidesPhone';

const CLIP_MARK = 'application/x-eogis-slides';

/** All slides at full size, shown only when printing (PDF export through the print dialog). */
function PrintDeck() {
  const [deck, setDeck] = useState(null);
  useEffect(() => {
    let css = null;
    const build = () => {
      const d = useSlidesStore.getState().deck;
      const { w, h } = sizeOf(d);
      css = new CSSStyleSheet();
      css.replaceSync(`@page { size: ${w / 96}in ${h / 96}in; margin: 0; } .print-page { width: ${w}px; height: ${h}px; }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];
      flushSync(() => setDeck(d));
    };
    const clear = () => {
      if (css) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== css);
      css = null;
      setDeck(null);
    };
    window.addEventListener('beforeprint', build);
    window.addEventListener('afterprint', clear);
    return () => {
      window.removeEventListener('beforeprint', build);
      window.removeEventListener('afterprint', clear);
      clear();
    };
  }, []);
  if (!deck) return null;
  return (
    <div className="print-deck" aria-hidden>
      {deck.slides.map((s, i) => (
        <div key={s.id} className="print-page">
          <SlideView deck={deck} slide={s} index={i} scale={1} />
        </div>
      ))}
    </div>
  );
}

/** Reads the open document into a deck: .odp/.otp, Markdown (Marp) or new. */
async function loadDeck(doc, t) {
  const { content, name } = doc;
  if (content instanceof Uint8Array && content.length) return { deck: readOdp(content).deck, from: 'odp' };
  if (typeof content === 'string' && content.trim()) {
    // Markdown presentations (Marp): the converter (and its Markdown parser) loads only for them.
    const { deckFromMarp, fitPictures } = await import('./model/fromMarp');
    return { deck: await fitPictures(deckFromMarp(content)), from: 'md' };
  }
  void name;
  return { deck: newDeck(t('slides.new-title'), t('slides.new-subtitle')), from: 'new' };
}

/** The Presentation module: slides of freely placed objects, saved as OpenDocument (.odp). */
export default function SlidesEditor() {
  const { t, language } = useT();
  const phone = useIsPhone();
  const deck = useSlidesStore((s) => s.deck);
  const presenting = useSlidesStore((s) => s.presenting);
  const current = useSlidesStore((s) => s.current);
  const [speaker, setSpeaker] = useState(null); // speaker window
  const [altFor, setAltFor] = useState(null); // object whose alternative text is edited
  const tRef = useRef(t);
  tRef.current = t;

  // Load
  useEffect(() => {
    let cancelled = false;
    loadDeck(useDocumentStore.getState().doc, t)
      .then(({ deck: d, from }) => {
        if (cancelled) return;
        useSlidesStore.getState().init(d);
        if (import.meta.env.DEV) window.__slidesStore = useSlidesStore;
        if (from === 'md') toast(tRef.current('slides.converted-md'), { duration: 10000 });
      })
      .catch((e) => {
        console.error(e);
        toast(tRef.current('slides.load-error', { message: e.message }), { tone: 'error' });
      });
    return () => {
      cancelled = true;
      useSlidesStore.setState({ deck: null, presenting: null });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Saving: always OpenDocument (a Markdown deck is saved as .odp next to it).
  useEffect(() => {
    if (!deck) return undefined;
    const write = async (opts = {}) => {
      const d = useSlidesStore.getState().deck;
      return writeOdp(d, { images: await prepareDeckImages(d), title: baseName(useDocumentStore.getState().doc.name), lang: language, ...opts });
    };
    const offContent = registerContentSource(() => write());
    const offName = registerNameHint(() => {
      const d = useSlidesStore.getState().deck;
      const title = d?.slides[0]?.objects.find((o) => o.role === 'title') || d?.slides[0]?.objects.find((o) => o.type === 'text');
      return title ? plainText(title.doc).split('\n')[0] : '';
    });
    const offGuard = registerSaveGuard(async (doc) => {
      const ext = extensionOf(doc.name);
      if (ext === 'odp') return 'proceed';
      if (ext === 'md' || ext === 'markdown') toast(tRef.current('slides.saved-as-odp'), { duration: 10000 });
      return { name: `${baseName(doc.name)}.odp` };
    });
    return () => {
      offContent();
      offName();
      offGuard();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!deck, language]);

  // File › Export…
  useEffect(() => {
    const title = () => baseName(useDocumentStore.getState().doc.name);
    const snapshot = () => useSlidesStore.getState().deck;
    return registerExporters([
      { id: 'pdf', label: t('export.pdf'), hint: t('export.slides-pdf-hint'), print: true },
      { id: 'pptx', label: t('export.pptx'), hint: t('export.pptx-hint'), ext: 'pptx', run: async () => (await import('./convert/toPptx')).toPptx(snapshot(), { title: title() }) },
      {
        id: 'otp',
        label: t('export.otp'),
        hint: t('export.otp-hint'),
        ext: 'otp',
        run: async () => {
          const d = snapshot();
          return new Blob([writeOdp(d, { images: await prepareDeckImages(d), title: title(), lang: language, template: true })], { type: 'application/vnd.oasis.opendocument.presentation-template' });
        },
      },
      {
        id: 'html',
        label: t('export.html'),
        hint: t('export.slides-html-hint'),
        ext: 'html',
        run: async () => {
          await loadCharts(); // chart pictures are drawn synchronously while the page is rendered
          return new Blob([(await import('./convert/toHtml')).toHtmlDeck(snapshot(), { title: title(), lang: language })], { type: 'text/html;charset=utf-8' });
        },
      },
    ]);
  }, [t, language]);

  // Close the speaker window with the editor.
  useEffect(() => () => speaker?.close(), [speaker]);

  // ---- Inserting ----
  const center = useCallback((w, h) => {
    const s = sizeOf(useSlidesStore.getState().deck);
    return { x: Math.round((s.w - w) / 2), y: Math.round((s.h - h) / 2) };
  }, []);

  const addPicture = useCallback(
    async (file, at) => {
      try {
        const src = await imageFileToDataUrl(file);
        const n = (await imageSize(src)) || { w: 400, h: 300 };
        const s = sizeOf(useSlidesStore.getState().deck);
        const k = Math.min(1, (s.w * 0.6) / n.w, (s.h * 0.6) / n.h);
        const w = Math.round(n.w * k);
        const h = Math.round(n.h * k);
        const p = at ? { x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2) } : center(w, h);
        useSlidesStore.getState().addObjects([imageObject(src, p.x, p.y, w, h, file.name.replace(/\.[^.]+$/, ''))]);
      } catch (e) {
        console.error(e);
        toast(tRef.current('doc.image-error', { name: file.name }), { tone: 'error' });
      }
    },
    [center]
  );

  /** Library media (icons, emojis, shapes): an image object at its chosen size, selected. */
  const addMedia = useCallback(
    (m, at) => {
      const s = sizeOf(useSlidesStore.getState().deck);
      const k = Math.min(1, (s.w * 0.8) / m.width, (s.h * 0.8) / m.height);
      const w = Math.round(m.width * k);
      const h = Math.round(m.height * k);
      const p = at ? { x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2) } : center(w, h);
      const o = imageObject(m.src, p.x, p.y, w, h, m.label);
      // A photo's credit as a small text box under it.
      const caption = m.credit && m.caption && textObject(p.x, p.y + h + 4, Math.max(w, 240), 28, { doc: textDoc(m.credit), style: { size: 11 } });
      useSlidesStore.getState().addObjects(caption ? [o, caption] : [o]);
    },
    [center]
  );

  /** o: the map object to edit; otherwise a new map, empty or copied from `from` ({ data, alt }). */
  const editMap = useCallback((o, from = null) => {
    useEmbedStore.getState().editMapWith(o ? { src: o.src, alt: o.alt, data: o.data } : from, async (r) => {
      const st = useSlidesStore.getState();
      if (o) st.updateObject(o.id, { src: r.src, alt: r.alt, data: r.data });
      else {
        const n = (await imageSize(r.src)) || { w: 800, h: 500 };
        const s = sizeOf(st.deck);
        const k = Math.min((s.w * 0.7) / n.w, (s.h * 0.7) / n.h);
        const w = Math.round(n.w * k);
        const h = Math.round(n.h * k);
        const p = center(w, h);
        st.addObjects([mapObject(r.src, p.x, p.y, w, h, r.alt, r.data)]);
      }
    }, !o);
  }, [center]);

  const insert = {
    slide: (layout) => {
      const st = useSlidesStore.getState();
      const added = st.addSlide(layout);
      // The title is selected: typing writes it.
      const title = added?.objects.find((o) => o.role === 'title') || added?.objects.find((o) => o.type === 'text');
      if (title) useSlidesStore.getState().select([title.id]);
      requestAnimationFrame(() => document.querySelector('.edit-canvas')?.focus());
    },
    text: () => {
      const p = center(480, 80);
      const o = textObject(p.x, p.y, 480, 80, { doc: textDoc() });
      useSlidesStore.getState().addObjects([o]);
      useSlidesStore.getState().startEditing(o.id);
    },
    image: async () => {
      const file = await pickImage();
      if (file) addPicture(file);
    },
    shape: (kind) => {
      const theme = themeOf(useSlidesStore.getState().deck);
      const w = kind.startsWith('arrow-') && (kind === 'arrow-up' || kind === 'arrow-down') ? 120 : kind === 'arrow-left' || kind === 'arrow-right' || kind === 'chevron' || kind === 'parallelogram' ? 240 : 200;
      const h = kind === 'arrow-up' || kind === 'arrow-down' ? 200 : kind === 'arrow-left' || kind === 'arrow-right' || kind === 'chevron' ? 120 : kind === 'callout' ? 160 : 200;
      const p = center(w, h);
      useSlidesStore.getState().addObjects([shapeObject(kind, p.x, p.y, w, h, theme)]);
    },
    line: (end) => {
      const theme = themeOf(useSlidesStore.getState().deck);
      const p = center(320, 0);
      useSlidesStore.getState().addObjects([lineObject(p.x, p.y, p.x + 320, p.y, theme, end)]);
    },
    table: () => {
      const theme = themeOf(useSlidesStore.getState().deck);
      const p = center(720, 4 * 48);
      useSlidesStore.getState().addObjects([tableObject(p.x, p.y, 720, 4, 3, theme)]);
    },
    chart: () => {
      const p = center(640, 400);
      const o = chartObject(p.x, p.y, 640, 400, { labels: [1, 2, 3, 4].map((n) => tRef.current('slides.chart.category-n', { n })), series: [{ name: tRef.current('slides.chart.series-n', { n: 1 }), values: [4, 7, 5, 9] }] });
      useSlidesStore.getState().addObjects([o]);
      useSlidesStore.getState().openDialog({ type: 'chart', id: o.id });
    },
    map: () => editMap(null),
    existingMap: () => chooseExistingMap((attrs) => editMap(null, attrs)),
    media: () => openMedia((m) => addMedia(m)),
  };

  const openSpeaker = useCallback(() => {
    if (speaker && !speaker.closed) return speaker.focus();
    const win = openSpeakerWindow(`${tRef.current('slides.speaker')} · ${useDocumentStore.getState().doc.name}`);
    if (!win) toast(tRef.current('slides.popup-blocked'), { tone: 'error', duration: 8000 });
    setSpeaker(win);
    return undefined;
  }, [speaker]);

  // ---- Keyboard ----
  useEffect(() => {
    const inField = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    const onKey = (e) => {
      const st = useSlidesStore.getState();
      if (!st.deck || st.presenting || embedDialogOpen() || document.querySelector('dialog[open]')) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (e.key === 'F5' || (mod && e.key === 'Enter')) {
        e.preventDefault();
        st.present(e.shiftKey || e.key === 'Enter' ? st.current : 0);
        return;
      }
      if (mod && !e.shiftKey && k === 'm') {
        e.preventDefault();
        insert.slide('content');
        return;
      }
      const el = document.activeElement;
      if (inField(el)) return;
      if (mod && (k === 'z' || k === 'y')) {
        e.preventDefault();
        if (k === 'y' || e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (!el?.closest?.('.edit-canvas')) return;
      // Canvas shortcuts
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        st.removeSelected();
      } else if (e.key.startsWith('Arrow') && st.sel.length) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        st.nudge(e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0);
      } else if (e.key === 'Escape') {
        if (st.masterMode && !st.sel.length) st.setMasterMode(false);
        else st.select([]);
      } else if ((e.key === 'Enter' || e.key === 'F2') && st.sel.length === 1) {
        const o = st.selected()[0];
        if (!o) return;
        e.preventDefault();
        if (o.type === 'text' || o.type === 'shape' || o.type === 'table') st.startEditing(o.id);
        else if (o.type === 'chart') st.openDialog({ type: 'chart', id: o.id });
        else if (o.type === 'map') editMap(o);
      } else if (e.key.length === 1 && !mod && !e.altKey && st.sel.length === 1) {
        // Typing on the selected text box or shape edits it, starting with that key.
        const o = st.selected()[0];
        if (o?.type !== 'text' && o?.type !== 'shape') return;
        e.preventDefault();
        if (st.editing !== o.id) flushSync(() => st.startEditing(o.id));
        const ed = useSlidesStore.getState().textEditor;
        if (ed) ed.chain().focus('end').insertContent(e.key).run();
        else useSlidesStore.setState({ pendingText: (useSlidesStore.getState().pendingText || '') + e.key });
      } else if (e.key === 'Tab') {
        const list = st.objects();
        if (!list.length) return;
        e.preventDefault();
        const i = list.findIndex((o) => o.id === st.sel[st.sel.length - 1]);
        const n = i < 0 ? (e.shiftKey ? list.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + list.length) % list.length;
        st.select([list[n].id]);
      } else if (mod && k === 'a') {
        e.preventDefault();
        st.selectAll();
      } else if (mod && k === 'd') {
        e.preventDefault();
        if (st.sel.length) st.duplicateSelected();
        else st.duplicate();
      } else if (mod && k === 'g') {
        e.preventDefault();
        if (e.shiftKey) st.ungroup();
        else st.group();
      }
    };
    // Clipboard: objects between slides (and presentations of this browser), pictures and text from elsewhere.
    const canvasFocused = () => !!document.activeElement?.closest?.('.edit-canvas') && !inField(document.activeElement);
    const onCopy = (e) => {
      if (!canvasFocused()) return;
      const st = useSlidesStore.getState();
      if (!st.sel.length) return;
      e.preventDefault();
      st.copy();
      e.clipboardData.setData(CLIP_MARK, '1');
      e.clipboardData.setData('text/plain', st.selected().map((o) => (o.doc ? plainText(o.doc) : o.alt || '')).filter(Boolean).join('\n'));
      if (e.type === 'cut') st.removeSelected();
    };
    const onPaste = (e) => {
      if (!canvasFocused()) return;
      const st = useSlidesStore.getState();
      const cd = e.clipboardData;
      e.preventDefault();
      if (cd.types.includes(CLIP_MARK) && st.paste()) return;
      const files = [...(cd.files || [])].filter(isImageFile);
      if (files.length) {
        files.forEach((f) => addPicture(f));
        return;
      }
      const text = cd.getData('text/plain');
      if (text.trim()) {
        const p = center(640, 120);
        st.addObjects([textObject(p.x, p.y, 640, 120, { doc: textDoc(...text.split(/\r?\n/)) })]);
      } else st.paste();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCopy);
    document.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('paste', onPaste);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addPicture, editMap]);

  if (!deck) return null;
  const slide = deck.slides[current] || deck.slides[0];

  return (
    <div className="slides-editor flex h-full flex-col">
      {!phone && <SlidesToolbar insert={insert} onPresent={() => useSlidesStore.getState().present(0)} onSpeaker={openSpeaker} onAlt={setAltFor} />}
      <div className="no-print flex min-h-0 flex-1 max-md:flex-col-reverse">
        <SlideRail onAdd={insert.slide} />
        <div
          className="slides-stage flex min-w-0 flex-1 flex-col bg-neutral-100 dark:bg-neutral-900/60"
          onDragOver={(e) => {
            if ([...e.dataTransfer.items].some((i) => i.kind === 'file') || mediaDrop.accepts(e)) e.preventDefault();
          }}
          onDrop={(e) => {
            const frame = document.querySelector('.edit-frame')?.getBoundingClientRect();
            const s = sizeOf(useSlidesStore.getState().deck);
            const at = frame ? { x: ((e.clientX - frame.left) / frame.width) * s.w, y: ((e.clientY - frame.top) / frame.height) * s.h } : null;
            const media = mediaDrop.read(e);
            if (media) {
              e.preventDefault();
              addMedia(media, at);
              return;
            }
            const files = [...e.dataTransfer.files].filter(isImageFile);
            if (!files.length) return;
            e.preventDefault();
            files.forEach((f) => addPicture(f, at));
          }}
        >
          <MasterBanner />
          <SlideCanvas onEditMap={editMap} onEditChart={(o) => useSlidesStore.getState().openDialog({ type: 'chart', id: o.id })} />
          <div className="shrink-0 border-t border-neutral-200 bg-white px-4 py-2 dark:border-neutral-800 dark:bg-neutral-950 max-md:hidden">
            <label htmlFor="slide-notes" className="mb-1 block text-xs font-medium muted">
              {t('slides.notes')}
            </label>
            <textarea
              id="slide-notes"
              className="block h-20 w-full resize-y rounded-md border border-neutral-200 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-700"
              placeholder={t('slides.notes-placeholder')}
              value={slide.notes}
              onChange={(e) => useSlidesStore.getState().setSlide({ notes: e.target.value }, `notes:${slide.id}`)}
            />
          </div>
        </div>
      </div>
      {phone && <SlidesPhone insert={insert} onPresent={() => useSlidesStore.getState().present(0)} onAlt={setAltFor} />}
      <PrintDeck />
      <MapEmbedHost />
      <MediaHost />
      <BackgroundDialog />
      <ChartDialog />
      <PromptDialog
        open={!!altFor}
        title={t('slides.alt-text')}
        label={t('slides.alt-text-label')}
        hint={t('slides.alt-text-hint')}
        initialValue={altFor ? (altFor.type === 'chart' ? altFor.chart?.title : altFor.alt) || '' : ''}
        allowEmpty
        confirmLabel={t('file.confirm')}
        cancelLabel={t('file.cancel')}
        onCancel={() => setAltFor(null)}
        onConfirm={(text) => {
          const o = altFor;
          setAltFor(null);
          if (o.type === 'chart') useSlidesStore.getState().updateObject(o.id, (x) => ({ chart: { ...x.chart, title: text } }));
          else useSlidesStore.getState().updateObject(o.id, { alt: text });
        }}
      />
      {presenting && <Presenter />}
      {speaker && !speaker.closed && <SpeakerView win={speaker} onClose={() => setSpeaker(null)} />}
    </div>
  );
}

/** Shown while the master is edited. */
function MasterBanner() {
  const { t } = useT();
  const masterMode = useSlidesStore((s) => s.masterMode);
  if (!masterMode) return null;
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-amber-300 bg-amber-50 px-4 py-1.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100" role="status">
      <span className="flex-1">{t('slides.master-banner')}</span>
      <button type="button" className="btn-outline h-7" onClick={() => useSlidesStore.getState().setMasterMode(false)}>
        {t('slides.master-close')}
      </button>
    </div>
  );
}
