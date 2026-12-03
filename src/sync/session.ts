import { create } from 'zustand';
import type { Person } from '../domain/types';

interface SessionState {
  /** Signed-in user, or null when working locally. */
  me: Person | null;
  /** Everyone in the shared workspace (empty when signed out). */
  people: Person[];
  setMe: (me: Person | null) => void;
  setPeople: (people: Person[]) => void;
}

/** Who is using the app and who they share it with. Not persisted. */
export const useSession = create<SessionState>((set) => ({
  me: null,
  people: [],
  setMe: (me) => set({ me }),
  setPeople: (people) => set({ people }),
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
