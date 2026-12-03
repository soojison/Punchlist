import { useMemo } from 'react';
import { X } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { getTagOptions } from '../store/selectors';
import { TAG_GROUP_LABEL, tagGroup } from '../lib/tags';

export default function TagFilterBar() {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const active = usePunchlistStore((s) => s.activeTags);
  const toggle = usePunchlistStore((s) => s.toggleTagFilter);
  const clear = usePunchlistStore((s) => s.clearTagFilter);

  const options = useMemo(
    () => getTagOptions({
      projects, distress, orders, tasks,
    }),
    [projects, distress, orders, tasks],
  );

  if (options.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Filter by tag"
      className="flex items-center gap-2 overflow-x-auto border-b border-stone-200 bg-white px-4 py-2"
    >
      {options.map((tag) => {
        const on = active.includes(tag);
        return (
          <button
            key={tag}
            type="button"
            aria-pressed={on}
            title={TAG_GROUP_LABEL[tagGroup(tag)]}
            onClick={() => toggle(tag)}
            className={`shrink-0 rounded-full px-3 py-1 text-sm ring-1 ${on ? 'bg-amber-700 text-white ring-amber-700' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-100'}`}
          >
            {tag}
          </button>
        );
      })}
      {active.length > 0 && (
        <button
          type="button"
          onClick={clear}
          className="ml-1 inline-flex shrink-0 items-center gap-1 text-sm text-stone-600 underline"
        >
          <X size={14} aria-hidden />
          Clear
        </button>
      )}
    </div>
  );
}
