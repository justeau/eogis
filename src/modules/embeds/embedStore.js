/** Which map block is being edited (or inserted, pos = null), shared by the Text, Presentation and Spreadsheet editors. */
import { create } from 'zustand';

export const useEmbedStore = create((set) => ({
  mapEdit: null, // { editor, pos: number | null, attrs } or { attrs, onDone } (presentation objects, sheet maps)
  /** attrs given with pos = null: a new block that starts from an existing map. */
  editMap: (editor, pos = null, attrs = null) => set({ mapEdit: { editor, pos, attrs } }),
  /** Map edited for a caller that places the result itself: onDone({ src, alt, data }). insert: a new map (maybe from an existing one). */
  editMapWith: (attrs, onDone, insert = !attrs) => set({ mapEdit: { editor: null, pos: insert ? null : 0, attrs, onDone } }),
  close: () => set({ mapEdit: null }),
  /** "Existing map" picker: null, or { onPick(attrs) } with attrs = { data, alt } ready for editMap. */
  mapPick: null,
  pickMap: (onPick) => set({ mapPick: { onPick } }),
  closePick: () => set({ mapPick: null }),
}));

/** True while an embed dialog is open: editor shortcuts stand aside. */
export const embedDialogOpen = () => {
  const s = useEmbedStore.getState();
  return !!(s.mapEdit || s.mapPick);
};
