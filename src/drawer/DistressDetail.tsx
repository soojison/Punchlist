import { useEffect, useState } from 'react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import type { DistressLevel, DistressStatus } from '../domain/types';
import { DISTRESS_LABEL } from '../components/Badges';
import ConvertWizard from '../components/ConvertWizard';
import { inputCls } from '../components/ui';
import DetailHeader, { DetailFooter, type HeaderAction } from './DetailHeader';
import {
  NotesEditor, Prop, Section, TagEditor, TextField, saved,
} from './fields';
import { useDrawerStore } from './useDrawerStore';
import { deleteDistressWithConfirm } from '../lib/deleteWithConfirm';

const STATUSES: DistressStatus[] = ['Logged', 'In Progress', 'Resolved'];

export default function DistressDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const entry = usePunchlistStore((s) => s.distress.find((d) => d.id === id));
  const project = usePunchlistStore((s) => s.projects.find((p) => p.id === entry?.linkedProjectId));
  const updateDistress = usePunchlistStore((s) => s.updateDistress);
  const open = useDrawerStore((s) => s.open);
  const [wizard, setWizard] = useState(false);

  useEffect(() => { if (!entry) onClose(); }, [entry, onClose]);
  if (!entry) return null;

  const patch = saved((p: Parameters<typeof updateDistress>[1]) => { updateDistress(id, p); });
  const actions: HeaderAction[] = [];
  if (!entry.linkedProjectId && entry.status !== 'Resolved') {
    actions.push({ label: 'Turn into Project Plan', onClick: () => setWizard(true) });
  }

  actions.push({ label: 'Delete', tone: 'danger', onClick: () => { deleteDistressWithConfirm(id); } });

  return (
    <>
      <DetailHeader
        fallback="Friction log"
        crumb={project ? { label: `Project:${project.title}`, onClick: () => open('project', project.id) } : undefined}
        onClose={onClose}
      />
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <TextField
          label="Title"
          value={entry.title}
          onSave={(v) => { if (v.trim()) updateDistress(id, { title: v.trim() }); }}
          className="w-full rounded border border-transparent px-1 py-1 text-lg font-semibold hover:border-slate-300 focus:border-indigo-600 focus:outline-none"
        />
        <div className="grid grid-cols-2 gap-3">
          <Prop label="Distress level">
            <select className={inputCls} value={entry.distressLevel} onChange={(e) => patch({ distressLevel: Number(e.target.value) as DistressLevel })}>
              {([1, 2, 3] as DistressLevel[]).map((l) => <option key={l} value={l}>{`${l}: ${DISTRESS_LABEL[l]}`}</option>)}
            </select>
          </Prop>
          <Prop label="Status">
            <select className={inputCls} value={entry.status} onChange={(e) => patch({ status: e.target.value as DistressStatus })}>
              {STATUSES.map((x) => <option key={x}>{x}</option>)}
            </select>
          </Prop>
        </div>
        <Prop label="Tags">
          <TagEditor tags={entry.tags} onChange={(tags) => patch({ tags })} />
        </Prop>
        <Section title="Notes">
          <NotesEditor value={entry.notes} onSave={(v) => updateDistress(id, { notes: v })} />
        </Section>
      </div>
      <DetailFooter actions={actions} />
      {wizard && <ConvertWizard entry={entry} onClose={() => setWizard(false)} onDone={(pid) => open('project', pid)} />}
    </>
  );
}
