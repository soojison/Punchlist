import Combobox from '../components/Combobox';
import type { WorkspaceInfo } from './workspaceLogic';

const MANAGE = '__manage__';

interface Props {
  workspaces: WorkspaceInfo[];
  activeId: string | null;
  /** Ids the current user belongs to; others get a "not a member" hint (admin view). */
  memberOf: Set<string>;
  onSwitch: (id: string) => void;
  onManage: () => void;
}

/** Header dropdown to change workspace, plus a way into the manage dialog. */
export default function WorkspaceSwitcher({
  workspaces, activeId, memberOf, onSwitch, onManage,
}: Props) {
  return (
    <Combobox
      label="Workspace"
      className="w-40"
      value={activeId ?? ''}
      options={[
        ...workspaces.map((w) => ({
          value: w.id,
          label: w.name,
          hint: memberOf.has(w.id) ? undefined : 'not a member',
        })),
        { value: MANAGE, label: 'Manage workspaces…', separated: true },
      ]}
      onSelect={(v) => (v === MANAGE ? onManage() : onSwitch(v))}
    />
  );
}
