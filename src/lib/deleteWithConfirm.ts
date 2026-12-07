import { usePunchlistStore } from '../store/usePunchlistStore';
import { downstreamOfTask, tasksWaitingOnOrder } from '../domain/engine/unlocks';
import { orderInProject, orderProjectIds } from '../domain/orders';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// eslint-disable-next-line no-alert
const ask = (message: string) => window.confirm(message);

/** Each helper asks first, deletes through the store, and returns whether it deleted. */
export function deleteTaskWithConfirm(id: string): boolean {
  const { tasks, deleteTask } = usePunchlistStore.getState();
  const task = tasks.find((t) => t.id === id);
  if (!task) return false;
  const n = downstreamOfTask(id, tasks).length;
  const extra = n > 0 ? ` ${plural(n, 'task')} waiting on it will become unblocked.` : '';
  if (!ask(`Delete "${task.title}"?${extra}`)) return false;
  deleteTask(id);
  return true;
}

/** Remove a tag from everything after saying how much uses it. */
export function deleteTagWithConfirm(tag: string): boolean {
  const {
    projects, tasks, orders, distress, deleteTag,
  } = usePunchlistStore.getState();
  const has = (list: { tags: string[] }[]) => list.filter((x) => x.tags.includes(tag)).length;
  const parts = [
    [has(tasks), 'task'], [has(orders), 'order'], [has(projects), 'project'], [has(distress), 'friction entry'],
  ].filter(([n]) => (n as number) > 0).map(([n, w]) => plural(n as number, w as string));
  const where = parts.length > 0 ? ` It is on ${parts.join(', ')}; they stay, only the tag goes.` : '';
  if (!ask(`Remove ${tag}?${where}`)) return false;
  deleteTag(tag);
  return true;
}

export function deleteOrderWithConfirm(id: string): boolean {
  const { orders, tasks, deleteOrder } = usePunchlistStore.getState();
  const order = orders.find((o) => o.id === id);
  if (!order) return false;
  const n = tasksWaitingOnOrder(id, tasks).length;
  const extra = n > 0 ? ` ${plural(n, 'task')} will stop waiting on it.` : '';
  if (!ask(`Delete "${order.name}"?${extra}`)) return false;
  deleteOrder(id);
  return true;
}

export function deleteProjectWithConfirm(id: string): boolean {
  const {
    projects, tasks, orders, deleteProject,
  } = usePunchlistStore.getState();
  const project = projects.find((p) => p.id === id);
  if (!project) return false;
  const t = tasks.filter((x) => x.projectId === id).length;
  const member = orders.filter((x) => orderInProject(x, id));
  const removed = member.filter((x) => orderProjectIds(x).length === 1).length;
  const kept = member.length - removed;
  const keptNote = kept > 0 ? ` ${plural(kept, 'shared order')} will stay with the other projects.` : '';
  if (!ask(`Delete project "${project.title}" along with its ${plural(t, 'task')} and ${plural(removed, 'order')}?${keptNote}`)) return false;
  deleteProject(id);
  return true;
}

export function deleteDistressWithConfirm(id: string): boolean {
  const { distress, deleteDistress } = usePunchlistStore.getState();
  const entry = distress.find((d) => d.id === id);
  if (!entry) return false;
  if (!ask(`Delete "${entry.title}"?`)) return false;
  deleteDistress(id);
  return true;
}

export function clearAllWithConfirm(): boolean {
  const s = usePunchlistStore.getState();
  const total = s.projects.length + s.distress.length + s.orders.length + s.tasks.length;
  if (total === 0) return false;
  if (!ask(`Delete everything (${plural(s.projects.length, 'project')}, ${plural(s.tasks.length, 'task')}, ${plural(s.orders.length, 'order')}, ${plural(s.distress.length, 'distress entry')})? If you are signed in, it is removed from the cloud too. This cannot be undone.`)) return false;
  s.clearAll();
  return true;
}
