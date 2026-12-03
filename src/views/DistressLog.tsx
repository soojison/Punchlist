import { useMemo, useState } from 'react';
import { Sparkles, Trash2 } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { getSortedDistress } from '../store/selectors';
import { DistressBadge } from '../components/Badges';
import Badge from '../components/Badge';
import { DistressCaptureForm } from '../components/forms';
import ConvertWizard from '../components/ConvertWizard';
import Combobox from '../components/Combobox';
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
  const linkDistress = usePunchlistStore((s) => s.linkDistress);
  const [wizardFor, setWizardFor] = useState<string | null>(null);

  const entries = useMemo(
    () => getSortedDistress({
      projects, distress, orders, tasks,
    }, activeTags),
    [projects, distress, orders, tasks, activeTags],
  );
  const wizardEntry = distress.find((d) => d.id === wizardFor);
  // A project can solve one pain point, so only projects without one can be linked.
  const linkable = projects.filter((p) => !p.sourceDistressId).map((p) => ({ value: p.id, label: p.title }));

  return (
    <section aria-labelledby="distress-h" className="space-y-5">
      <div className={card}>
        <h1 id="distress-h" className="text-base font-bold text-slate-900">Home Distress &amp; Environmental Friction Log</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Capture what is actively annoying or draining you in your living space, then turn it into a concrete fix. High distress automatically boosts task priority.
        </p>
      </div>
      <div className={card}><DistressCaptureForm /></div>
      {entries.length === 0 && <p className="text-slate-600">Nothing logged. Small annoyances count.</p>}
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {entries.map((d) => {
          const project = projects.find((p) => p.id === d.linkedProjectId);
          const resolved = d.status === 'Resolved';
          return (
            <li
              key={d.id}
              className={`${card} flex cursor-pointer flex-col justify-between p-5 ${resolved ? 'border-emerald-200/80 bg-emerald-50/30' : ''}`}
              {...openOnClick('distress', d.id)}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  {resolved
                    ? <Badge tone="emerald">✓ Resolved</Badge>
                    : <DistressBadge level={d.distressLevel} />}
                  <span className="flex items-center gap-2 text-xs text-slate-400">
                    {`Logged ${new Date(d.createdAt).toLocaleDateString()}`}
                    <button type="button" aria-label={`Delete ${d.title}`} onClick={(e) => { e.stopPropagation(); deleteDistressWithConfirm(d.id); }} className="p-1 text-slate-400 hover:text-red-700">
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </span>
                </div>
                <h3 className="mt-2.5 text-base font-bold text-slate-900">
                  <button type="button" className="text-left hover:underline" onClick={() => useDrawerStore.getState().open('distress', d.id)}>{d.title}</button>
                </h3>
                <p className="mt-1 text-xs text-slate-500">{d.status}</p>
                {d.notes && <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{d.notes}</p>}
                {d.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {d.tags.map((t) => <span key={t} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{t}</span>)}
                  </div>
                )}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
                {!d.linkedProjectId && !resolved && (
                  <button type="button" className={`${btnPrimary} inline-flex items-center gap-1.5`} onClick={(e) => { e.stopPropagation(); setWizardFor(d.id); }}>
                    <Sparkles size={14} aria-hidden />
                    Turn into Project Plan
                  </button>
                )}
                {!d.linkedProjectId && !resolved && linkable.length > 0 && (
                  // eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events
                  <div className="w-56" onClick={(e) => e.stopPropagation()}>
                    <Combobox
                      label={`Link "${d.title}" to an existing project`}
                      placeholder="Link to existing project…"
                      options={linkable}
                      onSelect={(pid) => linkDistress(d.id, pid)}
                    />
                  </div>
                )}
                {project && (
                  <>
                    <button type="button" className="text-sm font-semibold text-indigo-600 hover:text-indigo-800" onClick={() => onOpenProject(project.id)}>
                      {`Action Plan: ${project.title} →`}
                    </button>
                    <button type="button" className="text-xs text-slate-500 underline hover:text-red-700" onClick={(e) => { e.stopPropagation(); linkDistress(d.id, null); }}>
                      {`Unlink from ${project.title}`}
                    </button>
                  </>
                )}
                {!d.linkedProjectId && !resolved && (
                  <button type="button" className={btnSecondary} onClick={() => update(d.id, { status: 'Resolved' })}>Mark resolved</button>
                )}
                {!d.linkedProjectId && resolved && (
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
