import type { DateString, OrderItem, Task } from '../types';
import { addDays } from '../../lib/date';
import { newId } from '../../lib/id';
import { nextSortOrder } from '../../lib/sortOrder';
import { storeLabel } from '../orders';

export const RETURN_WINDOW_DAYS = 30;

export interface OrdersAndTasks {
  orders: OrderItem[];
  tasks: Task[];
}

export interface FlagOptions {
  returnByDate?: DateString;
  taskId?: string;
}

/**
 * Chain reaction steps 1-2: mark the order Needs Return and spawn the return
 * task. Step 3 (re-blocking downstream tasks) needs no write: the resolver
 * treats any order that is not Delivered as a blocker. Returns null unless the
 * order is currently Delivered.
 */
export function flagForReturn(
  state: OrdersAndTasks,
  orderId: string,
  today: DateString,
  opts: FlagOptions = {},
): (OrdersAndTasks & { returnTaskId: string }) | null {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order || order.status !== 'Delivered') return null;

  const returnTask: Task = {
    id: opts.taskId ?? newId(),
    projectId: order.projectId,
    title: `Return ${order.name} to ${storeLabel(order)}`,
    isReturnTask: true,
    linkedOrderId: order.id,
    effort: 'S',
    priority: 'Medium',
    blockedByTaskIds: [],
    blockedByOrderIds: [],
    completed: false,
    tags: ['#returns', '#errands'],
    sortOrder: nextSortOrder(),
  };

  return {
    orders: state.orders.map((o) => (o.id === orderId
      ? {
        ...o,
        status: 'Needs Return',
        returnByDate: opts.returnByDate ?? addDays(today, RETURN_WINDOW_DAYS),
      }
      : o)),
    tasks: [...state.tasks, returnTask],
    returnTaskId: returnTask.id,
  };
}

/**
 * Chain reaction step 4: create a Needed replacement (same projects) and
 * rewire every task that waited on the returned item.
 */
export function orderReplacement(
  state: OrdersAndTasks,
  orderId: string,
  replacementId: string = newId(),
): (OrdersAndTasks & { replacementId: string }) | null {
  const old = state.orders.find((o) => o.id === orderId);
  if (!old || (old.status !== 'Needs Return' && old.status !== 'Returned')) return null;

  const replacement: OrderItem = {
    id: replacementId,
    projectId: old.projectId,
    name: old.name,
    store: old.store,
    storeName: old.storeName,
    alsoUsedIn: old.alsoUsedIn ? [...old.alsoUsedIn] : undefined,
    status: 'Needed',
    expectedDeliveryDate: null,
    deliveredDate: null,
    returnByDate: null,
    tags: [...old.tags],
  };

  // Every task waiting on the returned item, in any project that shares it.
  return {
    orders: [...state.orders, replacement],
    tasks: state.tasks.map((t) => (t.blockedByOrderIds.includes(orderId)
      ? {
        ...t,
        blockedByOrderIds: t.blockedByOrderIds.map((id) => (id === orderId ? replacementId : id)),
      }
      : t)),
    replacementId,
  };
}

/** Completing a return task closes out its order as Returned. */
export function closeReturnedOrder(state: OrdersAndTasks, taskId: string): OrderItem[] {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task?.isReturnTask || !task.completed || !task.linkedOrderId) return state.orders;
  return state.orders.map((o) => (o.id === task.linkedOrderId && o.status === 'Needs Return'
    ? { ...o, status: 'Returned' }
    : o));
}
