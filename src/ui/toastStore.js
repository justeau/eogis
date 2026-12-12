import { create } from 'zustand';

let seq = 0;

export const useToastStore = create((set) => ({
  toasts: [],
  push(message, { tone = 'info', duration = 4000, action } = {}) {
    const id = ++seq;
    set((s) => ({ toasts: [...s.toasts, { id, message, tone, action }] }));
    if (duration) setTimeout(() => useToastStore.getState().dismiss(id), duration);
    return id;
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

export const toast = (message, opts) => useToastStore.getState().push(message, opts);
