import type { Person } from '../domain/types';

/** Pure helpers for workspaces; nothing here touches Firebase or the store. */

export interface WorkspaceDoc {
  name?: string;
  ownerId?: string;
  members?: string[];
  profiles?: Record<string, { name?: string; email?: string }>;
}

export interface WorkspaceInfo {
  id: string;
  name: string;
  ownerId: string | null;
  members: string[];
  profiles: NonNullable<WorkspaceDoc['profiles']>;
}

/** Shape a Firestore workspace document; a missing name falls back to the id. */
export function toWorkspaceInfo(id: string, data: WorkspaceDoc | undefined): WorkspaceInfo {
  return {
    id,
    name: data?.name?.trim() || id,
    ownerId: data?.ownerId ?? null,
    members: data?.members ?? [],
    profiles: data?.profiles ?? {},
  };
}

export const sortWorkspaces = (list: WorkspaceInfo[]): WorkspaceInfo[] => (
  [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })));

/** Admin user ids from the `config/admins` document. */
export function parseAdmins(data: { uids?: unknown } | undefined | null): string[] {
  return Array.isArray(data?.uids) ? (data?.uids as unknown[]).filter((u): u is string => typeof u === 'string') : [];
}

/** The remembered workspace if it still exists, else the first one, else none. */
export function pickActiveWorkspace(list: WorkspaceInfo[], remembered: string | null): string | null {
  if (remembered && list.some((w) => w.id === remembered)) return remembered;
  return list[0]?.id ?? null;
}

/**
 * What to do with the data already in this browser when opening a workspace:
 * - same workspace as last time: keep it
 * - made before any workspace was opened (signed out): keep it and merge it in
 * - belonged to another workspace: drop it; it already lives in that workspace
 */
export function localDataAction(tag: string | null, target: string): 'keep' | 'adopt' | 'discard' {
  if (tag === target) return 'keep';
  return tag === null ? 'adopt' : 'discard';
}

export const isMemberOf = (w: WorkspaceInfo, uid: string): boolean => w.members.includes(uid);
export const canDelete = (w: WorkspaceInfo, uid: string, isAdmin: boolean): boolean => isAdmin || w.ownerId === uid;

/** Members as people; falls back to the email name, then a short id, when there is no profile. */
export function peopleFromWorkspace(w: Pick<WorkspaceInfo, 'members' | 'profiles'> | undefined | null): Person[] {
  if (!w) return [];
  return w.members.map((uid) => {
    const p = w.profiles[uid];
    return { uid, name: p?.name || p?.email?.split('@')[0] || `Member ${uid.slice(0, 4)}`, email: p?.email || undefined };
  });
}

/** Name to show for a freshly signed-in user. */
export const defaultName = (email: string | null | undefined, display?: string | null): string => (
  display || email?.split('@')[0] || 'Me');
