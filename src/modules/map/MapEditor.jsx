import { useEffect, useRef, useState } from 'react';
import { MediaHost } from '../media/MediaHost';
import { useT } from '../../i18n/I18nProvider';
import { registerContentSource, registerSaveGuard, useDocumentStore } from '../../core/documentStore';
import { registerExporters } from '../../core/exporters';
import { baseName, extensionOf } from '../../core/fileTypes';
import { toast } from '../../ui/toastStore';
import { useMapStore } from './mapStore';
import { GeoJsonError, parseGeoJson, serializeGeoJson } from './model/geojson';
import { readGpx, readKml, writeCsv, writeFormat, writeKmz } from './model/formats';
import { buildThematic } from './model/thematic';
import { MapWorkspace, currentMapState as mapState, exportMapImage, useChoice, useDarkClass } from './components/MapWorkspace';
import './map.css';

async function readDocument(doc) {
  const ext = extensionOf(doc.name);
  if (ext === 'kml') return { root: { type: 'FeatureCollection' }, items: await readKml(doc.content), eogis: null, compact: false };
  if (ext === 'gpx') return { root: { type: 'FeatureCollection' }, items: await readGpx(doc.content), eogis: null, compact: false };
  return parseGeoJson(doc.content);
}

export default function MapEditor() {
  const { t, language } = useT();
  const [ready, setReady] = useState(false);
  const dark = useDarkClass();
  const [ask, choiceDialog] = useChoice();
  const formatConfirmed = useRef(false);

  // Load
  useEffect(() => {
    let cancelled = false;
    readDocument(useDocumentStore.getState().doc)
      .then((parsed) => {
        if (cancelled) return;
        useMapStore.getState().init(parsed);
        setReady(true);
      })
      .catch((e) => {
        console.error(e);
        toast(t(e instanceof GeoJsonError ? `map.error.${e.code}` : 'map.error.read', { message: e.message }), { tone: 'error', duration: 10000 });
        useMapStore.getState().init(parseGeoJson(''));
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save: GeoJSON (with the map state), or KML/GPX for files opened in those formats.
  useEffect(() => {
    if (!ready) return undefined;
    const offContent = registerContentSource(() => {
      const ext = extensionOf(useDocumentStore.getState().doc.name);
      const st = useMapStore.getState();
      if (ext === 'kml' || ext === 'gpx') return writeFormat(ext, st.items);
      return serializeGeoJson({ root: st.root, items: st.items, compact: st.compact, eogis: mapState() });
    });
    const offGuard = registerSaveGuard(async (doc) => {
      const ext = extensionOf(doc.name);
      if ((ext !== 'kml' && ext !== 'gpx') || formatConfirmed.current) return 'proceed';
      const c = await ask({
        title: t('map.save.title'),
        text: t(ext === 'gpx' ? 'map.save.gpx' : 'map.save.kml'),
        options: [
          { id: 'geojson', label: t('map.save.geojson'), hint: '.geojson', primary: true },
          { id: 'keep', label: t('map.save.keep', { ext: ext.toUpperCase() }), hint: `.${ext}` },
        ],
      });
      if (c === 'cancel') return 'cancel';
      if (c === 'keep') {
        formatConfirmed.current = true;
        return 'proceed';
      }
      return { name: `${baseName(doc.name)}.geojson` };
    });
    return () => {
      offContent();
      offGuard();
    };
  }, [ready, t, ask]);

  // File › Export…
  useEffect(() => {
    if (!ready) return undefined;
    const items = () => useMapStore.getState().items;
    // Colours of the thematic map (choropleth), kept in KML and KMZ.
    const themeColorOf = () => {
      const st = useMapStore.getState();
      const built = st.thematic?.attribute ? buildThematic(st.items, st.thematic) : null;
      return built?.mode === 'choropleth' && built.colorOf ? built.colorOf : null;
    };
    const ext = extensionOf(useDocumentStore.getState().doc.name);
    return registerExporters([
      { id: 'png', label: t('export.png'), hint: t('export.png-hint'), ext: 'png', run: () => exportMapImage({ t, language, dark }) },
      ...(ext === 'kml' || ext === 'gpx'
        ? [{ id: 'geojson', label: t('export.geojson'), hint: t('export.geojson-hint'), ext: 'geojson', run: async () => new Blob([serializeGeoJson({ root: { type: 'FeatureCollection' }, items: items(), compact: false, eogis: mapState() })]) }]
        : []),
      {
        id: 'kmz',
        label: t('export.kmz'),
        hint: t('export.kmz-hint'),
        ext: 'kmz',
        run: async () => {
          const { renderPoint } = await import('./kmzIcons');
          return new Blob([await writeKmz(items(), { renderPoint, themeColorOf: themeColorOf() })], { type: 'application/vnd.google-earth.kmz' });
        },
      },
      { id: 'kml', label: t('export.kml'), hint: t('export.kml-hint'), ext: 'kml', run: async () => new Blob([await writeFormat('kml', items(), { themeColorOf: themeColorOf() })]) },
      { id: 'gpx', label: t('export.gpx'), hint: t('export.gpx-hint'), ext: 'gpx', run: async () => new Blob([await writeFormat('gpx', items())]) },
      {
        id: 'csv',
        label: t('export.csv'),
        hint: t('export.map-csv-hint'),
        ext: 'csv',
        run: async () => new Blob(['\ufeff', await writeCsv(items(), { typeLabels: { point: t('map.kind.point'), line: t('map.kind.line'), polygon: t('map.kind.polygon') } })], { type: 'text/csv;charset=utf-8' }),
      },
    ]);
  }, [ready, t, language, dark]);

  const onExport = async () => {
    try {
      const blob = await exportMapImage({ t, language, dark });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${baseName(useDocumentStore.getState().doc.name)}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      console.error(e);
      toast(t('map.export-error'), { tone: 'error' });
    }
  };

  if (!ready) return null;
  return (
    <>
      <MapWorkspace dark={dark} ask={ask} onExport={onExport} />
      <MediaHost />
      {choiceDialog}
    </>
  );
}
