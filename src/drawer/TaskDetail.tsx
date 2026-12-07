import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { getDependencies, isReady, wouldCreateCycle } from '../domain/engine/blocking';
import { downstreamOfTask } from '../domain/engine/unlocks';
import { isParked, UNPARKED } from '../domain/engine/parking';
import { todayISO } from '../lib/date';
import type { Effort, Priority, Subtask } from '../domain/types';
import { newId } from '../lib/id';
import { orderInProject, orderProjectIds } from '../domain/orders';
import { EFFORTS, PRIORITIES } from '../components/forms';
import { BlockerPill } from '../components/Badges';
import { inputCls, btnSecondary } from '../components/ui';
import Combobox from '../components/Combobox';
import { ActivityList, AssigneePicker, Attribution } from '../components/people';
import DetailHeader, { DetailFooter } from './DetailHeader';
import {
  LinksEditor, NotesEditor, Prop, Section, TagEditor, TextField, saved,
} from './fields';
import { useDrawerStore } from './useDrawerStore';
import { deleteTaskWithConfirm } from '../lib/deleteWithConfirm';
import { startFocus } from '../lib/actions';

export default function TaskDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const task = usePunchlistStore((s) => s.tasks.find((t) => t.id === id));
  const tasks = usePunchlistStore((s) => s.tasks);
  const orders = usePunchlistStore((s) => s.orders);
  const project = usePunchlistStore((s) => s.projects.find((p) => p.id === task?.projectId));
  const projects = usePunchlistStore((s) => s.projects);
  const assignTask = usePunchlistStore((s) => s.assignTask);
  const addOrderToProject = usePunchlistStore((s) => s.addOrderToProject);
  const updateTask = usePunchlistStore((s) => s.updateTask);
  const toggleTask = usePunchlistStore((s) => s.toggleTask);
  const open = useDrawerStore((s) => s.open);

  const [loopError, setLoopError] = useState(false);
  const [subtaskDraft, setSubtaskDraft] = useState('');

  useEffect(() => { if (!task) onClose(); }, [task, onClose]);

  const dependencies = useMemo(() => (task ? getDependencies(task, tasks, orders) : []), [task, tasks, orders]);
  const downstream = useMemo(() => downstreamOfTask(id, tasks), [id, tasks]);
  const options = useMemo(() => {
    if (!task) return [];
    return [
      ...tasks
        .filter((t) => t.projectId === task.projectId && t.id !== id && !task.blockedByTaskIds.includes(t.id) && !wouldCreateCycle(id, t.id, tasks))
        .map((t) => ({ value: `t:${t.id}`, label: `Task: ${t.title}` })),
      // Orders from other projects are offered too; picking one shares it with this project.
      ...orders
        .filter((o) => !task.blockedByOrderIds.includes(o.id))
        .sort((a, b) => Number(orderInProject(b, task.projectId)) - Number(orderInProject(a, task.projectId)))
        .map((o) => {
          if (orderInProject(o, task.projectId)) return { value: `o:${o.id}`, label: `Order: ${o.name}` };
          const where = orderProjectIds(o).map((pid) => projects.find((p) => p.id === pid)?.title).filter(Boolean).join(', ');
          return { value: `o:${o.id}`, label: `Order: ${o.name} (${where ? `from ${where}` : 'no project'})` };
        }),
    ];
  }, [task, tasks, orders, projects, id]);

  if (!task) return null;

  const current = () => usePunchlistStore.getState().tasks.find((t) => t.id === id) ?? task;
  const patch = saved((p: Parameters<typeof updateTask>[1]) => { updateTask(id, p); });

  const unlink = (kind: 'task' | 'order', depId: string) => patch(kind === 'task'
    ? { blockedByTaskIds: task.blockedByTaskIds.filter((x) => x !== depId) }
    : { blockedByOrderIds: task.blockedByOrderIds.filter((x) => x !== depId) });

  const addBlocker = (value: string) => {
    const [kind, depId] = [value.slice(0, 1), value.slice(2)];
    setLoopError(false);
    if (kind === 'o') {
      const order = orders.find((o) => o.id === depId);
      if (order && task.projectId !== null && !orderInProject(order, task.projectId)) {
        addOrderToProject(depId, task.projectId);
      }
    }
    const ok = kind === 't'
      ? updateTask(id, { blockedByTaskIds: [...task.blockedByTaskIds, depId] })
      : updateTask(id, { blockedByOrderIds: [...task.blockedByOrderIds, depId] });
    if (ok) useDrawerStore.getState().markSaved();
    else setLoopError(true);
  };

  const moveToProject = saved((value: string) => assignTask(id, value || null));

  const subtasks = task.subtasks ?? [];
  const setSubtasks = (fn: (list: Subtask[]) => Subtask[]) => patch({ subtasks: fn(current().subtasks ?? []) });
  const addSubtask = (e: FormEvent) => {
    e.preventDefault();
    if (!subtaskDraft.trim()) return;
    setSubtasks((l) => [...l, { id: newId(), text: subtaskDraft.trim(), done: false }]);
    setSubtaskDraft('');
  };

  return (
    <>
      <DetailHeader
        fallback="No project"
        crumb={project ? { label: project.title, onClick: () => open('project', project.id) } : undefined}
        onClose={onClose}
      />
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <TextField
          label="Title"
          value={task.title}
          onSave={(v) => { if (v.trim()) updateTask(id, { title: v.trim() }); }}
          className="w-full rounded border border-transparent px-1 py-1 text-lg font-semibold hover:border-slate-300 focus:border-indigo-600 focus:outline-none"
        />

        <div className="text-sm">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">Project</span>
          <Combobox
            label="Project"
            value={task.projectId ?? ''}
            options={[{ value: '', label: 'No project' }, ...projects.map((p) => ({ value: p.id, label: p.title }))]}
            onSelect={moveToProject}
          />
        </div>

        <Attribution createdBy={task.createdBy} createdAt={task.createdAt} completedBy={task.completedBy} completedAt={task.completedAt} />
        <AssigneePicker value={task.assigneeId} onChange={(assigneeId) => patch({ assigneeId })} />
        {!task.completed && (
          <Section title="Parking">
            {task.parked ? (
              <>
                {!isParked(task, todayISO()) && <p className="text-sm text-amber-700">The return date has passed, so this is back in your queue.</p>}
                <Prop label="Unpark when…">
                  <TextField
                    label="Unpark when"
                    multiline
                    rows={2}
                    value={task.parkedNote ?? ''}
                    onSave={(v) => updateTask(id, { parkedNote: v })}
                    placeholder="e.g. when it is warmer, or when someone can hold the ladder"
                  />
                </Prop>
                <Prop label="Or return on (optional)">
                  <input
                    type="date"
                    aria-label="Return on"
                    className={inputCls}
                    value={task.parkedUntil ?? ''}
                    onChange={(e) => patch({ parkedUntil: e.target.value || null })}
                  />
                </Prop>
                <button type="button" className={btnSecondary} onClick={() => patch({ ...UNPARKED })}>Unpark</button>
              </>
            ) : (
              <>
                <p className="text-sm text-slate-500">Cannot or will not start yet? Set it aside. It stays out of Do Right Now until you unpark it.</p>
                <button type="button" className={btnSecondary} onClick={() => patch({ parked: true })}>Park this task</button>
              </>
            )}
          </Section>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
          <Prop label="Effort">
            <select className={inputCls} value={task.effort} onChange={(e) => patch({ effort: e.target.value as Effort })}>
              {EFFORTS.map((x) => <option key={x}>{x}</option>)}
            </select>
          </Prop>
          <Prop label="Priority">
            <select className={inputCls} value={task.priority} onChange={(e) => patch({ priority: e.target.value as Priority })}>
              {PRIORITIES.map((x) => <option key={x}>{x}</option>)}
            </select>
          </Prop>
        </div>
        <Prop label="Tags">
          <TagEditor tags={task.tags} onChange={(tags) => patch({ tags })} />
        </Prop>

        <Section title="Waiting on">
          {dependencies.length === 0 && <p className="text-sm text-slate-500">Nothing is blocking this task.</p>}
          <ul className="space-y-1">
            {dependencies.map((d) => (
              <li key={`${d.kind}-${d.id}`} className="flex items-center gap-2">
                <BlockerPill text={d.pill} met={d.met} />
                <button type="button" aria-label={`Unlink ${d.pill}`} onClick={() => unlink(d.kind, d.id)} className="p-1 text-slate-400 hover:text-red-700">
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {options.length > 0 && (
            <Combobox
              label="Add blocker"
              placeholder="+ Add Blocker (type to search)"
              options={options.map((o) => ({ ...o, group: o.value.startsWith('t:') ? 'Tasks' : 'Orders' }))}
              onSelect={addBlocker}
            />
          )}
          {loopError && <p role="alert" className="text-xs text-red-700">That would create a loop of tasks waiting on each other.</p>}
        </Section>

        <Section title="Unlocks">
          {downstream.length === 0 && !task.linkedOrderId && <p className="text-sm text-slate-500">No tasks are waiting on this one.</p>}
          <ul className="space-y-1">
            {downstream.map((t) => (
              <li key={t.id}>
                <button type="button" className="text-sm text-sky-700 underline" onClick={() => open('task', t.id)}>{t.title}</button>
              </li>
            ))}
            {task.linkedOrderId && (
              <li>
                <button type="button" className="text-sm text-sky-700 underline" onClick={() => open('order', task.linkedOrderId as string)}>Linked order</button>
              </li>
            )}
          </ul>
        </Section>

        <Section title="Checklist">
          <ul className="space-y-1">
            {subtasks.map((s) => (
              <li key={s.id} className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-indigo-600"
                  aria-label={`Done: ${s.text}`}
                  checked={s.done}
                  onChange={() => setSubtasks((l) => l.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
                />
                <TextField
                  label="Checklist item"
                  multiline
                  rows={Math.max(1, Math.ceil(s.text.length / 34))}
                  value={s.text}
                  onSave={(v) => { if (v.trim()) setSubtasks((l) => l.map((x) => (x.id === s.id ? { ...x, text: v.trim() } : x))); }}
                  className={`${inputCls} ${s.done ? 'text-slate-400 line-through' : ''}`}
                />
                <button type="button" aria-label={`Delete ${s.text}`} onClick={() => setSubtasks((l) => l.filter((x) => x.id !== s.id))} className="p-1 text-slate-400 hover:text-red-700">
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={addSubtask} className="flex gap-2">
            <input aria-label="New checklist item" className={inputCls} value={subtaskDraft} onChange={(e) => setSubtaskDraft(e.target.value)} placeholder="Measure wall width" />
            <button type="submit" className={btnSecondary}>
              <Plus size={14} className="mr-1 inline" aria-hidden />
              Add
            </button>
          </form>
        </Section>

        <Section title="Notes">
          <NotesEditor value={task.notes ?? ''} onSave={(v) => updateTask(id, { notes: v })} />
        </Section>

        <Section title="Links">
          <LinksEditor links={task.referenceLinks ?? []} onChange={(referenceLinks) => patch({ referenceLinks })} />
        </Section>
        <Section title="Activity">
          <ActivityList entityId={id} />
        </Section>
      </div>
      <DetailFooter actions={[
          ...(task.completed ? [] : [{ label: 'Focus', onClick: () => startFocus(id) }]),
          ...(task.completed || !isReady(task, tasks, orders) ? [] : [{ label: task.inProgress ? 'Pause' : 'Start working', onClick: () => patch({ inProgress: !task.inProgress }) }]),
          { label: task.completed ? 'Reopen' : 'Mark Done', onClick: () => { toggleTask(id); useDrawerStore.getState().markSaved(); } },
          { label: 'Delete', tone: 'danger', onClick: () => { deleteTaskWithConfirm(id); } },
        ]} />
    </>
  );
}
