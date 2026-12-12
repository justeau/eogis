import { useEffect, useState } from 'react';
import { Image as ImageIcon, Shapes, Trash2, X } from 'lucide-react';
import { openMedia, useMediaStore } from '../../media/mediaStore';
import { svgDataUrl } from '../../media/library';
import { framedThumbnail } from '../../media/photos';
import { useT } from '../../../i18n/I18nProvider';
import { useMapStore } from '../mapStore';
import { DEFAULTS, SWATCHES, resolveStyle } from '../model/simplestyle';
import { geometryKind } from '../model/geojson';
import { mapHandle } from '../mapHandle';
import { areaOf, formatArea, formatLength, lengthOf } from '../model/measure';
import { iconName } from '../mapIcons';

/** Preview of a library icon (currentColor = marker colour). */
const iconPreview = (svg, color) => svgDataUrl(svg.replace(/currentColor/g, color));

/** Text field that commits on blur / Enter (one undo step per edit, not per key). */
function Field({ label, value, onCommit, multiline = false }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const Tag = multiline ? 'textarea' : 'input';
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium muted">{label}</span>
      <Tag
        value={v}
        rows={multiline ? 3 : undefined}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v !== value && onCommit(v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !multiline) e.currentTarget.blur();
          if (e.key === 'Escape') setV(value);
        }}
        className="w-full rounded-md border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-700"
      />
    </label>
  );
}

function Swatches({ label, value, onPick }) {
  const { t } = useT();
  return (
    <div>
      <span className="mb-1 block text-xs font-medium muted">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            aria-label={`${label} ${c}`}
            aria-pressed={value === c}
            onClick={() => onPick(c)}
            className={`swatch h-6 w-6 rounded-full border-2 ${value === c ? 'border-neutral-900 dark:border-white' : 'border-transparent'}`}
            style={{ background: c }}
          />
        ))}
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} aria-label={t('map.style.custom-color')} title={t('map.style.custom-color')} className="h-6 w-8 cursor-pointer rounded-sm border-0 bg-transparent p-0" />
      </div>
    </div>
  );
}

function Range({ label, value, min, max, step, format, onCommit }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <label className="block">
      <span className="mb-1 flex justify-between text-xs font-medium muted">
        {label}
        <span>{format ? format(v) : v}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => setV(Number(e.target.value))} onPointerUp={() => v !== value && onCommit(v)} onKeyUp={() => v !== value && onCommit(v)} className="w-full accent-mod-map" />
    </label>
  );
}

export function StylePanel() {
  const { t, language } = useT();
  const { items, selected, setProps, remove, setPanel } = useMapStore();
  const it = items.find((i) => i.uid === selected);

  if (!it) {
    return (
      <PanelFrame title={t('map.panel.style')} onClose={() => setPanel(null)}>
        <p className="text-sm muted">{t('map.style.none')}</p>
      </PanelFrame>
    );
  }
  const { feature, uid } = it;
  const props = feature.properties || {};
  const s = resolveStyle(props);
  const kind = geometryKind(feature.geometry);
  const isText = props['eogis-text'] === true;
  const set = (patch) => setProps(uid, patch);
  const pct = (v) => `${Math.round(v * 100)} %`;

  const geom = mapHandle.ctx?.byUid.get(uid)?.getGeometry();
  const size = geom && (kind === 'line' ? formatLength(lengthOf(geom), language) : kind === 'polygon' ? formatArea(areaOf(geom), language) : null);

  return (
    <PanelFrame title={t(isText ? 'map.kind.text' : `map.kind.${kind}`)} onClose={() => setPanel(null)}>
      <div className="space-y-4">
        <Field label={t(isText ? 'map.style.text' : 'map.style.title')} value={s.title} onCommit={(v) => set({ title: v })} />
        {!isText && <Field label={t('map.style.description')} value={props.description == null ? '' : String(props.description)} multiline onCommit={(v) => set({ description: v })} />}
        {!isText && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={s.label} onChange={(e) => set({ 'eogis-label': e.target.checked ? true : undefined })} className="accent-mod-map" />
            {t('map.style.show-label')}
          </label>
        )}
        {kind === 'point' && (
          <>
            <Swatches label={t(isText ? 'map.style.text-color' : 'map.style.color')} value={s.markerColor} onPick={(c) => set({ 'marker-color': c })} />
            {!isText && (
              <>
                <div>
                  <span className="mb-1 block text-xs font-medium muted">{t('map.style.size')}</span>
                  <div className="flex gap-1" role="radiogroup">
                    {['small', 'medium', 'large'].map((k) => (
                      <button key={k} type="button" role="radio" aria-checked={s.markerSize === k} onClick={() => set({ 'marker-size': k })} className={`btn-ghost h-7 px-2 py-0 text-xs ${s.markerSize === k ? 'bg-neutral-200 dark:bg-neutral-700' : ''}`}>
                        {t(`map.style.size.${k}`)}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="mb-1 block text-xs font-medium muted">{t('map.style.icon')}</span>
                  <div className="flex items-center gap-2">
                    {s.icon && <img src={iconPreview(s.icon, s.markerColor)} alt="" className="h-8 w-8 rounded-full border-2 bg-white p-1" style={{ borderColor: s.markerColor }} />}
                    <button
                      type="button"
                      className="btn-outline h-8 px-2 py-0 text-xs"
                      onClick={() =>
                        openMedia(
                          (m) => {
                            set({ 'eogis-icon': m.template, 'eogis-icon-name': iconName(m), 'marker-symbol': undefined });
                            useMediaStore.getState().close();
                          },
                          { sets: ['icons', 'emoji', 'color'], title: t('map.style.icon-pick'), sizes: false }
                        )
                      }
                    >
                      <Shapes size={14} aria-hidden />
                      {t(s.icon ? 'map.style.icon-change' : 'map.style.icon-pick')}
                    </button>
                    {s.icon && (
                      <button type="button" className="icon-btn h-8 w-8" aria-label={t('map.style.icon-remove')} title={t('map.style.icon-remove')} onClick={() => set({ 'eogis-icon': undefined, 'eogis-icon-name': undefined })}>
                        <X size={14} aria-hidden />
                      </button>
                    )}
                  </div>
                </div>
                {!s.icon && <Field label={t('map.style.symbol')} value={s.markerSymbol} onCommit={(v) => set({ 'marker-symbol': [...v].slice(0, 2).join('') })} />}
                <div>
                  <span className="mb-1 block text-xs font-medium muted">{t('map.style.photo')}</span>
                  {s.photo && (
                    <figure className="mb-2">
                      <img src={s.photo} alt={s.photoCredit} className="w-full rounded-md" />
                      {s.photoCredit && (
                        <figcaption className="muted mt-1 text-[11px]">
                          {s.photoLink ? (
                            <a href={s.photoLink} target="_blank" rel="noopener noreferrer" className="underline">
                              {s.photoCredit}
                            </a>
                          ) : (
                            s.photoCredit
                          )}
                        </figcaption>
                      )}
                    </figure>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="btn-outline h-8 px-2 py-0 text-xs"
                      onClick={() =>
                        openMedia(
                          async (m) => {
                            useMediaStore.getState().close();
                            set({ 'eogis-photo': await framedThumbnail(m.src), 'eogis-photo-credit': m.credit, 'eogis-photo-link': m.link });
                          },
                          { sets: ['photos'], title: t('map.style.photo-pick'), sizes: false, caption: false }
                        )
                      }
                    >
                      <ImageIcon size={14} aria-hidden />
                      {t(s.photo ? 'map.style.photo-change' : 'map.style.photo-pick')}
                    </button>
                    {s.photo && (
                      <button
                        type="button"
                        className="icon-btn h-8 w-8"
                        aria-label={t('map.style.photo-remove')}
                        title={t('map.style.photo-remove')}
                        onClick={() => set({ 'eogis-photo': undefined, 'eogis-photo-credit': undefined, 'eogis-photo-link': undefined, 'eogis-photo-show': undefined })}
                      >
                        <X size={14} aria-hidden />
                      </button>
                    )}
                  </div>
                  {s.photo && (
                    <label className="mt-2 flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={s.photoShow} onChange={(e) => set({ 'eogis-photo-show': e.target.checked ? true : undefined })} className="accent-mod-map" />
                      {t('map.style.photo-show')}
                    </label>
                  )}
                </div>
              </>
            )}
          </>
        )}
        {kind !== 'point' && (
          <>
            <Swatches label={t('map.style.stroke')} value={s.stroke} onPick={(c) => set({ stroke: c, ...(kind === 'polygon' && !props.fill ? { fill: c } : {}) })} />
            <Range label={t('map.style.stroke-width')} value={s.strokeWidth} min={0} max={12} step={1} format={(v) => `${v} px`} onCommit={(v) => set({ 'stroke-width': v })} />
          </>
        )}
        {kind === 'polygon' && (
          <>
            <Swatches label={t('map.style.fill')} value={s.fill} onPick={(c) => set({ fill: c })} />
            <Range label={t('map.style.fill-opacity')} value={s.fillOpacity} min={0} max={1} step={0.05} format={pct} onCommit={(v) => set({ 'fill-opacity': v })} />
          </>
        )}
        {size && (
          <p className="text-sm">
            <span className="muted">{t(kind === 'line' ? 'map.style.length' : 'map.style.area')} : </span>
            {size}
          </p>
        )}
        <div className="flex gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <button type="button" className="btn-ghost text-xs" onClick={() => set({ 'marker-color': undefined, 'marker-size': undefined, 'marker-symbol': undefined, 'eogis-icon': undefined, 'eogis-icon-name': undefined, stroke: undefined, 'stroke-width': undefined, 'stroke-opacity': undefined, fill: undefined, 'fill-opacity': undefined })}>
            {t('map.style.reset')}
          </button>
          <button type="button" className="btn-ghost ms-auto text-xs text-red-600" onClick={() => remove(uid)}>
            <Trash2 size={14} aria-hidden />
            {t('map.style.delete')}
          </button>
        </div>
      </div>
    </PanelFrame>
  );
}

export function PanelFrame({ title, onClose, children }) {
  const { t } = useT();
  return (
    <aside className="no-print flex w-72 shrink-0 flex-col border-s border-neutral-200 dark:border-neutral-800 max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:h-[55%] max-md:w-auto max-md:rounded-t-2xl max-md:border-s-0 max-md:border-t max-md:bg-white max-md:shadow-[0_-6px_20px_rgb(0_0_0/0.15)] max-md:dark:bg-neutral-950" aria-label={title}>
      <div className="flex h-10 items-center border-b border-neutral-200 px-3 dark:border-neutral-800">
        <h2 className="text-sm font-semibold">{title}</h2>
        <button type="button" className="icon-btn ms-auto h-7 w-7" aria-label={t('map.panel.close')} title={t('map.panel.close')} onClick={onClose}>
          <X size={15} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
    </aside>
  );
}

export { DEFAULTS };
