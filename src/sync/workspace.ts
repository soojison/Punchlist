import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDocs, limit, onSnapshot, query,
  setDoc, updateDoc, where, writeBatch, type Firestore,
} from 'firebase/firestore';
import type { Person } from '../domain/types';
import { newId } from '../lib/id';
import { COLLECTIONS, ENTITY_COLLECTIONS, usePunchlistStore } from '../store/usePunchlistStore';
import {
  parseAdmins, sortWorkspaces, toWorkspaceInfo, type WorkspaceDoc, type WorkspaceInfo,
} from './workspaceLogic';

const wsRef = (db: Firestore, wid: string) => doc(db, 'workspaces', wid);

/** Live "am I an admin" flag from config/admins (false if the document is missing or unreadable). */
export function watchIsAdmin(db: Firestore, uid: string, cb: (isAdmin: boolean) => void): () => void {
  return onSnapshot(
    doc(db, 'config', 'admins'),
    (snap) => cb(parseAdmins(snap.data()).includes(uid)),
    () => cb(false),
  );
}

/** Workspaces I can see: all of them for an admin, otherwise the ones I belong to. */
export function watchWorkspaces(
  db: Firestore,
  uid: string,
  isAdmin: boolean,
  cb: (list: WorkspaceInfo[]) => void,
  onError: (err: Error) => void,
): () => void {
  const source = isAdmin
    ? collection(db, 'workspaces')
    : query(collection(db, 'workspaces'), where('members', 'array-contains', uid));
  return onSnapshot(
    source,
    (snap) => cb(sortWorkspaces(snap.docs.map((d) => toWorkspaceInfo(d.id, d.data() as WorkspaceDoc)))),
    onError,
  );
}

/** Create a workspace owned by `me`; returns its id. */
export async function createWorkspace(db: Firestore, me: Person, name: string): Promise<string> {
  const id = newId();
  await setDoc(wsRef(db, id), {
    name: name.trim(),
    ownerId: me.uid,
    members: [me.uid],
    profiles: { [me.uid]: { name: me.name, email: me.email ?? '' } },
    createdAt: Date.now(),
  });
  return id;
}

export const renameWorkspace = (db: Firestore, wid: string, name: string) => updateDoc(wsRef(db, wid), { name: name.trim() });

export const addMember = (db: Firestore, wid: string, uid: string) => (
  updateDoc(wsRef(db, wid), { members: arrayUnion(uid.trim()) }));

export const removeMember = (db: Firestore, wid: string, uid: string) => (
  updateDoc(wsRef(db, wid), { members: arrayRemove(uid), [`profiles.${uid}`]: deleteField() }));

/** Set my display name in every workspace I am a member of. */
export const renameMe = (db: Firestore, me: Person, name: string, workspaceIds: string[]) => (
  Promise.all(workspaceIds.map((wid) => updateDoc(wsRef(db, wid), {
    [`profiles.${me.uid}`]: { name: name.trim(), email: me.email ?? '' },
  }))));

/** Add my profile to a workspace that has none for me (e.g. I was added by user id). */
export const ensureProfile = (db: Firestore, wid: string, me: Person) => (
  updateDoc(wsRef(db, wid), { [`profiles.${me.uid}`]: { name: me.name, email: me.email ?? '' } }));

/** Delete a workspace and all its records (Firestore does not cascade to subcollections). */
export async function deleteWorkspace(db: Firestore, wid: string): Promise<void> {
  // Each batch handles up to 400 deletes (the limit is 500).
  await Promise.all(COLLECTIONS.map(async (name) => {
    const snap = await getDocs(collection(db, 'workspaces', wid, name));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      // eslint-disable-next-line no-await-in-loop
      await batch.commit();
    }
  }));
  await deleteDoc(wsRef(db, wid));
}

/** True if the old per-user path (users/{uid}/...) holds any records. */
export async function hasLegacyData(db: Firestore, uid: string): Promise<boolean> {
  try {
    const snaps = await Promise.all(ENTITY_COLLECTIONS.map((name) => getDocs(query(collection(db, 'users', uid, name), limit(1)))));
    return snaps.some((s) => !s.empty);
  } catch {
    return false;
  }
}

const legacyKey = (uid: string) => `punchlist:legacyImported:${uid}`;

/**
 * One-time copy of data from the old per-user path (users/{uid}/...) into the
 * local store; sync then uploads it to the open workspace. Existing ids are kept.
 */
export async function importLegacy(db: Firestore, uid: string): Promise<void> {
  try {
    if (localStorage.getItem(legacyKey(uid))) return;
  } catch { return; }
  try {
    const found = await Promise.all(ENTITY_COLLECTIONS.map(async (name) => {
      const snap = await getDocs(collection(db, 'users', uid, name));
      return [name, snap.docs.map((d) => d.data() as { id: string })] as const;
    }));
    const state = usePunchlistStore.getState();
    const patch: Record<string, unknown[]> = {};
    found.forEach(([name, items]) => {
      const have = new Set((state[name] as { id: string }[]).map((e) => e.id));
      const extra = items.filter((e) => !have.has(e.id));
      if (extra.length) patch[name] = [...(state[name] as unknown[]), ...extra];
    });
    if (Object.keys(patch).length) usePunchlistStore.setState(patch);
    localStorage.setItem(legacyKey(uid), '1');
  } catch { /* nothing to import, or rules deny it; try again next time */ }
}
