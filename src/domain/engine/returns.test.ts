import { closeReturnedOrder, flagForReturn, orderReplacement } from './returns';
import { isReady } from './blocking';
import { TODAY, makeOrder, makeTask } from '../../test/factories';

const base = () => ({
  orders: [makeOrder({ status: 'Delivered', deliveredDate: TODAY, store: 'IKEA', name: 'Shoe Bench' })],
  tasks: [
    makeTask({ id: 'mount', blockedByOrderIds: ['o1'] }),
    makeTask({ id: 'other-project', projectId: 'p2', blockedByOrderIds: ['o1'] }),
  ],
});

describe('flagForReturn', () => {
  it('runs the chain reaction: order state, return task, re-block', () => {
    const state = base();
    expect(isReady(state.tasks[0], state.tasks, state.orders)).toBe(true);

    const result = flagForReturn(state, 'o1', TODAY, { taskId: 'rt' });
    expect(result).not.toBeNull();
    const next = result!;

    expect(next.orders[0].status).toBe('Needs Return');
    expect(next.orders[0].returnByDate).toBe('2027-01-02');

    const rt = next.tasks.find((t) => t.id === 'rt')!;
    expect(rt).toMatchObject({
      title: 'Return Shoe Bench to IKEA',
      isReturnTask: true,
      linkedOrderId: 'o1',
      projectId: 'p1',
      tags: ['#returns', '#errands'],
    });

    expect(isReady(next.tasks[0], next.tasks, next.orders)).toBe(false);
  });

  it('names the typed-in store on the return task when the store is Other', () => {
    const s = base();
    s.orders[0] = { ...s.orders[0], store: 'Other', storeName: 'Costco' };
    expect(flagForReturn(s, 'o1', TODAY)!.tasks.at(-1)!.title).toBe('Return Shoe Bench to Costco');
    s.orders[0] = { ...s.orders[0], storeName: '  ' };
    expect(flagForReturn(s, 'o1', TODAY)!.tasks.at(-1)!.title).toBe('Return Shoe Bench to Other');
  });

  it('honors a custom returnByDate', () => {
    const next = flagForReturn(base(), 'o1', TODAY, { returnByDate: '2026-12-10' })!;
    expect(next.orders[0].returnByDate).toBe('2026-12-10');
  });

  it('refuses unknown or non-delivered orders', () => {
    expect(flagForReturn(base(), 'nope', TODAY)).toBeNull();
    const s = base();
    s.orders[0].status = 'Ordered';
    expect(flagForReturn(s, 'o1', TODAY)).toBeNull();
  });
});

describe('orderReplacement', () => {
  const flagged = () => flagForReturn(base(), 'o1', TODAY, { taskId: 'rt' })!;

  it('creates a Needed order and rewires every task waiting on it, in any project', () => {
    const next = orderReplacement(flagged(), 'o1', 'o2')!;
    expect(next.orders.find((o) => o.id === 'o2')).toMatchObject({
      status: 'Needed', name: 'Shoe Bench', store: 'IKEA', projectId: 'p1',
    });
    expect(next.tasks.find((t) => t.id === 'mount')!.blockedByOrderIds).toEqual(['o2']);
    expect(next.tasks.find((t) => t.id === 'other-project')!.blockedByOrderIds).toEqual(['o2']);
  });

  it('carries over the custom store name and shared projects', () => {
    const s = flagged();
    s.orders[0] = { ...s.orders[0], store: 'Other', storeName: 'Costco', alsoUsedIn: ['p2'] };
    const rep = orderReplacement(s, 'o1', 'o2')!.orders.find((o) => o.id === 'o2')!;
    expect(rep).toMatchObject({ store: 'Other', storeName: 'Costco', alsoUsedIn: ['p2'] });
  });

  it('keeps downstream tasks blocked until the replacement is Delivered', () => {
    const next = orderReplacement(flagged(), 'o1', 'o2')!;
    const mount = next.tasks.find((t) => t.id === 'mount')!;
    expect(isReady(mount, next.tasks, next.orders)).toBe(false);
    const delivered = next.orders.map((o) => (o.id === 'o2' ? { ...o, status: 'Delivered' as const } : o));
    expect(isReady(mount, next.tasks, delivered)).toBe(true);
  });

  it('only works on returned/needs-return orders', () => {
    expect(orderReplacement(base(), 'o1')).toBeNull();
  });

  it('preserves other blockers when rewiring', () => {
    const s = flagged();
    s.tasks[0].blockedByOrderIds = ['o1', 'oX'];
    const next = orderReplacement(s, 'o1', 'o2')!;
    expect(next.tasks[0].blockedByOrderIds).toEqual(['o2', 'oX']);
  });
});

describe('closeReturnedOrder', () => {
  it('marks the order Returned once the return task is complete', () => {
    const s = flagForReturn(base(), 'o1', TODAY, { taskId: 'rt' })!;
    const done = { ...s, tasks: s.tasks.map((t) => (t.id === 'rt' ? { ...t, completed: true } : t)) };
    expect(closeReturnedOrder(done, 'rt')[0].status).toBe('Returned');
  });

  it('does nothing for incomplete or non-return tasks', () => {
    const s = flagForReturn(base(), 'o1', TODAY, { taskId: 'rt' })!;
    expect(closeReturnedOrder(s, 'rt')[0].status).toBe('Needs Return');
    expect(closeReturnedOrder(s, 'mount')[0].status).toBe('Needs Return');
  });
});
