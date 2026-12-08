import type { DateString, OrderItem, Task } from './types';
import { addDays, daysBetween, todayISO } from '../lib/date';

export interface Average {
  /** Mean whole-or-fractional days; null when no task has the data. */
  days: number | null;
  /** Tasks that contributed. */
  count: number;
}

export interface TaskStats {
  wait: Average;
  work: Average;
  total: Average;
  completedWeek: number;
  completedMonth: number;
}

const average = (values: number[]): Average => ({
  days: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
  count: values.length,
});

const dayOf = (ms: number): DateString => todayISO(new Date(ms));

/** Latest delivery among the orders that unblocked the task, or null if none was delivered with a date. */
function deliveredOn(task: Task, orders: OrderItem[]): DateString | null {
  const dates = task.blockedByOrderIds
    .map((id) => orders.find((o) => o.id === id)?.deliveredDate)
    .filter((d): d is DateString => Boolean(d));
  return dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : null;
}

/** Days from delivery to first start, first start to done, and delivery to done. */
export function getTaskStats(tasks: Task[], orders: OrderItem[], today: DateString): TaskStats {
  const wait: number[] = [];
  const work: number[] = [];
  const total: number[] = [];
  const weekStart = addDays(today, -6);
  const monthStart = addDays(today, -29);
  let completedWeek = 0;
  let completedMonth = 0;

  tasks.forEach((t) => {
    const delivered = deliveredOn(t, orders);
    const { startedAt } = t;
    const done = t.completed && t.completedAt ? dayOf(t.completedAt) : null;
    if (delivered && startedAt) wait.push(Math.max(0, daysBetween(delivered, startedAt)));
    if (startedAt && done) work.push(Math.max(0, daysBetween(startedAt, done)));
    if (delivered && done) total.push(Math.max(0, daysBetween(delivered, done)));
    if (done && done >= weekStart && done <= today) completedWeek += 1;
    if (done && done >= monthStart && done <= today) completedMonth += 1;
  });

  return {
    wait: average(wait), work: average(work), total: average(total), completedWeek, completedMonth,
  };
}
