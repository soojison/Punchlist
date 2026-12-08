import { getTaskStats } from './stats';
import type { OrderItem, Task } from './types';

const TODAY = '2026-12-08';
const ms = (iso: string) => new Date(`${iso}T12:00:00`).getTime();

const order = (id: string, deliveredDate: string | null) => ({ id, deliveredDate }) as OrderItem;
const task = (over: Partial<Task>) => ({
  id: 't', blockedByOrderIds: [], completed: false, ...over,
}) as Task;

describe('getTaskStats', () => {
  it('returns nulls and zero counts for no data', () => {
    const s = getTaskStats([], [], TODAY);
    expect(s.wait).toEqual({ days: null, count: 0 });
    expect(s.work.days).toBeNull();
    expect(s.total.days).toBeNull();
    expect(s.completedWeek).toBe(0);
    expect(s.completedMonth).toBe(0);
  });

  it('averages wait, work and total across tasks that have the data', () => {
    const orders = [order('o1', '2026-12-01')];
    const tasks = [
      task({
        id: 'a', blockedByOrderIds: ['o1'], startedAt: '2026-12-03', completed: true, completedAt: ms('2026-12-06'),
      }),
      task({
        id: 'b', blockedByOrderIds: ['o1'], startedAt: '2026-12-05', completed: true, completedAt: ms('2026-12-05'),
      }),
    ];
    const s = getTaskStats(tasks, orders, TODAY);
    expect(s.wait).toEqual({ days: 3, count: 2 });
    expect(s.work).toEqual({ days: 1.5, count: 2 });
    expect(s.total).toEqual({ days: 4.5, count: 2 });
  });

  it('skips tasks missing a start or delivery date and clamps negatives to zero', () => {
    const orders = [order('o1', '2026-12-05'), order('o2', null)];
    const tasks = [
      task({ id: 'noStart', blockedByOrderIds: ['o1'], completed: true, completedAt: ms('2026-12-07') }),
      task({ id: 'noDelivery', blockedByOrderIds: ['o2'], startedAt: '2026-12-02' }),
      task({ id: 'early', blockedByOrderIds: ['o1'], startedAt: '2026-12-03' }),
    ];
    const s = getTaskStats(tasks, orders, TODAY);
    expect(s.wait).toEqual({ days: 0, count: 1 });
    expect(s.work.count).toBe(0);
    expect(s.total).toEqual({ days: 2, count: 1 });
  });

  it('measures from the latest delivery when several orders block a task', () => {
    const orders = [order('o1', '2026-12-01'), order('o2', '2026-12-04')];
    const t = task({ blockedByOrderIds: ['o1', 'o2'], startedAt: '2026-12-06' });
    expect(getTaskStats([t], orders, TODAY).wait.days).toBe(2);
  });

  it('counts completions in the last 7 and 30 days, boundaries inclusive', () => {
    const done = (iso: string) => task({ completed: true, completedAt: ms(iso) });
    const s = getTaskStats([
      done('2026-12-08'), done('2026-12-02'), done('2026-12-01'), done('2026-11-09'), done('2026-11-08'),
    ], [], TODAY);
    expect(s.completedWeek).toBe(2);
    expect(s.completedMonth).toBe(4);
  });
});
