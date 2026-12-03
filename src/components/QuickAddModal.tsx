import { useState } from 'react';
import Modal from './Modal';
import { AddOrderForm, AddTaskForm, DistressCaptureForm } from './forms';

export type Kind = 'distress' | 'task' | 'order';

const TABS: { key: Kind; label: string }[] = [
  { key: 'distress', label: 'Friction Log' },
  { key: 'task', label: 'Task' },
  { key: 'order', label: 'Order / Item' },
];

export interface QuickAddInitial {
  kind?: Kind;
  /** Fixes the project for the task and order forms (from a project's "+ Step" / "+ Part"). */
  projectId?: string;
}

export default function QuickAddModal({ onClose, initial }: { onClose: () => void; initial?: QuickAddInitial }) {
  const [kind, setKind] = useState<Kind>(initial?.kind ?? 'distress');
  return (
    <Modal title="Quick Add" onClose={onClose} wide>
      <div role="tablist" aria-label="What to add" className="mb-4 flex gap-1 rounded-xl bg-slate-100 p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={kind === t.key}
            onClick={() => setKind(t.key)}
            className={`flex-1 rounded-lg px-3 py-1 text-sm ${kind === t.key ? 'bg-indigo-600 font-medium text-white shadow-sm' : 'text-slate-600 hover:bg-slate-200/70'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {kind === 'distress' && <DistressCaptureForm onDone={onClose} />}
      {kind === 'task' && <AddTaskForm projectId={initial?.projectId} onDone={onClose} />}
      {kind === 'order' && <AddOrderForm projectId={initial?.projectId} onDone={onClose} />}
    </Modal>
  );
}
