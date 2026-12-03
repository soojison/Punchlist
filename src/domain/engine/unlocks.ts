import type { Task } from '../types';

/** Incomplete tasks that list `taskId` as a prerequisite (direct only). */
export function downstreamOfTask(taskId: string, tasks: Task[]): Task[] {
  return tasks.filter((t) => !t.completed && t.blockedByTaskIds.includes(taskId));
}

/** Incomplete tasks waiting on `orderId`. */
export function tasksWaitingOnOrder(orderId: string, tasks: Task[]): Task[] {
  return tasks.filter((t) => !t.completed && t.blockedByOrderIds.includes(orderId));
}
