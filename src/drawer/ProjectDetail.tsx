import { useEffect } from 'react';
import { usePunchlistStore } from '../store/usePunchlistStore';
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

  useEffect(() => { if (!project) onClose(); }, [project, onClose]);
  if (!project) return null;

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
