import { emptyData, nextVersion, stampChanged, usePunchlistStore } from './usePunchlistStore';
import { makeTask } from '../test/factories';

describe('nextVersion', () => {
  it('uses the clock when nothing is newer', () => {
    expect(nextVersion({ ...emptyData(), tasks: [makeTask({ updatedAt: 5 })] }, 100)).toBe(100);
    expect(nextVersion(emptyData(), 100)).toBe(100);
  });

  it('goes above data from a partner whose clock is ahead', () => {
    expect(nextVersion({ ...emptyData(), tasks: [makeTask({ updatedAt: 500 })] }, 100)).toBe(501);
  });
});

describe('edits after receiving newer remote data', () => {
  beforeEach(() => { localStorage.clear(); usePunchlistStore.setState({ ...emptyData(), activity: [] }); });

  it('stamp above the remote version so they win the merge', () => {
    const far = Date.now() + 10 * 60 * 1000;
    const pid = usePunchlistStore.getState().addProject({ title: 'P' });
    const tid = usePunchlistStore.getState().addTask({ projectId: pid, title: 'T' })!;
    // Remote copy arrives (via setState, which keeps its stamp) with a clock 10 minutes ahead.
    usePunchlistStore.setState({ tasks: usePunchlistStore.getState().tasks.map((t) => ({ ...t, updatedAt: far })) });
    usePunchlistStore.getState().toggleTask(tid);
    expect(usePunchlistStore.getState().tasks[0].updatedAt).toBe(far + 1);
  });

  it('stampChanged still defaults the version to now', () => {
    const t = makeTask({ id: 'a' });
    const out = stampChanged({ ...emptyData() }, { tasks: [t] }, 42);
    expect(out.tasks![0].updatedAt).toBe(42);
  });
});
