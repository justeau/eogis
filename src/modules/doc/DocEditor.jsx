import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, useEditorState } from '@tiptap/react';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import { useT } from '../../i18n/I18nProvider';
import { registerContentSource, registerNameHint, registerSaveGuard, useDocumentStore } from '../../core/documentStore';
import { registerExporters } from '../../core/exporters';
import { baseName, extensionOf } from '../../core/fileTypes';
import { PromptDialog } from '../../ui/PromptDialog';
import { ChoiceDialog } from '../../ui/ChoiceDialog';
import { toast } from '../../ui/toastStore';
import { richExtensions } from './rich/extensions';
import { Pagination } from './rich/pagination';
import { PageView, clearPrintPage, pageLayout, setPrintPage } from './rich/PageView';
import { RichToolbar } from './rich/Toolbar';
import { PageSetupDialog, StylesDialog } from './rich/DocumentDialogs';
import { firstLine, needsRichFormat } from './rich/markdownFit';
import { fontCss } from './rich/fonts';
import { resolveStyles } from './rich/page';
import { SearchReplace } from './searchReplace';
import { SlashCommands } from './slashCommands';
import { filterBlocks } from './blocks';
import { imageFileToDataUrl, isImageFile, pickImage, stripRemoteImages } from './images';
import { FindBar } from './FindBar';
import { MapEmbedHost } from '../embeds/MapEmbedHost';
import { MediaHost } from '../media/MediaHost';
import { openMedia, mediaPanelOpen } from '../media/mediaStore';
import { mediaDrop } from '../media/drop';
import { embedDialogOpen } from '../embeds/embedStore';
import { insertExistingMap, insertMap, insertTableFromFile, pasteTsvAsTable } from '../embeds/insert';
import { SlashMenu } from './SlashMenu';
import './rich/fonts.css';
import './doc.css';
import { DocPhone } from './phone/DocPhone';
import { useIsPhone } from '../../ui/useIsPhone';

const SIZE_WARNING = 15 * 1024 * 1024;
const isOdt = (name) => ['odt', 'ott'].includes(extensionOf(name));
const ZOOMS = [0.5, 0.75, 0.9, 1, 1.25, 1.5, 2];

/** The Text module: loads the file (OpenDocument or Markdown), then edits it on pages. */
export default function DocEditor() {
  const { t } = useT();
  const [initial, setInitial] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    const doc = useDocumentStore.getState().doc;
    let alive = true;
    (async () => {
      try {
        if (doc.content instanceof Uint8Array && doc.content.length) {
          const { readOdt } = await import('./rich/odt/read');
          const labels = { note: t('doc.kept.note'), comment: t('doc.kept.comment'), frame: t('doc.kept.frame'), shape: t('doc.kept.shape'), index: t('doc.kept.index'), other: t('doc.kept.other') };
          const { json } = readOdt(doc.content, { labels });
          if (alive) setInitial({ content: json, contentType: 'json' });
        } else {
          const text = typeof doc.content === 'string' ? doc.content : '';
          const json = text.trim() ? (await import('./markdownIO')).markdownToJson(text) : null;
          if (alive) setInitial({ content: json, contentType: 'json' });
        }
      } catch (e) {
        console.error(e);
        if (alive) setError(e);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (error) return <p className="m-auto max-w-md p-6 text-center text-sm">{t('doc.unreadable')}</p>;
  if (!initial) return <p className="m-auto p-6 text-sm muted">{t('doc.loading')}</p>;
  return <RichEditor initial={initial} />;
}

/**
 * Where a dropped picture goes: pictures are blocks, so a drop inside a paragraph puts it
 * before or after that paragraph (the nearer edge), never splitting it in the middle of a word.
 */
function blockDropPos(view, event) {
  const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
  if (!hit) return undefined;
  const $pos = view.state.doc.resolve(hit.pos);
  if (!$pos.parent.isTextblock || $pos.depth === 0) return hit.pos;
  if ($pos.parentOffset === 0) return $pos.before();
  if ($pos.parentOffset === $pos.parent.content.size) return $pos.after();
  const box = view.nodeDOM($pos.before())?.getBoundingClientRect?.();
  return box && event.clientY < box.top + box.height / 2 ? $pos.before() : $pos.after();
}

function RichEditor({ initial }) {
  const { t, language } = useT();
  const doc0 = useDocumentStore.getState().doc;
  const tRef = useRef(t);
  tRef.current = t;
  const editorRef = useRef(null);
  const [linkDialog, setLinkDialog] = useState(null);
  const [find, setFind] = useState(null);
  const [dialog, setDialog] = useState(null); // 'page' | 'styles'
  const [saveChoice, setSaveChoice] = useState(null);
  const [pages, setPages] = useState(1);
  const [zoom, setZoom] = useState('fit');
  const [scale, setScale] = useState(1);
  const layoutRef = useRef(null);
  const markdownConfirmed = useRef(false);
  const warnedSize = useRef(false);

  const insertImages = useCallback(async (files, pos) => {
    const editor = editorRef.current;
    for (const file of files) {
      try {
        const src = await imageFileToDataUrl(file);
        const node = { type: 'image', attrs: { src, alt: file.name.replace(/\.[^.]+$/, '') } };
        if (pos == null) editor.chain().focus().insertContent(node).run();
        else editor.chain().focus().insertContentAt(pos, node).run();
      } catch (e) {
        console.error(e);
        toast(tRef.current('doc.image-error', { name: file.name }), { tone: 'error' });
      }
    }
  }, []);

  /** Library media: an image at its chosen size, inserted after the selection (so several in a row add up). */
  const insertMedia = useCallback((m, pos) => {
    const editor = editorRef.current;
    if (!editor || editor.isDestroyed) return;
    const node = { type: 'image', attrs: { src: m.src, alt: m.label, width: m.width, height: m.height } };
    // A photo's credit as a small italic line under it, linked to the file page.
    const caption = m.credit && m.caption && { type: 'paragraph', content: [{ type: 'text', text: m.credit, marks: [{ type: 'italic' }, ...(m.link ? [{ type: 'link', attrs: { href: m.link } }] : []), { type: 'textStyle', attrs: { fontSize: 8 } }] }] };
    editor
      .chain()
      .focus()
      .insertContentAt(pos ?? editor.state.selection.to, caption ? [node, caption] : node)
      .run();
  }, []);

  const chooseImage = useCallback(async () => {
    const file = await pickImage();
    if (file) insertImages([file]);
  }, [insertImages]);

  const langRef = useRef(language);
  langRef.current = language;
  const blockCtx = useRef(null);
  blockCtx.current = {
    insertImage: chooseImage,
    insertMedia: () => openMedia((m) => insertMedia(m)),
    insertMap: () => insertMap(editorRef.current),
    insertExistingMap: () => insertExistingMap(editorRef.current),
    insertTableFile: () => insertTableFromFile(editorRef.current, tRef.current, langRef.current),
  };
  const ctxProxy = useRef({
    insertImage: () => blockCtx.current.insertImage(),
    insertMedia: () => blockCtx.current.insertMedia(),
    insertMap: () => blockCtx.current.insertMap(),
    insertExistingMap: () => blockCtx.current.insertExistingMap(),
    insertTableFile: () => blockCtx.current.insertTableFile(),
  }).current;

  const editor = useEditor(
    {
      extensions: richExtensions({
        extra: [
          Placeholder.configure({ placeholder: () => tRef.current('doc.placeholder') }),
          CharacterCount,
          SearchReplace,
          SlashCommands.configure({ getItems: (q) => filterBlocks(q, tRef.current, ctxProxy) }),
          Pagination.configure({ layout: () => layoutRef.current, onPages: (n) => setPages(n) }),
        ],
      }),
      content: initial.content,
      contentType: initial.contentType,
      injectCSS: false, // CSP forbids injected <style>; styles live in doc.css
      shouldRerenderOnTransaction: false,
      autofocus: doc0.content && (doc0.content.length ?? 0) ? false : 'start',
      editorProps: {
        attributes: { class: 'doc-content', spellcheck: 'true', 'aria-label': doc0.name, 'aria-multiline': 'true', role: 'textbox', lang: language },
        transformPastedHTML: stripRemoteImages,
        handlePaste: (view, event) => {
          const files = [...(event.clipboardData?.files || [])].filter(isImageFile);
          if (!files.length) return pasteTsvAsTable(editorRef.current, event, tRef.current);
          insertImages(files);
          return true;
        },
        handleDrop: (view, event, slice, moved) => {
          if (moved) return false;
          const media = mediaDrop.read(event);
          if (media) {
            event.preventDefault();
            insertMedia(media, blockDropPos(view, event));
            return true;
          }
          const files = [...(event.dataTransfer?.files || [])].filter(isImageFile);
          if (!files.length) return false;
          event.preventDefault();
          insertImages(files, blockDropPos(view, event));
          return true;
        },
      },
      onUpdate: ({ transaction }) => {
        if (transaction.docChanged) useDocumentStore.getState().markDirty();
      },
    },
    []
  );
  editorRef.current = editor;
  if (import.meta.env.DEV) window.__docEditor = editor;

  // Page setup and styles live on the document node.
  const docAttrs = useEditorState({ editor, selector: ({ editor: e }) => ({ page: e?.state.doc.attrs.page ?? null, styles: e?.state.doc.attrs.styles ?? null }) });
  const page = docAttrs?.page ?? null;
  const styles = docAttrs?.styles ?? null;
  // On phones the text is shown as a reading column, without pages: no pagination there.
  // The document (its page setup, its export) is unchanged.
  const phone = useIsPhone();
  const layout = useMemo(() => pageLayout(page), [page]);
  layoutRef.current = phone ? null : layout;
  useEffect(() => {
    editor?.commands.repaginate();
  }, [editor, page, styles, phone]);

  // Table of contents labels follow the UI language.
  useEffect(() => {
    if (!editor) return;
    editor.storage.tableOfContents.title = t('doc.toc.title');
    editor.storage.tableOfContents.empty = t('doc.toc.empty');
  }, [editor, t]);

  const title = () => baseName(useDocumentStore.getState().doc?.name || '');
  const dateText = useMemo(() => new Date().toLocaleDateString(language), [language]);

  // Print / PDF: page size, margins, header and footer from the document.
  useEffect(() => {
    setPrintPage(page, { title: title(), date: dateText, font: fontCss(resolveStyles(styles).normal.font) });
  }, [page, styles, dateText]);
  useEffect(() => () => clearPrintPage(), []);

  // The store pulls the file content from the editor on autosave and save.
  useEffect(() => {
    const offContent = registerContentSource(async () => {
      const name = useDocumentStore.getState().doc?.name || '';
      if (!isOdt(name)) return (await import('./markdownIO')).jsonToMarkdown(editor.getJSON());
      const [{ writeOdt }, { prepareImages }] = await Promise.all([import('./rich/odt/write'), import('./rich/odt/images')]);
      const json = editor.getJSON();
      return writeOdt(json, { images: await prepareImages(json), title: title(), lang: langRef.current, tocTitle: tRef.current('doc.toc.title') });
    });
    const offName = registerNameHint(() => firstLine(editor.getJSON()));
    const offGuard = registerSaveGuard(async (doc) => {
      if (isOdt(doc.name) || markdownConfirmed.current || !needsRichFormat(editor.getJSON())) {
        if (extensionOf(doc.name) === 'ott') return { name: `${baseName(doc.name)}.odt` };
        return 'proceed';
      }
      const choice = await new Promise((resolve) => setSaveChoice({ resolve }));
      setSaveChoice(null);
      if (choice === 'cancel') return 'cancel';
      if (choice === 'md') {
        markdownConfirmed.current = true;
        return 'proceed';
      }
      return { name: `${baseName(doc.name)}.odt` };
    });
    return () => {
      offContent();
      offName();
      offGuard();
    };
  }, [editor]);

  // File › Export… (offers the formats the document is not saved in)
  const docName = useDocumentStore((st) => st.doc?.name || '');
  useEffect(() => {
    const name = docName;
    return registerExporters([
      { id: 'pdf', label: t('export.pdf'), hint: t('export.pdf-hint'), print: true },
      { id: 'docx', label: t('export.docx'), hint: t('export.docx-hint'), ext: 'docx', run: async () => (await import('./convert/toDocx')).toDocx(editor.getJSON(), { title: title(), tocTitle: t('doc.toc.title') }) },
      ...(isOdt(name)
        ? [{ id: 'md', label: t('export.md'), hint: t('export.md-hint'), ext: 'md', run: async () => new Blob([(await import('./markdownIO')).jsonToMarkdown(editor.getJSON())], { type: 'text/markdown;charset=utf-8' }) }]
        : [
            {
              id: 'odt',
              label: t('export.odt'),
              hint: t('export.odt-hint'),
              ext: 'odt',
              run: async () => {
                const [{ writeOdt, }, { prepareImages }] = await Promise.all([import('./rich/odt/write'), import('./rich/odt/images')]);
                const json = editor.getJSON();
                return new Blob([writeOdt(json, { images: await prepareImages(json), title: title(), lang: language, tocTitle: t('doc.toc.title') })], { type: 'application/vnd.oasis.opendocument.text' });
              },
            },
          ]),
      {
        id: 'html',
        label: t('export.html'),
        hint: t('export.html-hint'),
        ext: 'html',
        run: async () => new Blob([(await import('./convert/toHtml')).toHtmlPage(editor.getHTML(), { title: title(), lang: language })], { type: 'text/html;charset=utf-8' }),
      },
    ]);
  }, [editor, t, language, docName]);

  // Warn once when embedded images make the file heavy.
  useEffect(
    () =>
      useDocumentStore.subscribe((s, prev) => {
        if (s.draftAt === prev.draftAt && s.doc?.savedAt === prev.doc?.savedAt) return;
        const size = s.doc?.content?.length ?? 0;
        if (size > SIZE_WARNING && !warnedSize.current) {
          warnedSize.current = true;
          toast(tRef.current('doc.size-warning', { size: (size / 1024 / 1024).toFixed(1) }), { duration: 10000 });
        }
      }),
    []
  );

  const openLinkDialog = useCallback(() => {
    setLinkDialog({ href: editor.getAttributes('link').href ?? '' });
  }, [editor]);

  const applyLink = (raw) => {
    setLinkDialog(null);
    const value = raw.trim();
    const chain = editor.chain().focus().extendMarkRange('link');
    if (!value) return chain.unsetLink().run();
    const href = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : value.includes('@') && !value.includes('/') ? `mailto:${value}` : `https://${value}`;
    if (!/^(https?:|mailto:)/i.test(href)) return;
    if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: value, marks: [{ type: 'link', attrs: { href } }] }).run();
    } else chain.setLink({ href }).run();
  };

  const setDocAttr = (key, value) => {
    setDialog(null);
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.setDocAttribute(key, value);
        return true;
      })
      .run();
  };

  // Module shortcuts: Ctrl+K link, Ctrl+F find, Ctrl+H replace.
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || embedDialogOpen() || (mediaPanelOpen() && e.target.closest?.('.media-panel'))) return;
      const k = e.key.toLowerCase();
      if (k === 'k') {
        e.preventDefault();
        openLinkDialog();
      } else if (k === 'f' || k === 'h') {
        e.preventDefault();
        setFind({ replace: k === 'h' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openLinkDialog]);

  const stats = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      words: e?.storage.characterCount?.words() ?? 0,
      chars: e?.storage.characterCount?.characters() ?? 0,
    }),
  });

  return (
    <div className="flex h-full flex-col">
      {!phone && (
        <div className="no-print flex h-11 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-neutral-200 px-2 dark:border-neutral-800">
          {editor && <RichToolbar editor={editor} onLink={openLinkDialog} onFind={() => setFind({ replace: false })} onPageSetup={() => setDialog('page')} onStyles={() => setDialog('styles')} blockCtx={ctxProxy} />}
        </div>
      )}
      {find && (
        <FindBar
          editor={editor}
          withReplace={find.replace}
          onClose={() => {
            setFind(null);
            editor.commands.focus();
          }}
        />
      )}
      <PageView editor={editor} page={page} styles={styles} pages={pages} zoom={zoom} title={title()} date={dateText} onZoomChange={setScale} reading={phone} />
      <div className="no-print flex h-7 shrink-0 max-md:hidden items-center justify-end gap-4 border-t border-neutral-200 px-4 text-xs muted dark:border-neutral-800">
        <span>{t('doc.pages', { count: pages })}</span>
        <span>{t('editor.words', { count: stats?.words ?? 0 })}</span>
        <span>{t('editor.chars', { count: stats?.chars ?? 0 })}</span>
        <select value={zoom} onChange={(e) => setZoom(e.target.value === 'fit' ? 'fit' : Number(e.target.value))} aria-label={t('doc.zoom')} className="h-6 rounded-sm border-0 bg-transparent py-0 ps-1 pe-6 text-xs">
          <option value="fit">
            {t('doc.zoom-fit')} ({Math.round(scale * 100)} %)
          </option>
          {ZOOMS.map((z) => (
            <option key={z} value={z}>
              {Math.round(z * 100)} %
            </option>
          ))}
        </select>
      </div>
      {phone && editor && <DocPhone editor={editor} onLink={openLinkDialog} onFind={() => setFind({ replace: false })} onPageSetup={() => setDialog('page')} onStyles={() => setDialog('styles')} blockCtx={ctxProxy} />}
      <SlashMenu />
      <MapEmbedHost />
      <MediaHost />
      <PageSetupDialog open={dialog === 'page'} page={page} onClose={() => setDialog(null)} onApply={(v) => setDocAttr('page', v)} />
      <StylesDialog open={dialog === 'styles'} styles={styles} onClose={() => setDialog(null)} onApply={(v) => setDocAttr('styles', v)} />
      <ChoiceDialog
        choice={
          saveChoice && {
            title: t('doc.save-format.title'),
            text: t('doc.save-format.text'),
            options: [
              { id: 'odt', label: t('doc.save-format.odt'), hint: '.odt', primary: true },
              { id: 'md', label: t('doc.save-format.md'), hint: '.md' },
            ],
          }
        }
        cancelLabel={t('file.cancel')}
        onChoose={(id) => saveChoice?.resolve(id)}
      />
      <PromptDialog
        open={!!linkDialog}
        title={t('doc.link-title')}
        label={t('doc.link-label')}
        hint={t('doc.link-hint')}
        initialValue={linkDialog?.href ?? ''}
        allowEmpty
        confirmLabel={t('file.confirm')}
        cancelLabel={t('file.cancel')}
        onCancel={() => {
          setLinkDialog(null);
          editor.commands.focus();
        }}
        onConfirm={applyLink}
      />
    </div>
  );
}
