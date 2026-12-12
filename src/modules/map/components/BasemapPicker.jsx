import { useEffect, useRef, useState } from 'react';
import { Layers, Check } from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { useAnchor } from '../../../ui/useAnchor';
import { useMapStore } from '../mapStore';
import { BASEMAP_ORDER, BASEMAPS } from '../basemaps';

const GROUPS = ['plan', 'themes', 'france', 'imagery', 'none'];

/** phone: a round floating button. */
export function BasemapPicker({ phone = false }) {
  const { t } = useT();
  const basemap = useMapStore((s) => s.basemap);
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const buttonRef = useRef(null);
  const pos = useAnchor(buttonRef, open, { align: 'end', onClose: () => setOpen(false) });

  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => !root.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    root.current.querySelector('[role=menuitemradio][aria-checked=true]')?.focus();
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className={phone ? 'flex h-12 w-12 items-center justify-center rounded-full bg-white text-neutral-700 shadow-[0_2px_8px_rgb(0_0_0/0.25)] dark:bg-neutral-900 dark:text-neutral-200' : 'btn-ghost h-8 shrink-0 px-2 py-0'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={phone ? t('map.basemap') : undefined}
        onClick={() => setOpen(!open)}
        title={t('map.basemap')}
      >
        <Layers size={phone ? 21 : 16} aria-hidden />
        {!phone && <span className="hidden lg:inline">{t(`map.basemap.${basemap}`)}</span>}
      </button>
      {open && (
        <div role="menu" className={phone ? 'surface z-50 max-h-[70dvh] w-72 overflow-y-auto py-1 shadow-xl' : 'surface z-50 w-72 py-1 shadow-xl'} style={pos || { position: 'fixed', visibility: 'hidden' }}>
          {GROUPS.map((g) => (
            <div key={g} role="group" aria-label={t(`map.basemap-group.${g}`)}>
              {g !== 'plan' && <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />}
              {g !== 'none' && <p className="px-3 pb-0.5 pt-1 text-[11px] font-semibold uppercase tracking-wide muted">{t(`map.basemap-group.${g}`)}</p>}
              {BASEMAP_ORDER.filter((id) => BASEMAPS[id].group === g).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={basemap === id}
                  onClick={() => {
                    useMapStore.getState().setBasemap(id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-neutral-100 focus:bg-neutral-100 focus:outline-hidden dark:hover:bg-neutral-800 dark:focus:bg-neutral-800"
                >
                  <Check size={14} className={basemap === id ? '' : 'invisible'} aria-hidden />
                  <span className="flex-1">{t(`map.basemap.${id}`)}</span>
                </button>
              ))}
            </div>
          ))}
          <p className="border-t border-neutral-200 px-3 pt-1.5 text-[11px] muted dark:border-neutral-800">{t('map.basemap.note')}</p>
        </div>
      )}
    </div>
  );
}
