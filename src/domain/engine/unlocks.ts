import type { Task } from '../types';

/** Incomplete tasks that list `taskId` as a prerequisite (direct only). */
export function downstreamOfTask(taskId: string, tasks: Task[]): Task[] {
  return tasks.filter((t) => !t.completed && t.blockedByTaskIds.includes(taskId));
}

/** Delivered, and every task that needed it is done (at least one did). */
export function isOrderUsed(order: { id: string; status: string }, tasks: Task[]): boolean {
  if (order.status !== 'Delivered') return false;
  const needing = tasks.filter((t) => t.blockedByOrderIds.includes(order.id));
  return needing.length > 0 && needing.every((t) => t.completed);
}

/** Incomplete tasks waiting on `orderId`. */
export function tasksWaitingOnOrder(orderId: string, tasks: Task[]): Task[] {
  return tasks.filter((t) => !t.completed && t.blockedByOrderIds.includes(orderId));
}
