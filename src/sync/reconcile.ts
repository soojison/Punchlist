export interface Entity {
  id: string;
  updatedAt?: number;
}

/** id -> updatedAt of what we last saw confirmed in the cloud. */
export type Synced = Map<string, number>;

const stamp = (e: Entity) => e.updatedAt ?? 0;

/**
 * Merge a cloud snapshot into local items (last write wins per record).
 *
 * - Cloud record we have not seen before and do not have locally: add it.
 * - Cloud record newer than local: take the cloud version.
 * - Record we saw in the cloud earlier that is now gone: it was deleted
 *   elsewhere, so drop it locally.
 * - Local-only records stay; `diffLocal` pushes them.
 * - A record we know about but no longer hold locally is a delete we are
 *   still pushing, so it is not re-added.
 */
export function applyRemote<T extends Entity>(
  local: T[],
  remote: T[],
  synced: Synced,
): { items: T[]; synced: Synced; changed: boolean } {
  const remoteById = new Map(remote.map((r) => [r.id, r]));
  const nextSynced: Synced = new Map(remote.map((r) => [r.id, stamp(r)]));
  let changed = false;

  const items: T[] = [];
  local.forEach((l) => {
    const r = remoteById.get(l.id);
    if (!r) {
      if (synced.has(l.id)) {
        changed = true; // deleted remotely
        return;
      }
      items.push(l);
      return;
    }
    if (stamp(r) > stamp(l)) {
      changed = true;
      items.push(r);
      return;
    }
    items.push(l);
  });

  const localIds = new Set(local.map((l) => l.id));
  remote.forEach((r) => {
    if (!localIds.has(r.id) && !synced.has(r.id)) {
      changed = true;
      items.push(r);
    }
  });

  return { items, synced: nextSynced, changed };
}

/** What must be written to / removed from the cloud to match local. */
export function diffLocal<T extends Entity>(
  local: T[],
  synced: Synced,
  inflight: Map<string, number>,
  inflightDeletes: Set<string>,
): { upserts: T[]; deletes: string[] } {
  const upserts = local.filter((l) => {
    const at = stamp(l);
    return at > (synced.get(l.id) ?? -1) && at > (inflight.get(l.id) ?? -1);
  });
  const localIds = new Set(local.map((l) => l.id));
  const deletes = Array.from(synced.keys()).filter((id) => !localIds.has(id) && !inflightDeletes.has(id));
  return { upserts, deletes };
}
