import type {
  ActivityEvent, ActivityKind, EntityType, Person,
} from './types';
import { newId } from '../lib/id';

type Actor = { uid: string; name: string } | null;

/** The fields of tasks, orders, projects and distress entries that matter to the log. */
interface Loggable {
  id: string;
  title?: string;
  name?: string;
  completed?: boolean;
  status?: string;
  assigneeId?: string | null;
}

type Lists = Partial<Record<'tasks' | 'orders' | 'projects' | 'distress', Loggable[]>>;

const KINDS: { key: keyof Lists; type: EntityType }[] = [
  { key: 'tasks', type: 'task' },
  { key: 'orders', type: 'order' },
  { key: 'projects', type: 'project' },
  { key: 'distress', type: 'distress' },
];

/**
 * Work out what happened between two states, one event per notable change:
 * created, deleted, done / reopened, status changes and (re)assignment.
 * Plain edits (typing a note) are not logged.
 */
export function deriveEvents(
  prev: Lists,
  next: Lists,
  actor: Actor,
  now: number,
  people: Person[] = [],
): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  const nameFor = (uid: string | null | undefined) => (uid ? people.find((p) => p.uid === uid)?.name ?? 'Someone' : 'nobody');

  KINDS.forEach(({ key, type }) => {
    const after = next[key];
    if (!after) return;
    const before = new Map((prev[key] ?? []).map((e) => [e.id, e]));
    const afterIds = new Set(after.map((e) => e.id));

    const push = (kind: ActivityKind, e: Loggable, detail?: string) => events.push({
      id: newId(),
      at: now,
      by: actor?.uid ?? null,
      byName: actor?.name ?? null,
      kind,
      entityType: type,
      entityId: e.id,
      entityTitle: e.title ?? e.name ?? '',
      detail,
      updatedAt: now,
    });

    after.forEach((e) => {
      const old = before.get(e.id);
      if (!old) {
        push('created', e);
        return;
      }
      if (old === e) return;
      if (type === 'task' && Boolean(old.completed) !== Boolean(e.completed)) push(e.completed ? 'completed' : 'reopened', e);
      if (e.status !== undefined && old.status !== e.status) push('status', e, e.status);
      if ((old.assigneeId ?? null) !== (e.assigneeId ?? null)) push('assigned', e, nameFor(e.assigneeId));
    });

    before.forEach((old, id) => {
      if (!afterIds.has(id)) push('deleted', old);
    });
  });

  return events;
}

/** "marked it done", "set status to Delivered", ... */
export function describeEvent(e: Pick<ActivityEvent, 'kind' | 'detail' | 'entityType'>): string {
  switch (e.kind) {
    case 'created': return `added this ${e.entityType}`;
    case 'deleted': return `deleted this ${e.entityType}`;
    case 'completed': return 'marked it done';
    case 'reopened': return 'reopened it';
    case 'status': return `set status to ${e.detail}`;
    case 'assigned': return e.detail === 'nobody' ? 'unassigned it' : `assigned it to ${e.detail}`;
    default: return '';
  }
}
