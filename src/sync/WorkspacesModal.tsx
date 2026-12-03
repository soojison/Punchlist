import { useState, type FormEvent } from 'react';
import Modal from '../components/Modal';
import { Field } from '../components/forms';
import DataTools from '../components/DataTools';
import { btnDanger, btnPrimary, btnSecondary, inputCls } from '../components/ui';
import type { Person } from '../domain/types';
import { canDelete, peopleFromWorkspace, type WorkspaceInfo } from './workspaceLogic';

export interface WorkspaceActions {
  create: (name: string) => Promise<unknown>;
  rename: (wid: string, name: string) => Promise<unknown>;
  remove: (wid: string) => Promise<unknown>;
  addMember: (wid: string, uid: string) => Promise<unknown>;
  removeMember: (wid: string, uid: string) => Promise<unknown>;
  renameMe: (name: string) => Promise<unknown>;
  switchTo: (wid: string) => void;
}

interface Props {
  me: Person;
  isAdmin: boolean;
  workspaces: WorkspaceInfo[];
  activeId: string | null;
  actions: WorkspaceActions;
  onClose: () => void;
}

/** Create, rename, delete and share workspaces. Admins see and manage every workspace. */
export default function WorkspacesModal({
  me, isAdmin, workspaces, activeId, actions, onClose,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(activeId ?? workspaces[0]?.id ?? null);
  const selected = workspaces.find((w) => w.id === selectedId) ?? null;
  const [newName, setNewName] = useState('');
  const [name, setName] = useState(selected?.name ?? '');
  const [uid, setUid] = useState('');
  const [myName, setMyName] = useState(me.name);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>, after?: () => void) => {
    setError('');
    setBusy(true);
    try {
      await action();
      after?.();
    } catch {
      setError('That did not work. Check your connection and permissions.');
    } finally {
      setBusy(false);
    }
  };
  const select = (id: string) => {
    setSelectedId(id);
    setName(workspaces.find((w) => w.id === id)?.name ?? '');
    setConfirm('');
  };
  const people = peopleFromWorkspace(selected);
  const isMember = (w: WorkspaceInfo) => w.members.includes(me.uid);

  const create = (e: FormEvent) => {
    e.preventDefault();
    run(() => actions.create(newName), () => setNewName(''));
  };

  return (
    <Modal title="Workspaces" onClose={onClose} wide>
      <div className="space-y-5">
        <section aria-label="Your workspaces" className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            {isAdmin ? 'All workspaces (admin)' : 'Your workspaces'}
          </h3>
          {workspaces.length === 0 && <p className="text-sm text-slate-500">No workspaces yet. Create one below.</p>}
          <ul className="space-y-1">
            {workspaces.map((w) => (
              <li key={w.id} className="flex items-center gap-2 text-sm">
                <button
                  type="button"
                  aria-pressed={w.id === selectedId}
                  onClick={() => select(w.id)}
                  className={`rounded px-2 py-1 text-left ${w.id === selectedId ? 'bg-indigo-50 font-medium text-indigo-700' : 'hover:bg-slate-100'}`}
                >
                  {w.name}
                </button>
                {w.id === activeId && <span className="text-xs text-slate-500">open</span>}
                {!isMember(w) && <span className="text-xs text-slate-500">not a member</span>}
                {w.id !== activeId && (
                  <button type="button" className="ml-auto text-xs text-sky-700 underline" onClick={() => { actions.switchTo(w.id); onClose(); }}>
                    {`Open ${w.name}`}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <form onSubmit={create} className="flex items-end gap-2">
            <div className="flex-1">
              <Field label="New workspace name">
                <input className={inputCls} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Chicago" />
              </Field>
            </div>
            <button type="submit" className={btnPrimary} disabled={busy || !newName.trim()}>Create</button>
          </form>
        </section>

        {selected && (
          <section aria-label={`Settings for ${selected.name}`} className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{selected.name}</h3>
            <form
              onSubmit={(e) => { e.preventDefault(); run(() => actions.rename(selected.id, name)); }}
              className="flex items-end gap-2"
            >
              <div className="flex-1">
                <Field label="Workspace name">
                  <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
              </div>
              <button type="submit" className={btnSecondary} disabled={busy || !name.trim() || name.trim() === selected.name}>Save name</button>
            </form>

            <ul className="space-y-1 text-sm" aria-label="Members">
              {people.map((p) => (
                <li key={p.uid} className="flex items-center gap-2">
                  <span className="font-medium">{p.uid === me.uid ? `${p.name} (you)` : p.name}</span>
                  {p.email && <span className="text-slate-500">{p.email}</span>}
                  {(people.length > 1 || isAdmin) && (
                    <button
                      type="button"
                      className="ml-auto text-xs text-red-700 underline"
                      disabled={busy}
                      onClick={() => run(() => actions.removeMember(selected.id, p.uid))}
                    >
                      {`Remove ${p.name}`}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <form
              onSubmit={(e) => { e.preventDefault(); run(() => actions.addMember(selected.id, uid.trim()), () => setUid('')); }}
              className="flex items-end gap-2"
            >
              <div className="flex-1">
                <Field label="Add someone by user id">
                  <input className={inputCls} value={uid} onChange={(e) => setUid(e.target.value)} placeholder="Copy it from Firebase Authentication" />
                </Field>
              </div>
              <button type="submit" className={btnPrimary} disabled={busy || !uid.trim()}>Add</button>
            </form>
            <p className="text-xs text-slate-500">
              They sign in with their own email and password. A person with no workspace sees their user id on screen and can send it to you.
            </p>

            {canDelete(selected, me.uid, isAdmin) && (
              <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
                <p className="text-sm text-red-900">
                  {`Deleting removes every project, order, task and activity entry in ${selected.name} for everyone. This cannot be undone.`}
                </p>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Field label="Type the workspace name to confirm">
                      <input className={inputCls} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                    </Field>
                  </div>
                  <button
                    type="button"
                    className={btnDanger}
                    disabled={busy || confirm.trim() !== selected.name}
                    onClick={() => run(() => actions.remove(selected.id), () => { setSelectedId(null); setConfirm(''); })}
                  >
                    Delete workspace
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {activeId && (
          <section aria-label="Data" className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              {`Data in ${workspaces.find((w) => w.id === activeId)?.name ?? 'this workspace'}`}
            </h3>
            <DataTools layout="row" />
            <p className="text-xs text-slate-500">These act on the workspace that is open and sync to everyone in it. Export a backup before importing or deleting.</p>
          </section>
        )}

        <form
          onSubmit={(e) => { e.preventDefault(); run(() => actions.renameMe(myName)); }}
          className="flex items-end gap-2 border-t border-slate-200 pt-4"
        >
          <div className="flex-1">
            <Field label="Your display name">
              <input className={inputCls} value={myName} onChange={(e) => setMyName(e.target.value)} />
            </Field>
          </div>
          <button type="submit" className={btnSecondary} disabled={busy || !myName.trim() || myName.trim() === me.name}>Save name</button>
        </form>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
    </Modal>
  );
}
