import { defaultName, peopleFromWorkspace, resolveMembership } from './workspace';

describe('resolveMembership', () => {
  it('distinguishes missing, member and non-member', () => {
    expect(resolveMembership(undefined, 'u1')).toBe('missing');
    expect(resolveMembership({ members: ['u1'] }, 'u1')).toBe('member');
    expect(resolveMembership({ members: ['u2'] }, 'u1')).toBe('not-member');
    expect(resolveMembership({}, 'u1')).toBe('not-member');
  });
});

describe('peopleFromWorkspace', () => {
  it('uses profile names, falls back to the email name then a short id', () => {
    const people = peopleFromWorkspace({
      members: ['u1', 'u2', 'abcd1234'],
      profiles: { u1: { name: 'Sam', email: 's@x.com' }, u2: { email: 'alex@x.com' } },
    });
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
