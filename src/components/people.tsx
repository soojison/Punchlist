import { User } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { useSession, nameOf } from '../sync/session';
import { describeEvent } from '../domain/activity';
import type { ActivityEvent } from '../domain/types';
import Combobox from './Combobox';

export const formatWhen = (ms: number): string => new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** Name for a user id using the live member list. Subscribes so labels update when people load. */
export function usePersonName(uid: string | null | undefined): string {
  const me = useSession((s) => s.me);
  const people = useSession((s) => s.people);
  return nameOf(uid, { me, people } as ReturnType<typeof useSession.getState>);
}

/** Pick who a task or order is assigned to. Hidden until there is more than just you to pick from. */
export function AssigneePicker({ value, onChange }: { value: string | null | undefined; onChange: (uid: string | null) => void }) {
  const people = useSession((s) => s.people);
  const me = useSession((s) => s.me);
  if (people.length === 0) return null;
  return (
    <div className="text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-stone-500">Assigned to</span>
      <Combobox
        label="Assigned to"
        value={value ?? ''}
        options={[
          { value: '', label: 'Unassigned' },
          ...people.map((p) => ({ value: p.uid, label: p.uid === me?.uid ? `${p.name} (you)` : p.name })),
        ]}
        onSelect={(v) => onChange(v || null)}
      />
    </div>
  );
}

/** Small "who has this" tag for list rows. Renders nothing when unassigned. */
export function AssigneeChip({ uid }: { uid: string | null | undefined }) {
  const name = usePersonName(uid);
  if (!uid) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-900 ring-1 ring-sky-200">
      <User size={12} aria-hidden />
      {name}
    </span>
  );
}

interface AttributionProps {
  createdBy?: string;
  createdAt?: number;
  completedBy?: string;
  completedAt?: number;
}

/** "Added by Sam · Mar 3" / "Done by Alex · Mar 5". */
export function Attribution({
  createdBy, createdAt, completedBy, completedAt,
}: AttributionProps) {
  const added = usePersonName(createdBy);
  const done = usePersonName(completedBy);
  if (!createdBy && !completedBy) return null;
  return (
    <p className="text-xs text-stone-500">
      {createdBy && `Added by ${added}${createdAt ? ` · ${formatWhen(createdAt)}` : ''}`}
      {createdBy && completedBy && ' · '}
      {completedBy && `Done by ${done}${completedAt ? ` · ${formatWhen(completedAt)}` : ''}`}
    </p>
  );
}

function ActivityLine({ event, showTitle }: { event: ActivityEvent; showTitle: boolean }) {
  const who = usePersonName(event.by);
  const label = event.by ? who : (event.byName ?? 'Someone');
  return (
    <li className="text-sm">
      <span className="font-medium">{label}</span>
      {` ${describeEvent(event)}`}
      {showTitle && <span className="text-stone-600">{`: ${event.entityTitle}`}</span>}
      <span className="ml-2 text-xs text-stone-500">{formatWhen(event.at)}</span>
    </li>
  );
}

/** Newest-first activity feed, for one record (`entityId`) or everything. */
export function ActivityList({ entityId, limit = 200 }: { entityId?: string; limit?: number }) {
  const activity = usePunchlistStore((s) => s.activity);
  const events = activity
    .filter((e) => !entityId || e.entityId === entityId)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
  if (events.length === 0) return <p className="text-sm text-stone-500">No activity yet.</p>;
  return (
    <ul className="space-y-1" aria-label="Activity">
      {events.map((e) => <ActivityLine key={e.id} event={e} showTitle={!entityId} />)}
    </ul>
  );
}
