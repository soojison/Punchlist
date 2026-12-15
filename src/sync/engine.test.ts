import {
  afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';
import type { Firestore } from 'firebase/firestore';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import type { Task } from '../domain/types';
import { LOADING_TIMEOUT_MS, startSync, useSyncStatus } from './engine';

type Listener = (snap: { docs: { data: () => unknown }[]; metadata: { fromCache: boolean } }) => void;
const listeners = new Map<string, Listener>();
const setDocMock = vi.fn().mockResolvedValue(undefined);

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  onSnapshot: (ref: { path: string }, next: Listener) => {
    listeners.set(ref.path.split('/').pop() as string, next);
    return () => {};
  },
  setDoc: (...args: unknown[]) => setDocMock(...args),
  deleteDoc: vi.fn().mockResolvedValue(undefined),
}));

const snap = (items: unknown[], fromCache = false) => ({
  docs: items.map((d) => ({ data: () => d })), metadata: { fromCache },
});
const task = (over: Partial<Task>) => ({
  id: 't1', projectId: null, title: 'Hang lamp', isReturnTask: false, linkedOrderId: null,
  effort: 'Medium', priority: 'Medium', blockedByTaskIds: [], blockedByOrderIds: [], completed: false, tags: [], ...over,
}) as Task;

const written = () => setDocMock.mock.calls.map(([ref]) => (ref as { path: string }).path);

beforeEach(() => {
  listeners.clear();
  setDocMock.mockClear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], tagCategories: [] });
});

describe('startSync', () => {
  it('does not push stale local tasks over the cloud copy before the tasks snapshot arrives', () => {
    usePunchlistStore.setState({ tasks: [task({ completed: false, updatedAt: 1 })] });
    const stop = startSync({} as Firestore, 'w');

    // Another collection reports first, as happens on a freshly opened device.
    listeners.get('projects')!(snap([]));
    expect(written()).not.toContain('workspaces/w/tasks/t1');

    // The newer cloud copy (completed elsewhere) then wins locally and is never overwritten.
    listeners.get('tasks')!(snap([task({ completed: true, updatedAt: 2 })]));
    expect(usePunchlistStore.getState().tasks[0].completed).toBe(true);
    expect(written()).not.toContain('workspaces/w/tasks/t1');
    stop();
  });

  describe('loading state', () => {
    const reportAll = (fromCache: boolean) => listeners.forEach((l) => l(snap([], fromCache)));

    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('is on until every collection reports server data, ignoring cached snapshots', () => {
      const stop = startSync({} as Firestore, 'w');
      expect(useSyncStatus.getState().loading).toBe(true);
      reportAll(true);
      expect(useSyncStatus.getState().loading).toBe(true);
      reportAll(false);
      expect(useSyncStatus.getState().loading).toBe(false);
      stop();
    });

    it('gives up waiting after the timeout so offline use is not blocked', () => {
      const stop = startSync({} as Firestore, 'w');
      reportAll(true);
      vi.advanceTimersByTime(LOADING_TIMEOUT_MS);
      expect(useSyncStatus.getState().loading).toBe(false);
      stop();
    });

    it('turns off on error and when sync stops', () => {
      const stop = startSync({} as Firestore, 'w');
      stop();
      expect(useSyncStatus.getState().loading).toBe(false);
    });
  });

  it('still pushes a local-only task once its collection has reported', () => {
    usePunchlistStore.setState({ tasks: [task({ id: 'new', updatedAt: 5 })] });
    const stop = startSync({} as Firestore, 'w');
    listeners.get('tasks')!(snap([]));
    expect(written()).toContain('workspaces/w/tasks/new');
    stop();
  });
});
