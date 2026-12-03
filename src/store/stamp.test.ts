import { emptyData, stampChanged, usePunchlistStore } from './usePunchlistStore';
import { makeOrder, makeTask } from '../test/factories';

describe('stampChanged', () => {
  it('stamps new and changed entities, leaves untouched ones', () => {
    const same = makeTask({ id: 'same', updatedAt: 1 });
    const changed = makeTask({ id: 'chg', updatedAt: 1 });
    const prev = { ...emptyData(), tasks: [same, changed] };
    const out = stampChanged(prev, {
      tasks: [same, { ...changed, title: 'new' }, makeTask({ id: 'add' })],
    }, 99);
    expect(out.tasks![0]).toBe(same);
    expect(out.tasks![1].updatedAt).toBe(99);
    expect(out.tasks![2].updatedAt).toBe(99);
  });

  it('ignores collections that are not part of the update', () => {
    const out = stampChanged({ ...emptyData(), orders: [makeOrder()] }, { tasks: [] }, 5);
    expect(out.orders).toBeUndefined();
  });
});

describe('store stamps updatedAt on writes', () => {
  beforeEach(() => {
    localStorage.clear();
    usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
  });

  it('stamps on create/update, cascades to touched dependents, and keeps remote setState values', () => {
    const s = () => usePunchlistStore.getState();
    const pid = s().addProject({ title: 'P' });
    const a = s().addTask({ projectId: pid, title: 'A' })!;
    const b = s().addTask({ projectId: pid, title: 'B', blockedByTaskIds: [a] })!;
    expect(s().projects[0].updatedAt).toBeGreaterThan(0);
    expect(s().tasks.every((t) => (t.updatedAt ?? 0) > 0)).toBe(true);

    usePunchlistStore.setState({ tasks: s().tasks.map((t) => ({ ...t, updatedAt: 7 })) });
    s().deleteTask(a);
    expect(s().tasks.find((t) => t.id === b)!.updatedAt).toBeGreaterThan(7);

    // setState bypasses stamping, which is how remote data keeps its timestamps.
    usePunchlistStore.setState({ tasks: s().tasks.map((t) => ({ ...t, updatedAt: 3 })) });
    expect(s().tasks[0].updatedAt).toBe(3);
  });

  it('migrates old saved records without the new optional fields', () => {
    usePunchlistStore.setState({
      tasks: [makeTask({ id: 'old' })],
      projects: [{
        id: 'p1', title: 'P', description: '', sourceDistressId: null, status: 'Active', tags: [], createdAt: 1,
      }],
    });
    expect(usePunchlistStore.getState().tasks[0].notes).toBeUndefined();
    expect(usePunchlistStore.getState().updateTask('old', { notes: 'hi', subtasks: [{ id: 's', text: 'x', done: false }] })).toBe(true);
    expect(usePunchlistStore.getState().tasks[0]).toMatchObject({ notes: 'hi', subtasks: [{ id: 's' }] });
  });
});
