import { getBlockers, isBlocked, isReady, wouldCreateCycle } from './blocking';
import type { OrderItem, Task } from '../types';

const task = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  projectId: 'p1',
  title: 'Task',
  isReturnTask: false,
  linkedOrderId: null,
  effort: 'S',
  priority: 'Medium',
  blockedByTaskIds: [],
  blockedByOrderIds: [],
  completed: false,
  tags: [],
  ...over,
});

const order = (over: Partial<OrderItem> = {}): OrderItem => ({
  id: 'o1',
  projectId: 'p1',
  name: 'Anchors',
  store: 'Amazon',
  status: 'Ordered',
  expectedDeliveryDate: null,
  deliveredDate: null,
  returnByDate: null,
  tags: [],
  ...over,
});

describe('blocking', () => {
  it('is ready with no blockers', () => {
    const t = task();
    expect(isReady(t, [t], [])).toBe(true);
  });

  it('is blocked by an incomplete prerequisite task, unblocked once done', () => {
    const pre = task({ id: 'pre', title: 'Patch drywall' });
    const t = task({ blockedByTaskIds: ['pre'] });
    expect(isBlocked(t, [pre, t], [])).toBe(true);
    expect(getBlockers(t, [pre, t], [])[0].label).toBe('Requires: Patch drywall');
    expect(isBlocked(t, [{ ...pre, completed: true }, t], [])).toBe(false);
  });

  it('is blocked by an undelivered order, unblocked when Delivered', () => {
    const t = task({ blockedByOrderIds: ['o1'] });
    expect(isBlocked(t, [t], [order()])).toBe(true);
    expect(isBlocked(t, [t], [order({ status: 'Delivered' })])).toBe(false);
  });

  it('re-blocks with replacement wording when order needs return', () => {
    const t = task({ blockedByOrderIds: ['o1'] });
    const [b] = getBlockers(t, [t], [order({ status: 'Needs Return' })]);
    expect(b.label).toBe('Waiting on replacement for Anchors');
  });

  it('is blocked when either kind of blocker is unmet', () => {
    const pre = task({ id: 'pre', completed: true });
    const t = task({ blockedByTaskIds: ['pre'], blockedByOrderIds: ['o1'] });
    expect(isBlocked(t, [pre, t], [order()])).toBe(true);
  });

  it('ignores deleted references', () => {
    const t = task({ blockedByTaskIds: ['gone'], blockedByOrderIds: ['gone'] });
    expect(isBlocked(t, [t], [])).toBe(false);
  });

  it('completed tasks are never ready', () => {
    const t = task({ completed: true });
    expect(isReady(t, [t], [])).toBe(false);
  });

  it('detects direct, transitive and self cycles', () => {
    const a = task({ id: 'a' });
    const b = task({ id: 'b', blockedByTaskIds: ['a'] });
    const c = task({ id: 'c', blockedByTaskIds: ['b'] });
    expect(wouldCreateCycle('a', 'a', [a])).toBe(true);
    expect(wouldCreateCycle('a', 'b', [a, b, c])).toBe(true);
    expect(wouldCreateCycle('a', 'c', [a, b, c])).toBe(true);
    expect(wouldCreateCycle('c', 'a', [a, b, c])).toBe(false);
  });
});
