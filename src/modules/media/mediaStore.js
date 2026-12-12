/** Media panel state, shared by the four editors. */
import { create } from 'zustand';

export const useMediaStore = create((set) => ({
  /**
   * null when closed, else { onPick, sets }: onPick({ item, svg, src, width, height, label }) inserts
   * the chosen media; `sets` limits the tabs, `sizes: false` hides the size choice (the Map sizes
   * icons with the marker size), `caption: false` hides the photo credit caption option, `target: 'map'` words the hints for a map.
   */
  request: null,
  open: (onPick, options = {}) => set({ request: { onPick, sets: options.sets || null, title: options.title || null, sizes: options.sizes !== false, caption: options.caption !== false, target: options.target || 'document' } }),
  close: () => set({ request: null }),
}));

export const openMedia = (onPick, options) => useMediaStore.getState().open(onPick, options);
export const mediaPanelOpen = () => !!useMediaStore.getState().request;
