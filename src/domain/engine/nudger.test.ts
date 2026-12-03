import { getApproachingReturns, getSittingItems } from './nudger';
import {
  TODAY, makeCtx, makeOrder, makeTask,
} from '../../test/factories';
import { addDays } from '../../lib/date';

const delivered = (daysAgo: number) => makeOrder({
  status: 'Delivered', deliveredDate: addDays(TODAY, -daysAgo),
});
const waiting = (over = {}) => makeTask({ blockedByOrderIds: ['o1'], ...over });

describe('getSittingItems', () => {
  it('flags at exactly 3 days but not 2', () => {
    const t = waiting();
    expect(getSittingItems(makeCtx({ tasks: [t], orders: [delivered(2)] }))).toHaveLength(0);
    const [item] = getSittingItems(makeCtx({ tasks: [t], orders: [delivered(3)] }));
    expect(item.daysSitting).toBe(3);
    expect(item.jumpTask.id).toBe(t.id);
  });

  it('ignores delivered orders whose dependents are all complete or absent', () => {
    expect(getSittingItems(makeCtx({
      tasks: [waiting({ completed: true })], orders: [delivered(10)],
    }))).toHaveLength(0);
    expect(getSittingItems(makeCtx({ orders: [delivered(10)] }))).toHaveLength(0);
  });

  it('ignores non-delivered orders', () => {
    expect(getSittingItems(makeCtx({
      tasks: [waiting()], orders: [makeOrder({ status: 'Shipped' })],
    }))).toHaveLength(0);
  });

  it('prefers the highest-scored ready task as the jump target', () => {
    const low = waiting({ id: 'low', priority: 'Low' });
    const high = waiting({ id: 'high', priority: 'Critical' });
    const [item] = getSittingItems(makeCtx({
      tasks: [low, high], orders: [delivered(5)],
    }));
    expect(item.jumpTask.id).toBe('high');
  });

  it('falls back to a waiting task when none are ready', () => {
    const blocker = makeTask({ id: 'pre' });
    const t = waiting({ id: 'w', blockedByTaskIds: ['pre'] });
    const [item] = getSittingItems(makeCtx({
      tasks: [blocker, t], orders: [delivered(5)],
    }));
    expect(item.jumpTask.id).toBe('w');
  });

  it('sorts longest-sitting first', () => {
    const o2 = { ...delivered(9), id: 'o2' };
    const ctx = makeCtx({
      tasks: [waiting({ id: 'a' }), makeTask({ id: 'b', blockedByOrderIds: ['o2'] })],
      orders: [delivered(4), o2],
    });
    expect(getSittingItems(ctx).map((i) => i.order.id)).toEqual(['o2', 'o1']);
  });
});

describe('getApproachingReturns', () => {
  const ret = (days: number) => makeOrder({
    status: 'Needs Return', returnByDate: addDays(TODAY, days),
  });

  it('includes <= 7 days and overdue, excludes later', () => {
    expect(getApproachingReturns(makeCtx({ orders: [ret(7)] }))).toHaveLength(1);
    expect(getApproachingReturns(makeCtx({ orders: [ret(-1)] }))[0].daysLeft).toBe(-1);
    expect(getApproachingReturns(makeCtx({ orders: [ret(8)] }))).toHaveLength(0);
  });

  it('links the return task', () => {
    const rt = makeTask({ id: 'rt', isReturnTask: true, linkedOrderId: 'o1' });
    const [a] = getApproachingReturns(makeCtx({ tasks: [rt], orders: [ret(3)] }));
    expect(a.returnTask?.id).toBe('rt');
  });
});
