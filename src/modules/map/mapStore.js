/**
 * State of the open map. `items` ([{ uid, feature }]) is the document: every change replaces
 * the array (and the changed feature objects), which makes undo a matter of keeping old arrays.
 */
import { create } from 'zustand';
import { useDocumentStore } from '../../core/documentStore';
import { item } from './model/geojson';

const MAX_HISTORY = 100;
const docDirty = () => useDocumentStore.getState().markDirty();
let markDirty = docDirty;
/** Where map changes are reported: the open document by default; a map being embedded passes its own. */
export const setMapChangeHandler = (fn) => {
  markDirty = fn || docDirty;
};

export const useMapStore = create((set, get) => ({
  root: { type: 'FeatureCollection' },
  items: [],
  compact: false,
  basemap: 'auto',
  thematic: null, // { attribute, mode, method, classes, palette }
  initialView: null, // { center: [lon, lat], zoom } from the file
  selected: null, // uid
  tool: 'select',
  panel: null, // 'style' | 'thematic' | null
  tableOpen: false,
  undoStack: [],
  redoStack: [],

  init({ root, items, eogis, compact }) {
    set({
      root,
      items,
      compact,
      basemap: eogis?.basemap || 'auto',
      thematic: eogis?.thematic || null,
      initialView: eogis?.view || null,
      selected: null,
      tool: 'select',
      panel: null,
      tableOpen: false,
      undoStack: [],
      redoStack: [],
    });
  },

  /** Replace the features, recording the previous state for undo. */
  commit(items) {
    const { undoStack } = get();
    set({ items, undoStack: [...undoStack, get().items].slice(-MAX_HISTORY), redoStack: [] });
    if (get().selected && !items.some((i) => i.uid === get().selected)) set({ selected: null });
    markDirty();
  },

  undo() {
    const { undoStack, redoStack, items } = get();
    if (!undoStack.length) return;
    set({ items: undoStack[undoStack.length - 1], undoStack: undoStack.slice(0, -1), redoStack: [...redoStack, items] });
    if (!get().items.some((i) => i.uid === get().selected)) set({ selected: null });
    markDirty();
  },

  redo() {
    const { undoStack, redoStack, items } = get();
    if (!redoStack.length) return;
    set({ items: redoStack[redoStack.length - 1], redoStack: redoStack.slice(0, -1), undoStack: [...undoStack, items] });
    markDirty();
  },

  add(features, { select = true } = {}) {
    const added = features.map((f) => (f.uid ? f : item(f)));
    get().commit([...get().items, ...added]);
    if (select && added.length === 1) set({ selected: added[0].uid, panel: get().panel || 'style' });
    return added;
  },

  /** fn(feature) → new feature object */
  update(uid, fn) {
    get().commit(get().items.map((i) => (i.uid === uid ? { uid, feature: fn(i.feature) } : i)));
  },

  /** Set (or remove, with undefined / '') properties of a feature. */
  setProps(uid, patch) {
    get().update(uid, (f) => {
      const properties = { ...(f.properties || {}) };
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === '') delete properties[k];
        else properties[k] = v;
      }
      return { ...f, properties };
    });
  },

  setGeometry(uid, geometry) {
    get().update(uid, (f) => ({ ...f, geometry }));
  },

  remove(uid) {
    get().commit(get().items.filter((i) => i.uid !== uid));
  },

  /** Attribute table: rename / delete / add a column on every feature. */
  renameAttribute(from, to) {
    if (!to || from === to) return;
    get().commit(
      get().items.map(({ uid, feature }) => {
        const props = feature.properties || {};
        if (!(from in props)) return { uid, feature };
        const next = {};
        for (const [k, v] of Object.entries(props)) next[k === from ? to : k] = v;
        return { uid, feature: { ...feature, properties: next } };
      })
    );
    if (get().thematic?.attribute === from) get().setThematic({ ...get().thematic, attribute: to });
  },

  deleteAttribute(name) {
    get().commit(
      get().items.map(({ uid, feature }) => {
        if (!feature.properties || !(name in feature.properties)) return { uid, feature };
        const { [name]: _, ...rest } = feature.properties;
        return { uid, feature: { ...feature, properties: rest } };
      })
    );
    if (get().thematic?.attribute === name) get().setThematic(null);
  },

  addAttribute(name) {
    if (!name) return;
    get().commit(
      get().items.map(({ uid, feature }) =>
        feature.properties && name in feature.properties ? { uid, feature } : { uid, feature: { ...feature, properties: { ...(feature.properties || {}), [name]: '' } } }
      )
    );
  },

  setBasemap(basemap) {
    set({ basemap });
    markDirty();
  },

  setThematic(thematic) {
    set({ thematic });
    markDirty();
  },

  select(uid) {
    set({ selected: uid });
  },

  setTool(tool) {
    set({ tool, selected: tool === 'select' ? get().selected : null });
  },

  setPanel(panel) {
    set({ panel });
  },

  toggleTable(open = !get().tableOpen) {
    set({ tableOpen: open });
  },
}));
