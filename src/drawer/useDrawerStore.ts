import { create } from 'zustand';

export type ItemKind = 'task' | 'order' | 'project' | 'distress';

export interface ItemRef {
  kind: ItemKind;
  id: string;
}

interface DrawerState {
  item: ItemRef | null;
  /** Bumped on every autosave so the header can flash "Saved". */
  savedAt: number;
  open: (kind: ItemKind, id: string) => void;
  close: () => void;
  markSaved: () => void;
}

/** UI-only (not persisted, not synced). */
export const useDrawerStore = create<DrawerState>((set) => ({
  item: null,
  savedAt: 0,
  open: (kind, id) => set({ item: { kind, id } }),
  close: () => set({ item: null }),
  markSaved: () => set({ savedAt: Date.now() }),
}));

/**
 * Props that make a whole card open the drawer on click, ignoring clicks on
 * the card's own controls (buttons, links, inputs, labels, summaries).
 */
export function openOnClick(kind: ItemKind, id: string) {
  return {
    onClick: (e: { target: EventTarget }) => {
      const el = e.target as HTMLElement;
      if (el.closest('button,a,input,select,textarea,label,summary')) return;
      useDrawerStore.getState().open(kind, id);
    },
  };
}
