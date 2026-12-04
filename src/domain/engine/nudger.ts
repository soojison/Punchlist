import type { OrderItem, Task } from '../types';
import { daysBetween } from '../../lib/date';
import { isReady } from './blocking';
import { smartScore, type ScoreContext } from './scoring';
import { tasksWaitingOnOrder } from './unlocks';

export const NUDGE_THRESHOLD_DAYS = 3;
export const RETURN_ALERT_WINDOW_DAYS = 7;

export interface SittingItem {
  order: OrderItem;
  daysSitting: number;
  waitingTasks: Task[];
  /** Best task to start: highest-scored ready task, else the first waiting one. */
  jumpTask: Task;
}

/** Delivered orders with unfinished dependent tasks, sitting >= minDays. */
export function getSittingItems(
  ctx: ScoreContext,
  minDays: number = NUDGE_THRESHOLD_DAYS,
): SittingItem[] {
  const items: SittingItem[] = [];
  ctx.orders.forEach((order) => {
    if (order.status !== 'Delivered') return;
    const waitingTasks = tasksWaitingOnOrder(order.id, ctx.tasks);
    // Work already underway on any waiting task means the box is no longer idle.
    if (waitingTasks.length === 0 || waitingTasks.some((t) => t.inProgress)) return;
    const daysSitting = daysBetween(order.deliveredDate ?? ctx.today, ctx.today);
    if (daysSitting < minDays) return;
    const ready = waitingTasks
      .filter((t) => isReady(t, ctx.tasks, ctx.orders))
      .sort((a, b) => smartScore(b, ctx) - smartScore(a, ctx));
    items.push({
      order, daysSitting, waitingTasks, jumpTask: ready[0] ?? waitingTasks[0],
    });
  });
  return items.sort((a, b) => b.daysSitting - a.daysSitting);
}

export interface ReturnAlert {
  order: OrderItem;
  daysLeft: number;
  returnTask: Task | null;
}

/** Orders flagged Needs Return whose deadline is within the window (or overdue). */
export function getApproachingReturns(
  ctx: ScoreContext,
  withinDays: number = RETURN_ALERT_WINDOW_DAYS,
): ReturnAlert[] {
  return ctx.orders
    .filter((o) => o.status === 'Needs Return' && o.returnByDate)
    .map((order) => ({
      order,
      daysLeft: daysBetween(ctx.today, order.returnByDate as string),
      returnTask: ctx.tasks.find((t) => t.linkedOrderId === order.id && t.isReturnTask) ?? null,
    }))
    .filter((a) => a.daysLeft <= withinDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
