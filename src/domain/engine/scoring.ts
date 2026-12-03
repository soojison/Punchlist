import type {
  DateString, DistressEntry, DistressLevel, Effort, OrderItem, Priority, Project, Task,
} from '../types';
import { daysBetween } from '../../lib/date';
import { downstreamOfTask } from './unlocks';

export const PRIORITY_WEIGHT: Record<Priority, number> = {
  Critical: 40, High: 30, Medium: 20, Low: 10,
};
export const DISTRESS_BOOST: Record<DistressLevel, number> = { 3: 25, 2: 15, 1: 5 };
export const QUICK_WIN_BONUS: Record<Effort, number> = {
  XS: 12, S: 8, M: 3, L: 0,
};
/** Rough time per effort size, used to rank quick wins. */
export const EFFORT_MINUTES: Record<Effort, number> = {
  XS: 15, S: 60, M: 240, L: 480,
};
export const BOTTLENECK_POINTS = 8;
export const RETURN_BASE = 15;
export const RETURN_URGENT = 35;
export const RETURN_URGENT_WINDOW_DAYS = 7;

export interface ScoreContext {
  tasks: Task[];
  orders: OrderItem[];
  projects: Project[];
  distress: DistressEntry[];
  today: DateString;
}

export interface ScoreBreakdown {
  priority: number;
  distress: number;
  bottleneck: number;
  quickWin: number;
  returnUrgency: number;
  total: number;
}

export function distressForTask(task: Task, ctx: ScoreContext): DistressEntry | null {
  const project = ctx.projects.find((p) => p.id === task.projectId);
  if (!project?.sourceDistressId) return null;
  return ctx.distress.find((d) => d.id === project.sourceDistressId) ?? null;
}

function returnUrgency(task: Task, ctx: ScoreContext): number {
  if (!task.isReturnTask) return 0;
  const order = ctx.orders.find((o) => o.id === task.linkedOrderId);
  if (order?.returnByDate
    && daysBetween(ctx.today, order.returnByDate) <= RETURN_URGENT_WINDOW_DAYS) {
    return RETURN_URGENT;
  }
  return RETURN_BASE;
}

export function scoreBreakdown(task: Task, ctx: ScoreContext): ScoreBreakdown {
  const distress = distressForTask(task, ctx);
  const parts = {
    priority: PRIORITY_WEIGHT[task.priority],
    distress: distress ? DISTRESS_BOOST[distress.distressLevel] : 0,
    bottleneck: downstreamOfTask(task.id, ctx.tasks).length * BOTTLENECK_POINTS,
    quickWin: QUICK_WIN_BONUS[task.effort],
    returnUrgency: returnUrgency(task, ctx),
  };
  return { ...parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}

export function smartScore(task: Task, ctx: ScoreContext): number {
  return scoreBreakdown(task, ctx).total;
}
