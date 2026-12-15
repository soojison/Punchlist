import {
  collection, deleteDoc, doc, onSnapshot, setDoc, type Firestore,
} from 'firebase/firestore';
import { create } from 'zustand';
import { COLLECTIONS, usePunchlistStore, type CollectionName } from '../store/usePunchlistStore';
import { applyRemote, diffLocal, type Entity } from './reconcile';

export type SyncStatus = 'off' | 'connecting' | 'syncing' | 'synced' | 'error';
const DEFAULT_WORKSPACE = 'home';

/** Longest the UI waits for the server's data (e.g. offline) before showing what is stored locally. */
export const LOADING_TIMEOUT_MS = 5000;

interface SyncUiState {
  status: SyncStatus;
  error: string;
  /** True from when sync starts until every collection has reported server data (or the wait times out). */
  loading: boolean;
  setStatus: (status: SyncStatus, error?: string) => void;
  setLoading: (loading: boolean) => void;
}

export const useSyncStatus = create<SyncUiState>((set) => ({
  status: 'off',
  error: '',
  loading: false,
  setStatus: (status, error = '') => set({ status, error }),
  setLoading: (loading) => set({ loading }),
}));

/**
 * Mirror the store to Firestore under workspaces/{wid}/{collection}/{id}.
 * Local storage stays the source of truth for the UI; this merges per record,
 * last write wins. Returns a stop function.
 */
export function startSync(db: Firestore, wid: string = DEFAULT_WORKSPACE): () => void {
  const { setStatus, setLoading } = useSyncStatus.getState();
  const synced = Object.fromEntries(COLLECTIONS.map((c) => [c, new Map<string, number>()])) as Record<CollectionName, Map<string, number>>;
  const inflight = Object.fromEntries(COLLECTIONS.map((c) => [c, new Map<string, number>()])) as Record<CollectionName, Map<string, number>>;
  const inflightDeletes = Object.fromEntries(COLLECTIONS.map((c) => [c, new Set<string>()])) as Record<CollectionName, Set<string>>;
  const firstSnapshot = new Set<CollectionName>();
  // Snapshots served from Firestore's offline cache can be stale; only server data ends the loading state.
  const serverSnapshot = new Set<CollectionName>();
  let stopped = false;

  const fail = (err: unknown) => {
    if (stopped) return;
    setLoading(false);
    setStatus('error', err instanceof Error ? err.message : 'Sync failed');
  };

  const push = () => {
    if (stopped) return;
    const state = usePunchlistStore.getState();
    const writes: Promise<void>[] = [];
    COLLECTIONS.forEach((name) => {
      // Until a collection's first snapshot lands, `synced` is empty and every local
      // record looks new: pushing then would overwrite newer cloud records with stale ones.
      if (!firstSnapshot.has(name)) return;
      const { upserts, deletes } = diffLocal(state[name] as Entity[], synced[name], inflight[name], inflightDeletes[name]);
      upserts.forEach((item) => {
        inflight[name].set(item.id, item.updatedAt ?? 0);
        writes.push(setDoc(doc(db, 'workspaces', wid, name, item.id), item));
      });
      deletes.forEach((id) => {
        inflightDeletes[name].add(id);
        writes.push(deleteDoc(doc(db, 'workspaces', wid, name, id)));
      });
    });
    if (writes.length === 0) return;
    setStatus('syncing');
    Promise.all(writes).then(() => { if (!stopped) setStatus('synced'); }).catch(fail);
  };

  const unsubscribes = COLLECTIONS.map((name) => onSnapshot(
    collection(db, 'workspaces', wid, name),
    (snap) => {
      if (stopped) return;
      const remote = snap.docs.map((d) => d.data() as Entity);
      const local = usePunchlistStore.getState()[name] as Entity[];
      const result = applyRemote(local, remote, synced[name]);
      synced[name] = result.synced;
      // Confirmed deletes are no longer in flight.
      inflightDeletes[name].forEach((id) => { if (!result.synced.has(id)) inflightDeletes[name].delete(id); });
      // setState (not the store's own set) keeps remote updatedAt values.
      if (result.changed) usePunchlistStore.setState({ [name]: result.items });
      firstSnapshot.add(name);
      if (!snap.metadata?.fromCache) serverSnapshot.add(name);
      if (serverSnapshot.size === COLLECTIONS.length) setLoading(false);
      if (firstSnapshot.size === COLLECTIONS.length && useSyncStatus.getState().status === 'connecting') setStatus('synced');
      push();
    },
    fail,
  ));

  const unsubscribeStore = usePunchlistStore.subscribe(push);
  setStatus('connecting');
  setLoading(true);
  const loadingTimer = setTimeout(() => { if (!stopped) setLoading(false); }, LOADING_TIMEOUT_MS);

  return () => {
    stopped = true;
    clearTimeout(loadingTimer);
    setLoading(false);
    unsubscribes.forEach((u) => u());
    unsubscribeStore();
    setStatus('off');
  };
}
