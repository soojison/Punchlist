import { useMemo } from 'react';
import { Filter } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { getTagOptions } from '../store/selectors';
import {
  TAG_GROUP_LABEL, TAG_GROUP_ORDER, tagGroup, type TagGroup,
} from '../lib/tags';

/** Short row labels, as in the prototype (Room / Work / Item). */
const ROW_LABEL: Record<TagGroup, string> = {
  room: 'Room',
  trade: 'Work',
  action: 'Action',
  other: 'Item',
};

/** "Context filters": tags grouped by room, work and item so tasks can be batched while the tools are out. */
export default function TagFilterBar() {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const active = usePunchlistStore((s) => s.activeTags);
  const toggle = usePunchlistStore((s) => s.toggleTagFilter);
  const clear = usePunchlistStore((s) => s.clearTagFilter);
  const rows = useMemo(() => {
    const options = getTagOptions({
      projects, distress, orders, tasks,
    });
    return TAG_GROUP_ORDER
      .map((group) => ({ group, tags: options.filter((t) => tagGroup(t) === group) }))
      .filter((r) => r.tags.length > 0);
  }, [projects, distress, orders, tasks]);
  if (rows.length === 0) return null;
  return (
    <div role="group" aria-label="Filter by tag" className="mb-6 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Filter size={14} className="text-indigo-500" aria-hidden />
          <span>Context Filters</span>
          {active.length > 0 && (
            <button
              type="button"
              aria-label="Clear"
              onClick={clear}
              className="ml-2 font-medium normal-case text-indigo-600 underline hover:text-indigo-800"
            >
              {`Clear (${active.length})`}
            </button>
          )}
        </div>
        <span className="text-xs text-slate-400">Batch tasks by room, trade, or furniture while your tools are already out</span>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
        {rows.map(({ group, tags }) => (
          <div key={group} className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 text-[11px] font-medium text-slate-400">{`${ROW_LABEL[group]}:`}</span>
            {tags.map((tag) => {
              const on = active.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={on}
                  title={TAG_GROUP_LABEL[group]}
                  onClick={() => toggle(tag)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${on ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'}`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
