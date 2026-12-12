import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useT } from '../../i18n/I18nProvider';
import { toast } from '../../ui/toastStore';
import { useMapStore, setMapChangeHandler } from '../map/mapStore';
import { mapHandle } from '../map/mapHandle';
import { parseGeoJson, serializeGeoJson } from '../map/model/geojson';
import { MapWorkspace, currentMapState, exportMapImage, useChoice } from '../map/components/MapWorkspace';
import { MAX_PAYLOAD, packMap, unpackMap } from './mapPayload';
import { useEmbedStore } from './embedStore';
import { MediaHost } from '../media/MediaHost';
import { useMediaStore } from '../media/mediaStore';
import '../map/map.css';
import { warmMedia } from '../media/library';

const MAX_IMAGE_WIDTH = 1600;

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/**
 * Full map editor in a modal, for a map block of a text or a presentation.
 * The map is drawn in light mode: the image goes into a document.
 */
export default function MapEmbedDialog() {
  const { t, language } = useT();
  const { editor, pos, attrs, onDone } = useEmbedStore((s) => s.mapEdit);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [caption, setCaption] = useState(attrs?.alt || '');
  const [ask, choiceDialog] = useChoice();
  const changed = useRef(false);
  const rootRef = useRef(null);

  useEffect(() => {
    setMapChangeHandler(() => {
      changed.current = true;
    });
    // A panel opened for the document behind would insert there: close it.
    useMediaStore.getState().close();
    const app = document.getElementById('root');
    if (app) app.inert = true;
    let cancelled = false;
    (async () => {
      let parsed = parseGeoJson('');
      if (attrs?.data) {
        try {
          parsed = parseGeoJson(await unpackMap(attrs.data));
        } catch (e) {
          console.error(e);
          toast(t('embed.map.read-error'), { tone: 'error' });
        }
      }
      if (cancelled) return;
      useMapStore.getState().init(parsed);
      setReady(true);
    })();
    return () => {
      cancelled = true;
      setMapChangeHandler(null);
      useMediaStore.getState().close();
      if (app) app.inert = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    useEmbedStore.getState().close();
    if (editor && !editor.isDestroyed) editor.commands.focus();
  };

  const cancel = async () => {
    if (busy) return;
    if (changed.current) {
      const c = await ask({ title: t('embed.map.discard-title'), text: t('embed.map.discard-text'), options: [{ id: 'discard', label: t('embed.map.discard'), primary: true }] });
      if (c !== 'discard') return;
    }
    close();
  };

  const confirm = async () => {
    setBusy(true);
    try {
      const width = mapHandle.map.getSize()[0];
      const blob = await exportMapImage({ t, language, dark: false, type: 'image/webp', quality: 0.85, pixelRatio: Math.min(window.devicePixelRatio || 1, MAX_IMAGE_WIDTH / width) });
      const src = await blobToDataUrl(blob);
      warmMedia(src); // PNG copy for the office formats, drawn while the page is alive
      const st = useMapStore.getState();
      let data = await packMap(serializeGeoJson({ root: st.root, items: st.items, compact: true, eogis: currentMapState() }));
      if (data.length > MAX_PAYLOAD) {
        data = null;
        toast(t('embed.map.too-large'), { duration: 12000 });
      }
      const next = { src, alt: caption.trim(), data };
      if (onDone) {
        onDone(next);
        close();
        return;
      }
      if (editor.isDestroyed) return;
      if (pos == null) editor.chain().focus().insertContent({ type: 'eogisMap', attrs: next }).run();
      else
        editor
          .chain()
          .command(({ tr }) => {
            tr.setNodeMarkup(pos, undefined, next);
            return true;
          })
          .run();
      close();
    } catch (e) {
      console.error(e);
      toast(t('map.export-error'), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" role="presentation">
      <div ref={rootRef} role="dialog" aria-modal="true" aria-labelledby="embed-map-title" className="surface flex h-full max-h-[56rem] w-full max-w-7xl flex-col overflow-hidden shadow-2xl">
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-neutral-200 px-4 py-2 dark:border-neutral-800">
          <h2 id="embed-map-title" className="font-semibold">
            {t(pos == null ? 'embed.map.insert-title' : 'embed.map.edit-title')}
          </h2>
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="muted">{t('embed.map.caption')}</span>
            <input
              className="h-8 min-w-0 flex-1 rounded-md border border-neutral-200 bg-transparent px-2 dark:border-neutral-700"
              value={caption}
              placeholder={t('embed.map.caption-placeholder')}
              onChange={(e) => setCaption(e.target.value)}
            />
          </label>
          <button type="button" className="btn-ghost" onClick={cancel} disabled={busy}>
            {t('file.cancel')}
          </button>
          <button type="button" className="btn-primary" onClick={confirm} disabled={!ready || busy}>
            {busy ? t('embed.map.working') : t(pos == null ? 'embed.map.insert' : 'embed.map.update')}
          </button>
          <button type="button" className="icon-btn h-8 w-8" aria-label={t('file.cancel')} onClick={cancel} disabled={busy}>
            <X size={17} />
          </button>
        </div>
        <div className="min-h-0 flex-1">{ready && <MapWorkspace dark={false} ask={ask} />}</div>
        <p className="shrink-0 border-t border-neutral-200 px-4 py-1.5 text-xs muted dark:border-neutral-800">{t('embed.map.hint')}</p>
      </div>
      {choiceDialog}
      <MediaHost inMapDialog />
    </div>,
    document.body
  );
}
