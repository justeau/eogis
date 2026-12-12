import { useEffect, useRef, useState } from 'react';
import { FolderOpen, Map as MapIcon } from 'lucide-react';
import { useT } from '../../i18n/I18nProvider';
import { toast } from '../../ui/toastStore';
import { relativeTime } from '../../ui/relativeTime';
import { listRecords } from '../../storage/library';
import { useEmbedStore } from './embedStore';
import { existingMapAttrs } from './existingMap';

/**
 * "Existing map": one of the recent maps of the library, or a GeoJSON file from the disk.
 * The whole map is copied into the document (features, basemap, view, thematic map); the
 * map editor then opens on it, to adjust before inserting.
 */
export function MapPicker() {
  const { t, language } = useT();
  const { onPick } = useEmbedStore((s) => s.mapPick);
  const close = useEmbedStore((s) => s.closePick);
  const [maps, setMaps] = useState(null);
  const ref = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    ref.current?.showModal();
    let off = false;
    listRecords()
      .then((all) => !off && setMaps(all.filter((r) => r.module === 'map' && typeof r.content === 'string')))
      .catch(() => !off && setMaps([]));
    return () => {
      off = true;
    };
  }, []);

  const use = async (text, name) => {
    try {
      const attrs = await existingMapAttrs(text, name);
      close();
      onPick(attrs);
    } catch (e) {
      console.error(e);
      toast(t('embed.map.existing-error', { name }), { tone: 'error' });
    }
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) use(await file.text(), file.name);
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="map-picker-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClose={() => useEmbedStore.getState().mapPick && close()}
      className="surface w-full max-w-lg p-0 text-inherit shadow-xl backdrop:bg-black/40"
    >
      <div className="p-5">
        <h2 id="map-picker-title" className="mb-1 text-base font-semibold">
          {t('embed.map.existing-title')}
        </h2>
        <p className="muted mb-4 text-sm">{t('embed.map.existing-text')}</p>
        {maps === null ? (
          <p className="muted text-sm">{t('media.loading')}</p>
        ) : maps.length === 0 ? (
          <p className="muted text-sm">{t('embed.map.existing-none')}</p>
        ) : (
          <>
            <h3 className="muted mb-1 text-xs font-medium">{t('embed.map.existing-recent')}</h3>
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {maps.map((r) => (
                <li key={r.id}>
                  <button type="button" className="btn-ghost w-full justify-start gap-2 text-start text-sm" onClick={() => use(r.content, r.name)}>
                    <MapIcon size={16} aria-hidden className="shrink-0 text-mod-map" />
                    <span className="min-w-0 flex-1 truncate">{r.name}</span>
                    <span className="muted shrink-0 text-xs">{relativeTime(r.updatedAt, language) ?? t('time.just-now')}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="btn-outline text-sm" onClick={() => fileRef.current?.click()}>
            <FolderOpen size={16} aria-hidden />
            {t('embed.map.existing-file')}
          </button>
          <button type="button" className="btn-ghost text-sm" onClick={close}>
            {t('file.cancel')}
          </button>
        </div>
        <input ref={fileRef} type="file" accept=".geojson,.json,application/geo+json,application/json" className="hidden" onChange={onFile} />
      </div>
    </dialog>
  );
}
