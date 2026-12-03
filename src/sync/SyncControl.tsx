import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User,
} from 'firebase/auth';
import { Cloud, CloudOff, LogOut, Settings } from 'lucide-react';
import { getFirebase } from './firebase';
import { startSync, useSyncStatus, type SyncStatus } from './engine';
import AuthModal from './AuthModal';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import WorkspacesModal, { type WorkspaceActions } from './WorkspacesModal';
import { useSession } from './session';
import {
  addMember, createWorkspace, deleteWorkspace, ensureProfile, hasLegacyData, importLegacy,
  removeMember, renameMe, renameWorkspace, watchIsAdmin, watchWorkspaces,
} from './workspace';
import { defaultName, peopleFromWorkspace, pickActiveWorkspace } from './workspaceLogic';
import { prepareLocalData } from './localData';
import { btnPrimary, btnSecondary } from '../components/ui';

const LABEL: Record<SyncStatus, string> = {
  off: 'Not syncing',
  connecting: 'Connecting…',
  syncing: 'Syncing…',
  synced: 'Synced',
  error: 'Sync error',
};
const chosenKey = (uid: string) => `punchlist:workspace:${uid}`;
const readChosen = (uid: string): string | null => {
  try { return localStorage.getItem(chosenKey(uid)); } catch { return null; }
};
const writeChosen = (uid: string, wid: string) => {
  try { localStorage.setItem(chosenKey(uid), wid); } catch { /* storage unavailable */ }
};

export default function SyncControl() {
  const fb = getFirebase();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [legacyChecked, setLegacyChecked] = useState(false);
  const legacyFor = useRef<string | null>(null);
  const checking = useRef(false);
  const status = useSyncStatus((s) => s.status);
  const syncError = useSyncStatus((s) => s.error);
  const me = useSession((s) => s.me);
  const isAdmin = useSession((s) => s.isAdmin);
  const workspaces = useSession((s) => s.workspaces);
  const loaded = useSession((s) => s.workspacesLoaded);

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

  // Who am I, and am I an admin?
  useEffect(() => {
    if (!fb) return undefined;
    const session = useSession.getState();
    if (!uid) {
      session.resetCloud();
      return undefined;
    }
    session.setMe({ uid, name: defaultName(email, displayName), email: email ?? undefined });
    setChosen(readChosen(uid));
    const stop = watchIsAdmin(fb.db, uid, (admin) => useSession.getState().setAdmin(admin));
    return () => { stop(); useSession.getState().resetCloud(); };
  }, [fb, uid, email, displayName]);

  // Workspaces I can open (re-subscribes when the admin flag arrives).
  useEffect(() => {
    if (!fb || !uid) return undefined;
    return watchWorkspaces(
      fb.db,
      uid,
      isAdmin,
      (list) => useSession.getState().setWorkspaces(list),
      (err) => useSyncStatus.getState().setStatus('error', err.message),
    );
  }, [fb, uid, isAdmin]);

  const activeId = useMemo(() => pickActiveWorkspace(workspaces, chosen), [workspaces, chosen]);

  // Sync the open workspace. React runs the previous cleanup (stopping the old sync) before this
  // body, so local data is only swapped once nothing is writing to the old workspace.
  useEffect(() => {
    if (!fb || !uid || !activeId) return undefined;
    prepareLocalData(activeId);
    let cancelled = false;
    let stop = () => {};
    (async () => {
      if (legacyFor.current === activeId) {
        await importLegacy(fb.db, uid);
        legacyFor.current = null;
      }
      if (!cancelled) stop = startSync(fb.db, activeId);
    })();
    return () => { cancelled = true; stop(); };
  }, [fb, uid, activeId]);

  // People of the open workspace, for assignment and "who did it".
  useEffect(() => {
    if (!fb) return;
    const session = useSession.getState();
    const ws = workspaces.find((w) => w.id === activeId);
    const people = peopleFromWorkspace(ws);
    session.setPeople(people);
    const mine = people.find((p) => p.uid === uid);
    const current = session.me;
    if (mine && current && current.name !== mine.name) session.setMe({ ...current, name: mine.name });
    if (fb && ws && current && ws.members.includes(current.uid) && !ws.profiles[current.uid]) {
      ensureProfile(fb.db, ws.id, current).catch(() => {});
    }
  }, [fb, workspaces, activeId, uid]);

  // Nothing to open: bring old per-user data into a first workspace, or show an empty state.
  useEffect(() => {
    if (!fb || !uid || !me || !loaded || workspaces.length > 0 || checking.current) return;
    checking.current = true;
    hasLegacyData(fb.db, uid).then(async (has) => {
      if (has) {
        const id = await createWorkspace(fb.db, me, 'My workspace');
        legacyFor.current = id;
        writeChosen(uid, id);
        setChosen(id);
      } else {
        setLegacyChecked(true);
      }
    }).catch(() => setLegacyChecked(true)).finally(() => { checking.current = false; });
  }, [fb, uid, me, loaded, workspaces.length]);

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

  const switchTo = (wid: string) => {
    writeChosen(user.uid, wid);
    setChosen(wid);
  };
  const memberOf = new Set(workspaces.filter((w) => w.members.includes(user.uid)).map((w) => w.id));
  const actions: WorkspaceActions = {
    create: async (name) => {
      if (!me) return;
      const id = await createWorkspace(fb.db, me, name);
      switchTo(id);
    },
    rename: (wid, name) => renameWorkspace(fb.db, wid, name),
    remove: (wid) => deleteWorkspace(fb.db, wid),
    addMember: (wid, id) => addMember(fb.db, wid, id),
    removeMember: (wid, id) => removeMember(fb.db, wid, id),
    renameMe: (name) => (me ? renameMe(fb.db, me, name, Array.from(memberOf)) : Promise.resolve()),
    switchTo,
  };
  const modal = showManage && me && (
    <WorkspacesModal
      me={me}
      isAdmin={isAdmin}
      workspaces={workspaces}
      activeId={activeId}
      actions={actions}
      onClose={() => setShowManage(false)}
    />
  );

  if (loaded && workspaces.length === 0 && legacyChecked) {
    return (
      <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-stone-700">
        <span>
          You have no workspace yet. Create one, or ask someone to add your user id:
          {' '}
          <code className="rounded bg-stone-100 px-1 text-stone-800">{user.uid}</code>
        </span>
        <button type="button" className={btnSecondary} onClick={() => navigator.clipboard?.writeText(user.uid)}>Copy id</button>
        <button type="button" className={btnPrimary} onClick={() => setShowManage(true)}>Create workspace</button>
        <button type="button" className={btnSecondary} onClick={() => signOut(fb.auth)} aria-label="Sign out">
          <LogOut size={14} aria-hidden />
        </button>
        {modal}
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
      {workspaces.length > 0 && (
        <WorkspaceSwitcher
          workspaces={workspaces}
          activeId={activeId}
          memberOf={memberOf}
          onSwitch={switchTo}
          onManage={() => setShowManage(true)}
        />
      )}
      <button type="button" className={btnSecondary} onClick={() => setShowManage(true)} aria-label="Manage workspaces">
        <Settings size={14} aria-hidden />
      </button>
      <button type="button" className={btnSecondary} onClick={() => signOut(fb.auth)} aria-label="Sign out">
        <LogOut size={14} aria-hidden />
      </button>
      {modal}
    </div>
  );
}
