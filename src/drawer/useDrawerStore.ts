import { create } from 'zustand';

export type ItemKind = 'task' | 'order' | 'project' | 'distress';

export interface ItemRef {
  kind: ItemKind;
  id: string;
}

interface DrawerState {
  item: ItemRef | null;
  /** Items opened before `item` from inside the drawer, oldest first; the back button walks it. */
  history: ItemRef[];
  /** Task shown in full-screen focus mode, if any. */
  focusTaskId: string | null;
  /** A project the app should show on the Projects page (App picks this up, then clears it). */
  projectPageRequest: string | null;
  /** Bumped on every autosave so the header can flash "Saved". */
  savedAt: number;
  /** Opening from inside an open drawer adds to the trail; from the page it starts a new one. */
  open: (kind: ItemKind, id: string) => void;
  /** One step back, or close when there is nothing earlier. */
  back: () => void;
  /** Close the drawer and forget the trail. */
  close: () => void;
  openFocus: (taskId: string) => void;
  closeFocus: () => void;
  showProjectPage: (projectId: string) => void;
  clearProjectPageRequest: () => void;
  markSaved: () => void;
}

const MAX_TRAIL = 20;

/** UI-only (not persisted, not synced). */
export const useDrawerStore = create<DrawerState>((set) => ({
  item: null,
  history: [],
  focusTaskId: null,
  projectPageRequest: null,
  savedAt: 0,
  open: (kind, id) => set((s) => {
    if (s.item?.kind === kind && s.item.id === id) return s;
    return { item: { kind, id }, history: s.item ? [...s.history, s.item].slice(-MAX_TRAIL) : [] };
  }),
  back: () => set((s) => {
    const previous = s.history[s.history.length - 1];
    return previous ? { item: previous, history: s.history.slice(0, -1) } : { item: null, history: [] };
  }),
  close: () => set({ item: null, history: [] }),
  openFocus: (taskId) => set({ focusTaskId: taskId, item: null, history: [] }),
  closeFocus: () => set({ focusTaskId: null }),
  showProjectPage: (projectId) => set({ projectPageRequest: projectId, item: null, history: [] }),
  clearProjectPageRequest: () => set({ projectPageRequest: null }),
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
