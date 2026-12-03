import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User,
} from 'firebase/auth';
import { Cloud, CloudOff, LogOut, Users } from 'lucide-react';
import { getFirebase } from './firebase';
import { startSync, useSyncStatus, type SyncStatus } from './engine';
import AuthModal from './AuthModal';
import PeopleModal from './PeopleModal';
import { useSession } from './session';
import {
  WORKSPACE_ID, addMember, defaultName, importLegacy, joinWorkspace, renameMe, watchPeople,
} from './workspace';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { btnSecondary } from '../components/ui';

const LAST_UID_KEY = 'punchlist:lastUid';
const LABEL: Record<SyncStatus, string> = {
  off: 'Not syncing',
  connecting: 'Connecting…',
  syncing: 'Syncing…',
  synced: 'Synced',
  error: 'Sync error',
};
const readLastUid = () => {
  try { return localStorage.getItem(LAST_UID_KEY); } catch { return null; }
};
const writeLastUid = (uid: string) => {
  try { localStorage.setItem(LAST_UID_KEY, uid); } catch { /* storage unavailable */ }
};

/**
 * If this browser holds data from a different account, let the user choose
 * between merging it into the new account or dropping it, so one person's
 * local data is never silently uploaded to another account.
 */
function resolveAccountSwitch(uid: string): void {
  const last = readLastUid();
  const s = usePunchlistStore.getState();
  const hasLocal = s.projects.length + s.distress.length + s.orders.length + s.tasks.length > 0;
  if (last && last !== uid && hasLocal) {
    // eslint-disable-next-line no-alert
    const merge = window.confirm('This device has data from another account. OK = merge it into this account. Cancel = discard it and load this account\'s data.');
    if (!merge) usePunchlistStore.setState({ ...emptyData(), activity: [] });
  }
  writeLastUid(uid);
}

type Access = 'checking' | 'member' | 'denied';

export default function SyncControl() {
  const fb = getFirebase();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showPeople, setShowPeople] = useState(false);
  const [access, setAccess] = useState<Access>('checking');
  const status = useSyncStatus((s) => s.status);
  const syncError = useSyncStatus((s) => s.error);
  const me = useSession((s) => s.me);

  useEffect(() => {
    if (!fb) return undefined;
    return onAuthStateChanged(fb.auth, (u) => {
      setUser(u);
      setReady(true);
    });
  }, [fb]);

  const uid = user?.uid;
  const email = user?.email;
  const displayName = user?.displayName;
  useEffect(() => {
    if (!fb) return undefined;
    if (!uid) {
      useSession.getState().setMe(null);
      useSession.getState().setPeople([]);
      return undefined;
    }
    let cancelled = false;
    let stop = () => {};
    const me = { uid, name: defaultName(email, displayName), email: email ?? undefined };
    setAccess('checking');
    joinWorkspace(fb.db, me).then(async (state) => {
      if (cancelled) return;
      if (state === 'not-member') {
        setAccess('denied');
        return;
      }
      resolveAccountSwitch(uid);
      await importLegacy(fb.db, uid);
      if (cancelled) return;
      const session = useSession.getState();
      session.setMe(me);
      const stopPeople = watchPeople(fb.db, (people) => {
        session.setPeople(people);
        const mine = people.find((p) => p.uid === uid);
        if (mine) session.setMe({ ...me, name: mine.name });
      });
      const stopSync = startSync(fb.db, WORKSPACE_ID);
      stop = () => { stopPeople(); stopSync(); };
      setAccess('member');
    }).catch((err) => useSyncStatus.getState().setStatus('error', err instanceof Error ? err.message : 'Sync failed'));
    return () => {
      cancelled = true;
      stop();
      useSession.getState().setMe(null);
      useSession.getState().setPeople([]);
    };
  }, [fb, uid, email, displayName]);

  if (!fb || !ready) return null;
  if (!user) {
    return (
      <>
        <button type="button" className={btnSecondary} onClick={() => setShowAuth(true)}>
          <CloudOff size={14} className="mr-1 inline" aria-hidden />
          Sign in to sync
        </button>
        {showAuth && (
          <AuthModal
            onClose={() => setShowAuth(false)}
            signIn={(e, password) => signInWithEmailAndPassword(fb.auth, e, password)}
            signUp={(e, password) => createUserWithEmailAndPassword(fb.auth, e, password)}
          />
        )}
      </>
    );
  }
  if (access === 'denied') {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-red-700">
        <span>
          You are not in this workspace yet. Ask an existing member to add your user id:
          {' '}
          <code className="rounded bg-stone-100 px-1 text-stone-800">{user.uid}</code>
        </span>
        <button type="button" className={btnSecondary} onClick={() => navigator.clipboard?.writeText(user.uid)}>Copy id</button>
        <button type="button" className={btnSecondary} onClick={() => signOut(fb.auth)} aria-label="Sign out">
          <LogOut size={14} aria-hidden />
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 text-sm">
      <span
        role="status"
        title={syncError || user.email || undefined}
        className={`inline-flex items-center gap-1 ${status === 'error' ? 'text-red-700' : 'text-stone-600'}`}
      >
        <Cloud size={14} aria-hidden />
        {LABEL[status]}
      </span>
      <button type="button" className={btnSecondary} onClick={() => setShowPeople(true)} aria-label="People">
        <Users size={14} aria-hidden />
      </button>
      <button type="button" className={btnSecondary} onClick={() => signOut(fb.auth)} aria-label="Sign out">
        <LogOut size={14} aria-hidden />
      </button>
      {showPeople && me && (
        <PeopleModal
          onClose={() => setShowPeople(false)}
          onAdd={(id) => addMember(fb.db, id)}
          onRename={(name) => renameMe(fb.db, me, name)}
        />
      )}
    </div>
  );
}
