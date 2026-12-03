import { useState, type FormEvent } from 'react';
import Modal from '../components/Modal';
import { Field } from '../components/forms';
import { btnPrimary, btnSecondary, inputCls } from '../components/ui';
import { useSession } from './session';

interface Props {
  onClose: () => void;
  onAdd: (uid: string) => Promise<unknown>;
  onRename: (name: string) => Promise<unknown>;
}

/** Who shares this workspace, plus add-by-user-id and edit-my-name. */
export default function PeopleModal({ onClose, onAdd, onRename }: Props) {
  const me = useSession((s) => s.me);
  const people = useSession((s) => s.people);
  const [uid, setUid] = useState('');
  const [name, setName] = useState(me?.name ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>, after?: () => void) => {
    setError('');
    setBusy(true);
    try {
      await action();
      after?.();
    } catch {
      setError('That did not work. Check the user id and your connection.');
    } finally {
      setBusy(false);
    }
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    run(() => onAdd(uid.trim()), () => setUid(''));
  };

  return (
    <Modal title="People" onClose={onClose}>
      <ul className="mb-4 space-y-1 text-sm" aria-label="Members">
        {people.map((p) => (
          <li key={p.uid}>
            <span className="font-medium">{p.uid === me?.uid ? `${p.name} (you)` : p.name}</span>
            {p.email && <span className="ml-2 text-stone-500">{p.email}</span>}
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => { e.preventDefault(); run(() => onRename(name)); }}
        className="mb-4 flex items-end gap-2"
      >
        <div className="flex-1">
          <Field label="Your display name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>
        <button type="submit" className={btnSecondary} disabled={busy || !name.trim() || name.trim() === me?.name}>Save name</button>
      </form>
      <form onSubmit={add} className="flex items-end gap-2">
        <div className="flex-1">
          <Field label="Add someone by user id">
            <input className={inputCls} value={uid} onChange={(e) => setUid(e.target.value)} placeholder="Copy it from Firebase Authentication" />
          </Field>
        </div>
        <button type="submit" className={btnPrimary} disabled={busy || !uid.trim()}>Add</button>
      </form>
      <p className="mt-2 text-xs text-stone-500">
        They sign in with their own email and password. Find their user id in the Firebase console under Authentication, or have them copy it from the screen they see before they are added.
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </Modal>
  );
}
