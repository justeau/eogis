/** Geometry of the slide editor: hit testing, resizing (rotated boxes too), snapping. */
import { bounds, flatObjects } from './deck';

const rad = (deg) => (deg * Math.PI) / 180;

/** Point in the object's own (unrotated) frame. */
export function toLocal(o, p) {
  if (!o.rot) return p;
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const t = rad(-o.rot);
  const dx = p.x - cx;
  const dy = p.y - cy;
  return { x: cx + dx * Math.cos(t) - dy * Math.sin(t), y: cy + dx * Math.sin(t) + dy * Math.cos(t) };
}

function distToSegment(p, a, b) {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  let t = l2 ? ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
}

/** Does the object contain the point (tol: extra margin, in slide px)? */
export function hits(o, p, tol = 4) {
  if (o.type === 'line') return distToSegment(p, { x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }) <= Math.max(tol, (o.stroke?.width || 1) / 2 + tol);
  if (o.type === 'group') return o.children.some((c) => hits(c, p, tol));
  const q = toLocal(o, p);
  return q.x >= o.x - tol && q.x <= o.x + o.w + tol && q.y >= o.y - tol && q.y <= o.y + o.h + tol;
}

/** Top-most object of the list under the point. */
export function hitTest(list, p, tol) {
  for (let i = list.length - 1; i >= 0; i -= 1) if (hits(list[i], p, tol)) return list[i];
  return null;
}

/** Corners of an object's box after rotation (for the marquee and guides). */
export function corners(o) {
  const b = bounds(o);
  if (!o.rot || o.type === 'line' || o.type === 'group') return [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const t = rad(o.rot);
  return [
    [-o.w / 2, -o.h / 2],
    [o.w / 2, -o.h / 2],
    [o.w / 2, o.h / 2],
    [-o.w / 2, o.h / 2],
  ].map(([dx, dy]) => ({ x: cx + dx * Math.cos(t) - dy * Math.sin(t), y: cy + dx * Math.sin(t) + dy * Math.cos(t) }));
}

/** Box around the object as drawn (rotation included). */
export function visualBounds(o) {
  const c = corners(o);
  const xs = c.map((p) => p.x);
  const ys = c.map((p) => p.y);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

export const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/**
 * New box of a (possibly rotated) box resized by dragging `handle` to the point p (slide px).
 * The opposite side or corner stays in place. keepRatio: corners keep the proportions.
 */
export function resizeBox(box, rot, handle, p, { keepRatio = false, min = 8 } = {}) {
  const t = rad(rot || 0);
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  // Pointer in the box's frame, relative to its centre.
  const dx = p.x - cx;
  const dy = p.y - cy;
  const lx = dx * cos + dy * sin;
  const ly = -dx * sin + dy * cos;
  const hx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const hy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  // Fixed point (opposite side), in the same frame.
  const fx = (-hx * box.w) / 2;
  const fy = (-hy * box.h) / 2;
  let w = hx ? Math.max(min, hx * (lx - fx)) : box.w;
  let h = hy ? Math.max(min, hy * (ly - fy)) : box.h;
  if (keepRatio && hx && hy && box.w && box.h) {
    const k = Math.max(w / box.w, h / box.h);
    w = Math.max(min, box.w * k);
    h = Math.max(min, box.h * k);
  }
  // New centre in the box frame: fixed point + half size towards the handle.
  const ncx = hx ? fx + (hx * w) / 2 : 0;
  const ncy = hy ? fy + (hy * h) / 2 : 0;
  const gx = cx + ncx * cos - ncy * sin;
  const gy = cy + ncx * sin + ncy * cos;
  return { x: gx - w / 2, y: gy - h / 2, w, h };
}

/** Lines objects snap to: slide edges and centre, other objects' edges and centres. */
export function snapTargets(others, size) {
  const xs = [0, size.w / 2, size.w];
  const ys = [0, size.h / 2, size.h];
  for (const o of flatObjects(others)) {
    const b = visualBounds(o);
    xs.push(b.x, b.x + b.w / 2, b.x + b.w);
    ys.push(b.y, b.y + b.h / 2, b.y + b.h);
  }
  return { xs, ys };
}

/**
 * Best snap of some values (e.g. left, centre, right of a moving box) to target lines.
 * @returns { d, line } d: correction to add, line: target (null: none within tol)
 */
export function snap(values, targets, tol) {
  let best = null;
  for (const v of values) {
    for (const t of targets) {
      const d = t - v;
      if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, line: t };
    }
  }
  return best || { d: 0, line: null };
}

/** Angle (degrees, clockwise from up) of p seen from the box's centre. */
export function angleFrom(box, p) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const a = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90;
  return ((a % 360) + 360) % 360;
}
