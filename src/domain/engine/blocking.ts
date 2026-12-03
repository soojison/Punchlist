import type { OrderItem, Task } from '../types';
import { storeLabel } from '../orders';

export interface Dependency {
  kind: 'task' | 'order';
  id: string;
  met: boolean;
  /** Short blocker text, shown while unmet. */
  label: string;
  /** Pill text including live status, shown on the dependency map. */
  pill: string;
  /** Compact text for the icon pills on the project board: a title, or "Store: item (status)". */
  short: string;
}

export type Blocker = Dependency;

/**
 * Every prerequisite of a task with its met/unmet state. Unknown (deleted) ids
 * are skipped so they never create ghost blockers.
 */
export function getDependencies(
  task: Task,
  tasks: Task[],
  orders: OrderItem[],
): Dependency[] {
  const deps: Dependency[] = [];

  task.blockedByTaskIds.forEach((id) => {
    const dep = tasks.find((t) => t.id === id);
    if (!dep) return;
    deps.push({
      kind: 'task',
      id,
      met: dep.completed,
      label: `Requires: ${dep.title}`,
      pill: `Requires: ${dep.title} [${dep.completed ? 'Done' : 'Pending'}]`,
      short: dep.title,
    });
  });

  task.blockedByOrderIds.forEach((id) => {
    const order = orders.find((o) => o.id === id);
    if (!order) return;
    const returned = order.status === 'Needs Return' || order.status === 'Returned';
    deps.push({
      kind: 'order',
      id,
      met: order.status === 'Delivered',
      label: returned
        ? `Waiting on replacement for ${order.name}`
        : `Waiting on: ${order.name} [${order.status}]`,
      pill: returned
        ? `Waiting on replacement for ${order.name}`
        : `Waiting on: ${order.name} [${order.status}]`,
      short: returned
        ? `${order.name} (replacement)`
        : `${storeLabel(order)}: ${order.name} (${order.status})`,
    });
  });

  return deps;
}

export function getBlockers(
  task: Task,
  tasks: Task[],
  orders: OrderItem[],
): Blocker[] {
  return getDependencies(task, tasks, orders).filter((d) => !d.met);
}

export function isBlocked(task: Task, tasks: Task[], orders: OrderItem[]): boolean {
  return getBlockers(task, tasks, orders).length > 0;
}

export function isReady(task: Task, tasks: Task[], orders: OrderItem[]): boolean {
  return !task.completed && !isBlocked(task, tasks, orders);
}

/** True if making `taskId` depend on `dependsOnId` would create a cycle. */
export function wouldCreateCycle(
  taskId: string,
  dependsOnId: string,
  tasks: Task[],
): boolean {
  if (taskId === dependsOnId) return true;
  const seen = new Set<string>();
  const stack = [dependsOnId];
  while (stack.length) {
    const current = stack.pop() as string;
    if (current === taskId) return true;
    if (!seen.has(current)) {
      seen.add(current);
      const t = tasks.find((x) => x.id === current);
      if (t) stack.push(...t.blockedByTaskIds);
    }
  }
  return false;
}
