import { useT } from '../../../i18n/I18nProvider';
import { useMapStore } from '../mapStore';
import { numericAttributes } from '../model/geojson';
import { METHODS, PALETTES, paletteColors } from '../model/thematic';
import { PanelFrame } from './StylePanel';

const SELECT = 'w-full rounded-md border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-700';

export function ThematicPanel() {
  const { t } = useT();
  const { items, thematic, setThematic, setPanel } = useMapStore();
  const numeric = numericAttributes(items);
  const settings = thematic || { attribute: '', mode: 'choropleth', method: 'quantiles', classes: 5, palette: 'blues' };
  const update = (patch) => {
    const next = { ...settings, ...patch };
    setThematic(next.attribute ? next : null);
  };

  return (
    <PanelFrame title={t('map.panel.thematic')} onClose={() => setPanel(null)}>
      {numeric.length === 0 ? (
        <p className="text-sm muted">{t('map.thematic.no-numbers')}</p>
      ) : (
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium muted">{t('map.thematic.attribute')}</span>
            <select value={settings.attribute} onChange={(e) => update({ attribute: e.target.value })} className={SELECT}>
              <option value="">{t('map.thematic.off')}</option>
              {numeric.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {settings.attribute && (
            <>
              <div>
                <span className="mb-1 block text-xs font-medium muted">{t('map.thematic.mode')}</span>
                <div className="flex gap-1" role="radiogroup">
                  {['choropleth', 'proportional'].map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={settings.mode === m} onClick={() => update({ mode: m })} className={`btn-ghost h-8 flex-1 px-2 py-0 text-xs ${settings.mode === m ? 'bg-neutral-200 dark:bg-neutral-700' : ''}`}>
                      {t(`map.thematic.mode.${m}`)}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs muted">{t(`map.thematic.mode.${settings.mode}.hint`)}</p>
              </div>
              {settings.mode === 'choropleth' && (
                <>
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium muted">{t('map.thematic.method')}</span>
                    <select value={settings.method} onChange={(e) => update({ method: e.target.value })} className={SELECT}>
                      {METHODS.map((m) => (
                        <option key={m} value={m}>
                          {t(`map.thematic.method.${m}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium muted">{t('map.thematic.classes')}</span>
                    <select value={settings.classes} onChange={(e) => update({ classes: Number(e.target.value) })} className={SELECT}>
                      {[3, 4, 5, 6, 7].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div>
                    <span className="mb-1 block text-xs font-medium muted">{t('map.thematic.palette')}</span>
                    <div className="grid grid-cols-2 gap-1.5" role="radiogroup">
                      {Object.keys(PALETTES).map((id) => (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={settings.palette === id}
                          aria-label={t(`map.thematic.palette.${id}`)}
                          title={t(`map.thematic.palette.${id}`)}
                          onClick={() => update({ palette: id })}
                          className={`flex h-6 overflow-hidden rounded-sm border-2 ${settings.palette === id ? 'border-neutral-900 dark:border-white' : 'border-transparent'}`}
                        >
                          {paletteColors(id, 5).map((c) => (
                            <span key={c} className="flex-1" style={{ background: c }} />
                          ))}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
          <p className="border-t border-neutral-200 pt-3 text-xs muted dark:border-neutral-800">{t('map.thematic.note')}</p>
        </div>
      )}
    </PanelFrame>
  );
}
