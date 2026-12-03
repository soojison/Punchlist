import { useState } from 'react';
import Modal from './Modal';
import { AddOrderForm, AddTaskForm, DistressCaptureForm } from './forms';

type Kind = 'distress' | 'task' | 'order';

const TABS: { key: Kind; label: string }[] = [
  { key: 'distress', label: 'Distress' },
  { key: 'task', label: 'Task' },
  { key: 'order', label: 'Order' },
];

export default function QuickAddModal({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<Kind>('distress');
  return (
    <Modal title="Quick add" onClose={onClose} wide>
      <div role="tablist" aria-label="What to add" className="mb-4 flex gap-1 rounded-lg bg-stone-100 p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={kind === t.key}
            onClick={() => setKind(t.key)}
            className={`flex-1 rounded-md px-3 py-1 text-sm ${kind === t.key ? 'bg-white font-medium shadow-sm' : 'text-stone-600'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {kind === 'distress' && <DistressCaptureForm onDone={onClose} />}
      {kind === 'task' && <AddTaskForm onDone={onClose} />}
      {kind === 'order' && <AddOrderForm onDone={onClose} />}
    </Modal>
  );
}
