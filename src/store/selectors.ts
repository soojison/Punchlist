import type {
  DateString, DistressEntry, OrderItem, Project, Task,
} from '../domain/types';
import type { AppData } from './usePunchlistStore';
import { getDependencies, isReady, type Dependency } from '../domain/engine/blocking';
import { isParked } from '../domain/engine/parking';
import { sortByStep, taskLevels } from '../domain/taskOrder';
import {
  distressForTask, EFFORT_MINUTES, scoreBreakdown, type ScoreBreakdown, type ScoreContext,
} from '../domain/engine/scoring';
import {
  getApproachingReturns, getSittingItems, type ReturnAlert, type SittingItem,
} from '../domain/engine/nudger';
import { downstreamOfTask, tasksWaitingOnOrder } from '../domain/engine/unlocks';
import { matchesTags, tagGroup, TAG_GROUP_ORDER } from '../lib/tags';
import { daysBetween } from '../lib/date';
import { orderInProject } from '../domain/orders';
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

export interface TagUsage {
  tag: string;
  tasks: number;
  orders: number;
  projects: number;
  distress: number;
  total: number;
}

/** How many items use each tag, in the same order as the filter card. */
export function getTagUsage(data: AppData): TagUsage[] {
  const count = (items: { tags: string[] }[], tag: string) => items.filter((i) => i.tags.includes(tag)).length;
  return getTagOptions(data).map((tag) => {
    const tasks = count(data.tasks, tag);
    const orders = count(data.orders, tag);
    const projects = count(data.projects, tag);
    const distress = count(data.distress, tag);
    return {
      tag, tasks, orders, projects, distress, total: tasks + orders + projects + distress,
    };
  });
}

/**
 * Does a project (or the no-project inbox, `null`) have anything matching the active tags?
 * Its own tags count, and so does any task or order in it (which also carry the project's tags).
 */
export function projectMatchesTags(data: AppData, projectId: string | null, activeTags: string[]): boolean {
  if (activeTags.length === 0) return true;
  const project = data.projects.find((p) => p.id === projectId);
  if (project && matchesTags(project.tags, activeTags)) return true;
  return data.tasks.some((t) => t.projectId === projectId && matchesTags(effectiveTags(t, data.projects), activeTags))
    || data.orders.some((o) => orderInProject(o, projectId) && matchesTags(effectiveTags(o, data.projects), activeTags));
}

export type QueueSort = 'smart' | 'quick' | 'distress' | 'unblocks';
export interface QueueOptions {
  /** Also list tasks that are waiting on something (greyed, with the reasons). */
  showBlocked: boolean;
  sortBy: QueueSort;
}
const DEFAULT_QUEUE_OPTIONS: QueueOptions = { showBlocked: false, sortBy: 'smart' };

export interface QueueItem {
  task: Task;
  project: Project | undefined;
  distress: DistressEntry | null;
  score: ScoreBreakdown;
  unlocks: number;
  blocked: boolean;
  /** What is still in the way (empty for ready tasks). */
  blockers: Dependency[];
}

/** Ready tasks (plus blocked ones on request), ranked; ready always sorts above blocked. */
export function getActionQueue(
  data: AppData,
  activeTags: string[],
  today: DateString,
  opts: QueueOptions = DEFAULT_QUEUE_OPTIONS,
): QueueItem[] {
  const ctx = toCtx(data, today);
  const by: Record<QueueSort, (a: QueueItem, b: QueueItem) => number> = {
    smart: (a, b) => b.score.total - a.score.total,
    quick: (a, b) => EFFORT_MINUTES[a.task.effort] - EFFORT_MINUTES[b.task.effort] || b.score.total - a.score.total,
    distress: (a, b) => b.score.distress - a.score.distress || b.score.total - a.score.total,
    unblocks: (a, b) => b.unlocks - a.unlocks || b.score.total - a.score.total,
  };
  return data.tasks
    .filter((t) => !t.completed && !isParked(t, today))
    .filter((t) => matchesTags(effectiveTags(t, data.projects), activeTags))
    .map((task): QueueItem => {
      const ready = isReady(task, data.tasks, data.orders);
      return {
        task,
        project: data.projects.find((p) => p.id === task.projectId),
        distress: distressForTask(task, ctx),
        score: scoreBreakdown(task, ctx),
        unlocks: downstreamOfTask(task.id, data.tasks).length,
        blocked: !ready,
        blockers: ready ? [] : getDependencies(task, data.tasks, data.orders).filter((d) => !d.met),
      };
    })
    .filter((item) => opts.showBlocked || !item.blocked)
    // Equal rank follows the order the user arranged the tasks in.
    .sort((a, b) => Number(a.blocked) - Number(b.blocked)
      || by[opts.sortBy](a, b)
      || (a.task.sortOrder ?? 0) - (b.task.sortOrder ?? 0));
}

export interface Counts {
  ready: number;
  blocked: number;
  onTheWay: number;
  sitting: number;
  activeDistress: number;
  projects: number;
}

/** Numbers for the header and tab badges (not narrowed by tag filters). */
export function getCounts(data: AppData, today: DateString): Counts {
  const open = data.tasks.filter((t) => !t.completed && !isParked(t, today));
  const ready = open.filter((t) => isReady(t, data.tasks, data.orders)).length;
  return {
    ready,
    blocked: open.length - ready,
    onTheWay: data.orders.filter((o) => o.status === 'Needed' || o.status === 'Ordered' || o.status === 'Shipped').length,
    sitting: getSittingItems(toCtx(data, today), 0).length,
    activeDistress: data.distress.filter((d) => d.status !== 'Resolved').length,
    projects: data.projects.length,
  };
}

/** Tasks set aside for now, oldest first. */
export function getParkedTasks(data: AppData, activeTags: string[], today: DateString): { task: Task; project: Project | undefined }[] {
  return data.tasks
    .filter((t) => isParked(t, today) && matchesTags(effectiveTags(t, data.projects), activeTags))
    .map((task) => ({ task, project: data.projects.find((p) => p.id === task.projectId) }));
}

/** Delivered orders whose tasks have not been finished, from the day they arrive. */
export function getSittingBoxes(data: AppData, activeTags: string[], today: DateString): SittingItem[] {
  return getSittingItems(toCtx(data, today), 0)
    .filter((s) => matchesTags(effectiveTags(s.order, data.projects), activeTags));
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
  /** Days since the longest-running in-progress task waiting on this order started (0 if undated); null if none. */
  inProgressDays: number | null;
}

function inProgressDaysFor(unlocks: Task[], today: DateString): number | null {
  const started = unlocks.filter((t) => t.inProgress);
  if (started.length === 0) return null;
  return Math.max(...started.map((t) => (t.inProgressSince ? daysBetween(t.inProgressSince, today) : 0)));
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
      const unlocks = tasksWaitingOnOrder(order.id, data.tasks);
      groups[ORDER_GROUP_OF[order.status]].push({
        order,
        projects: orderProjectIds(order)
          .map((id) => data.projects.find((p) => p.id === id))
          .filter((p): p is Project => Boolean(p)),
        unlocks,
        daysSitting: sitting.get(order.id) ?? null,
        inProgressDays: order.status === 'Delivered' ? inProgressDaysFor(unlocks, today) : null,
      });
    });
  return groups;
}

export type OrderFilter = 'all' | 'sitting' | 'transit' | 'delivered' | 'returns';

const inTransit = (o: OrderItem) => o.status === 'Needed' || o.status === 'Ordered' || o.status === 'Shipped';
const isReturn = (o: OrderItem) => o.status === 'Needs Return' || o.status === 'Returned';

export function orderMatchesFilter(card: OrderCardData, filter: OrderFilter): boolean {
  switch (filter) {
    case 'sitting': return card.order.status === 'Delivered' && card.daysSitting !== null;
    case 'transit': return inTransit(card.order);
    case 'delivered': return card.order.status === 'Delivered';
    case 'returns': return isReturn(card.order);
    default: return true;
  }
}

const orderRank = (c: OrderCardData): number => {
  if (c.order.status === 'Delivered' && c.daysSitting !== null) return 0;
  if (c.order.status === 'Needs Return') return 1;
  if (inTransit(c.order)) return 2;
  if (c.order.status === 'Delivered') return 3;
  return 4;
};

/** Sitting first, then open returns, then incoming by expected date, delivered, closed returns. */
export function sortOrderCards(cards: OrderCardData[]): OrderCardData[] {
  return [...cards].sort((a, b) => orderRank(a) - orderRank(b)
    || (orderRank(a) === 0 ? (b.daysSitting ?? 0) - (a.daysSitting ?? 0) : 0)
    || (a.order.expectedDeliveryDate ?? '9999').localeCompare(b.order.expectedDeliveryDate ?? '9999'));
}

export function orderFilterCounts(cards: OrderCardData[]): Record<OrderFilter, number> {
  const filters: OrderFilter[] = ['all', 'sitting', 'transit', 'delivered', 'returns'];
  return Object.fromEntries(filters.map((f) => [f, cards.filter((c) => orderMatchesFilter(c, f)).length])) as Record<OrderFilter, number>;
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
