import { useEffect, useMemo } from 'react';
import { ArrowRight, CheckCircle2, Circle, Lock } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { getProjectSteps } from '../store/selectors';
import Badge from '../components/Badge';
import { isParked } from '../domain/engine/parking';
import { todayISO } from '../lib/date';
import type { ProjectStatus } from '../domain/types';
import { inputCls } from '../components/ui';
import DetailHeader, { DetailFooter } from './DetailHeader';
import {
  LinksEditor, NotesEditor, Prop, Section, TagEditor, TextField, saved,
} from './fields';
import { useDrawerStore } from './useDrawerStore';
import { deleteProjectWithConfirm } from '../lib/deleteWithConfirm';

const STATUSES: ProjectStatus[] = ['Active', 'On Hold', 'Completed'];

export default function ProjectDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const project = usePunchlistStore((s) => s.projects.find((p) => p.id === id));
  const updateProject = usePunchlistStore((s) => s.updateProject);
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const steps = useMemo(() => getProjectSteps({
    projects, distress, orders, tasks,
  }, id), [projects, distress, orders, tasks, id]);

  useEffect(() => { if (!project) onClose(); }, [project, onClose]);
  if (!project) return null;
  const doneCount = steps.filter((x) => x.task.completed).length;

  const patch = saved((p: Parameters<typeof updateProject>[1]) => { updateProject(id, p); });
  const done = project.status === 'Completed';

  return (
    <>
      <DetailHeader
        fallback="Project"
        onClose={onClose}
      />
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <TextField
          label="Title"
          value={project.title}
          onSave={(v) => { if (v.trim()) updateProject(id, { title: v.trim() }); }}
          className="w-full rounded border border-transparent px-1 py-1 text-lg font-semibold hover:border-slate-300 focus:border-indigo-600 focus:outline-none"
        />
        <Prop label="Status">
          <select className={inputCls} value={project.status} onChange={(e) => patch({ status: e.target.value as ProjectStatus })}>
            {STATUSES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Prop>
        <Prop label="Description">
          <TextField label="Description" multiline value={project.description} onSave={(v) => updateProject(id, { description: v })} />
        </Prop>
        <Prop label="Tags">
          <TagEditor tags={project.tags} onChange={(tags) => patch({ tags })} />
        </Prop>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-800"
          onClick={() => useDrawerStore.getState().showProjectPage(id)}
        >
          Open project page
          <ArrowRight size={14} aria-hidden />
        </button>
        <Section
          title="Tasks"
          aside={steps.length > 0 ? <span className="text-xs font-medium text-slate-500">{`${doneCount}/${steps.length} done`}</span> : undefined}
        >
          {steps.length === 0 && <p className="text-sm text-slate-500">No tasks yet.</p>}
          <ol aria-label="Project tasks" className="space-y-1">
            {steps.map(({ task, step, ready }) => (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => useDrawerStore.getState().open('task', task.id)}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50"
                >
                  <span className="mt-0.5 shrink-0" aria-hidden>
                    {task.completed && <CheckCircle2 size={16} className="text-emerald-600" />}
                    {!task.completed && !ready && <Lock size={16} className="text-red-500" />}
                    {!task.completed && ready && <Circle size={16} className="text-slate-300" />}
                  </span>
                  <span className={`min-w-0 flex-1 break-words ${task.completed ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{task.title}</span>
                  {task.inProgress && !task.completed && <Badge tone="sky">In progress</Badge>}
                  {isParked(task, todayISO()) && <Badge tone="slate">Parked</Badge>}
                  <span className="shrink-0 text-xs text-slate-400">{`Step ${step}`}</span>
                </button>
              </li>
            ))}
          </ol>
        </Section>
        <Section title="Notes">
          <NotesEditor value={project.notes ?? ''} onSave={(v) => updateProject(id, { notes: v })} />
        </Section>
        <Section title="Links">
          <LinksEditor links={project.referenceLinks ?? []} onChange={(referenceLinks) => patch({ referenceLinks })} />
        </Section>
      </div>
      <DetailFooter actions={[
          {
            label: done ? 'Reopen' : 'Mark Completed',
            tone: done ? 'secondary' : 'primary',
            onClick: () => { updateProject(id, { status: done ? 'Active' : 'Completed' }); useDrawerStore.getState().markSaved(); },
          },
          { label: 'Delete', tone: 'danger', onClick: () => { deleteProjectWithConfirm(id); } },
        ]} />
    </>
  );
}
