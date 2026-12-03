import type { Task } from '../domain/types';

/**
 * Tasks in the user's chosen order. Older tasks without a `sortOrder` come
 * first in their stored order; equal keys keep their stored order.
 */
export function sortTasks(tasks: Task[]): Task[] {
  return tasks
    .map((task, index) => ({ task, index }))
    .sort((a, b) => (a.task.sortOrder ?? 0) - (b.task.sortOrder ?? 0) || a.index - b.index)
    .map(({ task }) => task);
}

/**
 * Renumber the tasks of one project after moving `taskId` to where `targetId`
 * is. Returns only the tasks whose position changed (id -> new sortOrder), or
 * an empty map when the move is not possible.
 */
export function planMove(tasks: Task[], taskId: string, targetId: string): Map<string, number> {
  const moving = tasks.find((t) => t.id === taskId);
  const target = tasks.find((t) => t.id === targetId);
  const changes = new Map<string, number>();
  if (!moving || !target || taskId === targetId || moving.projectId !== target.projectId) return changes;

  const ordered = sortTasks(tasks.filter((t) => t.projectId === moving.projectId));
  const from = ordered.findIndex((t) => t.id === taskId);
  const to = ordered.findIndex((t) => t.id === targetId);
  ordered.splice(from, 1);
  ordered.splice(to, 0, moving); // after removal, `to` lands past the target when moving down
  ordered.forEach((t, i) => {
    if (t.sortOrder !== i + 1) changes.set(t.id, i + 1);
  });
  return changes;
}

/**
 * Which step each task belongs to (0-based), from task prerequisites alone:
 * no prerequisites = step 1, otherwise one step after its latest prerequisite.
 * Tasks in the same step can be done in any order. Prerequisites outside the
 * given list (other projects) and orders do not create steps.
 */
export function taskLevels(tasks: Task[]): Map<string, number> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const levels = new Map<string, number>();
  const visiting = new Set<string>();
  const levelOf = (t: Task): number => {
    const cached = levels.get(t.id);
    if (cached !== undefined) return cached;
    if (visiting.has(t.id)) return 0; // cycles are prevented elsewhere; stay safe
    visiting.add(t.id);
    const level = t.blockedByTaskIds.reduce((max, id) => {
      const dep = byId.get(id);
      return dep ? Math.max(max, levelOf(dep) + 1) : max;
    }, 0);
    visiting.delete(t.id);
    levels.set(t.id, level);
    return level;
  };
  tasks.forEach(levelOf);
  return levels;
}

/** Tasks ordered by step, then by the user's order within each step. */
export function sortByStep(tasks: Task[]): Task[] {
  const levels = taskLevels(tasks);
  return sortTasks(tasks).sort((a, b) => (levels.get(a.id) ?? 0) - (levels.get(b.id) ?? 0));
}
