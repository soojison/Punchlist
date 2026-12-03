import { deriveEvents, describeEvent } from './activity';
import { makeOrder, makeTask } from '../test/factories';

const actor = { uid: 'u1', name: 'Sam' };
const people = [{ uid: 'u2', name: 'Alex' }];

describe('deriveEvents', () => {
  it('logs created and deleted records with who did it', () => {
    const t = makeTask({ id: 'a', title: 'Patch' });
    const created = deriveEvents({ tasks: [] }, { tasks: [t] }, actor, 5);
    expect(created).toMatchObject([{ kind: 'created', entityType: 'task', entityTitle: 'Patch', by: 'u1', byName: 'Sam', at: 5 }]);
    const deleted = deriveEvents({ tasks: [t] }, { tasks: [] }, actor, 6);
    expect(deleted).toMatchObject([{ kind: 'deleted', entityId: 'a' }]);
  });

  it('logs completion and reopening of tasks', () => {
    const t = makeTask({ id: 'a' });
    const done = { ...t, completed: true };
    expect(deriveEvents({ tasks: [t] }, { tasks: [done] }, actor, 1).map((e) => e.kind)).toEqual(['completed']);
    expect(deriveEvents({ tasks: [done] }, { tasks: [t] }, actor, 1).map((e) => e.kind)).toEqual(['reopened']);
  });

  it('logs order status changes and assignment, naming the assignee', () => {
    const o = makeOrder({ id: 'o', status: 'Ordered' });
    const next = { ...o, status: 'Delivered' as const, assigneeId: 'u2' };
    const events = deriveEvents({ orders: [o] }, { orders: [next] }, actor, 1, people);
    expect(events.map((e) => [e.kind, e.detail])).toEqual([['status', 'Delivered'], ['assigned', 'Alex']]);
    const un = deriveEvents({ orders: [next] }, { orders: [{ ...next, assigneeId: null }] }, actor, 1, people);
    expect(un[0].detail).toBe('nobody');
  });

  it('ignores plain edits and untouched records, and works with no signed-in user', () => {
    const t = makeTask({ id: 'a' });
    const edited = { ...t, notes: 'hi' };
    expect(deriveEvents({ tasks: [t] }, { tasks: [edited] }, actor, 1)).toEqual([]);
    expect(deriveEvents({ tasks: [t] }, { tasks: [t] }, actor, 1)).toEqual([]);
    const [e] = deriveEvents({ tasks: [] }, { tasks: [t] }, null, 1);
    expect(e).toMatchObject({ by: null, byName: null });
  });

  it('falls back to "Someone" for an assignee who is not a member', () => {
    const t = makeTask({ id: 'a' });
    const [e] = deriveEvents({ tasks: [t] }, { tasks: [{ ...t, assigneeId: 'zz' }] }, actor, 1, people);
    expect(e.detail).toBe('Someone');
  });
});

describe('describeEvent', () => {
  it.each([
    [{ kind: 'created', entityType: 'order' }, 'added this order'],
    [{ kind: 'completed', entityType: 'task' }, 'marked it done'],
    [{ kind: 'status', entityType: 'order', detail: 'Delivered' }, 'set status to Delivered'],
    [{ kind: 'assigned', entityType: 'task', detail: 'Alex' }, 'assigned it to Alex'],
    [{ kind: 'assigned', entityType: 'task', detail: 'nobody' }, 'unassigned it'],
  ] as const)('%j -> %s', (e, text) => {
    expect(describeEvent(e)).toBe(text);
  });
});
