import { Undo2, Redo2, MousePointer2, MapPin, Spline, Pentagon, Type, Ruler, SquareDashed, Palette, ChartColumnBig, Table2, Upload, ImageDown, Maximize, Shapes } from 'lucide-react';
import { pickMapIcon } from '../mapIcons';
import { useT } from '../../../i18n/I18nProvider';
import { useMapStore } from '../mapStore';
import { SearchBox } from './SearchBox';
import { BasemapPicker } from './BasemapPicker';
import { More, ToolbarFrame } from '../../../ui/PhoneToolbar';

function Btn({ icon: Icon, label, active, disabled, onClick }) {
  return (
    <button
      type="button"
      className={`icon-btn h-8 w-8 shrink-0 ${active ? 'bg-neutral-200 text-neutral-900 dark:bg-neutral-700 dark:text-white' : ''}`}
      aria-label={label}
      title={label}
      aria-pressed={active ?? undefined}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={17} />
    </button>
  );
}

const Sep = () => <span className="mx-1 h-5 shrink-0 border-s border-neutral-200 dark:border-neutral-700" aria-hidden />;

/** floating (phones): over the bottom of the map, above its attribution. */
export function MapToolbar({ onImport, onExport, onFit, floating = false }) {
  const { t } = useT();
  const { tool, setTool, undoStack, redoStack, undo, redo, panel, setPanel, tableOpen, toggleTable, items } = useMapStore();
  const toolBtn = (id, icon, key) => <Btn icon={icon} label={t(key)} active={tool === id} onClick={() => setTool(tool === id && id !== 'select' ? 'select' : id)} />;
  const togglePanel = (p) => setPanel(panel === p ? null : p);

  return (
    <ToolbarFrame
      className={
        floating
          ? 'toolbar-floating no-print absolute inset-x-2 bottom-7 z-30 flex items-center gap-0.5 overflow-x-auto border-neutral-200 px-1 dark:border-neutral-800'
          : 'no-print flex h-11 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-neutral-200 px-2 dark:border-neutral-800'
      }
    >
      <Btn icon={Undo2} label={`${t('doc.undo')} (Ctrl+Z)`} disabled={!undoStack.length} onClick={undo} />
      <Btn icon={Redo2} label={`${t('doc.redo')} (Ctrl+Y)`} disabled={!redoStack.length} onClick={redo} />
      <Sep />
      {toolBtn('select', MousePointer2, 'map.tool.select')}
      {toolBtn('point', MapPin, 'map.tool.point')}
      {toolBtn('line', Spline, 'map.tool.line')}
      {toolBtn('polygon', Pentagon, 'map.tool.polygon')}
      {toolBtn('text', Type, 'map.tool.text')}
      <More>
        <Sep />
        {toolBtn('measure-line', Ruler, 'map.tool.measure-line')}
        {toolBtn('measure-area', SquareDashed, 'map.tool.measure-area')}
      </More>
      <Sep />
      <More>
        <Btn icon={Shapes} label={t('map.icons')} onClick={() => pickMapIcon(t('map.icons'))} />
      </More>
      <Btn icon={Palette} label={t('map.panel.style')} active={panel === 'style'} onClick={() => togglePanel('style')} />
      <More>
        <Btn icon={ChartColumnBig} label={t('map.panel.thematic')} active={panel === 'thematic'} onClick={() => togglePanel('thematic')} />
      </More>
      <Btn icon={Table2} label={t('map.table')} active={tableOpen} onClick={() => toggleTable()} />
      <More>
        <Sep />
        <Btn icon={Upload} label={t('map.import')} onClick={onImport} />
        {onExport && <Btn icon={ImageDown} label={t('map.export-png')} onClick={onExport} />}
        <Btn icon={Maximize} label={t('map.fit')} disabled={!items.length} onClick={onFit} />
        <span className="ms-auto" />
        <SearchBox />
      </More>
      <BasemapPicker />
    </ToolbarFrame>
  );
}
