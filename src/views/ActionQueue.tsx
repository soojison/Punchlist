import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowRight, Package, Trash2, Unlock,
} from 'lucide-react';
import { deleteTaskWithConfirm } from '../lib/deleteWithConfirm';
import { selectData, usePunchlistStore } from '../store/usePunchlistStore';
import { getActionQueue, getAlerts } from '../store/selectors';
import { isReady } from '../domain/engine/blocking';
import { todayISO } from '../lib/date';
import {
  DistressBadge, EffortPill, PriorityBadge, TagChip,
} from '../components/Badges';
import { btnSecondary, card } from '../components/ui';
import { openOnClick, useDrawerStore } from '../drawer/useDrawerStore';
import { AssigneeChip } from '../components/people';
import { useSession } from '../sync/session';

type Who = 'everyone' | 'mine' | 'unassigned';
const WHO: { key: Who; label: string }[] = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'mine', label: 'Mine' },
  { key: 'unassigned', label: 'Unassigned' },
];

export default function ActionQueue() {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const activeTags = usePunchlistStore((s) => s.activeTags);
  const toggleTask = usePunchlistStore((s) => s.toggleTask);
  const loadSample = usePunchlistStore((s) => s.loadSample);

  const [toast, setToast] = useState('');
  const [who, setWho] = useState<Who>('everyone');
  const me = useSession((s) => s.me);
  const hasPeople = useSession((s) => s.people.length > 0);
  const [highlight, setHighlight] = useState<string | null>(null);
  const today = todayISO();

  const data = useMemo(() => ({
    projects, distress, orders, tasks,
  }), [projects, distress, orders, tasks]);
  const fullQueue = useMemo(() => getActionQueue(data, activeTags, today), [data, activeTags, today]);
  const queue = useMemo(() => fullQueue.filter(({ task }) => {
    if (who === 'mine') return Boolean(me) && task.assigneeId === me?.uid;
    if (who === 'unassigned') return !task.assigneeId;
    return true;
  }), [fullQueue, who, me]);
  const alerts = useMemo(() => getAlerts(data, activeTags, today), [data, activeTags, today]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!highlight) return undefined;
    const t = setTimeout(() => setHighlight(null), 1800);
    return () => clearTimeout(t);
  }, [highlight]);

  const complete = (id: string) => {
    const readyBefore = new Set(tasks.filter((t) => isReady(t, tasks, orders)).map((t) => t.id));
    toggleTask(id);
    const after = selectData(usePunchlistStore.getState());
    const unlocked = after.tasks.filter((t) => !readyBefore.has(t.id) && isReady(t, after.tasks, after.orders));
    setToast(unlocked.length ? `Unlocked: ${unlocked.map((t) => t.title).join(', ')}` : 'Done!');
  };

  const jump = (taskId: string) => {
    setHighlight(taskId);
    document.getElementById(`task-${taskId}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  };

  const hasAlerts = alerts.sitting.length > 0 || alerts.returns.length > 0;

  return (
    <section aria-labelledby="queue-h" className="space-y-4">
      <h1 id="queue-h" className="text-xl font-semibold">What can I do right now?</h1>

      {hasAlerts && (
        <div className="space-y-2" role="region" aria-label="Alerts">
          {alerts.sitting.map((s) => (
            <div key={s.order.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
              <Package size={16} aria-hidden />
              <span>
                <strong>{s.order.name}</strong>
                {` has been sitting for ${s.daysSitting} days.`}
              </span>
              <button type="button" className={`${btnSecondary} ml-auto`} onClick={() => jump(s.jumpTask.id)}>
                {`Start: ${s.jumpTask.title}`}
                <ArrowRight size={14} className="ml-1 inline" aria-hidden />
              </button>
            </div>
          ))}
          {alerts.returns.map((r) => (
            <div key={r.order.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm">
              <AlertTriangle size={16} aria-hidden />
              <span>
                <strong>{r.order.name}</strong>
                {r.daysLeft < 0
                  ? ` return is ${-r.daysLeft} days overdue.`
                  : ` must be returned within ${r.daysLeft} days (by ${r.order.returnByDate}).`}
              </span>
              {r.returnTask && (
                <button type="button" className={`${btnSecondary} ml-auto`} onClick={() => jump((r.returnTask as { id: string }).id)}>
                  Go to return task
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {hasPeople && (
        <div role="group" aria-label="Whose tasks" className="flex gap-1">
          {WHO.map((w) => (
            <button
              key={w.key}
              type="button"
              aria-pressed={who === w.key}
              onClick={() => setWho(w.key)}
              className={`rounded-full px-3 py-1 text-sm ${who === w.key ? 'bg-amber-100 font-medium text-amber-900' : 'text-stone-700 hover:bg-stone-100'}`}
            >
              {w.label}
            </button>
          ))}
        </div>
      )}
      {toast && (
        <p role="status" className="flex items-center gap-2 rounded-md bg-green-50 px-3 py-2 text-sm text-green-900 ring-1 ring-green-200">
          <Unlock size={14} aria-hidden />
          {toast}
        </p>
      )}

      {queue.length === 0 ? (
        <div className={`${card} text-center text-stone-600`}>
          <p>
            {tasks.length === 0
              ? 'Nothing here yet. Log what is bugging you, turn it into a project, and add steps.'
              : 'No ready tasks. Everything is either done or waiting on a delivery or a prerequisite.'}
            {who !== 'everyone' && fullQueue.length > 0 && ' Try the Everyone filter.'}
          </p>
          {tasks.length === 0 && projects.length === 0 && (
            <button type="button" className={`${btnSecondary} mt-3`} onClick={() => loadSample()}>Load sample data</button>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {queue.map(({
            task, project, distress: d, score, unlocks,
          }) => (
            <li
              key={task.id}
              id={`task-${task.id}`}
              {...openOnClick('task', task.id)}
              className={`${card} flex cursor-pointer items-start gap-3 ${highlight === task.id ? 'flash ring-2 ring-amber-500' : ''}`}
            >
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 accent-amber-700"
                aria-label={`Complete ${task.title}`}
                checked={task.completed}
                onChange={() => complete(task.id)}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <button type="button" className="text-left font-medium hover:underline" onClick={() => useDrawerStore.getState().open('task', task.id)}>{task.title}</button>
                <p className="text-sm text-stone-600">{project?.title ?? 'No project'}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {d && <DistressBadge level={d.distressLevel} />}
                  <EffortPill effort={task.effort} />
                  <PriorityBadge priority={task.priority} />
                  <AssigneeChip uid={task.assigneeId} />
                  {task.isReturnTask && <span className="text-xs font-medium text-red-700">Return</span>}
                  {unlocks > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-green-800">
                      <Unlock size={12} aria-hidden />
                      {`Unlocks ${unlocks} downstream ${unlocks === 1 ? 'task' : 'tasks'}`}
                    </span>
                  )}
                  {Array.from(new Set([...task.tags, ...(project?.tags ?? [])])).map((t) => <TagChip key={t} tag={t} />)}
                </div>
              </div>
              <span className="shrink-0 text-xs text-stone-500" title="Smart Score">{`${score.total} pts`}</span>
              <button type="button" aria-label={`Delete ${task.title}`} title="Delete (not applicable anymore)" onClick={() => deleteTaskWithConfirm(task.id)} className="shrink-0 p-1 text-stone-400 hover:text-red-700">
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
