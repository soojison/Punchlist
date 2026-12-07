import {
  Fragment, useMemo, useState, type FormEvent,
} from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ArrowRight,
  GripVertical,
  HeartPulse,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { effectiveTags, getProjectSteps, projectMatchesTags } from '../store/selectors';
import { isOrderUsed, tasksWaitingOnOrder } from '../domain/engine/unlocks';
import { isParked } from '../domain/engine/parking';
import { todayISO } from '../lib/date';
import { completeTaskWithToast } from '../lib/actions';
import { useToast } from '../components/toast';
import { DISTRESS_LABEL } from '../components/Badges';
import Combobox from '../components/Combobox';
import TaskCheck from '../components/TaskCheck';
import Badge from '../components/Badge';
import OrderStepper from '../components/OrderStepper';
import type { Kind } from '../components/QuickAddModal';
import {
  EffortPill, PriorityBadge, RequirePill, StoreBadge,
} from '../components/Badges';
import { AddOrderForm, AddTaskForm } from '../components/forms';
import AddExisting from '../components/AddExisting';
import { btnDanger, btnPrimary, card, inputCls } from '../components/ui';
import { matchesTags, parseTagInput } from '../lib/tags';
import { orderInProject, orderProjectIds } from '../domain/orders';
import { openOnClick, useDrawerStore } from '../drawer/useDrawerStore';
import { deleteOrderWithConfirm, deleteProjectWithConfirm, deleteTaskWithConfirm } from '../lib/deleteWithConfirm';
import type { ProjectStatus } from '../domain/types';

const STATUSES: ProjectStatus[] = ['Active', 'On Hold', 'Completed'];

const PARTS_KEY = 'punchlist:partsOpen';
/** Matches Tailwind's `md` breakpoint, where the sidebar layout starts. */
const isDesktop = () => typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 768px)').matches;

/** Selection value for tasks and orders that are not in any project. */
export const INBOX = 'inbox';

const sideItem = 'flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm';
const sideActive = 'bg-indigo-50 font-medium text-indigo-700';
const sideIdle = 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 md:bg-transparent md:ring-0 md:hover:bg-slate-50';

interface Props {
  projectId: string | null;
  onSelect: (id: string | null) => void;
  /** Opens Quick add for this project ("+ Part" / "+ Step"). */
  onQuickAdd?: (kind: Kind, projectId: string) => void;
}

export default function ProjectMap({ projectId, onSelect, onQuickAdd }: Props) {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const addProject = usePunchlistStore((s) => s.addProject);
  const updateProject = usePunchlistStore((s) => s.updateProject);
  const linkDistress = usePunchlistStore((s) => s.linkDistress);
  const moveTask = usePunchlistStore((s) => s.moveTask);
  const moveTaskBy = usePunchlistStore((s) => s.moveTaskBy);
  const activeTags = usePunchlistStore((s) => s.activeTags);
  const clearTagFilter = usePunchlistStore((s) => s.clearTagFilter);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newTags, setNewTags] = useState('');

  // The inbox holds tasks and orders that are not in a project yet.
  // Active tag filters narrow the list to projects with something matching.
  const visibleProjects = useMemo(
    () => projects.filter((p) => projectMatchesTags({
      projects, distress, orders, tasks,
    }, p.id, activeTags)),
    [projects, distress, orders, tasks, activeTags],
  );
  const inboxMatches = useMemo(
    () => projectMatchesTags({
      projects, distress, orders, tasks,
    }, null, activeTags),
    [projects, distress, orders, tasks, activeTags],
  );
  // Finished projects go under a divider so the list is the work still to do.
  const ongoingProjects = visibleProjects.filter((p) => p.status !== 'Completed');
  const finishedProjects = visibleProjects.filter((p) => p.status === 'Completed');
  const inbox = projectId === INBOX || visibleProjects.length === 0;
  const project = inbox ? undefined : (visibleProjects.find((p) => p.id === projectId) ?? ongoingProjects[0] ?? visibleProjects[0]);
  // Shown on desktop, folded on phones; always shown while one of them is the open project.
  const [finishedChoice, setFinishedChoice] = useState<boolean | null>(null);
  const finishedOpen = (finishedChoice ?? isDesktop()) || project?.status === 'Completed';
  const projectItem = (p: (typeof projects)[number]) => (
    <li key={p.id} className="shrink-0 md:min-w-0 md:shrink">
      <button
        type="button"
        aria-current={project?.id === p.id ? 'true' : undefined}
        onClick={() => onSelect(p.id)}
        className={`${sideItem} ${project?.id === p.id ? sideActive : sideIdle}`}
      >
        <span className="truncate">{p.title}</span>
        {(openCount.get(p.id) ?? 0) > 0 && <span className="text-xs opacity-70">{openCount.get(p.id)}</span>}
      </button>
    </li>
  );
  const scope: string | null = project ? project.id : null;
  const foldKey = scope ?? INBOX;
  // Per project: has the person opened or folded the parts list? Unset means the default (open on desktop, folded on phones).
  const [partsChoice, setPartsChoice] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(PARTS_KEY) ?? '{}') as Record<string, boolean>; } catch { return {}; }
  });
  const partsOpen = partsChoice[foldKey] ?? isDesktop();
  const togglePartsOpen = () => {
    const next = { ...partsChoice, [foldKey]: !partsOpen };
    setPartsChoice(next);
    try { localStorage.setItem(PARTS_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };

  const data = useMemo(() => ({
    projects, distress, orders, tasks,
  }), [projects, distress, orders, tasks]);
  const allSteps = useMemo(() => getProjectSteps(data, scope), [data, scope]);
  // Only what matches the active tags; step numbers stay those of the whole project.
  const steps = useMemo(
    () => allSteps.filter(({ task }) => matchesTags(effectiveTags(task, projects), activeTags)),
    [allSteps, projects, activeTags],
  );
  const dragStep = steps.find((x) => x.task.id === dragId)?.step;
  // Parts that arrived and whose steps are all done sink to the bottom.
  const projectOrders = useMemo(() => {
    const mine = orders.filter((o) => orderInProject(o, scope) && matchesTags(effectiveTags(o, projects), activeTags));
    const used = (o: (typeof orders)[number]) => isOrderUsed(o, tasks);
    return [...mine.filter((o) => !used(o)), ...mine.filter(used)];
  }, [orders, tasks, scope, projects, activeTags]);
  const openCount = useMemo(() => {
    const counts = new Map<string, number>();
    tasks.forEach((t) => { if (t.projectId && !t.completed) counts.set(t.projectId, (counts.get(t.projectId) ?? 0) + 1); });
    return counts;
  }, [tasks]);
  const inboxCount = tasks.filter((t) => t.projectId === null && !t.completed).length
    + orders.filter((o) => orderInProject(o, null)).length;

  const create = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onSelect(addProject({ title: newTitle, tags: parseTagInput(newTags) }));
    useToast.getState().show('Project created', newTitle.trim());
    setNewTitle('');
    setNewTags('');
  };

  return (
    <section aria-labelledby="map-h" className="space-y-4">
      <div className={card}>
        <h1 id="map-h" className="text-base font-bold text-slate-900">Projects &amp; Critical Path Dependencies</h1>
        <p className="mt-0.5 text-xs text-slate-500">Visualize how incoming parts and prerequisite steps unlock the finish line for each project.</p>
      </div>
      {activeTags.length > 0 && (
        <p role="status" className="flex flex-wrap items-center gap-x-2 rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2 text-xs text-indigo-900">
          <span>{`Showing only projects, tasks and parts tagged ${activeTags.join(', ')}.`}</span>
          <button type="button" className="font-semibold underline" onClick={clearTagFilter}>Show everything</button>
        </p>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[16rem_minmax(0,1fr)] md:gap-6">
        <aside aria-label="Projects" className="space-y-3 md:sticky md:top-4 md:self-start md:rounded-xl md:border md:border-slate-200/90 md:bg-white md:p-2 md:shadow-sm">
          <form onSubmit={create} className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
            <input aria-label="New project name" className={inputCls} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="+ New Project" />
            {newTitle.trim() && (
              <>
                <input aria-label="New project tags" className={inputCls} value={newTags} onChange={(e) => setNewTags(e.target.value)} placeholder="tags (optional)" />
                <button type="submit" className={`${btnPrimary} w-full`}>Create</button>
              </>
            )}
          </form>
          <ul className="flex flex-wrap gap-2 md:flex-col md:flex-nowrap">
            {(activeTags.length === 0 || inboxMatches) && (
            <li className="shrink-0 md:min-w-0 md:shrink">
              <button
                type="button"
                aria-current={project ? undefined : 'true'}
                onClick={() => onSelect(INBOX)}
                className={`${sideItem} ${project ? sideIdle : sideActive}`}
              >
                <span className="truncate">No project</span>
                {inboxCount > 0 && <span className="text-xs opacity-70">{inboxCount}</span>}
              </button>
            </li>
            )}
            {ongoingProjects.map((p) => projectItem(p))}
          </ul>
          {finishedProjects.length > 0 && (
            <div className="border-t border-slate-200 pt-2">
              <button
                type="button"
                aria-expanded={finishedOpen}
                onClick={() => setFinishedChoice(!finishedOpen)}
                className="flex w-full items-center gap-1 rounded px-2 py-1 text-left text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600"
              >
                {finishedOpen ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
                {`Completed (${finishedProjects.length})`}
              </button>
              {finishedOpen && (
                <ul aria-label="Completed projects" className="mt-1 flex flex-wrap gap-2 md:flex-col md:flex-nowrap">
                  {finishedProjects.map((p) => projectItem(p))}
                </ul>
              )}
            </div>
          )}
        </aside>

        <div className="min-w-0 space-y-4">
      {project && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">Status</span>
            <select className={inputCls} value={project.status} onChange={(e) => updateProject(project.id, { status: e.target.value as ProjectStatus })}>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <button
            type="button"
            className={btnDanger}
            onClick={() => { if (deleteProjectWithConfirm(project.id)) onSelect(null); }}
          >
            Delete project
          </button>
        </div>
      )}
      {!project && (
        <p className="text-sm text-slate-600">
          {projects.length === 0 ? 'No projects yet. ' : ''}
          Tasks and orders without a project live here. Open one and choose a project to move it.
        </p>
      )}
      <div className="rounded-xl border border-slate-200/90 bg-white shadow-sm">
      {project && (() => {
        const projTasks = tasks.filter((t) => t.projectId === project.id);
        const done = projTasks.filter((t) => t.completed).length;
        const pct = projTasks.length > 0 ? Math.round((done / projTasks.length) * 100) : 0;
        const source = distress.find((d) => d.id === project.sourceDistressId);
        const unlinkedDistress = distress.filter((d) => !d.linkedProjectId && d.status !== 'Resolved');
        return (
          <div className="cursor-pointer space-y-3 rounded-t-xl border-b border-slate-100 bg-slate-50/40 p-5" {...openOnClick('project', project.id)}>
            <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="text-left text-lg font-bold hover:underline" onClick={() => useDrawerStore.getState().open('project', project.id)}>{project.title}</button>
                  {source && (
                    <Badge tone={source.status === 'Resolved' ? 'emerald' : 'red'}>
                      <HeartPulse size={12} aria-hidden />
                      {source.status === 'Resolved' ? 'Distress resolved!' : `Solving: ${DISTRESS_LABEL[source.distressLevel]}`}
                    </Badge>
                  )}
                </div>
                {project.description && <p className="mt-1 text-xs text-slate-600">{project.description}</p>}
                {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events */}
                <div className="mt-2 flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {source ? (
                    <button type="button" className="text-xs text-slate-500 underline hover:text-red-700" onClick={() => linkDistress(source.id, null)}>
                      {`Unlink pain point "${source.title}"`}
                    </button>
                  ) : unlinkedDistress.length > 0 && (
                    <div className="w-72">
                      <Combobox
                        label="Link a pain point to this project"
                        placeholder="Link a pain point…"
                        options={unlinkedDistress.map((d) => ({ value: d.id, label: `${d.title} (${DISTRESS_LABEL[d.distressLevel]})` }))}
                        onSelect={(did) => linkDistress(did, project.id)}
                      />
                    </div>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">Click for notes, links and details</p>
              </div>
              {onQuickAdd && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    onClick={(e) => { e.stopPropagation(); onQuickAdd('order', project.id); }}
                  >
                    <Package size={14} className="text-amber-600" aria-hidden />
                    + Part
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    onClick={(e) => { e.stopPropagation(); onQuickAdd('task', project.id); }}
                  >
                    <Plus size={14} aria-hidden />
                    + Step
                  </button>
                </div>
              )}
            </div>
            <div className="flex min-w-0 items-center gap-3">
              <div
                role="progressbar"
                aria-label="Project progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"
              >
                <div className="h-full bg-indigo-600 transition-all duration-300" style={{ width: `${pct}%` }} />
              </div>
              <span className="text-xs font-semibold text-slate-600">{`${done}/${projTasks.length} steps (${pct}%)`}</span>
            </div>
          </div>
        );
      })()}

      {(
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-4 sm:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="min-w-0 space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              <button
                type="button"
                aria-expanded={partsOpen}
                onClick={togglePartsOpen}
                className="flex w-full items-center gap-1.5 rounded text-left uppercase tracking-wider hover:text-slate-600"
              >
                {partsOpen ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
                <Package size={14} aria-hidden />
                <span>1. Stuff Ordered &amp; Parts</span>
                {!partsOpen && (
                  <span className="ml-auto font-medium normal-case tracking-normal text-slate-500">
                    {`${projectOrders.filter((o) => o.status === 'Delivered').length}/${projectOrders.length} delivered`}
                  </span>
                )}
              </button>
            </h2>
            {partsOpen && (
              <>
            {projectOrders.length === 0 && <p className="text-xs italic text-slate-400">No physical parts required.</p>}
            <ul className="space-y-2">
              {projectOrders.map((o) => {
                const waiting = tasksWaitingOnOrder(o.id, tasks);
                const used = isOrderUsed(o, tasks);
                return (
                  <li key={o.id} className={`cursor-pointer space-y-1 rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 ${used ? 'opacity-60' : ''}`} {...openOnClick('order', o.id)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <StoreBadge store={o.store} storeName={o.storeName} />
                      <button type="button" className="text-left text-xs font-semibold text-slate-800 hover:underline" onClick={() => useDrawerStore.getState().open('order', o.id)}>{o.name}</button>
                      {orderProjectIds(o).length > 1 && (
                        <span className="text-xs text-slate-500">
                          {o.projectId === scope
                            ? `Also used in: ${orderProjectIds(o).filter((id) => id !== scope).map((id) => projects.find((p) => p.id === id)?.title ?? '?').join(', ')}`
                            : `Shared from ${projects.find((p) => p.id === o.projectId)?.title ?? '?'}`}
                        </span>
                      )}
                      <span className="ml-auto flex items-center gap-1">
                        {used && <Badge tone="emerald">Used</Badge>}
                        <button type="button" aria-label={`Delete ${o.name}`} onClick={() => deleteOrderWithConfirm(o.id)} className="p-1 text-slate-400 hover:text-red-700">
                          <Trash2 size={16} aria-hidden />
                        </button>
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {`${o.status}${o.status === 'Delivered' ? (o.deliveredDate ? ` · Arrived ${o.deliveredDate}` : '') : (o.expectedDeliveryDate ? ` · ETA ${o.expectedDeliveryDate}` : '')}`}
                    </p>
                    {o.status !== 'Needs Return' && o.status !== 'Returned' && (
                      <OrderStepper id={o.id} name={o.name} status={o.status} compact />
                    )}
                    {o.notes?.trim() && <p className="line-clamp-2 whitespace-pre-line text-[11px] text-slate-600" data-testid="order-note">{o.notes}</p>}
                    {waiting.length > 0 && <p className="text-xs text-slate-600">{`Needed by: ${waiting.map((t) => t.title).join(' · ')}`}</p>}
                  </li>
                );
              })}
            </ul>
            <details className={card}>
              <summary className="cursor-pointer text-sm font-medium">Add Order / Item</summary>
              <div className="mt-3"><AddOrderForm projectId={scope} /></div>
            </details>
            {project && <AddExisting kind="order" projectId={project.id} />}
              </>
            )}
          </div>

          <div className="min-w-0 space-y-2.5">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              <ArrowRight size={14} aria-hidden />
              2. Execution Sequence &amp; Dependencies
            </h2>
            {steps.length === 0 && <p className="text-xs italic text-slate-400">{allSteps.length === 0 ? 'No tasks yet.' : 'No tasks match these tags.'}</p>}
            <ol className="space-y-2">
              {steps.map(({
                task, step, stepSize, firstInStep, lastInStep, dependencies, ready,
              }) => (
                <Fragment key={task.id}>
                  {firstInStep && (
                    <li className="list-none pt-1">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        {`Step ${step}`}
                        {stepSize > 1 && <span className="font-normal normal-case text-slate-400">{' · any order'}</span>}
                      </h3>
                    </li>
                  )}
                <li
                  draggable
                  onDragStart={(e) => { setDragId(task.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', task.id); }}
                  onDragOver={(e) => { if (dragId && dragId !== task.id && dragStep === step) { e.preventDefault(); setOverId(task.id); } }}
                  onDrop={(e) => { e.preventDefault(); if (dragId) moveTask(dragId, task.id); setDragId(null); setOverId(null); }}
                  onDragEnd={() => { setDragId(null); setOverId(null); }}
                  className={`cursor-pointer space-y-1 rounded-lg border p-3 ${task.completed ? 'border-emerald-200/70 bg-emerald-50/30' : ready ? 'border-indigo-200 bg-white shadow-sm' : 'border-slate-200 bg-slate-50'} ${dragId === task.id ? 'opacity-40' : ''} ${overId === task.id ? 'ring-2 ring-indigo-500' : ''}`}
                  {...openOnClick('task', task.id)}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <TaskCheck
                      title={task.title}
                      state={task.completed ? 'done' : ready ? 'ready' : 'blocked'}
                      size={18}
                      onChange={() => completeTaskWithToast(task.id)}
                    />
                    <GripVertical size={14} aria-hidden className="cursor-grab text-slate-300" />
                    <button type="button" className={`text-left text-xs font-semibold hover:underline ${task.completed ? 'text-slate-400 line-through' : 'text-slate-900'}`} onClick={() => useDrawerStore.getState().open('task', task.id)}>{task.title}</button>
                    <EffortPill effort={task.effort} />
                    <PriorityBadge priority={task.priority} />
                    <Badge tone={task.completed ? 'emerald' : task.inProgress ? 'sky' : isParked(task, todayISO()) ? 'slate' : ready ? 'indigo' : 'red'}>
                      {task.completed ? 'Done' : task.inProgress ? 'In progress' : isParked(task, todayISO()) ? 'Parked' : ready ? 'Ready' : 'Blocked'}
                    </Badge>
                    <span className="ml-auto flex items-center">
                      <button type="button" aria-label={`Move ${task.title} up`} disabled={firstInStep} onClick={() => moveTaskBy(task.id, -1)} className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30">
                        <ChevronUp size={16} aria-hidden />
                      </button>
                      <button type="button" aria-label={`Move ${task.title} down`} disabled={lastInStep} onClick={() => moveTaskBy(task.id, 1)} className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30">
                        <ChevronDown size={16} aria-hidden />
                      </button>
                      <button type="button" aria-label={`Delete ${task.title}`} onClick={() => deleteTaskWithConfirm(task.id)} className="p-1 text-slate-400 hover:text-red-700">
                        <Trash2 size={16} aria-hidden />
                      </button>
                    </span>
                  </div>
                  {dependencies.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-400">Requires:</span>
                      {dependencies.map((d) => <RequirePill key={`${d.kind}-${d.id}`} kind={d.kind} short={d.short} full={d.pill} met={d.met} />)}
                    </div>
                  )}
                </li>
                </Fragment>
              ))}
            </ol>
            <details className={card}>
              <summary className="cursor-pointer text-sm font-medium">Add task</summary>
              <div className="mt-3"><AddTaskForm projectId={scope} /></div>
            </details>
            {project && <AddExisting kind="task" projectId={project.id} />}
          </div>
        </div>
      )}
      </div>
        </div>
      </div>
    </section>
  );
}
