import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { orderInProject, orderProjectIds } from '../domain/orders';
import { btnSecondary, card, inputCls } from './ui';

interface Props {
  kind: 'task' | 'order';
  projectId: string;
}

interface Row {
  id: string;
  title: string;
  /** Where it lives now: "No project" or project names. */
  where: string;
  unassigned: boolean;
}

/**
 * Pick tasks or orders that already exist and bring them into this project.
 * Tasks move here (they belong to one project); orders are shared, so they
 * stay in the projects they already serve.
 */
export default function AddExisting({ kind, projectId }: Props) {
  const projects = usePunchlistStore((s) => s.projects);
  const tasks = usePunchlistStore((s) => s.tasks);
  const orders = usePunchlistStore((s) => s.orders);
  const assignTask = usePunchlistStore((s) => s.assignTask);
  const addOrderToProject = usePunchlistStore((s) => s.addOrderToProject);
  const [query, setQuery] = useState('');

  const name = (id: string | null) => projects.find((p) => p.id === id)?.title ?? '?';

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = kind === 'task'
      ? tasks
        .filter((t) => t.projectId !== projectId && !t.completed)
        .map((t) => ({
          id: t.id,
          title: t.title,
          where: t.projectId === null ? 'No project' : name(t.projectId),
          unassigned: t.projectId === null,
        }))
      : orders
        .filter((o) => !orderInProject(o, projectId))
        .map((o) => {
          const ids = orderProjectIds(o);
          return {
            id: o.id,
            title: o.name,
            where: ids.length === 0 ? 'No project' : ids.map(name).join(', '),
            unassigned: ids.length === 0,
          };
        });
    const q = query.trim().toLowerCase();
    return list
      .filter((r) => !q || r.title.toLowerCase().includes(q) || r.where.toLowerCase().includes(q))
      // Items without a project first: they are the likeliest to be what you are after.
      .sort((a, b) => Number(b.unassigned) - Number(a.unassigned));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, tasks, orders, projects, projectId, query]);

  const noun = kind === 'task' ? 'tasks' : 'orders';

  return (
    <details className={card}>
      <summary className="cursor-pointer text-sm font-medium">{`Add existing ${noun}`}</summary>
      <div className="mt-3 space-y-2">
        <input
          aria-label={`Search existing ${noun}`}
          className={inputCls}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${noun}…`}
        />
        {rows.length === 0 && (
          <p className="text-sm text-stone-500">
            {query.trim() ? 'No matches.' : `No other ${noun} to add.`}
          </p>
        )}
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.title}</p>
                <p className="truncate text-xs text-stone-500">{r.where}</p>
              </div>
              <button
                type="button"
                className={btnSecondary}
                aria-label={`Add ${r.title}`}
                onClick={() => (kind === 'task' ? assignTask(r.id, projectId) : addOrderToProject(r.id, projectId))}
              >
                <Plus size={14} className="mr-1 inline" aria-hidden />
                {kind === 'task' && !r.unassigned ? 'Move here' : 'Add'}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
