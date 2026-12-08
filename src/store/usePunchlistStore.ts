import { UNPARKED } from '../domain/engine/parking';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  ActivityEvent, Attributed, DateString, DistressEntry, DistressLevel, Effort, OrderItem, OrderStatus, Priority, Project,
  Store, TagCategory, Task,
} from '../domain/types';
import { wouldCreateCycle } from '../domain/engine/blocking';
import { closeReturnedOrder, flagForReturn as flagReturn, orderReplacement as replaceOrder } from '../domain/engine/returns';
import { distressToProject } from '../domain/engine/convert';
import { newId } from '../lib/id';
import { orderInProject, orderProjectIds, withProject } from '../domain/orders';
import { planMove, sortByStep, taskLevels } from '../domain/taskOrder';
import { nextSortOrder } from '../lib/sortOrder';
import { todayISO } from '../lib/date';
import {
  defaultTagGroup, normalizeTag, normalizeTags, setTagCategories,
} from '../lib/tags';
import { buildSampleData } from './sample';
import { deriveEvents } from '../domain/activity';
import { getActor, useSession } from '../sync/session';

export interface AppData {
  projects: Project[];
  distress: DistressEntry[];
  orders: OrderItem[];
  tasks: Task[];
}

export const emptyData = (): AppData => ({
  projects: [], distress: [], orders: [], tasks: [],
});

export interface NewTaskInput {
  projectId: string | null;
  title: string;
  effort?: Effort;
  priority?: Priority;
  tags?: string[];
  blockedByTaskIds?: string[];
  blockedByOrderIds?: string[];
}

export interface NewOrderInput {
  projectId: string | null;
  name: string;
  store?: Store;
  storeName?: string;
  alsoUsedIn?: string[];
  status?: OrderStatus;
  expectedDeliveryDate?: DateString | null;
  trackingUrl?: string;
  notes?: string;
  tags?: string[];
}

export interface NewDistressInput {
  title: string;
  notes?: string;
  distressLevel?: DistressLevel;
  tags?: string[];
}

export interface ConvertSetup {
  title?: string;
  description?: string;
  orders?: { name: string; store: Store; storeName?: string }[];
  /** waitsOn: "o:<index>" for a wizard order or "t:<index>" for an earlier wizard task. */
  tasks?: { title: string; effort: Effort; priority: Priority; waitsOn?: string[] }[];
}

interface PunchlistState extends AppData {
  /** Who did what, appended automatically by every store change. */
  activity: ActivityEvent[];
  /** Categories chosen for tags; shared through sync like the rest of the data. */
  tagCategories: TagCategory[];
  activeTags: string[];

  toggleTagFilter: (tag: string) => void;
  clearTagFilter: () => void;
  /** Rename a tag on every task, order, project and friction entry; renaming to an existing tag merges them. */
  renameTag: (from: string, to: string) => void;
  /** Choose a tag's category; choosing the built-in one clears the override. */
  setTagGroup: (tag: string, group: TagCategory['group']) => void;
  /** Remove a tag from everything that has it. */
  deleteTag: (tag: string) => void;

  addProject: (input: { title: string; description?: string; tags?: string[] }) => string;
  updateProject: (id: string, patch: Partial<Omit<Project, 'id'>>) => void;
  deleteProject: (id: string) => void;

  addDistress: (input: NewDistressInput) => string;
  updateDistress: (id: string, patch: Partial<Omit<DistressEntry, 'id'>>) => void;
  deleteDistress: (id: string) => void;
  convertDistress: (distressId: string, setup?: ConvertSetup) => string | null;
  /**
   * Attach a pain point to a project that already exists (or detach it with `null`).
   * A project solves at most one pain point, so a project that already has a
   * different one is left alone. Returns whether anything changed.
   */
  linkDistress: (distressId: string, projectId: string | null) => boolean;

  addOrder: (input: NewOrderInput) => string | null;
  updateOrder: (id: string, patch: Partial<Omit<OrderItem, 'id'>>) => void;
  setOrderStatus: (id: string, status: OrderStatus, today?: DateString) => void;
  deleteOrder: (id: string) => void;
  flagForReturn: (orderId: string, today?: DateString, returnByDate?: DateString) => string | null;
  orderReplacement: (orderId: string) => string | null;

  addTask: (input: NewTaskInput) => string | null;
  /** Returns false (and changes nothing) when the patch would create a dependency cycle. */
  updateTask: (id: string, patch: Partial<Omit<Task, 'id'>>) => boolean;
  /** Put a task where `targetId` is within the same project (the others shift). */
  moveTask: (id: string, targetId: string) => void;
  moveTaskBy: (id: string, delta: -1 | 1) => void;
  /** Move a task into a project (null = no project). It goes last, and the orders it waits on join the project. */
  assignTask: (id: string, projectId: string | null) => void;
  /** Share an order with one more project (an unassigned order adopts it as its home). */
  addOrderToProject: (orderId: string, projectId: string) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;

  importData: (data: AppData) => void;
  clearAll: () => void;
  loadSample: (today?: DateString) => void;
}

export const ENTITY_COLLECTIONS = ['projects', 'distress', 'orders', 'tasks'] as const;
export const COLLECTIONS = [...ENTITY_COLLECTIONS, 'activity', 'tagCategories'] as const;
export type CollectionName = typeof COLLECTIONS[number];
const MAX_ACTIVITY = 500;

type StampedSet = (
  partial: Partial<PunchlistState> | ((s: PunchlistState) => Partial<PunchlistState>),
) => void;

/**
 * Stamp `updatedAt` (and, when someone is signed in, who did it) on every
 * entity that is new or changed (by reference) in a store update. Sync applies
 * remote data through `setState` directly, which bypasses this so remote
 * timestamps and authors are kept.
 */
export function stampChanged(
  prev: AppData,
  next: Partial<AppData>,
  now: number = Date.now(),
  actor: { uid: string } | null = null,
  /** What goes in `updatedAt`; defaults to `now`. See `nextVersion`. */
  version: number = now,
): Partial<AppData> {
  const out: Partial<AppData> = { ...next };
  ENTITY_COLLECTIONS.forEach((key) => {
    const list = next[key] as (Attributed & { id: string; completed?: boolean; createdAt?: number })[] | undefined;
    if (!list) return;
    const before = new Map((prev[key] as { id: string }[]).map((e) => [e.id, e]));
    (out as Record<string, unknown>)[key] = list.map((e) => {
      const old = before.get(e.id) as (typeof e) | undefined;
      if (old === e) return e;
      const stamped = { ...e, updatedAt: version };
      if (!actor) return stamped;
      if (!old) {
        stamped.createdBy = actor.uid;
        if (key === 'tasks' || key === 'orders') stamped.createdAt = e.createdAt ?? now;
      } else {
        stamped.updatedBy = actor.uid;
      }
      if (key === 'tasks' && Boolean(old?.completed) !== Boolean(e.completed)) {
        const task = stamped as unknown as Task;
        if (e.completed) {
          task.completedBy = actor.uid;
          task.completedAt = now;
        } else {
          delete task.completedBy;
          delete task.completedAt;
        }
      }
      return stamped;
    });
  });
  return out;
}

/**
 * Version for a new edit: the clock time, but always above every `updatedAt`
 * already in the store. Sync keeps the highest `updatedAt` per record, so
 * without this a phone whose clock runs behind its partner's would stamp edits
 * lower than data it has already received, and they would lose to (or never
 * reach) the other phone.
 */
export function nextVersion(data: AppData, now: number): number {
  let max = 0;
  ENTITY_COLLECTIONS.forEach((key) => {
    (data[key] as { updatedAt?: number }[]).forEach((e) => { if ((e.updatedAt ?? 0) > max) max = e.updatedAt as number; });
  });
  return Math.max(now, max + 1);
}

const stampedSet = (rawSet: (fn: (s: PunchlistState) => Partial<PunchlistState>) => void): StampedSet => (
  (partial) => rawSet((s) => {
    const change = typeof partial === 'function' ? partial(s) : partial;
    const now = Date.now();
    const actor = getActor();
    const stamped = stampChanged(s, change, now, actor, nextVersion(s, now));
    // Writing `activity` directly (clear all) is a reset, not something to log.
    if ('activity' in change) return stamped;
    const events = deriveEvents(s, stamped, actor, now, useSession.getState().people);
    if (events.length === 0) return stamped;
    return { ...stamped, activity: [...s.activity, ...events].slice(-MAX_ACTIVITY) };
  }));

/** A category record stamped above every other one, so it wins the sync merge. */
function categoryFor(tag: string, group: TagCategory['group'], others: TagCategory[]): TagCategory {
  const newest = others.reduce((m, c) => Math.max(m, c.updatedAt ?? 0), 0);
  return {
    id: encodeURIComponent(tag), tag, group, updatedAt: Math.max(Date.now(), newest + 1),
  };
}

/** Apply `change` to the tags of every item that has `tag`; other items keep their identity (and `updatedAt`). */
function retag(s: AppData, tag: string, change: (tags: string[]) => string[]): AppData {
  const apply = <T extends { tags: string[] }>(list: T[]): T[] => list.map((x) => (x.tags.includes(tag) ? { ...x, tags: change(x.tags) } : x));
  return {
    projects: apply(s.projects), distress: apply(s.distress), orders: apply(s.orders), tasks: apply(s.tasks),
  };
}

/** Remove tasks and strip their ids from every remaining task's blockers. */
function removeTasks(tasks: Task[], ids: Set<string>): Task[] {
  return tasks
    .filter((t) => !ids.has(t.id))
    .map((t) => (t.blockedByTaskIds.some((id) => ids.has(id))
      ? { ...t, blockedByTaskIds: t.blockedByTaskIds.filter((id) => !ids.has(id)) }
      : t));
}

const stripOrder = (tasks: Task[], orderId: string): Task[] => tasks.map((t) => (
  t.blockedByOrderIds.includes(orderId)
    ? { ...t, blockedByOrderIds: t.blockedByOrderIds.filter((id) => id !== orderId) }
    : t));

const patchById = <T extends { id: string }>(
  list: T[],
  id: string,
  patch: Partial<Omit<NoInfer<T>, 'id'>>,
): T[] => list.map((x) => (x.id === id ? ({ ...x, ...patch } as T) : x));

export const usePunchlistStore = create<PunchlistState>()(
  persist(
    (rawSet, get) => ((set: StampedSet) => ({
      ...emptyData(),
      activity: [],
      tagCategories: [],
      activeTags: [],

      toggleTagFilter: (tag) => set((s) => ({
        activeTags: s.activeTags.includes(tag)
          ? s.activeTags.filter((t) => t !== tag)
          : [...s.activeTags, tag],
      })),
      clearTagFilter: () => set({ activeTags: [] }),
      renameTag: (from, to) => {
        const next = normalizeTag(to);
        if (!next || next === from) return;
        set((s) => {
          const moved = s.tagCategories.find((c) => c.tag === from);
          const taken = s.tagCategories.some((c) => c.tag === next);
          let tagCategories = s.tagCategories.filter((c) => c.tag !== from);
          // The category follows the tag, unless the name it merges into already has its own.
          if (moved && !taken) tagCategories = [...tagCategories, categoryFor(next, moved.group, tagCategories)];
          return {
            ...retag(s, from, (tags) => Array.from(new Set(tags.map((t) => (t === from ? next : t))))),
            tagCategories,
            activeTags: Array.from(new Set(s.activeTags.map((t) => (t === from ? next : t)))),
          };
        });
      },
      deleteTag: (tag) => set((s) => ({
        ...retag(s, tag, (tags) => tags.filter((t) => t !== tag)),
        tagCategories: s.tagCategories.filter((c) => c.tag !== tag),
        activeTags: s.activeTags.filter((t) => t !== tag),
      })),
      setTagGroup: (tag, group) => set((s) => {
        const rest = s.tagCategories.filter((c) => c.tag !== tag);
        if (group === defaultTagGroup(tag)) return { tagCategories: rest };
        return { tagCategories: [...rest, categoryFor(tag, group, rest)] };
      }),

      addProject: ({ title, description = '', tags = [] }) => {
        const project: Project = {
          id: newId(),
          title: title.trim(),
          description,
          sourceDistressId: null,
          status: 'Active',
          tags: normalizeTags(tags),
          createdAt: Date.now(),
        };
        set((s) => ({ projects: [...s.projects, project] }));
        return project.id;
      },

      updateProject: (id, patch) => set((s) => {
        const project = s.projects.find((p) => p.id === id);
        if (!project) return s;
        const next = { ...patch, ...(patch.tags ? { tags: normalizeTags(patch.tags) } : {}) };
        let { distress } = s;
        if (patch.status && project.sourceDistressId) {
          const target = patch.status === 'Completed' ? 'Resolved' : 'In Progress';
          distress = distress.map((d) => {
            if (d.id !== project.sourceDistressId) return d;
            if (target === 'Resolved') return { ...d, status: 'Resolved' };
            return d.status === 'Resolved' ? { ...d, status: 'In Progress' } : d;
          });
        }
        return { projects: patchById(s.projects, id, next), distress };
      }),

      deleteProject: (id) => set((s) => {
        const ownedTasks = new Set(s.tasks.filter((t) => t.projectId === id).map((t) => t.id));
        // Orders used only by this project go with it; shared orders stay with the others.
        const goneOrders = new Set<string>();
        const orders: OrderItem[] = [];
        s.orders.forEach((o) => {
          const all = orderProjectIds(o);
          if (!all.includes(id)) {
            orders.push(o);
            return;
          }
          const rest = all.filter((p) => p !== id);
          if (rest.length === 0) goneOrders.add(o.id);
          else orders.push({ ...o, projectId: rest[0], alsoUsedIn: rest.slice(1) });
        });
        return {
          projects: s.projects.filter((p) => p.id !== id),
          tasks: removeTasks(s.tasks, ownedTasks).map((t) => (
            t.blockedByOrderIds.some((o) => goneOrders.has(o))
              ? { ...t, blockedByOrderIds: t.blockedByOrderIds.filter((o) => !goneOrders.has(o)) }
              : t)),
          orders,
          distress: s.distress.map((d) => (d.linkedProjectId === id
            ? { ...d, linkedProjectId: null, status: d.status === 'Resolved' ? d.status : 'Logged' }
            : d)),
        };
      }),

      addDistress: ({
        title, notes = '', distressLevel = 2, tags = [],
      }) => {
        const entry: DistressEntry = {
          id: newId(),
          title: title.trim(),
          notes,
          distressLevel,
          tags: normalizeTags(tags),
          linkedProjectId: null,
          status: 'Logged',
          createdAt: Date.now(),
        };
        set((s) => ({ distress: [...s.distress, entry] }));
        return entry.id;
      },

      updateDistress: (id, patch) => set((s) => ({
        distress: patchById(s.distress, id, patch.tags ? { ...patch, tags: normalizeTags(patch.tags) } : patch),
      })),

      deleteDistress: (id) => set((s) => ({
        distress: s.distress.filter((d) => d.id !== id),
        projects: s.projects.map((p) => (p.sourceDistressId === id ? { ...p, sourceDistressId: null } : p)),
      })),

      linkDistress: (distressId, projectId) => {
        const { distress, projects } = get();
        const entry = distress.find((d) => d.id === distressId);
        if (!entry) return false;
        if (projectId !== null) {
          const target = projects.find((p) => p.id === projectId);
          if (!target) return false;
          if (target.sourceDistressId && target.sourceDistressId !== distressId) return false;
          if (entry.linkedProjectId === projectId && target.sourceDistressId === distressId) return false;
        } else if (!entry.linkedProjectId && !projects.some((p) => p.sourceDistressId === distressId)) {
          return false;
        }
        set((s) => ({
          // Detach from any project that pointed at this pain point, then attach to the new one.
          projects: s.projects.map((p) => {
            if (p.id === projectId) return { ...p, sourceDistressId: distressId };
            return p.sourceDistressId === distressId ? { ...p, sourceDistressId: null } : p;
          }),
          distress: patchById(s.distress, distressId, {
            linkedProjectId: projectId,
            status: entry.status === 'Resolved' ? entry.status : (projectId ? 'In Progress' : 'Logged'),
          }),
        }));
        return true;
      },

      convertDistress: (distressId, setup = {}) => {
        const entry = get().distress.find((d) => d.id === distressId);
        if (!entry || entry.linkedProjectId) return null;
        const { project, distress } = distressToProject(entry, {
          title: setup.title, description: setup.description,
        });

        const orders: OrderItem[] = (setup.orders ?? [])
          .filter((o) => o.name.trim())
          .map((o) => ({
            id: newId(),
            projectId: project.id,
            name: o.name.trim(),
            store: o.store,
            storeName: o.store === 'Other' ? o.storeName?.trim() || undefined : undefined,
            status: 'Needed',
            expectedDeliveryDate: null,
            deliveredDate: null,
            returnByDate: null,
            tags: [],
          }));

        // Wizard rows may be blank/filtered, so index maps are by original position.
        const rawOrders = setup.orders ?? [];
        const orderIdByIndex = new Map<number, string>();
        let oi = 0;
        rawOrders.forEach((o, i) => {
          if (o.name.trim()) { orderIdByIndex.set(i, orders[oi].id); oi += 1; }
        });

        const rawTasks = setup.tasks ?? [];
        const taskIdByIndex = new Map<number, string>();
        rawTasks.forEach((t, i) => { if (t.title.trim()) taskIdByIndex.set(i, newId()); });
        const tasks: Task[] = [];
        rawTasks.forEach((t, i) => {
          const id = taskIdByIndex.get(i);
          if (!id) return;
          const blockedByTaskIds: string[] = [];
          const blockedByOrderIds: string[] = [];
          (t.waitsOn ?? []).forEach((ref) => {
            const [kind, idx] = ref.split(':');
            const n = Number(idx);
            if (kind === 'o' && orderIdByIndex.has(n)) blockedByOrderIds.push(orderIdByIndex.get(n) as string);
            // Only earlier tasks can be prerequisites, which also rules out cycles.
            if (kind === 't' && n < i && taskIdByIndex.has(n)) blockedByTaskIds.push(taskIdByIndex.get(n) as string);
          });
          tasks.push({
            id,
            projectId: project.id,
            title: t.title.trim(),
            isReturnTask: false,
            linkedOrderId: null,
            effort: t.effort,
            priority: t.priority,
            blockedByTaskIds,
            blockedByOrderIds,
            completed: false,
            tags: [],
            sortOrder: nextSortOrder(),
          });
        });

        set((s) => ({
          projects: [...s.projects, project],
          distress: s.distress.map((d) => (d.id === distressId ? distress : d)),
          orders: [...s.orders, ...orders],
          tasks: [...s.tasks, ...tasks],
        }));
        return project.id;
      },

      addOrder: ({
        projectId, name, store = 'Other', storeName, alsoUsedIn = [], status = 'Needed', expectedDeliveryDate = null, trackingUrl, notes, tags = [],
      }) => {
        const known = new Set(get().projects.map((p) => p.id));
        if (projectId !== null && !known.has(projectId)) return null;
        const order: OrderItem = {
          id: newId(),
          projectId,
          name: name.trim(),
          store,
          storeName: store === 'Other' ? storeName?.trim() || undefined : undefined,
          alsoUsedIn: projectId === null ? [] : alsoUsedIn.filter((p) => p !== projectId && known.has(p)),
          status,
          expectedDeliveryDate,
          deliveredDate: status === 'Delivered' ? todayISO() : null,
          returnByDate: null,
          trackingUrl: trackingUrl || undefined,
          notes: notes?.trim() || undefined,
          tags: normalizeTags(tags),
        };
        set((s) => ({ orders: [...s.orders, order] }));
        return order.id;
      },

      updateOrder: (id, patch) => set((s) => ({
        orders: patchById(s.orders, id, patch.tags ? { ...patch, tags: normalizeTags(patch.tags) } : patch),
      })),

      setOrderStatus: (id, status, today = todayISO()) => {
        const order = get().orders.find((o) => o.id === id);
        if (!order || order.status === status) return;
        if (status === 'Needs Return') {
          get().flagForReturn(id, today);
          return;
        }
        set((s) => ({
          orders: patchById(s.orders, id, {
            status,
            deliveredDate: status === 'Delivered' ? today : null,
            returnByDate: status === 'Returned' ? order.returnByDate : null,
          }),
        }));
      },

      deleteOrder: (id) => set((s) => {
        const returnTasks = new Set(s.tasks.filter((t) => t.linkedOrderId === id).map((t) => t.id));
        return {
          orders: s.orders.filter((o) => o.id !== id),
          tasks: stripOrder(removeTasks(s.tasks, returnTasks), id),
        };
      }),

      flagForReturn: (orderId, today = todayISO(), returnByDate) => {
        const { orders, tasks } = get();
        const result = flagReturn({ orders, tasks }, orderId, today, { returnByDate });
        if (!result) return null;
        set({ orders: result.orders, tasks: result.tasks });
        return result.returnTaskId;
      },

      orderReplacement: (orderId) => {
        const { orders, tasks } = get();
        const result = replaceOrder({ orders, tasks }, orderId);
        if (!result) return null;
        set({ orders: result.orders, tasks: result.tasks });
        return result.replacementId;
      },

      addTask: ({
        projectId, title, effort = 'S', priority = 'Medium', tags = [], blockedByTaskIds = [], blockedByOrderIds = [],
      }) => {
        if (projectId !== null && !get().projects.some((p) => p.id === projectId)) return null;
        const task: Task = {
          id: newId(),
          projectId,
          title: title.trim(),
          isReturnTask: false,
          linkedOrderId: null,
          effort,
          priority,
          blockedByTaskIds,
          blockedByOrderIds,
          completed: false,
          tags: normalizeTags(tags),
          sortOrder: nextSortOrder(),
        };
        set((s) => ({ tasks: [...s.tasks, task] }));
        return task.id;
      },

      updateTask: (id, patch) => {
        const { tasks } = get();
        if (patch.blockedByTaskIds
          && patch.blockedByTaskIds.some((dep) => wouldCreateCycle(id, dep, tasks))) {
          return false;
        }
        // Starting work unparks a task; parking it stops "in progress".
        let next = patch;
        if (patch.inProgress) {
          const startedAt = tasks.find((t) => t.id === id)?.startedAt ?? todayISO();
          next = {
            ...next, ...UNPARKED, inProgressSince: todayISO(), startedAt,
          };
        }
        if (patch.parked) next = { ...next, inProgress: false };
        if (next.inProgress === false) next = { ...next, inProgressSince: undefined };
        set((s) => ({
          tasks: patchById(s.tasks, id, next.tags ? { ...next, tags: normalizeTags(next.tags) } : next),
        }));
        return true;
      },

      moveTask: (id, targetId) => {
        const { tasks } = get();
        const moving = tasks.find((t) => t.id === id);
        if (!moving) return;
        // Steps come from dependencies, so a task can only be reordered within its own step.
        const levels = taskLevels(tasks.filter((t) => t.projectId === moving.projectId));
        if (levels.get(id) !== levels.get(targetId)) return;
        const changes = planMove(tasks, id, targetId);
        if (changes.size === 0) return;
        set((s) => ({
          tasks: s.tasks.map((t) => (changes.has(t.id) ? { ...t, sortOrder: changes.get(t.id) } : t)),
        }));
      },

      moveTaskBy: (id, delta) => {
        const task = get().tasks.find((t) => t.id === id);
        if (!task) return;
        const inProject = get().tasks.filter((t) => t.projectId === task.projectId);
        const levels = taskLevels(inProject);
        const sameStep = sortByStep(inProject).filter((t) => levels.get(t.id) === levels.get(id));
        const neighbor = sameStep[sameStep.findIndex((t) => t.id === id) + delta];
        if (neighbor) get().moveTask(id, neighbor.id);
      },

      assignTask: (id, projectId) => {
        const { tasks, projects } = get();
        const task = tasks.find((t) => t.id === id);
        if (!task || task.projectId === projectId) return;
        if (projectId !== null && !projects.some((p) => p.id === projectId)) return;
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, projectId, sortOrder: nextSortOrder() } : t)),
          orders: projectId === null ? s.orders : s.orders.map((o) => (
            task.blockedByOrderIds.includes(o.id) && !orderInProject(o, projectId) ? { ...o, ...withProject(o, projectId) } : o)),
        }));
      },

      addOrderToProject: (orderId, projectId) => {
        if (!get().projects.some((p) => p.id === projectId)) return;
        set((s) => ({
          orders: s.orders.map((o) => (
            o.id === orderId && !orderProjectIds(o).includes(projectId) ? { ...o, ...withProject(o, projectId) } : o)),
        }));
      },

      toggleTask: (id) => set((s) => {
        const tasks = s.tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed, inProgress: false, inProgressSince: undefined, ...UNPARKED } : t));
        return { tasks, orders: closeReturnedOrder({ tasks, orders: s.orders }, id) };
      }),

      deleteTask: (id) => set((s) => ({ tasks: removeTasks(s.tasks, new Set([id])) })),

      importData: (data) => set({
        projects: data.projects, distress: data.distress, orders: data.orders, tasks: data.tasks,
      }),

      clearAll: () => set({ ...emptyData(), activity: [], tagCategories: [] }),

      loadSample: (today = todayISO()) => {
        const sample = buildSampleData(today);
        set((s) => ({
          projects: [...s.projects, ...sample.projects],
          distress: [...s.distress, ...sample.distress],
          orders: [...s.orders, ...sample.orders],
          tasks: [...s.tasks, ...sample.tasks],
        }));
      },
    }))(stampedSet(rawSet)),
    {
      name: 'punchlist:v1',
      version: 1,
      partialize: (s) => ({
        projects: s.projects, distress: s.distress, orders: s.orders, tasks: s.tasks, activity: s.activity, tagCategories: s.tagCategories,
      }),
    },
  ),
);

// Keep the tag-category lookup (used by tag grouping and filtering) current.
setTagCategories(usePunchlistStore.getState().tagCategories);
usePunchlistStore.subscribe((state) => setTagCategories(state.tagCategories));

export const selectData = (s: AppData): AppData => ({
  projects: s.projects, distress: s.distress, orders: s.orders, tasks: s.tasks,
});
