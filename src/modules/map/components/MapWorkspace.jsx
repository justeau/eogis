import { useCallback, useEffect, useRef, useState } from 'react';
import { toLonLat } from 'ol/proj';
import { useT } from '../../../i18n/I18nProvider';
import { PromptDialog } from '../../../ui/PromptDialog';
import { toast } from '../../../ui/toastStore';
import { useMapStore } from '../mapStore';
import { mapHandle } from '../mapHandle';
import { GeoJsonError, parseGeoJson } from '../model/geojson';
import { analyzeCsv, geocodeCsv, readCsvPoints, readGpx, readKml, readKmz } from '../model/formats';
import { geocode } from '../model/geocoder';
import { exportPng } from '../exportImage';
import { extensionOf } from '../../../core/fileTypes';
import { MapView, featuresExtent } from './MapView';
import { MapToolbar } from './MapToolbar';
import { StylePanel } from './StylePanel';
import { ThematicPanel } from './ThematicPanel';
import { AttributeTable } from './AttributeTable';
import { Legend, formatValue } from './Legend';
import { ChoiceDialog } from '../../../ui/ChoiceDialog';
import { mediaDrop } from '../../media/drop';
import { dropIconOnMap } from '../mapIcons';
import { useIsPhone } from '../../../ui/useIsPhone';
import { MapPhone } from '../phone/MapPhone';

const MAX_GEOCODE = 200;

/** Dark mode of the app (class on <html>). */
export function useDarkClass() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

/** Modal multiple-choice question: `ask(opts)` resolves with the chosen id or 'cancel'. */
export function useChoice() {
  const { t } = useT();
  const [choice, setChoice] = useState(null);
  const ask = useCallback((opts) => new Promise((resolve) => setChoice({ ...opts, resolve })), []);
  const dialog = (
    <ChoiceDialog
      choice={choice}
      cancelLabel={t('file.cancel')}
      onChoose={(id) => {
        choice?.resolve(id);
        setChoice(null);
      }}
    />
  );
  return [ask, dialog];
}

/** Map state saved in the GeoJSON `eogis` member. */
export function currentMapState() {
  const { basemap, thematic } = useMapStore.getState();
  const view = mapHandle.map?.getView();
  const center = view?.getCenter();
  return {
    basemap,
    view: center ? { center: toLonLat(center).map((v) => Math.round(v * 1e6) / 1e6), zoom: Math.round(view.getZoom() * 100) / 100 } : undefined,
    ...(thematic ? { thematic } : {}),
  };
}

/** The map rendered as an image (legend and attribution included). */
export function exportMapImage({ t, language, dark, ...opts }) {
  return exportPng({ format: (v) => formatValue(v, language), noDataLabel: t('map.legend.no-data', { n: mapHandle.thematic?.legend?.noData ?? 0 }), photoLabel: t('map.photos-credit'), dark, ...opts });
}

/**
 * Everything to edit the map in useMapStore: toolbar, view, panels, attribute table, import.
 * Used by the Map module and by the map block of the Text and Presentation modules.
 */
export function MapWorkspace({ dark, ask, onExport }) {
  const { t, language } = useT();
  const [textAt, setTextAt] = useState(null); // geometry of a text being placed
  const fileInput = useRef(null);
  const { panel, tableOpen, thematic, items } = useMapStore();
  const [legend, setLegend] = useState(null);
  const [progress, setProgress] = useState(null); // geocoding { done, n, abort }

  // Legend follows the thematic settings (computed by the map view).
  useEffect(() => {
    const id = requestAnimationFrame(() => setLegend(mapHandle.thematic?.legend || null));
    return () => cancelAnimationFrame(id);
  }, [thematic, items]);

  // ---- Import into the current map ----
  const fit = useCallback((extent) => {
    const ext = extent || featuresExtent();
    if (ext && Number.isFinite(ext[0])) mapHandle.map?.getView().fit(ext, { padding: [40, 40, 40, 40], maxZoom: 16, duration: 300 });
  }, []);

  const importFile = async (file) => {
    const ext = extensionOf(file.name);
    const text = ext === 'kmz' ? '' : await file.text();
    let added = [];
    let skipped = 0;
    try {
      if (ext === 'kml') added = await readKml(text);
      else if (ext === 'kmz') added = await readKmz(new Uint8Array(await file.arrayBuffer()));
      else if (ext === 'gpx') added = await readGpx(text);
      else if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
        const csv = analyzeCsv(text);
        if (csv.lat >= 0 && csv.lon >= 0) ({ items: added, skipped } = readCsvPoints(csv));
        else if (csv.address >= 0) {
          const n = Math.min(csv.rows.length, MAX_GEOCODE);
          const ok = await ask({
            title: t('map.import.geocode-title'),
            text: t(csv.rows.length > MAX_GEOCODE ? 'map.import.geocode-text-capped' : 'map.import.geocode-text', { n, column: csv.header[csv.address], total: csv.rows.length }),
            options: [{ id: 'go', label: t('map.import.geocode-go'), primary: true }],
          });
          if (ok !== 'go') return;
          const ctrl = new AbortController();
          setProgress({ done: 0, n, abort: () => ctrl.abort() });
          try {
            ({ items: added, skipped } = await geocodeCsv({ ...csv, rows: csv.rows.slice(0, n) }, (q, o) => geocode(q, { ...o, lang: language }), {
              signal: ctrl.signal,
              onProgress: (done) => setProgress((p) => p && { ...p, done }),
            }));
          } finally {
            setProgress(null);
          }
        } else {
          toast(t('map.import.csv-columns', { columns: csv.header.join(', ') }), { tone: 'error', duration: 12000 });
          return;
        }
      } else added = parseGeoJson(text).items;
    } catch (e) {
      toast(t(e instanceof GeoJsonError ? `map.error.${e.code}` : 'map.error.read', { message: e.message }), { tone: 'error' });
      return;
    }
    if (!added.length) {
      toast(t('map.import.empty', { name: file.name }), { tone: 'error' });
      return;
    }
    useMapStore.getState().add(added, { select: false });
    toast(t(skipped ? 'map.import.done-skipped' : 'map.import.done', { n: added.length, skipped, name: file.name }));
    requestAnimationFrame(() => fit());
  };

  const onTextPoint = useCallback((geometry) => setTextAt(geometry), []);
  // On phones the map takes the whole space, with floating controls; its panels rise from the bottom.
  const phone = useIsPhone();

  return (
    <div className="flex h-full flex-col">
      {!phone && <MapToolbar onImport={() => fileInput.current?.click()} onExport={onExport} onFit={() => fit()} />}
      <div className="flex min-h-0 flex-1 max-md:relative">
        <div
          className={phone ? 'map-phone relative min-w-0 flex-1' : 'relative min-w-0 flex-1'}
          onDragOver={(e) => mediaDrop.accepts(e) && e.preventDefault()}
          onDrop={(e) => {
            const m = mediaDrop.read(e);
            if (m?.template) {
              e.preventDefault();
              dropIconOnMap(e, m);
            }
          }}
        >
          <MapView dark={dark} onTextPoint={onTextPoint} />
          {phone && <MapPhone onImport={() => fileInput.current?.click()} onExport={onExport} fit={fit} />}
          <Legend legend={legend} />
          {progress && (
            <div className="surface absolute start-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-3 px-4 py-2 text-sm shadow-lg" role="status">
              {t('map.import.geocoding', { done: progress.done, n: progress.n })}
              <progress max={progress.n} value={progress.done} className="w-32" />
              <button type="button" className="btn-ghost h-7 px-2 py-0 text-xs" onClick={progress.abort}>
                {t('file.cancel')}
              </button>
            </div>
          )}
        </div>
        {panel === 'style' && <StylePanel />}
        {panel === 'thematic' && <ThematicPanel />}
      </div>
      {tableOpen && <AttributeTable />}
      <input
        ref={fileInput}
        type="file"
        hidden
        accept=".geojson,.json,.kml,.kmz,.gpx,.csv,.tsv"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) importFile(f);
        }}
      />
      <PromptDialog
        open={!!textAt}
        title={t('map.text.title')}
        label={t('map.text.label')}
        confirmLabel={t('file.confirm')}
        cancelLabel={t('file.cancel')}
        onCancel={() => {
          setTextAt(null);
          useMapStore.getState().setTool('select');
        }}
        onConfirm={(text) => {
          const st = useMapStore.getState();
          const [added] = st.add([{ type: 'Feature', properties: { title: text, 'eogis-text': true }, geometry: textAt }]);
          setTextAt(null);
          st.setTool('select');
          st.select(added.uid);
        }}
      />
    </div>
  );
}
