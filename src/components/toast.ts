import { create } from 'zustand';

export type ToastKind = 'success' | 'unlock' | 'celebrate';

export interface Toast {
  /** Changes on every show, so the same message twice restarts the timer. */
  id: number;
  title: string;
  subtitle?: string;
  kind: ToastKind;
}

interface ToastState {
  toast: Toast | null;
  show: (title: string, subtitle?: string, kind?: ToastKind) => void;
  dismiss: () => void;
}

let nextId = 1;

/** One toast at a time, shown bottom-right by <Toaster />. */
export const useToast = create<ToastState>((set) => ({
  toast: null,
  show: (title, subtitle, kind = 'success') => set({ toast: { id: nextId++, title, subtitle, kind } }),
  dismiss: () => set({ toast: null }),
}));
