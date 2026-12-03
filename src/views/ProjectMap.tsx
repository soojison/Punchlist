import {
  Fragment, useMemo, useState, type FormEvent,
} from 'react';
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Trash2,
} from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { getProjectSteps } from '../store/selectors';
import { tasksWaitingOnOrder } from '../domain/engine/unlocks';
import {
  BlockerPill, EffortPill, OrderStatusBadge, PriorityBadge, StoreBadge,
} from '../components/Badges';
import { AddOrderForm, AddTaskForm } from '../components/forms';
import AddExisting from '../components/AddExisting';
import { btnDanger, btnPrimary, card, inputCls } from '../components/ui';
import { parseTagInput } from '../lib/tags';
import { orderInProject, orderProjectIds } from '../domain/orders';
import { openOnClick, useDrawerStore } from '../drawer/useDrawerStore';
import { deleteOrderWithConfirm, deleteProjectWithConfirm, deleteTaskWithConfirm } from '../lib/deleteWithConfirm';
import type { ProjectStatus } from '../domain/types';

const STATUSES: ProjectStatus[] = ['Active', 'On Hold', 'Completed'];

/** Selection value for tasks and orders that are not in any project. */
export const INBOX = 'inbox';

const sideItem = 'flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm';
const sideActive = 'bg-amber-100 font-medium text-amber-900';
const sideIdle = 'bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100 md:ring-0';

export default function ProjectMap({ projectId, onSelect }: { projectId: string | null; onSelect: (id: string | null) => void }) {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const addProject = usePunchlistStore((s) => s.addProject);
  const updateProject = usePunchlistStore((s) => s.updateProject);
  const toggleTask = usePunchlistStore((s) => s.toggleTask);
  const moveTask = usePunchlistStore((s) => s.moveTask);
  const moveTaskBy = usePunchlistStore((s) => s.moveTaskBy);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newTags, setNewTags] = useState('');

  // The inbox holds tasks and orders that are not in a project yet.
  const inbox = projectId === INBOX || projects.length === 0;
  const project = inbox ? undefined : (projects.find((p) => p.id === projectId) ?? projects[0]);
  const scope: string | null = project ? project.id : null;
  const data = useMemo(() => ({
    projects, distress, orders, tasks,
  }), [projects, distress, orders, tasks]);
  const steps = useMemo(() => getProjectSteps(data, scope), [data, scope]);
  const dragStep = steps.find((x) => x.task.id === dragId)?.step;
  const projectOrders = orders.filter((o) => orderInProject(o, scope));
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
    setNewTitle('');
    setNewTags('');
  };

  return (
    <section aria-labelledby="map-h" className="space-y-4">
      <h1 id="map-h" className="text-xl font-semibold">Project dependency map</h1>
      <div className="grid gap-4 md:grid-cols-[15rem_minmax(0,1fr)]">
        <aside aria-label="Projects" className="space-y-3 md:sticky md:top-4 md:self-start">
          <ul className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
            <li className="shrink-0">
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
            {projects.map((p) => (
              <li key={p.id} className="shrink-0">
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
            ))}
          </ul>
          <form onSubmit={create} className="space-y-2 rounded-lg border border-stone-200 bg-white p-2">
            <input aria-label="New project name" className={inputCls} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="+ New project" />
            {newTitle.trim() && (
              <>
                <input aria-label="New project tags" className={inputCls} value={newTags} onChange={(e) => setNewTags(e.target.value)} placeholder="tags (optional)" />
                <button type="submit" className={`${btnPrimary} w-full`}>Create</button>
              </>
            )}
          </form>
        </aside>

        <div className="min-w-0 space-y-4">
      {project && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-stone-700">Status</span>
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
      {project && (
        <div className={`${card} cursor-pointer space-y-1`} {...openOnClick('project', project.id)}>
          <button type="button" className="text-left text-lg font-semibold hover:underline" onClick={() => useDrawerStore.getState().open('project', project.id)}>{project.title}</button>
          {project.description && <p className="text-sm text-stone-600">{project.description}</p>}
          <p className="text-xs text-stone-500">Click for notes, links and details</p>
        </div>
      )}

      {!project && (
        <p className="text-sm text-stone-600">
          {projects.length === 0 ? 'No projects yet. ' : ''}
          Tasks and orders without a project live here. Open one and choose a project to move it.
        </p>
      )}

      {(
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">Parts &amp; orders</h2>
            {projectOrders.length === 0 && <p className="text-sm text-stone-600">No parts yet.</p>}
            <ul className="space-y-2">
              {projectOrders.map((o) => {
                const waiting = tasksWaitingOnOrder(o.id, tasks);
                return (
                  <li key={o.id} className={`${card} cursor-pointer space-y-1`} {...openOnClick('order', o.id)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className="text-left font-medium hover:underline" onClick={() => useDrawerStore.getState().open('order', o.id)}>{o.name}</button>
                      <StoreBadge store={o.store} storeName={o.storeName} />
                      <OrderStatusBadge status={o.status} />
                      {orderProjectIds(o).length > 1 && (
                        <span className="text-xs text-stone-500">
                          {o.projectId === scope
                            ? `Also used in: ${orderProjectIds(o).filter((id) => id !== scope).map((id) => projects.find((p) => p.id === id)?.title ?? '?').join(', ')}`
                            : `Shared from ${projects.find((p) => p.id === o.projectId)?.title ?? '?'}`}
                        </span>
                      )}
                      <button type="button" aria-label={`Delete ${o.name}`} onClick={() => deleteOrderWithConfirm(o.id)} className="ml-auto p-1 text-stone-400 hover:text-red-700">
                        <Trash2 size={16} aria-hidden />
                      </button>
                    </div>
                    {waiting.length > 0 && <p className="text-xs text-stone-600">{`Needed by: ${waiting.map((t) => t.title).join(' · ')}`}</p>}
                  </li>
                );
              })}
            </ul>
            <details className={card}>
              <summary className="cursor-pointer text-sm font-medium">Add order</summary>
              <div className="mt-3"><AddOrderForm projectId={scope} /></div>
            </details>
            {project && <AddExisting kind="order" projectId={project.id} />}
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">Step-by-step tasks</h2>
            {steps.length === 0 && <p className="text-sm text-stone-600">No tasks yet.</p>}
            <ol className="space-y-2">
              {steps.map(({
                task, step, stepSize, firstInStep, lastInStep, dependencies, ready,
              }) => (
                <Fragment key={task.id}>
                  {firstInStep && (
                    <li className="list-none pt-1">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                        {`Step ${step}`}
                        {stepSize > 1 && <span className="font-normal normal-case text-stone-400">{' · any order'}</span>}
                      </h3>
                    </li>
                  )}
                <li
                  draggable
                  onDragStart={(e) => { setDragId(task.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', task.id); }}
                  onDragOver={(e) => { if (dragId && dragId !== task.id && dragStep === step) { e.preventDefault(); setOverId(task.id); } }}
                  onDrop={(e) => { e.preventDefault(); if (dragId) moveTask(dragId, task.id); setDragId(null); setOverId(null); }}
                  onDragEnd={() => { setDragId(null); setOverId(null); }}
                  className={`${card} cursor-pointer space-y-1 ${task.completed ? 'opacity-60' : ''} ${dragId === task.id ? 'opacity-40' : ''} ${overId === task.id ? 'ring-2 ring-amber-500' : ''}`}
                  {...openOnClick('task', task.id)}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-amber-700"
                      aria-label={`Complete ${task.title}`}
                      checked={task.completed}
                      onChange={() => toggleTask(task.id)}
                    />
                    <GripVertical size={14} aria-hidden className="cursor-grab text-stone-300" />
                    <button type="button" className={`text-left font-medium hover:underline ${task.completed ? 'line-through' : ''}`} onClick={() => useDrawerStore.getState().open('task', task.id)}>{task.title}</button>
                    <EffortPill effort={task.effort} />
                    <PriorityBadge priority={task.priority} />
                    {!task.completed && (
                      <span className={`text-xs font-medium ${ready ? 'text-green-800' : 'text-amber-800'}`}>{ready ? 'Ready' : 'Blocked'}</span>
                    )}
                    <span className="ml-auto flex items-center">
                      <button type="button" aria-label={`Move ${task.title} up`} disabled={firstInStep} onClick={() => moveTaskBy(task.id, -1)} className="p-1 text-stone-400 hover:text-stone-800 disabled:opacity-30">
                        <ChevronUp size={16} aria-hidden />
                      </button>
                      <button type="button" aria-label={`Move ${task.title} down`} disabled={lastInStep} onClick={() => moveTaskBy(task.id, 1)} className="p-1 text-stone-400 hover:text-stone-800 disabled:opacity-30">
                        <ChevronDown size={16} aria-hidden />
                      </button>
                      <button type="button" aria-label={`Delete ${task.title}`} onClick={() => deleteTaskWithConfirm(task.id)} className="p-1 text-stone-400 hover:text-red-700">
                        <Trash2 size={16} aria-hidden />
                      </button>
                    </span>
                  </div>
                  {dependencies.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {dependencies.map((d) => <BlockerPill key={`${d.kind}-${d.id}`} text={d.pill} met={d.met} />)}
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
    </section>
  );
}
