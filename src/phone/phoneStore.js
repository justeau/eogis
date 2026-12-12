import { create } from 'zustand';

/** Phone layout state shared by the shell and the modules: where module actions go in the top bar. */
export const usePhoneStore = create((set) => ({
  slot: null,
  setSlot: (slot) => set({ slot }),
}));
