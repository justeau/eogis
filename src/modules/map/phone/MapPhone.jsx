import { useEffect, useState } from 'react';
import GeoJSON from 'ol/format/GeoJSON';
import { fromLonLat } from 'ol/proj';
import {
  Undo2,
  Redo2,
  Plus,
  MapPin,
  Spline,
  Pentagon,
  Type,
  Ruler,
  SquareDashed,
  Shapes,
  Upload,
  ChartColumnBig,
  Table2,
  ImageDown,
  Maximize,
  LocateFixed,
  Palette,
  Trash2,
  ZoomIn,
  X,
  Check,
} from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { Sheet, SheetLabel, Tiles } from '../../../phone/Sheet';
import { TopActions, TopButton } from '../../../phone/TopActions';
import { toast } from '../../../ui/toastStore';
import { useMapStore } from '../mapStore';
import { mapHandle } from '../mapHandle';
import { pickMapIcon } from '../mapIcons';
import { SearchBox } from '../components/SearchBox';
import { BasemapPicker } from '../components/BasemapPicker';

const TOOLS = [
  ['point', MapPin],
  ['line', Spline],
  ['polygon', Pentagon],
  ['text', Type],
  ['measure-line', Ruler],
  ['measure-area', SquareDashed],
];

const roundBtn = 'flex h-12 w-12 items-center justify-center rounded-full bg-white text-neutral-700 shadow-[0_2px_8px_rgb(0_0_0/0.25)] dark:bg-neutral-900 dark:text-neutral-200';

/**
 * The map on phones, as in map apps: full screen, search at the top, basemap and location on the
 * side, "+" to draw or measure, and a card for the object that was tapped.
 */
export function MapPhone({ onImport, onExport, fit }) {
  const { t } = useT();
  const { tool, setTool, undoStack, redoStack, undo, redo, panel, setPanel, tableOpen, toggleTable, items, selected } = useMapStore();
  const [open, setOpen] = useState(false);
  const item = selected ? items.find((i) => i.uid === selected) : null;

  // While drawing, a new object does not open its style sheet over the map.
  useEffect(() => {
    if (panel === 'style' && tool !== 'select') setPanel(null);
  }, [panel, tool, setPanel]);

  const then = (fn) => () => {
    setOpen(false);
    fn();
  };
  const locate = () => {
    if (!navigator.geolocation) return toast(t('phone.map.no-location'), { tone: 'error' });
    navigator.geolocation.getCurrentPosition(
      (p) => mapHandle.map?.getView().animate({ center: fromLonLat([p.coords.longitude, p.coords.latitude]), zoom: 15, duration: 400 }),
      () => toast(t('phone.map.no-location'), { tone: 'error' }),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };
  const zoomTo = () => {
    const g = item?.feature?.geometry;
    if (!g) return;
    const ext = new GeoJSON().readGeometry(g, { featureProjection: 'EPSG:3857' }).getExtent();
    fit(ext);
  };
  const drawing = tool !== 'select';
  const ToolIcon = TOOLS.find(([id]) => id === tool)?.[1];
  const title = item ? item.feature.properties?.title || t(`map.kind.${item.feature.geometry?.type === 'Point' ? 'point' : item.feature.geometry?.type?.includes('Line') ? 'line' : 'polygon'}`) : '';

  return (
    <>
      <TopActions>
        <TopButton icon={Undo2} label={t('doc.undo')} disabled={!undoStack.length} onClick={undo} />
        <TopButton icon={Redo2} label={t('doc.redo')} disabled={!redoStack.length} onClick={redo} />
      </TopActions>

      {/* Search across the top, round buttons down the end side. */}
      <div className="map-phone-search absolute inset-x-3 top-3 z-20">
        <SearchBox phone />
      </div>
      <div className="absolute end-3 top-[4.75rem] z-20 flex flex-col gap-2.5">
        <BasemapPicker phone />
        <button type="button" className={roundBtn} aria-label={t('phone.map.locate')} title={t('phone.map.locate')} onClick={locate}>
          <LocateFixed size={21} aria-hidden />
        </button>
        <button type="button" className={roundBtn} aria-label={t('map.fit')} title={t('map.fit')} disabled={!items.length} onClick={() => fit()}>
          <Maximize size={20} aria-hidden />
        </button>
      </div>

      {drawing && ToolIcon && (
        <div className="absolute inset-x-3 top-[4.25rem] z-20 me-14 flex items-center gap-2 rounded-2xl bg-neutral-900/90 py-2 ps-4 pe-2 text-sm text-white shadow-lg" role="status">
          <ToolIcon size={18} aria-hidden className="shrink-0" />
          <span className="min-w-0 flex-1">{t(`phone.map.hint.${tool}`)}</span>
          <button type="button" className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-white/15 px-3 font-semibold" onClick={() => setTool('select')}>
            <Check size={17} aria-hidden />
            {t('phone.done')}
          </button>
        </div>
      )}

      {item && !panel && !drawing && (
        <div className="absolute inset-x-2 bottom-2 z-30 rounded-3xl bg-white p-3 shadow-[0_-4px_24px_rgb(0_0_0/0.25)] dark:bg-neutral-900">
          <div className="mb-2 flex items-center gap-2 ps-1">
            <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h2>
            <button type="button" className="icon-btn h-10 w-10" aria-label={t('phone.close')} title={t('phone.close')} onClick={() => useMapStore.getState().select(null)}>
              <X size={20} aria-hidden />
            </button>
          </div>
          <Tiles
            items={[
              { id: 'style', icon: Palette, label: t('map.panel.style'), onClick: () => setPanel('style') },
              { id: 'zoom', icon: ZoomIn, label: t('phone.map.zoom'), onClick: zoomTo },
              { id: 'table', icon: Table2, label: t('map.table'), active: tableOpen, onClick: () => toggleTable() },
              {
                id: 'delete',
                icon: Trash2,
                label: t('phone.delete'),
                danger: true,
                onClick: () => {
                  useMapStore.getState().remove(item.uid);
                  useMapStore.getState().select(null);
                },
              },
            ]}
          />
        </div>
      )}

      {!item && !drawing && !panel && (
        <button
          type="button"
          className="absolute bottom-6 end-4 z-30 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-dark text-white shadow-[0_6px_18px_rgb(0_0_0/0.3)]"
          aria-label={t('phone.map.add')}
          title={t('phone.map.add')}
          onClick={() => setOpen(true)}
        >
          <Plus size={28} aria-hidden />
        </button>
      )}

      <Sheet open={open} title={t('phone.map.add')} onClose={() => setOpen(false)}>
        <SheetLabel>{t('phone.map.draw')}</SheetLabel>
        <Tiles items={TOOLS.map(([id, icon]) => ({ id, icon, label: t(`phone.map.tool.${id}`), onClick: then(() => setTool(id)) }))} />
        <SheetLabel>{t('phone.other')}</SheetLabel>
        <Tiles
          items={[
            { id: 'icons', icon: Shapes, label: t('map.icons'), onClick: then(() => pickMapIcon(t('map.icons'))) },
            { id: 'import', icon: Upload, label: t('map.import'), onClick: then(onImport) },
            { id: 'thematic', icon: ChartColumnBig, label: t('map.panel.thematic'), onClick: then(() => setPanel('thematic')) },
            { id: 'table', icon: Table2, label: t('map.table'), active: tableOpen, onClick: then(() => toggleTable()) },
            ...(onExport ? [{ id: 'export', icon: ImageDown, label: t('map.export-png'), onClick: then(onExport) }] : []),
          ]}
        />
      </Sheet>
    </>
  );
}
