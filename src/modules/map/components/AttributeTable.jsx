import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, X, Pencil, Trash2 } from 'lucide-react';
import { useT } from '../../../i18n/I18nProvider';
import { PromptDialog } from '../../../ui/PromptDialog';
import { useMapStore } from '../mapStore';
import { attributeNames, geometryKind, toNumber } from '../model/geojson';
import { mapHandle } from '../mapHandle';

const ROW = 28;
const COL_W = 150;

const show = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

/** Value typed in a cell: numbers stay numbers when the column holds numbers. */
function parseInput(text, before) {
  if (text === '') return undefined;
  const n = toNumber(text);
  if (n != null && (typeof before === 'number' || before == null || before === '')) return n;
  if (typeof before === 'boolean' && /^(true|false)$/i.test(text)) return text.toLowerCase() === 'true';
  return text;
}

function zoomTo(uid) {
  const f = mapHandle.ctx?.byUid.get(uid);
  const view = mapHandle.map?.getView();
  if (f && view) view.fit(f.getGeometry().getExtent(), { maxZoom: 17, duration: 300, padding: [60, 60, 60, 60] });
}

export function AttributeTable() {
  const { t } = useT();
  const { items, selected, select, setProps, toggleTable, renameAttribute, deleteAttribute, addAttribute } = useMapStore();
  const names = useMemo(() => attributeNames(items), [items]);
  const bodyRef = useRef(null);
  const [scroll, setScroll] = useState({ top: 0, h: 200 });
  const [editing, setEditing] = useState(null); // { uid, name, value }
  const [prompt, setPrompt] = useState(null); // { kind: 'add' | 'rename', name }

  useEffect(() => {
    const el = bodyRef.current;
    const update = () => setScroll({ top: el.scrollTop, h: el.clientHeight });
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, []);

  // Keep the selected row visible.
  useEffect(() => {
    const i = items.findIndex((it) => it.uid === selected);
    const el = bodyRef.current;
    if (i < 0 || !el) return;
    if (i * ROW < el.scrollTop) el.scrollTop = i * ROW;
    else if ((i + 1) * ROW > el.scrollTop + el.clientHeight) el.scrollTop = (i + 1) * ROW - el.clientHeight;
  }, [selected, items]);

  const first = Math.max(0, Math.floor(scroll.top / ROW) - 5);
  const last = Math.min(items.length, Math.ceil((scroll.top + scroll.h) / ROW) + 5);
  const width = 56 + 80 + names.length * COL_W;

  const commit = () => {
    if (!editing) return;
    const it = items.find((i) => i.uid === editing.uid);
    const before = it?.feature.properties?.[editing.name];
    if (it && editing.value !== show(before)) setProps(editing.uid, { [editing.name]: parseInput(editing.value, before) });
    setEditing(null);
  };

  return (
    <section className="no-print flex h-64 shrink-0 flex-col border-t border-neutral-200 dark:border-neutral-800" aria-label={t('map.table')}>
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-neutral-200 px-3 text-sm dark:border-neutral-800">
        <h2 className="font-semibold">{t('map.table')}</h2>
        <span className="text-xs muted">{t('map.table.count', { n: items.length })}</span>
        <button type="button" className="btn-ghost ms-2 h-7 px-2 py-0 text-xs" onClick={() => setPrompt({ kind: 'add', name: '' })}>
          <Plus size={14} aria-hidden />
          {t('map.table.add-column')}
        </button>
        <button type="button" className="icon-btn ms-auto h-7 w-7" aria-label={t('map.panel.close')} title={t('map.panel.close')} onClick={() => toggleTable(false)}>
          <X size={15} />
        </button>
      </div>
      <div ref={bodyRef} className="attr-table relative min-h-0 flex-1 overflow-auto text-sm">
        <div style={{ width, minWidth: '100%' }}>
          <div className="attr-head sticky top-0 z-10 flex" style={{ height: ROW }}>
            <div className="attr-cell w-14 shrink-0">#</div>
            <div className="attr-cell w-20 shrink-0">{t('map.table.type')}</div>
            {names.map((n) => (
              <div key={n} className="attr-cell group shrink-0 font-semibold" style={{ width: COL_W }} title={n}>
                <span className="truncate">{n}</span>
                <span className="ms-auto hidden gap-0.5 group-hover:flex group-focus-within:flex">
                  <button type="button" className="icon-btn h-5 w-5" aria-label={t('map.table.rename', { name: n })} title={t('map.table.rename', { name: n })} onClick={() => setPrompt({ kind: 'rename', name: n })}>
                    <Pencil size={11} />
                  </button>
                  <button type="button" className="icon-btn h-5 w-5" aria-label={t('map.table.delete-column', { name: n })} title={t('map.table.delete-column', { name: n })} onClick={() => deleteAttribute(n)}>
                    <Trash2 size={11} />
                  </button>
                </span>
              </div>
            ))}
          </div>
          <div className="relative" style={{ height: items.length * ROW }}>
            {items.slice(first, last).map(({ uid, feature }, k) => {
              const i = first + k;
              const props = feature.properties || {};
              return (
                <div
                  key={uid}
                  className={`attr-row absolute flex ${uid === selected ? 'is-selected' : ''}`}
                  style={{ top: i * ROW, height: ROW, width: '100%' }}
                  onClick={() => {
                    select(uid);
                    zoomTo(uid);
                  }}
                >
                  <div className="attr-cell w-14 shrink-0 muted">{i + 1}</div>
                  <div className="attr-cell w-20 shrink-0 muted">{t(props['eogis-text'] === true ? 'map.kind.text' : `map.kind.${geometryKind(feature.geometry)}`)}</div>
                  {names.map((n) =>
                    editing?.uid === uid && editing.name === n ? (
                      <input
                        key={n}
                        autoFocus
                        value={editing.value}
                        onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                        onBlur={commit}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commit();
                          if (e.key === 'Escape') setEditing(null);
                          e.stopPropagation();
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="attr-input shrink-0"
                        style={{ width: COL_W }}
                      />
                    ) : (
                      <div
                        key={n}
                        className={`attr-cell shrink-0 ${typeof props[n] === 'number' ? 'justify-end tabular-nums' : ''}`}
                        style={{ width: COL_W }}
                        title={show(props[n])}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditing({ uid, name: n, value: show(props[n]) });
                        }}
                      >
                        <span className="truncate">{show(props[n])}</span>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>
        {items.length === 0 && <p className="p-4 text-sm muted">{t('map.table.empty')}</p>}
      </div>
      <PromptDialog
        open={!!prompt}
        title={t(prompt?.kind === 'rename' ? 'map.table.rename-title' : 'map.table.add-column')}
        label={t('map.table.column-name')}
        initialValue={prompt?.name || ''}
        confirmLabel={t('file.confirm')}
        cancelLabel={t('file.cancel')}
        onCancel={() => setPrompt(null)}
        onConfirm={(name) => {
          if (prompt.kind === 'rename') renameAttribute(prompt.name, name);
          else addAttribute(name);
          setPrompt(null);
        }}
      />
    </section>
  );
}
