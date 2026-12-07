import type { DateString, Task } from '../types';

/** Fields that put a task back in play (what "unpark" writes). */
export const UNPARKED = { parked: false, parkedNote: '', parkedUntil: null } as const;

/**
 * A parked task stays out of the queue until the person unparks it. An optional
 * date brings it back by itself; the note records the condition ("when it is warmer").
 */
export function isParked(task: Pick<Task, 'parked' | 'parkedUntil' | 'completed'>, today: DateString): boolean {
  if (!task.parked || task.completed) return false;
  return !(task.parkedUntil && task.parkedUntil <= today);
}
