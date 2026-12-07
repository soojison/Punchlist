import { Check } from 'lucide-react';
import type { WorkspaceInfo } from './workspaceLogic';

interface Props {
  workspaces: WorkspaceInfo[];
  activeId: string | null;
  /** Ids the current user belongs to; others get a "not a member" hint (admin view). */
  memberOf: Set<string>;
  onSwitch: (id: string) => void;
  onManage: () => void;
}

const item = 'flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50';

/** Workspaces to switch between, with a way into the manage dialog; lives in the header's "⋯" menu. */
export default function WorkspaceList({
  workspaces, activeId, memberOf, onSwitch, onManage,
}: Props) {
  return (
    <div role="group" aria-label="Workspace">
      <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Workspace</p>
      {workspaces.map((w) => (
        <button
          key={w.id}
          type="button"
          role="menuitemradio"
          aria-checked={w.id === activeId}
          className={`${item} ${w.id === activeId ? 'font-medium text-indigo-700' : 'text-slate-700'}`}
          onClick={() => onSwitch(w.id)}
        >
          <span className="flex h-4 w-4 shrink-0 items-center justify-center">
            {w.id === activeId && <Check size={14} aria-hidden />}
          </span>
          <span className="min-w-0 flex-1 truncate">{w.name}</span>
          {!memberOf.has(w.id) && <span className="text-xs text-slate-400">not a member</span>}
        </button>
      ))}
      <hr className="my-1 border-slate-200" />
      <button type="button" role="menuitem" className={`${item} font-medium text-slate-800`} onClick={onManage}>
        Manage workspaces…
      </button>
    </div>
  );
}
