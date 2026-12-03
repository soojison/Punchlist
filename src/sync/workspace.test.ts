import {
  canDelete, defaultName, localDataAction, parseAdmins, peopleFromWorkspace, pickActiveWorkspace,
  sortWorkspaces, toWorkspaceInfo,
} from './workspaceLogic';

const ws = (id: string, name?: string, over = {}) => toWorkspaceInfo(id, { name, ...over });

describe('toWorkspaceInfo', () => {
  it('falls back to the id for a missing or blank name and defaults the rest', () => {
    expect(ws('home').name).toBe('home');
    expect(ws('home', '  ').name).toBe('home');
    expect(toWorkspaceInfo('x', undefined)).toMatchObject({ members: [], ownerId: null, profiles: {} });
  });
});

describe('sortWorkspaces', () => {
  it('sorts by name ignoring case without mutating the input', () => {
    const list = [ws('1', 'chicago'), ws('2', 'Austin'), ws('3', 'Boston')];
    expect(sortWorkspaces(list).map((w) => w.name)).toEqual(['Austin', 'Boston', 'chicago']);
    expect(list[0].name).toBe('chicago');
  });
});

describe('parseAdmins', () => {
  it('returns string uids and tolerates missing or malformed data', () => {
    expect(parseAdmins({ uids: ['a', 'b'] })).toEqual(['a', 'b']);
    expect(parseAdmins({ uids: ['a', 3, null] })).toEqual(['a']);
    expect(parseAdmins({ uids: 'a' })).toEqual([]);
    expect(parseAdmins(undefined)).toEqual([]);
  });
});

describe('pickActiveWorkspace', () => {
  const list = [ws('a'), ws('b')];
  it('uses the remembered workspace when it still exists, else the first, else none', () => {
    expect(pickActiveWorkspace(list, 'b')).toBe('b');
    expect(pickActiveWorkspace(list, 'gone')).toBe('a');
    expect(pickActiveWorkspace(list, null)).toBe('a');
    expect(pickActiveWorkspace([], 'a')).toBeNull();
  });
});

describe('localDataAction', () => {
  it('keeps same-workspace data, adopts untagged data, discards another workspace\'s data', () => {
    expect(localDataAction('a', 'a')).toBe('keep');
    expect(localDataAction(null, 'a')).toBe('adopt');
    expect(localDataAction('b', 'a')).toBe('discard');
  });
});

describe('canDelete', () => {
  it('lets the owner and any admin delete, nobody else', () => {
    const w = ws('a', 'A', { ownerId: 'u1' });
    expect(canDelete(w, 'u1', false)).toBe(true);
    expect(canDelete(w, 'u2', false)).toBe(false);
    expect(canDelete(w, 'u2', true)).toBe(true);
  });
});

describe('peopleFromWorkspace', () => {
  it('uses profile names, falls back to the email name then a short id', () => {
    const people = peopleFromWorkspace(ws('a', 'A', {
      members: ['u1', 'u2', 'abcd1234'],
      profiles: { u1: { name: 'Sam', email: 's@x.com' }, u2: { email: 'alex@x.com' } },
    }));
    expect(people.map((p) => p.name)).toEqual(['Sam', 'alex', 'Member abcd']);
    expect(peopleFromWorkspace(undefined)).toEqual([]);
  });
});

describe('defaultName', () => {
  it('prefers display name, then email local part', () => {
    expect(defaultName('a@b.com', 'Sam')).toBe('Sam');
    expect(defaultName('a@b.com')).toBe('a');
    expect(defaultName(null)).toBe('Me');
  });
});
