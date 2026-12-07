import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, Box, Maximize2, CheckCircle2, HeartPulse, Lock, SlidersHorizontal, Sparkles, Trash2, Unlock,
} from 'lucide-react';
import { deleteTaskWithConfirm } from '../lib/deleteWithConfirm';
import { usePunchlistStore } from '../store/usePunchlistStore';
import {
  getActionQueue, getAlerts, getParkedTasks, getSittingBoxes, type QueueSort,
} from '../store/selectors';
import { todayISO } from '../lib/date';
import { completeTaskWithToast, startFocus } from '../lib/actions';
import { UNPARKED } from '../domain/engine/parking';
import {
  BlockerPill, DISTRESS_LABEL, EffortPill, PriorityBadge,
} from '../components/Badges';
import { btnSecondary, card } from '../components/ui';
import { openOnClick, useDrawerStore } from '../drawer/useDrawerStore';
import { AssigneeChip } from '../components/people';
import TaskCheck from '../components/TaskCheck';
import Badge from '../components/Badge';
import { useSession } from '../sync/session';

type Who = 'everyone' | 'mine' | 'unassigned';
const WHO: { key: Who; label: string }[] = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'mine', label: 'Mine' },
  { key: 'unassigned', label: 'Unassigned' },
];
const SORTS: { key: QueueSort; label: string }[] = [
  { key: 'smart', label: 'Smart Impact Score' },
  { key: 'quick', label: 'Quickest Wins (Lowest Effort)' },
  { key: 'distress', label: 'Highest Distress Relief' },
  { key: 'unblocks', label: 'Unblocks Most Tasks' },
];

export default function ActionQueue({ onViewSitting }: { onViewSitting?: () => void }) {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const activeTags = usePunchlistStore((s) => s.activeTags);
  const toggleTag = usePunchlistStore((s) => s.toggleTagFilter);
  const updateTask = usePunchlistStore((s) => s.updateTask);
  const loadSample = usePunchlistStore((s) => s.loadSample);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [who, setWho] = useState<Who>('everyone');
  const [showBlocked, setShowBlocked] = useState(false);
  const [sortBy, setSortBy] = useState<QueueSort>('smart');
  const me = useSession((s) => s.me);
  const hasPeople = useSession((s) => s.people.length > 0);
  const today = todayISO();
  const data = useMemo(() => ({
    projects, distress, orders, tasks,
  }), [projects, distress, orders, tasks]);
  const everything = useMemo(
    () => getActionQueue(data, activeTags, today, { showBlocked: true, sortBy }),
    [data, activeTags, today, sortBy],
  );
  const byWho = useMemo(() => everything.filter(({ task }) => {
    if (who === 'mine') return Boolean(me) && task.assigneeId === me?.uid;
    if (who === 'unassigned') return !task.assigneeId;
    return true;
  }), [everything, who, me]);
  const blockedCount = byWho.filter((i) => i.blocked).length;
  const queue = showBlocked ? byWho : byWho.filter((i) => !i.blocked);
  const alerts = useMemo(() => getAlerts(data, activeTags, today), [data, activeTags, today]);
  const parked = useMemo(() => getParkedTasks(data, activeTags, today), [data, activeTags, today]);
  const boxes = useMemo(() => getSittingBoxes(data, activeTags, today), [data, activeTags, today]);

  useEffect(() => {
    if (!highlight) return undefined;
    const t = setTimeout(() => setHighlight(null), 1800);
    return () => clearTimeout(t);
  }, [highlight]);

  const jump = (taskId: string) => {
    setHighlight(taskId);
    document.getElementById(`task-${taskId}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  };

  return (
    <section aria-labelledby="queue-h" className="space-y-5">
      <div className={`${card} flex flex-col justify-between gap-4 sm:flex-row sm:items-center`}>
        <div>
          <h1 id="queue-h" className="text-base font-bold text-slate-900">What You Can Do Right Now</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {`${blockedCount} future ${blockedCount === 1 ? 'task' : 'tasks'} automatically hidden until packages arrive or earlier steps finish.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer select-none items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              className="rounded accent-indigo-600"
              checked={showBlocked}
              onChange={(e) => setShowBlocked(e.target.checked)}
            />
            {`Show Blocked (${blockedCount})`}
          </label>
          <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
            <SlidersHorizontal size={14} aria-hidden />
            Rank by:
            <select
              aria-label="Rank by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as QueueSort)}
              className="cursor-pointer bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
            >
              {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
        </div>
      </div>

      {hasPeople && (
        <div role="group" aria-label="Whose tasks" className="flex gap-1">
          {WHO.map((w) => (
            <button
              key={w.key}
              type="button"
              aria-pressed={who === w.key}
              onClick={() => setWho(w.key)}
              className={`rounded-lg px-3 py-1 text-sm ${who === w.key ? 'bg-indigo-50 font-medium text-indigo-700' : 'text-slate-700 hover:bg-slate-100'}`}
            >
              {w.label}
            </button>
          ))}
        </div>
      )}

      {alerts.returns.length > 0 && (
        <div className="space-y-2" role="region" aria-label="Return deadlines">
          {alerts.returns.map((r) => (
            <div key={r.order.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-sm">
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

      {boxes.length > 0 && (
        <div role="region" aria-label="Boxes sitting around" className="rounded-xl border border-amber-200/90 bg-gradient-to-r from-amber-50 via-orange-50/80 to-amber-50 p-4">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700">
                <Box size={16} aria-hidden />
              </div>
              <div>
                <h2 className="text-sm font-bold text-amber-950">
                  {`Boxes Sitting Around (${boxes.length} delivered ${boxes.length === 1 ? 'item' : 'items'} still unstarted)`}
                </h2>
                <p className="text-[11px] text-amber-800/90">You already paid for these and they&apos;re in your house—knock them out to clear floor space!</p>
              </div>
            </div>
            {onViewSitting && (
              <button
                type="button"
                onClick={onViewSitting}
                className="self-start rounded-lg border border-amber-300 bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-white sm:self-auto"
              >
                View Sitting Boxes →
              </button>
            )}
          </div>
        </div>
      )}

      {queue.length === 0 ? (
        <div className={`${card} p-10 text-center text-slate-600`}>
          <CheckCircle2 size={36} className="mx-auto mb-3 text-emerald-500" aria-hidden />
          {tasks.length > 0 && <h3 className="text-base font-semibold text-slate-900">No matching ready tasks!</h3>}
          <p className="mx-auto mt-1 max-w-md text-sm">
            {tasks.length === 0
              ? 'Nothing here yet. Log what is bugging you, turn it into a project, and add steps.'
              : 'Either you cleared everything for these tags, or remaining tasks are waiting on incoming shipments.'}
            {who !== 'everyone' && everything.length > 0 && ' Try the Everyone filter.'}
          </p>
          {blockedCount > 0 && !showBlocked && (
            <button type="button" className={`${btnSecondary} mt-3`} onClick={() => setShowBlocked(true)}>Inspect Blocked Tasks</button>
          )}
          {tasks.length === 0 && projects.length === 0 && (
            <button type="button" className={`${btnSecondary} mt-3`} onClick={() => loadSample()}>Load sample data</button>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {queue.map(({
            task, project, distress: d, score, unlocks, blocked, blockers,
          }) => (
            <li
              key={task.id}
              id={`task-${task.id}`}
              {...openOnClick('task', task.id)}
              className={`${card} flex cursor-pointer items-start gap-3.5 transition-all ${blocked ? 'border-slate-200 bg-slate-50/90 opacity-80' : 'hover:border-indigo-300'} ${highlight === task.id ? 'flash ring-2 ring-indigo-500' : ''}`}
            >
              {blocked ? (
                <span className="mt-0.5 shrink-0" title="Blocked by dependencies" role="img" aria-label={`Blocked: ${task.title}`}>
                  <Lock size={20} className="text-red-500" aria-hidden />
                </span>
              ) : (
                <span className="mt-0.5">
                  <TaskCheck title={task.title} state="ready" onChange={() => completeTaskWithToast(task.id)} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button type="button" className={`text-left text-base font-semibold hover:underline ${blocked ? 'text-slate-600' : 'text-slate-900'}`} onClick={() => useDrawerStore.getState().open('task', task.id)}>{task.title}</button>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!blocked && (
                      <Badge tone="indigo" title="Priority + distress relief + quick win + downstream unlocks">
                        <Sparkles size={12} aria-hidden />
                        {`Score ${score.total}`}
                      </Badge>
                    )}
                    {task.inProgress && <Badge tone="sky">In progress</Badge>}
                    <EffortPill effort={task.effort} />
                    <PriorityBadge priority={task.priority} />
                    <AssigneeChip uid={task.assigneeId} />
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{project?.title ?? 'No project'}</span>
                  {d && d.status !== 'Resolved' && (
                    <span className="inline-flex items-center gap-1 font-medium text-rose-600">
                      <HeartPulse size={14} aria-hidden />
                      {`Relieves: ${DISTRESS_LABEL[d.distressLevel]}`}
                    </span>
                  )}
                  {task.isReturnTask && <span className="font-medium text-red-700">Return</span>}
                  {!blocked && (
                    <button
                      type="button"
                      aria-pressed={!!task.inProgress}
                      onClick={(e) => { e.stopPropagation(); updateTask(task.id, { inProgress: !task.inProgress }); }}
                      className="font-semibold text-indigo-600 hover:text-indigo-800"
                    >
                      {task.inProgress ? 'Pause' : 'Start working'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateTask(task.id, { parked: true });
                      useDrawerStore.getState().open('task', task.id);
                    }}
                    className="font-semibold text-slate-500 hover:text-slate-800"
                    title="Set aside until you are ready; add when or why in the task"
                  >
                    Park
                  </button>
                  {!blocked && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); startFocus(task.id); }}
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800"
                    >
                      <Maximize2 size={12} aria-hidden />
                      Focus
                    </button>
                  )}
                  {unlocks > 0 && (
                    <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                      <Unlock size={12} aria-hidden />
                      {`Unblocks ${unlocks} next ${unlocks === 1 ? 'step' : 'steps'}`}
                    </span>
                  )}
                </div>
                {blocked && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {blockers.map((b) => <BlockerPill key={`${b.kind}-${b.id}`} text={b.pill} met={b.met} />)}
                  </div>
                )}
                {(task.tags.length > 0 || (project?.tags.length ?? 0) > 0) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {Array.from(new Set([...task.tags, ...(project?.tags ?? [])])).map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={activeTags.includes(t)}
                        onClick={(e) => { e.stopPropagation(); toggleTag(t); }}
                        className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${activeTags.includes(t) ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-indigo-100 hover:text-indigo-700'}`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button type="button" aria-label={`Delete ${task.title}`} title="Delete (not applicable anymore)" onClick={(e) => { e.stopPropagation(); deleteTaskWithConfirm(task.id); }} className="shrink-0 p-1 text-slate-400 hover:text-red-700">
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {parked.length > 0 && (
        <details className={`${card} !p-0`}>
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700">
            {`Parked (${parked.length})`}
            <span className="ml-2 font-normal text-slate-500">set aside until you are ready</span>
          </summary>
          <ul aria-label="Parked tasks" className="divide-y divide-slate-100 border-t border-slate-100">
            {parked.map(({ task, project }) => (
              <li key={task.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <button type="button" className="text-left text-sm font-semibold text-slate-900 hover:underline" onClick={() => useDrawerStore.getState().open('task', task.id)}>{task.title}</button>
                  <p className="text-xs text-slate-500">{project?.title ?? 'No project'}</p>
                  {task.parkedNote?.trim() && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{task.parkedNote}</p>}
                  {task.parkedUntil && <Badge tone="slate" className="mt-1">{`Back on ${task.parkedUntil}`}</Badge>}
                </div>
                <button type="button" className={btnSecondary} aria-label={`Unpark ${task.title}`} onClick={() => updateTask(task.id, { ...UNPARKED })}>Unpark</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
