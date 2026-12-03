import {
  arrayUnion, collection, doc, getDoc, getDocs, onSnapshot, setDoc, updateDoc, type Firestore,
} from 'firebase/firestore';
import type { Person } from '../domain/types';
import { usePunchlistStore, ENTITY_COLLECTIONS } from '../store/usePunchlistStore';

/** One shared workspace; everyone in `members` sees and edits the same data. */
export const WORKSPACE_ID: string = import.meta.env.VITE_WORKSPACE_ID || 'home';

export interface WorkspaceDoc {
  members?: string[];
  profiles?: Record<string, { name?: string; email?: string }>;
}

export type Membership = 'member' | 'not-member' | 'missing';

/** What the workspace document says about this user. */
export function resolveMembership(data: WorkspaceDoc | undefined | null, uid: string): Membership {
  if (!data) return 'missing';
  return (data.members ?? []).includes(uid) ? 'member' : 'not-member';
}

/** Members as people; falls back to a short id when someone has no profile yet. */
export function peopleFromWorkspace(data: WorkspaceDoc | undefined | null): Person[] {
  if (!data) return [];
  return (data.members ?? []).map((uid) => {
    const p = data.profiles?.[uid];
    return { uid, name: p?.name || p?.email?.split('@')[0] || `Member ${uid.slice(0, 4)}`, email: p?.email };
  });
}

/** Name to show for a freshly signed-in user. */
export const defaultName = (email: string | null | undefined, display?: string | null): string => (
  display || email?.split('@')[0] || 'Me');

const wsRef = (db: Firestore, wid = WORKSPACE_ID) => doc(db, 'workspaces', wid);

/**
 * Make sure the workspace exists and this user is in it. The first person to
 * sign in creates it; everyone else must be added by a member.
 */
export async function joinWorkspace(
  db: Firestore,
  me: Person,
  wid = WORKSPACE_ID,
): Promise<'member' | 'not-member'> {
  try {
    const snap = await getDoc(wsRef(db, wid));
    const state = resolveMembership(snap.exists() ? (snap.data() as WorkspaceDoc) : null, me.uid);
    if (state === 'missing') {
      await setDoc(wsRef(db, wid), {
        members: [me.uid],
        profiles: { [me.uid]: { name: me.name, email: me.email ?? '' } },
      });
      return 'member';
    }
    if (state === 'member') {
      const mine = (snap.data() as WorkspaceDoc).profiles?.[me.uid];
      if (!mine) await updateDoc(wsRef(db, wid), { [`profiles.${me.uid}`]: { name: me.name, email: me.email ?? '' } });
      return 'member';
    }
    return 'not-member';
  } catch (err) {
    // Rules hide the document from non-members.
    if ((err as { code?: string }).code === 'permission-denied') return 'not-member';
    throw err;
  }
}

/** Live member list. */
export function watchPeople(db: Firestore, onPeople: (people: Person[]) => void, wid = WORKSPACE_ID): () => void {
  return onSnapshot(wsRef(db, wid), (snap) => onPeople(peopleFromWorkspace(snap.data() as WorkspaceDoc | undefined)), () => {});
}

export const addMember = (db: Firestore, uid: string, wid = WORKSPACE_ID) => (
  updateDoc(wsRef(db, wid), { members: arrayUnion(uid.trim()) }));

export const renameMe = (db: Firestore, me: Person, name: string, wid = WORKSPACE_ID) => (
  updateDoc(wsRef(db, wid), { [`profiles.${me.uid}`]: { name: name.trim(), email: me.email ?? '' } }));

const legacyKey = (uid: string) => `punchlist:legacyImported:${uid}`;

/**
 * One-time copy of data from the old per-user path (users/{uid}/...) into the
 * local store; sync then uploads it to the workspace. Existing ids are kept.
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
  } catch { /* nothing to import, or rules deny it; try again next sign-in */ }
}
