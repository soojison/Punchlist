import type {
  DateString, DistressEntry, OrderItem, Project, Task,
} from '../domain/types';
import type { AppData } from './usePunchlistStore';
import { getDependencies, isReady } from '../domain/engine/blocking';
import { sortByStep, taskLevels } from '../domain/taskOrder';
import {
  distressForTask, scoreBreakdown, type ScoreBreakdown, type ScoreContext,
} from '../domain/engine/scoring';
import {
  getApproachingReturns, getSittingItems, type ReturnAlert, type SittingItem,
} from '../domain/engine/nudger';
import { downstreamOfTask, tasksWaitingOnOrder } from '../domain/engine/unlocks';
import { matchesTags, tagGroup, TAG_GROUP_ORDER } from '../lib/tags';
import { orderProjectIds } from '../domain/orders';

export const toCtx = (data: AppData, today: DateString): ScoreContext => ({ ...data, today });

const projectTags = (projectId: string, projects: Project[]) => (
  projects.find((p) => p.id === projectId)?.tags ?? []);

/** Item tags plus its project's tags, so room tags on a project filter its tasks. */
export const effectiveTags = (
  item: { tags: string[]; projectId: string | null; alsoUsedIn?: string[] },
  projects: Project[],
): string[] => Array.from(new Set([
  ...item.tags,
  ...orderProjectIds(item).flatMap((id) => projectTags(id, projects)),
]));

/** Every tag in use, grouped order: room, trade, action, other. */
export function getTagOptions(data: AppData): string[] {
  const all = new Set<string>();
  [...data.tasks, ...data.orders, ...data.projects, ...data.distress].forEach((x) => x.tags.forEach((t) => all.add(t)));
  return Array.from(all).sort((a, b) => {
    const g = TAG_GROUP_ORDER.indexOf(tagGroup(a)) - TAG_GROUP_ORDER.indexOf(tagGroup(b));
    return g || a.localeCompare(b);
  });
}

export interface QueueItem {
  task: Task;
  project: Project | undefined;
  distress: DistressEntry | null;
  score: ScoreBreakdown;
  unlocks: number;
}

/** Ready tasks, ranked by Smart Score (ties keep insertion order). */
export function getActionQueue(data: AppData, activeTags: string[], today: DateString): QueueItem[] {
  const ctx = toCtx(data, today);
  return data.tasks
    .filter((t) => isReady(t, data.tasks, data.orders))
    .filter((t) => matchesTags(effectiveTags(t, data.projects), activeTags))
    .map((task) => ({
      task,
      project: data.projects.find((p) => p.id === task.projectId),
      distress: distressForTask(task, ctx),
      score: scoreBreakdown(task, ctx),
      unlocks: downstreamOfTask(task.id, data.tasks).length,
    }))
    // Equal scores follow the order the user arranged the tasks in.
    .sort((a, b) => b.score.total - a.score.total || (a.task.sortOrder ?? 0) - (b.task.sortOrder ?? 0));
}

export interface Alerts {
  sitting: SittingItem[];
  returns: ReturnAlert[];
}

export function getAlerts(data: AppData, activeTags: string[], today: DateString): Alerts {
  const ctx = toCtx(data, today);
  const orderVisible = (o: OrderItem) => matchesTags(effectiveTags(o, data.projects), activeTags);
  return {
    sitting: getSittingItems(ctx).filter((s) => orderVisible(s.order)),
    returns: getApproachingReturns(ctx).filter((r) => orderVisible(r.order)),
  };
}

export type OrderGroupKey = 'transit' | 'delivered' | 'needed' | 'returns';

export const ORDER_GROUP_LABEL: Record<OrderGroupKey, string> = {
  transit: 'In Transit / Ordered',
  delivered: 'Delivered & Sitting Around',
  needed: 'Needs to Be Ordered',
  returns: 'Returns',
};

const ORDER_GROUP_OF: Record<OrderItem['status'], OrderGroupKey> = {
  Needed: 'needed',
  Ordered: 'transit',
  Shipped: 'transit',
  Delivered: 'delivered',
  'Needs Return': 'returns',
  Returned: 'returns',
};

export interface OrderCardData {
  order: OrderItem;
  /** Every project that uses the order, the one it was placed for first. */
  projects: Project[];
  unlocks: Task[];
  daysSitting: number | null;
}

export function groupOrders(
  data: AppData,
  activeTags: string[],
  today: DateString,
): Record<OrderGroupKey, OrderCardData[]> {
  const sitting = new Map(getSittingItems(toCtx(data, today), 0).map((s) => [s.order.id, s.daysSitting]));
  const groups: Record<OrderGroupKey, OrderCardData[]> = {
    transit: [], delivered: [], needed: [], returns: [],
  };
  data.orders
    .filter((o) => matchesTags(effectiveTags(o, data.projects), activeTags))
    .forEach((order) => {
      groups[ORDER_GROUP_OF[order.status]].push({
        order,
        projects: orderProjectIds(order)
          .map((id) => data.projects.find((p) => p.id === id))
          .filter((p): p is Project => Boolean(p)),
        unlocks: tasksWaitingOnOrder(order.id, data.tasks),
        daysSitting: sitting.get(order.id) ?? null,
      });
    });
  return groups;
}

export function getSortedDistress(data: AppData, activeTags: string[]): DistressEntry[] {
  return data.distress
    .filter((d) => matchesTags(d.tags, activeTags))
    .sort((a, b) => {
      if ((a.status === 'Resolved') !== (b.status === 'Resolved')) return a.status === 'Resolved' ? 1 : -1;
      return b.distressLevel - a.distressLevel || b.createdAt - a.createdAt;
    });
}

export interface StepView {
  task: Task;
  /** 1-based. Tasks with no task prerequisites are all step 1 (any order). */
  step: number;
  /** How many tasks share this step; more than one means they are parallel. */
  stepSize: number;
  firstInStep: boolean;
  lastInStep: boolean;
  dependencies: ReturnType<typeof getDependencies>;
  ready: boolean;
}

/** Tasks of a project grouped into steps by their dependencies, in the user's order within a step. */
export function getProjectSteps(data: AppData, projectId: string | null): StepView[] {
  const inScope = data.tasks.filter((t) => t.projectId === projectId);
  const levels = taskLevels(inScope);
  const sorted = sortByStep(inScope);
  const sizeOf = new Map<number, number>();
  sorted.forEach((t) => sizeOf.set(levels.get(t.id) ?? 0, (sizeOf.get(levels.get(t.id) ?? 0) ?? 0) + 1));
  return sorted.map((task, i) => {
    const level = levels.get(task.id) ?? 0;
    return {
      task,
      step: level + 1,
      stepSize: sizeOf.get(level) ?? 1,
      firstInStep: i === 0 || (levels.get(sorted[i - 1].id) ?? 0) !== level,
      lastInStep: i === sorted.length - 1 || (levels.get(sorted[i + 1].id) ?? 0) !== level,
      dependencies: getDependencies(task, data.tasks, data.orders),
      ready: isReady(task, data.tasks, data.orders),
    };
  });
}
