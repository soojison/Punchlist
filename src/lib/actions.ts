import { usePunchlistStore } from '../store/usePunchlistStore';
import { isReady } from '../domain/engine/blocking';
import { useToast } from '../components/toast';
import type { OrderStatus } from '../domain/types';
import { useDrawerStore } from '../drawer/useDrawerStore';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Open full-screen focus mode for a task; a ready, unfinished task is also marked in progress. */
export function startFocus(id: string): void {
  const { tasks, orders, updateTask } = usePunchlistStore.getState();
  const task = tasks.find((t) => t.id === id);
  if (task && !task.completed && !task.inProgress && isReady(task, tasks, orders)) updateTask(id, { inProgress: true });
  useDrawerStore.getState().openFocus(id);
}

/** Ids of the tasks that are ready right now. */
const readyIds = (): Set<string> => {
  const { tasks, orders } = usePunchlistStore.getState();
  return new Set(tasks.filter((t) => isReady(t, tasks, orders)).map((t) => t.id));
};

/** Tasks that were not ready in `before` but are now. */
const newlyReady = (before: Set<string>) => {
  const { tasks, orders } = usePunchlistStore.getState();
  return tasks.filter((t) => !before.has(t.id) && isReady(t, tasks, orders));
};

/** Toggle a task and tell the user what it unlocked, or that the project is finished. */
export function completeTaskWithToast(id: string): void {
  const task = usePunchlistStore.getState().tasks.find((t) => t.id === id);
  if (!task) return;
  const before = readyIds();
  usePunchlistStore.getState().toggleTask(id);
  if (task.completed) return; // reopened: nothing to celebrate

  const { tasks, projects } = usePunchlistStore.getState();
  const project = projects.find((p) => p.id === task.projectId);
  const projectTasks = tasks.filter((t) => t.projectId === task.projectId);
  const unlocked = newlyReady(before);
  const { show } = useToast.getState();
  if (project && projectTasks.length > 0 && projectTasks.every((t) => t.completed)) {
    show('Project Complete!', `All tasks for "${project.title}" are done.`, 'celebrate');
  } else if (unlocked.length > 0) {
    show(`Unlocked ${plural(unlocked.length, 'downstream task')}!`, `Ready now: ${unlocked.map((t) => t.title).join(', ')}`, 'unlock');
  } else {
    show('Task completed', task.title);
  }
}

/** Change an order's status; a delivery also reports which tasks it unlocked. */
export function setOrderStatusWithToast(id: string, status: OrderStatus): void {
  const order = usePunchlistStore.getState().orders.find((o) => o.id === id);
  if (!order) return;
  const before = readyIds();
  usePunchlistStore.getState().setOrderStatus(id, status);
  if (status !== 'Delivered' || order.status === 'Delivered') return;

  const unlocked = newlyReady(before);
  const { show } = useToast.getState();
  if (unlocked.length > 0) {
    show(`Package Delivered · ${plural(unlocked.length, 'Task')} Unlocked!`, `You can now start: ${unlocked.map((t) => t.title).join(', ')}`, 'unlock');
  } else {
    show('Marked as Delivered', `${order.name} has arrived.`);
  }
}
