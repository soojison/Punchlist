import { create } from 'zustand';
import type { Person } from '../domain/types';
import type { WorkspaceInfo } from './workspaceLogic';

interface SessionState {
  /** Signed-in user, or null when working locally. */
  me: Person | null;
  /** Everyone in the shared workspace (empty when signed out). */
  people: Person[];
  /** Workspaces this user can open (all of them for an admin). */
  workspaces: WorkspaceInfo[];
  /** True once the workspace list has loaded at least once. */
  workspacesLoaded: boolean;
  isAdmin: boolean;
  setMe: (me: Person | null) => void;
  setPeople: (people: Person[]) => void;
  setWorkspaces: (workspaces: WorkspaceInfo[]) => void;
  setAdmin: (isAdmin: boolean) => void;
  resetCloud: () => void;
}

/** Who is using the app and who they share it with. Not persisted. */
export const useSession = create<SessionState>((set) => ({
  me: null,
  people: [],
  workspaces: [],
  workspacesLoaded: false,
  isAdmin: false,
  setMe: (me) => set({ me }),
  setPeople: (people) => set({ people }),
  setWorkspaces: (workspaces) => set({ workspaces, workspacesLoaded: true }),
  setAdmin: (isAdmin) => set({ isAdmin }),
  resetCloud: () => set({
    me: null, people: [], workspaces: [], workspacesLoaded: false, isAdmin: false,
  }),
}));

/** The current user as recorded on edits; null while signed out. */
export function getActor(): { uid: string; name: string } | null {
  const { me } = useSession.getState();
  return me ? { uid: me.uid, name: me.name } : null;
}

/** Display name for a user id: "You" for yourself, "Someone" if they are not in the member list. */
export function nameOf(uid: string | null | undefined, session = useSession.getState()): string {
  if (!uid) return 'Someone';
  if (session.me?.uid === uid) return 'You';
  return session.people.find((p) => p.uid === uid)?.name ?? 'Someone';
}
