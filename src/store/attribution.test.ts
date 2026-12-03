import { emptyData, stampChanged, usePunchlistStore } from './usePunchlistStore';
import { useSession, nameOf } from '../sync/session';
import { makeTask } from '../test/factories';

const s = () => usePunchlistStore.getState();
const sam = { uid: 'u1', name: 'Sam' };
const alex = { uid: 'u2', name: 'Alex' };

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useSession.setState({ me: null, people: [] });
});

describe('stampChanged with an actor', () => {
  it('sets createdBy on new records and updatedBy on changed ones', () => {
    const old = makeTask({ id: 'old', updatedAt: 1 });
    const out = stampChanged({ ...emptyData(), tasks: [old] }, { tasks: [{ ...old, title: 'x' }, makeTask({ id: 'new' })] }, 9, sam);
    expect(out.tasks![0]).toMatchObject({ updatedBy: 'u1', updatedAt: 9 });
    expect(out.tasks![0].createdBy).toBeUndefined();
    expect(out.tasks![1]).toMatchObject({ createdBy: 'u1', createdAt: 9 });
  });

  it('records who completed a task and clears it on reopen', () => {
    const t = makeTask({ id: 'a' });
    const done = stampChanged({ ...emptyData(), tasks: [t] }, { tasks: [{ ...t, completed: true }] }, 5, alex).tasks![0];
    expect(done).toMatchObject({ completedBy: 'u2', completedAt: 5 });
    const reopened = stampChanged({ ...emptyData(), tasks: [done] }, { tasks: [{ ...done, completed: false }] }, 6, sam).tasks![0];
    expect(reopened.completedBy).toBeUndefined();
    expect(reopened.completedAt).toBeUndefined();
  });

  it('adds no author fields when signed out', () => {
    const out = stampChanged(emptyData(), { tasks: [makeTask({ id: 'n' })] }, 3, null).tasks![0];
    expect(out.createdBy).toBeUndefined();
    expect(out.updatedAt).toBe(3);
  });
});

describe('store attribution and activity', () => {
  it('attributes actions to the signed-in user and writes the log', () => {
    useSession.setState({ me: sam, people: [sam, alex] });
    const pid = s().addProject({ title: 'P' });
    const id = s().addTask({ projectId: pid, title: 'Paint' })!;
    expect(s().tasks[0]).toMatchObject({ createdBy: 'u1' });
    useSession.setState({ me: alex });
    s().toggleTask(id);
    expect(s().tasks[0]).toMatchObject({ completedBy: 'u2' });
    s().updateTask(id, { assigneeId: 'u1' });
    const log = s().activity.map((e) => `${e.byName}:${e.kind}:${e.entityType}`);
    expect(log).toEqual(['Sam:created:project', 'Sam:created:task', 'Alex:completed:task', 'Alex:assigned:task']);
  });

  it('still logs (without a name) while signed out, and clearAll resets the log', () => {
    s().addProject({ title: 'P' });
    expect(s().activity[0]).toMatchObject({ by: null, kind: 'created' });
    s().clearAll();
    expect(s().activity).toEqual([]);
  });

  it('does not write events for remote setState', () => {
    usePunchlistStore.setState({ tasks: [makeTask({ id: 'r' })] });
    expect(s().activity).toEqual([]);
  });
});

describe('nameOf', () => {
  it('says You for me, the member name for others and Someone for strangers', () => {
    const session = { me: sam, people: [sam, alex] } as ReturnType<typeof useSession.getState>;
    expect(nameOf('u1', session)).toBe('You');
    expect(nameOf('u2', session)).toBe('Alex');
    expect(nameOf('zz', session)).toBe('Someone');
    expect(nameOf(null, session)).toBe('Someone');
  });
});
