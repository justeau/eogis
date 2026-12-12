/**
 * The slide being edited: objects can be selected (click, Shift+click, drag a rectangle),
 * moved (with magnetic guides to the slide and other objects; Alt: free), resized from their
 * handles (Shift: keep proportions), rotated, and edited in place (double-click).
 */
import { useCallback, useRef, useState } from 'react';
import { useT } from '../../../i18n/I18nProvider';
import { sizeOf, themeOf, masterOf, bounds, moveObject, resizeObject, unionBounds } from '../model/deck';
import { HANDLES, angleFrom, hitTest, resizeBox, snap, snapTargets, visualBounds } from '../model/geometry';
import { findObject, useSlidesStore } from '../slidesStore';
import { SlideContent, useFitScale } from './SlideView';
import { TableEditor, TextBoxEditor } from './InPlaceEditors';

const CURSOR = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };
const TEXT_TYPES = new Set(['text', 'shape']);

function handlePos(b, h) {
  const x = h.includes('w') ? 0 : h.includes('e') ? b.w : b.w / 2;
  const y = h.includes('n') ? 0 : h.includes('s') ? b.h : b.h / 2;
  return { x, y };
}

/** Selection frame of one object, with its handles (lines: one at each end). */
function Selection({ o, scale, single, onHandle }) {
  const hs = 10 / scale;
  const sw = 1.5 / scale;
  if (o.type === 'line') {
    return (
      <>
        {[
          ['p1', o.x1, o.y1],
          ['p2', o.x2, o.y2],
        ].map(([k, x, y]) => (
          <div key={k} className="sel-handle round" style={{ left: x - hs / 2, top: y - hs / 2, width: hs, height: hs, borderWidth: sw, cursor: 'move' }} onPointerDown={(e) => onHandle(e, o, k)} />
        ))}
      </>
    );
  }
  const b = o.type === 'group' ? bounds(o) : o;
  return (
    <div className="sel-box" style={{ left: b.x, top: b.y, width: b.w, height: b.h, transform: o.rot ? `rotate(${o.rot}deg)` : undefined, outlineWidth: sw, outlineOffset: sw }}>
      {single &&
        HANDLES.map((h) => {
          const p = handlePos(b, h);
          return <div key={h} className="sel-handle" style={{ left: p.x - hs / 2, top: p.y - hs / 2, width: hs, height: hs, borderWidth: sw, cursor: CURSOR[h] }} onPointerDown={(e) => onHandle(e, o, h)} />;
        })}
      {single && o.type !== 'group' && o.type !== 'table' && (
        <>
          <div className="sel-stem" style={{ left: b.w / 2 - sw / 2, top: -24 / scale, width: sw, height: 24 / scale }} />
          <div className="sel-handle round rotate" style={{ left: b.w / 2 - hs / 2, top: -24 / scale - hs, width: hs, height: hs, borderWidth: sw }} onPointerDown={(e) => onHandle(e, o, 'rot')} />
        </>
      )}
    </div>
  );
}

export function SlideCanvas({ onEditMap, onEditChart }) {
  const { t } = useT();
  const deck = useSlidesStore((s) => s.deck);
  const current = useSlidesStore((s) => s.current);
  const sel = useSlidesStore((s) => s.sel);
  const editing = useSlidesStore((s) => s.editing);
  const masterMode = useSlidesStore((s) => s.masterMode);
  const slide = deck.slides[current];
  const size = sizeOf(deck);
  const theme = themeOf(deck);
  const boxRef = useRef(null);
  const frameRef = useRef(null);
  const canvasRef = useRef(null);
  const scale = useFitScale(boxRef, size.w + 64, size.h + 64);
  const drag = useRef(null);
  const [guides, setGuides] = useState([]);
  const [marquee, setMarquee] = useState(null);

  const list = masterMode ? masterOf(deck, slide).objects : slide.objects;
  const placeholders = { title: t('slides.placeholder-title'), subtitle: t('slides.placeholder-subtitle'), body: t('slides.placeholder'), text: t('slides.placeholder-text') };

  const toSlide = useCallback(
    (e) => {
      const r = frameRef.current.getBoundingClientRect();
      return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
    },
    [scale]
  );

  const startDrag = (e, state) => {
    drag.current = { ...state, before: useSlidesStore.getState().deck, x0: e.clientX, y0: e.clientY, moved: false };
    frameRef.current?.setPointerCapture?.(e.pointerId);
  };

  const onHandle = (e, o, handle) => {
    e.stopPropagation();
    e.preventDefault();
    if (e.button !== 0) return;
    canvasRef.current?.focus({ preventScroll: true });
    const st = useSlidesStore.getState();
    const ids = new Set(st.sel);
    const others = st.objects().filter((x) => !ids.has(x.id));
    startDrag(e, { kind: handle === 'rot' ? 'rotate' : handle === 'p1' || handle === 'p2' ? 'end' : 'resize', handle, o, targets: snapTargets(others, size) });
  };

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    canvasRef.current?.focus({ preventScroll: true });
    const st = useSlidesStore.getState();
    const p = toSlide(e);
    const hit = hitTest(st.objects(), p, 4 / scale);
    if (st.editing) st.stopEditing();
    if (!hit) {
      if (!e.shiftKey) st.select([]);
      startDrag(e, { kind: 'marquee', p0: p, base: e.shiftKey ? st.sel : [] });
      return;
    }
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      st.select([hit.id], { add: true });
      return;
    }
    if (!st.sel.includes(hit.id)) st.select([hit.id]);
    const ids = new Set(useSlidesStore.getState().sel);
    const moving = st.objects().filter((o) => ids.has(o.id));
    const others = st.objects().filter((o) => !ids.has(o.id));
    const vb = moving.map(visualBounds);
    const box = { x: Math.min(...vb.map((b) => b.x)), y: Math.min(...vb.map((b) => b.y)) };
    box.w = Math.max(...vb.map((b) => b.x + b.w)) - box.x;
    box.h = Math.max(...vb.map((b) => b.y + b.h)) - box.y;
    startDrag(e, { kind: 'move', ids, box, targets: snapTargets(others, size), p0: p });
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 3) return;
    d.moved = true;
    const st = useSlidesStore.getState();
    const p = toSlide(e);
    const tol = 6 / scale;
    const free = e.altKey;
    if (d.kind === 'marquee') {
      const r = { x: Math.min(d.p0.x, p.x), y: Math.min(d.p0.y, p.y), w: Math.abs(p.x - d.p0.x), h: Math.abs(p.y - d.p0.y) };
      setMarquee(r);
      const inside = st.objects().filter((o) => {
        const b = visualBounds(o);
        return b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y;
      });
      st.select([...new Set([...d.base, ...inside.map((o) => o.id)])]);
      return;
    }
    if (d.kind === 'move') {
      let dx = p.x - d.p0.x;
      let dy = p.y - d.p0.y;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const g = [];
      if (!free) {
        const b = d.box;
        const sx = snap([b.x + dx, b.x + b.w / 2 + dx, b.x + b.w + dx], d.targets.xs, tol);
        const sy = snap([b.y + dy, b.y + b.h / 2 + dy, b.y + b.h + dy], d.targets.ys, tol);
        dx += sx.d;
        dy += sy.d;
        if (sx.line != null) g.push({ x: sx.line });
        if (sy.line != null) g.push({ y: sy.line });
      }
      dx = Math.round(dx);
      dy = Math.round(dy);
      setGuides(g);
      st.live(() => st.withObjects(d.before, (l) => l.map((o) => (d.ids.has(o.id) ? moveObject(o, dx, dy) : o))));
      return;
    }
    const o = d.o;
    if (d.kind === 'end') {
      let q = p;
      const g = [];
      if (e.shiftKey) {
        // Horizontal, vertical or 45° from the other end.
        const ox = d.handle === 'p1' ? o.x2 : o.x1;
        const oy = d.handle === 'p1' ? o.y2 : o.y1;
        const a = Math.round(Math.atan2(p.y - oy, p.x - ox) / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(p.x - ox, p.y - oy);
        q = { x: ox + Math.cos(a) * len, y: oy + Math.sin(a) * len };
      } else if (!free) {
        const sx = snap([p.x], d.targets.xs, tol);
        const sy = snap([p.y], d.targets.ys, tol);
        q = { x: p.x + sx.d, y: p.y + sy.d };
        if (sx.line != null) g.push({ x: sx.line });
        if (sy.line != null) g.push({ y: sy.line });
      }
      setGuides(g);
      const patch = d.handle === 'p1' ? { x1: Math.round(q.x), y1: Math.round(q.y) } : { x2: Math.round(q.x), y2: Math.round(q.y) };
      st.live(() => st.withObjects(d.before, (l) => l.map((x) => (x.id === o.id ? { ...x, ...patch } : x))));
      return;
    }
    if (d.kind === 'rotate') {
      let a = angleFrom(o, p);
      if (e.shiftKey) a = Math.round(a / 15) * 15;
      else for (const k of [0, 90, 180, 270, 360]) if (Math.abs(a - k) < 4) a = k;
      a = Math.round(a) % 360;
      st.live(() => st.withObjects(d.before, (l) => l.map((x) => (x.id === o.id ? { ...x, rot: a } : x))));
      return;
    }
    if (d.kind === 'resize') {
      const from = o.type === 'group' ? bounds(o) : { x: o.x, y: o.y, w: o.w, h: o.h };
      let q = p;
      const g = [];
      if (!free && !o.rot) {
        const xs = /[ew]/.test(d.handle) ? snap([p.x], d.targets.xs, tol) : { d: 0, line: null };
        const ys = /[ns]/.test(d.handle) ? snap([p.y], d.targets.ys, tol) : { d: 0, line: null };
        q = { x: p.x + xs.d, y: p.y + ys.d };
        if (xs.line != null) g.push({ x: xs.line });
        if (ys.line != null) g.push({ y: ys.line });
      }
      setGuides(g);
      // Pictures and groups keep their proportions from a corner (Shift: free), other objects the reverse.
      const keepRatio = e.shiftKey !== (o.type === 'image' || o.type === 'map' || o.type === 'group');
      const to = resizeBox(from, o.rot || 0, d.handle, q, { keepRatio, min: 8 });
      const r = { x: Math.round(to.x), y: Math.round(to.y), w: Math.round(to.w), h: Math.round(to.h) };
      st.live(() => st.withObjects(d.before, (l) => l.map((x) => (x.id === o.id ? (x.type === 'group' || x.type === 'table' ? resizeObject(x, from, r) : { ...x, ...r }) : x))));
    }
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    setGuides([]);
    setMarquee(null);
    if (d && d.moved && d.kind !== 'marquee') useSlidesStore.getState().commitFrom(d.before);
  };

  const onDoubleClick = (e) => {
    const st = useSlidesStore.getState();
    const p = toSlide(e);
    let hit = hitTest(st.objects(), p, 4 / scale);
    if (!hit) return;
    if (hit.type === 'group') hit = hitTest(hit.children, p, 4 / scale) || hit;
    if (TEXT_TYPES.has(hit.type) || hit.type === 'table') st.startEditing(hit.id);
    else if (hit.type === 'chart') onEditChart(hit);
    else if (hit.type === 'map') onEditMap(hit);
  };

  const editingObj = editing ? findObject(list, editing) : null;
  const selected = sel.map((id) => findObject(list, id)).filter(Boolean);
  const hide = editingObj ? new Set([editingObj.id]) : null;
  const n = selected.length;
  const label = masterMode ? t('slides.master-editing') : t('slides.slide-n', { n: current + 1 });
  const selLabel = n === 1 ? t(`slides.object.${selected[0].type}`) : n > 1 ? t('slides.objects-selected', { n }) : '';

  return (
    <div ref={boxRef} className="slides-canvas-box flex min-h-0 flex-1 items-center justify-center" dir="ltr">
      {scale > 0 && (
        <div className="slide-scaler slide-shadow" style={{ width: size.w * scale, height: size.h * scale }}>
          <div
            ref={canvasRef}
            className={`edit-canvas slide-scale ${masterMode ? 'master-mode' : ''}`}
            style={{ transform: `scale(${scale})` }}
            tabIndex={0}
            role="group"
            aria-roledescription={t('slides.canvas')}
            aria-label={label}
            aria-describedby="slides-canvas-help"
          >
            <div ref={frameRef} className="edit-frame" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onDoubleClick={onDoubleClick}>
              <SlideContent deck={deck} slide={slide} index={current} placeholders={placeholders} hide={hide} masterOnly={masterMode} />
              {editingObj && TEXT_TYPES.has(editingObj.type) && <TextBoxEditor key={editingObj.id} o={editingObj} theme={theme} placeholder={editingObj.type === 'text' ? placeholders[editingObj.role || 'text'] : ''} />}
              {editingObj?.type === 'table' && <TableEditor key={editingObj.id} o={editingObj} theme={theme} />}
              <div className="sel-layer">
                {selected.map((o) => (
                  <Selection key={o.id} o={o} scale={scale} single={n === 1 && !editingObj} onHandle={onHandle} />
                ))}
                {guides.map((g, i) => (g.x != null ? <div key={i} className="guide v" style={{ left: g.x, width: 1 / scale }} /> : <div key={i} className="guide h" style={{ top: g.y, height: 1 / scale }} />))}
                {marquee && <div className="marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h, borderWidth: 1 / scale }} />}
              </div>
            </div>
          </div>
          <p className="sr-only" aria-live="polite">
            {selLabel}
          </p>
        </div>
      )}
      <p id="slides-canvas-help" className="sr-only">
        {t('slides.canvas-help')}
      </p>
    </div>
  );
}
