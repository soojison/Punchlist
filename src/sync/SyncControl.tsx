import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User,
} from 'firebase/auth';
import { Cloud, CloudOff, LogOut } from 'lucide-react';
import { getFirebase } from './firebase';
import { startSync, useSyncStatus, type SyncStatus } from './engine';
import AuthModal from './AuthModal';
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
    if (!merge) usePunchlistStore.setState(emptyData());
  }
  writeLastUid(uid);
}

export default function SyncControl() {
  const fb = getFirebase();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const status = useSyncStatus((s) => s.status);
  const syncError = useSyncStatus((s) => s.error);

  useEffect(() => {
    if (!fb) return undefined;
    return onAuthStateChanged(fb.auth, (u) => {
      setUser(u);
      setReady(true);
    });
  }, [fb]);

  const uid = user?.uid;
  useEffect(() => {
    if (!fb || !uid) return undefined;
    resolveAccountSwitch(uid);
    return startSync(uid, fb.db);
  }, [fb, uid]);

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
            signIn={(email, password) => signInWithEmailAndPassword(fb.auth, email, password)}
            signUp={(email, password) => createUserWithEmailAndPassword(fb.auth, email, password)}
          />
        )}
      </>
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
      <button type="button" className={btnSecondary} onClick={() => signOut(fb.auth)} aria-label="Sign out">
        <LogOut size={14} aria-hidden />
      </button>
    </div>
  );
}
