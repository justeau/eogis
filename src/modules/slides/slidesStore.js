/**
 * State of the open presentation: the deck (immutable updates), the current slide, the
 * selected objects, the object whose text is being edited, and the undo history.
 *
 * Every change goes through `commit` (one undo step) or `live` + `commitFrom` (a drag:
 * many updates, one undo step). While `masterMode` is on, object operations apply to the
 * master of the current slide instead of the slide.
 */
import { create } from 'zustand';
import { useDocumentStore } from '../../core/documentStore';
import { applyTheme, bounds, cloneObject, groupObject, masterOf, moveObject, newId, newSlide, resizeDeck, slideId, unionBounds } from './model/deck';

const markDirty = () => useDocumentStore.getState().markDirty();
const HISTORY = 100;
let lastKey = null;
let lastAt = 0;

/** Maps objects (inside groups too) with fn(o) → o' | null (removed). */
export function mapObjects(list, fn) {
  const out = [];
  for (const o of list) {
    let r = fn(o);
    if (r === o && o.type === 'group') {
      const children = mapObjects(o.children, fn);
      const changed = children.length !== o.children.length || children.some((c, i) => c !== o.children[i]);
      if (changed) r = children.length ? { ...o, children, ...unionBounds(children) } : null;
    }
    if (r) out.push(r);
  }
  return out;
}

/** Object with this id (top level or inside a group). */
export function findObject(list, id) {
  for (const o of list) {
    if (o.id === id) return o;
    if (o.type === 'group') {
      const f = findObject(o.children, id);
      if (f) return f;
    }
  }
  return null;
}

export const useSlidesStore = create((set, get) => ({
  deck: null,
  current: 0,
  sel: [], // selected object ids (top level of the edited list)
  editing: null, // id of the object whose text (or table cells) is edited
  masterMode: false,
  textEditor: null, // TipTap editor of the text being edited (toolbar)
  past: [],
  future: [],
  presenting: null, // { index, from } while presenting
  dialog: null, // { type: 'background' | 'chart', id? }
  clipboard: null,

  init(deck) {
    set({ deck, current: 0, sel: [], editing: null, masterMode: false, past: [], future: [], presenting: null, dialog: null });
  },

  // ---- History ----
  /** Applies fn(deck) → deck as one undo step (`key`: consecutive edits with the same key merge). */
  commit(fn, key = null) {
    const before = get().deck;
    const next = fn(before);
    if (!next || next === before) return;
    const now = Date.now();
    const merge = key && key === lastKey && now - lastAt < 1500;
    lastKey = key;
    lastAt = now;
    set({ deck: next, past: merge ? get().past : [...get().past, { deck: before, current: get().current, masterMode: get().masterMode }].slice(-HISTORY), future: [] });
    markDirty();
  },
  /** Change shown at once, recorded later with commitFrom (drags). */
  live(fn) {
    set({ deck: fn(get().deck) });
  },
  commitFrom(before) {
    if (before === get().deck) return;
    lastKey = null;
    set({ past: [...get().past, { deck: before, current: get().current, masterMode: get().masterMode }].slice(-HISTORY), future: [] });
    markDirty();
  },
  undo() {
    const { past, deck, current, masterMode } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    lastKey = null;
    set({ deck: prev.deck, past: past.slice(0, -1), future: [...get().future, { deck, current, masterMode }], current: Math.min(prev.current, prev.deck.slides.length - 1), masterMode: prev.masterMode, sel: [], editing: null, textEditor: null });
    markDirty();
  },
  redo() {
    const { future, deck, current, masterMode } = get();
    if (!future.length) return;
    const next = future[future.length - 1];
    lastKey = null;
    set({ deck: next.deck, future: future.slice(0, -1), past: [...get().past, { deck, current, masterMode }], current: Math.min(next.current, next.deck.slides.length - 1), masterMode: next.masterMode, sel: [], editing: null, textEditor: null });
    markDirty();
  },

  // ---- Edited list: the slide's objects, or its master's ----
  slide() {
    const { deck, current } = get();
    return deck.slides[current];
  },
  objects() {
    const { deck, masterMode } = get();
    const slide = get().slide();
    return masterMode ? masterOf(deck, slide).objects : slide.objects;
  },
  /** deck with the edited list replaced by fn(list). */
  withObjects(deck, fn) {
    const { current, masterMode } = get();
    const slide = deck.slides[current];
    if (masterMode) {
      const m = masterOf(deck, slide);
      return { ...deck, masters: deck.masters.map((x) => (x === m ? { ...m, objects: fn(m.objects) } : x)) };
    }
    return { ...deck, slides: deck.slides.map((s, i) => (i === current ? { ...s, objects: fn(s.objects) } : s)) };
  },
  editObjects(fn, key) {
    get().commit((d) => get().withObjects(d, fn), key);
  },
  /** Patch of one object (by id, inside groups too). */
  updateObject(id, patch, key) {
    get().editObjects((list) => mapObjects(list, (o) => (o.id === id ? { ...o, ...(typeof patch === 'function' ? patch(o) : patch) } : o)), key);
  },
  /** patch(o) → partial object (or null: unchanged) for every selected object; groups pass it to their children. */
  updateSelected(patch, key) {
    const ids = new Set(get().sel);
    const apply = (o) => {
      if (o.type === 'group') return { ...o, children: o.children.map(apply) };
      const p = typeof patch === 'function' ? patch(o) : patch;
      return p ? { ...o, ...p } : o;
    };
    get().editObjects((list) => list.map((o) => (ids.has(o.id) ? apply(o) : o)), key);
  },

  // ---- Selection ----
  select(ids, { add = false } = {}) {
    const cur = get().sel;
    let sel = ids;
    if (add) sel = ids.length === 1 && cur.includes(ids[0]) ? cur.filter((x) => x !== ids[0]) : [...new Set([...cur, ...ids])];
    const editing = get().editing && sel.includes(get().editing) ? get().editing : null;
    set({ sel, editing, textEditor: editing ? get().textEditor : null });
  },
  selectAll() {
    set({ sel: get().objects().map((o) => o.id), editing: null, textEditor: null });
  },
  selected() {
    const ids = new Set(get().sel);
    return get().objects().filter((o) => ids.has(o.id));
  },
  startEditing(id) {
    set({ sel: [id], editing: id });
  },
  stopEditing() {
    set({ editing: null, textEditor: null });
  },

  // ---- Objects ----
  addObjects(objs) {
    get().editObjects((list) => [...list, ...objs]);
    set({ sel: objs.map((o) => o.id), editing: null, textEditor: null });
  },
  removeSelected() {
    const ids = new Set(get().sel);
    if (!ids.size) return;
    get().editObjects((list) => list.filter((o) => !ids.has(o.id)));
    set({ sel: [], editing: null, textEditor: null });
  },
  nudge(dx, dy) {
    const ids = new Set(get().sel);
    if (!ids.size) return;
    get().editObjects((list) => list.map((o) => (ids.has(o.id) ? moveObject(o, dx, dy) : o)), 'nudge');
  },
  /** front | back | forward | backward */
  arrange(op) {
    const ids = new Set(get().sel);
    if (!ids.size) return;
    get().editObjects((list) => {
      const inSel = list.filter((o) => ids.has(o.id));
      const rest = list.filter((o) => !ids.has(o.id));
      if (op === 'front') return [...rest, ...inSel];
      if (op === 'back') return [...inSel, ...rest];
      const out = [...list];
      const order = op === 'forward' ? [...out.keys()].reverse() : [...out.keys()];
      for (const i of order) {
        if (!ids.has(out[i].id)) continue;
        const j = op === 'forward' ? i + 1 : i - 1;
        if (j < 0 || j >= out.length || ids.has(out[j].id)) continue;
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    });
  },
  /** left | center | right | top | middle | bottom: to the selection's box, or the slide for one object. */
  align(op, slideBox) {
    const sel = get().selected();
    if (!sel.length) return;
    const box = sel.length === 1 ? slideBox : unionBounds(sel);
    const ids = new Set(get().sel);
    get().editObjects((list) =>
      list.map((o) => {
        if (!ids.has(o.id)) return o;
        const b = bounds(o);
        const dx = { left: box.x - b.x, center: box.x + box.w / 2 - (b.x + b.w / 2), right: box.x + box.w - (b.x + b.w) }[op] ?? 0;
        const dy = { top: box.y - b.y, middle: box.y + box.h / 2 - (b.y + b.h / 2), bottom: box.y + box.h - (b.y + b.h) }[op] ?? 0;
        return moveObject(o, Math.round(dx), Math.round(dy));
      })
    );
  },
  /** Equal gaps between three or more objects: 'h' | 'v'. */
  distribute(axis) {
    const sel = get().selected();
    if (sel.length < 3) return;
    const [p, s] = axis === 'h' ? ['x', 'w'] : ['y', 'h'];
    const items = sel.map((o) => ({ o, b: bounds(o) })).sort((a, b) => a.b[p] - b.b[p]);
    const first = items[0].b;
    const last = items[items.length - 1].b;
    const total = items.reduce((sum, it) => sum + it.b[s], 0);
    const gap = (last[p] + last[s] - first[p] - total) / (items.length - 1);
    let pos = first[p];
    const moves = new Map();
    for (const it of items) {
      const d = Math.round(pos - it.b[p]);
      moves.set(it.o.id, axis === 'h' ? [d, 0] : [0, d]);
      pos += it.b[s] + gap;
    }
    get().editObjects((list) => list.map((o) => (moves.has(o.id) ? moveObject(o, ...moves.get(o.id)) : o)));
  },
  group() {
    const ids = new Set(get().sel);
    if (ids.size < 2) return;
    const list = get().objects();
    const g = groupObject(list.filter((o) => ids.has(o.id)));
    // The group takes the place of its top-most member.
    let last = -1;
    list.forEach((o, i) => {
      if (ids.has(o.id)) last = i;
    });
    get().editObjects((l) => l.flatMap((o, i) => (i === last ? [g] : ids.has(o.id) ? [] : [o])));
    set({ sel: [g.id] });
  },
  ungroup() {
    const groups = get().selected().filter((o) => o.type === 'group');
    if (!groups.length) return;
    const ids = new Set(groups.map((g) => g.id));
    get().editObjects((list) => list.flatMap((o) => (ids.has(o.id) ? o.children : [o])));
    set({ sel: groups.flatMap((g) => g.children.map((c) => c.id)) });
  },
  copy() {
    const sel = get().selected();
    if (sel.length) set({ clipboard: structuredClone(sel) });
    return sel.length > 0;
  },
  cut() {
    if (get().copy()) get().removeSelected();
  },
  paste() {
    const clip = get().clipboard;
    if (!clip?.length) return false;
    const objs = clip.map((o) => moveObject(cloneObject(o), 20, 20));
    set({ clipboard: objs.map((o) => structuredClone(o)) });
    get().addObjects(objs);
    return true;
  },
  duplicateSelected() {
    const sel = get().selected();
    if (sel.length) get().addObjects(sel.map((o) => moveObject(cloneObject(o), 20, 20)));
  },

  // ---- Slides ----
  go(i) {
    const n = get().deck.slides.length;
    set({ current: Math.max(0, Math.min(i, n - 1)), sel: [], editing: null, textEditor: null });
  },
  setSlide(patch, key, index = get().current) {
    get().commit((d) => ({ ...d, slides: d.slides.map((s, i) => (i === index ? { ...s, ...(typeof patch === 'function' ? patch(s) : patch) } : s)) }), key);
  },
  addSlide(layout = 'content', after = get().current) {
    const st = get();
    const slide = newSlide(st.deck, layout, st.deck.slides[after]?.master);
    st.commit((d) => ({ ...d, slides: [...d.slides.slice(0, after + 1), slide, ...d.slides.slice(after + 1)] }));
    set({ current: after + 1, sel: [], editing: null, textEditor: null, masterMode: false });
    return slide;
  },
  duplicate(i = get().current) {
    const s = get().deck.slides[i];
    const copy = { ...structuredClone(s), id: slideId(), objects: s.objects.map(cloneObject) };
    get().commit((d) => ({ ...d, slides: [...d.slides.slice(0, i + 1), copy, ...d.slides.slice(i + 1)] }));
    set({ current: i + 1, sel: [], editing: null, textEditor: null });
  },
  /** @returns true if removed (Ctrl+Z brings it back) */
  remove(i = get().current) {
    const n = get().deck.slides.length;
    if (n <= 1) return false;
    get().commit((d) => ({ ...d, slides: d.slides.filter((_, k) => k !== i) }));
    set({ current: Math.min(i, n - 2), sel: [], editing: null, textEditor: null });
    return true;
  },
  move(from, to) {
    const slides = [...get().deck.slides];
    if (to < 0 || to >= slides.length || from === to) return;
    const [s] = slides.splice(from, 1);
    slides.splice(to, 0, s);
    const cur = get().current;
    get().commit((d) => ({ ...d, slides }));
    set({ current: cur === from ? to : cur });
  },

  // ---- Deck ----
  setDeck(patch, key) {
    get().commit((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }), key);
  },
  setTheme(name) {
    get().commit((d) => applyTheme(d, name));
  },
  setSize(size) {
    get().commit((d) => resizeDeck(d, size));
  },
  setMasterMode(on) {
    set({ masterMode: on, sel: [], editing: null, textEditor: null });
  },
  /** New master copied from the current slide's, applied to the current slide. */
  newMaster(name) {
    const st = get();
    const base = masterOf(st.deck, st.slide());
    const m = { ...structuredClone(base), id: newId('m'), name, objects: base.objects.map(cloneObject) };
    st.commit((d) => ({ ...d, masters: [...d.masters, m], slides: d.slides.map((s, i) => (i === st.current ? { ...s, master: m.id } : s)) }));
    set({ masterMode: true, sel: [], editing: null, textEditor: null });
  },
  applyMaster(id, all = false) {
    const cur = get().current;
    get().commit((d) => ({ ...d, slides: d.slides.map((s, i) => (all || i === cur ? { ...s, master: id } : s)) }));
  },
  /** Background of the master in master mode, else of the slide (null: the master's). */
  setBackground(bg, all = false) {
    const st = get();
    if (st.masterMode) {
      const m = masterOf(st.deck, st.slide());
      st.commit((d) => ({ ...d, masters: d.masters.map((x) => (x.id === m.id ? { ...x, background: bg } : x)) }));
    } else st.commit((d) => ({ ...d, slides: d.slides.map((s, i) => (all || i === st.current ? { ...s, background: bg } : s)) }));
  },
  setTransition(tr, all = false) {
    const cur = get().current;
    get().commit((d) => ({ ...d, slides: d.slides.map((s, i) => (all || i === cur ? { ...s, transition: tr } : s)) }));
  },
  openDialog(dialog) {
    set({ dialog });
  },
  closeDialog() {
    set({ dialog: null });
  },

  // ---- Presenting ----
  present(index = get().current) {
    set({ presenting: { index, from: null }, editing: null, textEditor: null });
  },
  presentGo(index) {
    const p = get().presenting;
    if (!p) return;
    const to = Math.max(0, Math.min(index, get().deck.slides.length - 1));
    if (to !== p.index) set({ presenting: { index: to, from: p.index } });
  },
  stopPresenting() {
    const p = get().presenting;
    set({ presenting: null, current: p ? p.index : get().current, sel: [] });
  },
}));
