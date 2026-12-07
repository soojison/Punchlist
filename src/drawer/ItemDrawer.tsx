import { useRef } from 'react';
import useFocusTrap from '../components/useFocusTrap';
import { useDrawerStore, type ItemRef } from './useDrawerStore';
import TaskDetail from './TaskDetail';
import OrderDetail from './OrderDetail';
import ProjectDetail from './ProjectDetail';
import DistressDetail from './DistressDetail';

const LABEL = {
  task: 'Task details',
  order: 'Order details',
  project: 'Project details',
  distress: 'Distress details',
} as const;

/** `onClose` (Esc, tapping outside) closes everything; `onBack` (the chevron, or this item being deleted) steps back one. */
function Frame({ item, onClose, onBack }: { item: ItemRef; onClose: () => void; onBack: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useFocusTrap(ref, onClose, '[data-autofocus]');

  return (
    <>
      <div className="fixed inset-0 z-30 bg-black/20" onMouseDown={onClose} aria-hidden />
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={LABEL[item.kind]}
        className="fixed inset-y-0 right-0 z-40 flex w-full flex-col bg-white shadow-2xl sm:max-w-md"
      >
        {item.kind === 'task' && <TaskDetail id={item.id} onClose={onBack} />}
        {item.kind === 'order' && <OrderDetail id={item.id} onClose={onBack} />}
        {item.kind === 'project' && <ProjectDetail id={item.id} onClose={onBack} />}
        {item.kind === 'distress' && <DistressDetail id={item.id} onClose={onBack} />}
      </aside>
    </>
  );
}

/**
 * Slide-over (full-screen sheet on phones). It is an overlay, so the page
 * behind keeps its scroll position. `key` remounts the editors per item so
 * pending edits flush and field buffers reset.
 */
export default function ItemDrawer() {
  const item = useDrawerStore((s) => s.item);
  const close = useDrawerStore((s) => s.close);
  const back = useDrawerStore((s) => s.back);
  if (!item) return null;
  return <Frame key={`${item.kind}:${item.id}`} item={item} onClose={close} onBack={back} />;
}
