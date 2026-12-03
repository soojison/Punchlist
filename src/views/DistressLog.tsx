import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { getSortedDistress } from '../store/selectors';
import { DistressBadge, TagChip } from '../components/Badges';
import { DistressCaptureForm } from '../components/forms';
import ConvertWizard from '../components/ConvertWizard';
import { btnPrimary, btnSecondary, card } from '../components/ui';
import { openOnClick, useDrawerStore } from '../drawer/useDrawerStore';
import { deleteDistressWithConfirm } from '../lib/deleteWithConfirm';

export default function DistressLog({ onOpenProject }: { onOpenProject: (projectId: string) => void }) {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const activeTags = usePunchlistStore((s) => s.activeTags);
  const update = usePunchlistStore((s) => s.updateDistress);
  const [wizardFor, setWizardFor] = useState<string | null>(null);

  const entries = useMemo(
    () => getSortedDistress({
      projects, distress, orders, tasks,
    }, activeTags),
    [projects, distress, orders, tasks, activeTags],
  );
  const wizardEntry = distress.find((d) => d.id === wizardFor);

  return (
    <section aria-labelledby="distress-h" className="space-y-4">
      <h1 id="distress-h" className="text-xl font-semibold">What&apos;s bugging me</h1>
      <div className={card}><DistressCaptureForm /></div>

      {entries.length === 0 && <p className="text-stone-600">Nothing logged. Small annoyances count.</p>}
      <ul className="space-y-2">
        {entries.map((d) => {
          const project = projects.find((p) => p.id === d.linkedProjectId);
          return (
            <li key={d.id} className={`${card} cursor-pointer space-y-2 ${d.status === 'Resolved' ? 'opacity-60' : ''}`} {...openOnClick('distress', d.id)}>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="text-left font-medium hover:underline" onClick={() => useDrawerStore.getState().open('distress', d.id)}>{d.title}</button>
                <DistressBadge level={d.distressLevel} />
                <span className="text-xs text-stone-500">{d.status}</span>
                {d.tags.map((t) => <TagChip key={t} tag={t} />)}
                <button type="button" aria-label={`Delete ${d.title}`} onClick={() => deleteDistressWithConfirm(d.id)} className="ml-auto p-1 text-stone-400 hover:text-red-700">
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
              {d.notes && <p className="text-sm text-stone-600">{d.notes}</p>}
              <div className="flex flex-wrap items-center gap-2">
                {!d.linkedProjectId && d.status !== 'Resolved' && (
                  <button type="button" className={btnPrimary} onClick={() => setWizardFor(d.id)}>Turn into Project Plan</button>
                )}
                {project && (
                  <button type="button" className="text-sm text-sky-700 underline" onClick={() => onOpenProject(project.id)}>
                    {`Project: ${project.title}`}
                  </button>
                )}
                {!d.linkedProjectId && d.status !== 'Resolved' && (
                  <button type="button" className={btnSecondary} onClick={() => update(d.id, { status: 'Resolved' })}>Mark resolved</button>
                )}
                {!d.linkedProjectId && d.status === 'Resolved' && (
                  <button type="button" className={btnSecondary} onClick={() => update(d.id, { status: 'Logged' })}>Reopen</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {wizardEntry && (
        <ConvertWizard
          entry={wizardEntry}
          onClose={() => setWizardFor(null)}
          onDone={onOpenProject}
        />
      )}
    </section>
  );
}
