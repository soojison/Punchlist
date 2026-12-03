import { applyRemote, diffLocal, type Entity } from './reconcile';

const e = (id: string, updatedAt?: number): Entity => ({ id, updatedAt });
const ids = (list: Entity[]) => list.map((x) => x.id).sort();

describe('applyRemote', () => {
  it('first sign-in merges local-only and remote-only records (union)', () => {
    const r = applyRemote([e('a', 1)], [e('b', 2)], new Map());
    expect(ids(r.items)).toEqual(['a', 'b']);
    expect(r.changed).toBe(true);
    expect(Array.from(r.synced.entries())).toEqual([['b', 2]]);
  });

  it('newer remote wins, newer local is kept', () => {
    const remoteWins = applyRemote([e('a', 1)], [e('a', 5)], new Map([['a', 1]]));
    expect(remoteWins.items[0].updatedAt).toBe(5);
    expect(remoteWins.changed).toBe(true);

    const localWins = applyRemote([e('a', 9)], [e('a', 5)], new Map([['a', 5]]));
    expect(localWins.items[0].updatedAt).toBe(9);
    expect(localWins.changed).toBe(false);
  });

  it('treats a missing updatedAt as 0', () => {
    expect(applyRemote([e('a')], [e('a', 1)], new Map()).items[0].updatedAt).toBe(1);
    expect(applyRemote([e('a', 1)], [e('a')], new Map()).items[0].updatedAt).toBe(1);
  });

  it('drops a record deleted remotely (seen before, now gone)', () => {
    const r = applyRemote([e('a', 1), e('b', 1)], [e('b', 1)], new Map([['a', 1], ['b', 1]]));
    expect(ids(r.items)).toEqual(['b']);
    expect(r.changed).toBe(true);
  });

  it('keeps a local-only record that was never synced', () => {
    const r = applyRemote([e('new', 3)], [], new Map());
    expect(ids(r.items)).toEqual(['new']);
    expect(r.changed).toBe(false);
  });

  it('does not resurrect a record whose local delete is still being pushed', () => {
    const r = applyRemote([], [e('gone', 1)], new Map([['gone', 1]]));
    expect(r.items).toEqual([]);
    expect(r.changed).toBe(false);
  });

  it('is a no-op when both sides match', () => {
    const r = applyRemote([e('a', 1)], [e('a', 1)], new Map([['a', 1]]));
    expect(r.changed).toBe(false);
  });
});

describe('diffLocal', () => {
  const none = () => ({ inflight: new Map<string, number>(), deletes: new Set<string>() });

  it('upserts new and newer records, skips ones already confirmed', () => {
    const { inflight, deletes } = none();
    const { upserts } = diffLocal([e('new', 1), e('same', 2), e('newer', 5)], new Map([['same', 2], ['newer', 3]]), inflight, deletes);
    expect(ids(upserts)).toEqual(['new', 'newer']);
  });

  it('does not re-push a version that is already in flight, but pushes a newer one', () => {
    const { deletes } = none();
    const inflight = new Map([['a', 4]]);
    expect(diffLocal([e('a', 4)], new Map(), inflight, deletes).upserts).toEqual([]);
    expect(diffLocal([e('a', 6)], new Map(), inflight, deletes).upserts).toHaveLength(1);
  });

  it('deletes ids confirmed in the cloud that are gone locally, once', () => {
    const { inflight } = none();
    const synced = new Map([['a', 1], ['b', 1]]);
    expect(diffLocal([e('b', 1)], synced, inflight, new Set()).deletes).toEqual(['a']);
    expect(diffLocal([e('b', 1)], synced, inflight, new Set(['a'])).deletes).toEqual([]);
  });

  it('pushes a record with no updatedAt that the cloud has not seen', () => {
    const { inflight, deletes } = none();
    expect(diffLocal([e('legacy')], new Map(), inflight, deletes).upserts).toHaveLength(1);
  });
});
