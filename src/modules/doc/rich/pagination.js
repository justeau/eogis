/**
 * Page view: the text flows over page sheets drawn behind it. Where a block would cross the
 * bottom of a page, a spacer (widget decoration) pushes it to the top of the next page,
 * leaving room for the footer, the gap between sheets and the next header.
 *
 * Units that can move to the next page on their own: top-level blocks, list items and the
 * blocks inside them, quoted paragraphs and table rows. A block taller than a page flows on.
 * Positions are measured in the layout itself, so fonts, images and nested margins are exact.
 */
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const paginationKey = new PluginKey('pagination');

const CONTAINERS = new Set(['bulletList', 'orderedList', 'taskList', 'blockquote', 'listItem', 'taskItem']);

/** Flow units in document order: { pos, forced } (forced: right after a page break). */
export function flowUnits(doc) {
  const units = [];
  let forced = false;
  const walk = (node, offset, depth) => {
    node.forEach((child, rel) => {
      const pos = offset + rel;
      const name = child.type.name;
      if (name === 'pageBreak') {
        forced = true;
        return;
      }
      if (name === 'table') {
        // Rows: the first row stays with the table's own start (its margins, caption…).
        let first = true;
        child.forEach((row, r) => {
          units.push({ pos: first ? pos : pos + 1 + r, forced: first && forced });
          if (first) forced = false;
          first = false;
        });
        return;
      }
      if (CONTAINERS.has(name) && depth < 6) {
        // The container's first child moves with the container (bullets stay on their line).
        const start = units.length;
        walk(child, pos + 1, depth + 1);
        if (units.length > start) units[start] = { pos, forced: units[start].forced };
        else units.push({ pos, forced });
        return;
      }
      units.push({ pos, forced });
      forced = false;
    });
  };
  walk(doc, 0, 0);
  return units;
}

/**
 * Where to put spacers.
 * @param units   [{ pos, top, bottom, forced }] natural geometry (without spacers), page coordinates
 * @param layout  { pageHeight, gap, marginTop, contentHeight } in px
 * @returns { gaps: [{ pos, height }], pages }
 */
export function computeGaps(units, { pageHeight, gap, marginTop, contentHeight }) {
  const stride = pageHeight + gap;
  const gaps = [];
  let offset = 0;
  let last = marginTop;
  for (const u of units) {
    let top = u.top + offset;
    const height = u.bottom - u.top;
    const k = Math.max(0, Math.floor(top / stride));
    const start = k * stride + marginTop;
    const end = start + contentHeight;
    const next = (k + 1) * stride + marginTop;
    const firstOnPage = top <= start + 1;
    const push = (u.forced && !firstOnPage) || top >= end - 0.5 || (top + height > end + 0.5 && !firstOnPage);
    if (push) {
      const h = next - top;
      gaps.push({ pos: u.pos, height: h });
      offset += h;
      top += h;
    }
    last = Math.max(last, top + height);
  }
  const pages = Math.max(1, Math.floor((last - 1) / stride) + 1);
  return { gaps, pages };
}

function spacer(height) {
  const el = document.createElement('div');
  el.className = 'page-gap';
  el.contentEditable = 'false';
  el.style.height = `${height}px`;
  return el;
}

export const Pagination = Extension.create({
  name: 'pagination',

  addOptions() {
    return {
      /** () => { pageHeight, gap, marginTop, contentHeight } in px, or null to disable. */
      layout: () => null,
      onPages: () => {},
    };
  },

  addProseMirrorPlugins() {
    const { options } = this;
    return [
      new Plugin({
        key: paginationKey,
        state: {
          init: () => ({ gaps: [], deco: DecorationSet.empty }),
          apply(tr, value, _old, state) {
            const meta = tr.getMeta(paginationKey);
            if (meta) {
              const deco = DecorationSet.create(
                state.doc,
                meta.gaps.map((g) => Decoration.widget(g.pos, () => spacer(g.height), { side: -1, key: `gap-${g.pos}-${Math.round(g.height)}`, ignoreSelection: true }))
              );
              return { gaps: meta.gaps, deco };
            }
            if (!tr.docChanged) return value;
            const gaps = value.gaps.map((g) => ({ ...g, pos: tr.mapping.map(g.pos, -1) }));
            return { gaps, deco: value.deco.map(tr.mapping, tr.doc) };
          },
        },
        props: {
          decorations: (state) => paginationKey.getState(state).deco,
        },
        view(view) {
          let frame = 0;
          let passes = 0;
          let lastPages = 0;
          const measure = () => {
            frame = 0;
            const layout = options.layout();
            if (!layout || !view.dom.isConnected) return;
            const root = view.dom;
            const zoom = root.currentCSSZoom || 1;
            const rootTop = root.getBoundingClientRect().top;
            const { gaps: current } = paginationKey.getState(view.state);
            const units = [];
            for (const u of flowUnits(view.state.doc)) {
              const dom = view.nodeDOM(u.pos);
              if (!(dom instanceof HTMLElement)) continue;
              const r = dom.getBoundingClientRect();
              if (!r.height && !r.width) continue;
              // Spacers already in place before this unit are taken out: natural geometry.
              let before = 0;
              for (const g of current) if (g.pos <= u.pos) before += g.height;
              const top = (r.top - rootTop) / zoom - before;
              units.push({ pos: u.pos, forced: u.forced, top, bottom: top + r.height / zoom });
            }
            const { gaps, pages } = computeGaps(units, layout);
            const same = gaps.length === current.length && gaps.every((g, i) => g.pos === current[i].pos && Math.abs(g.height - current[i].height) < 1.5);
            if (pages !== lastPages) {
              lastPages = pages;
              options.onPages(pages);
            }
            if (same) {
              passes = 0;
              return;
            }
            // A new layout can move later blocks: measure again (bounded).
            passes += 1;
            if (passes > 4) {
              passes = 0;
              return;
            }
            view.dispatch(view.state.tr.setMeta(paginationKey, { gaps }).setMeta('addToHistory', false));
          };
          const schedule = () => {
            if (!frame) frame = requestAnimationFrame(measure);
          };
          const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
          ro?.observe(view.dom);
          document.fonts?.addEventListener?.('loadingdone', schedule);
          schedule();
          return {
            update: (v, prev) => {
              if (v.state.doc !== prev.doc || paginationKey.getState(v.state) !== paginationKey.getState(prev)) schedule();
            },
            destroy: () => {
              cancelAnimationFrame(frame);
              ro?.disconnect();
              document.fonts?.removeEventListener?.('loadingdone', schedule);
            },
          };
        },
      }),
    ];
  },

  addCommands() {
    return {
      /** Re-measure (page setup or styles changed). */
      repaginate:
        () =>
        ({ tr }) => {
          tr.setMeta(paginationKey, { gaps: [] }).setMeta('addToHistory', false);
          return true;
        },
    };
  },
});
