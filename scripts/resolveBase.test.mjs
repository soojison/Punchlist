import { resolveBase } from './resolveBase.mjs';

describe('resolveBase', () => {
  it('uses the repo name for project sites, from https and ssh remotes', () => {
    expect(resolveBase('https://github.com/sooji/punchlist.git\n')).toBe('/punchlist/');
    expect(resolveBase('https://github.com/sooji/punchlist')).toBe('/punchlist/');
    expect(resolveBase('git@github.com:sooji/punchlist.git')).toBe('/punchlist/');
    expect(resolveBase('https://github.com/sooji/punchlist/')).toBe('/punchlist/');
  });

  it('serves a <user>.github.io repo from the root', () => {
    expect(resolveBase('git@github.com:sooji/sooji.github.io.git')).toBe('/');
    expect(resolveBase('https://github.com/Sooji/Sooji.GitHub.io')).toBe('/');
  });

  it('lets BASE_PATH win, normalising slashes', () => {
    expect(resolveBase('https://github.com/sooji/punchlist.git', '/custom/')).toBe('/custom/');
    expect(resolveBase('https://github.com/sooji/punchlist.git', 'custom')).toBe('/custom/');
    expect(resolveBase('', '/')).toBe('/');
    expect(resolveBase('https://github.com/sooji/punchlist.git', '//a/b//')).toBe('/a/b/');
  });

  it('explains what to do when there is no remote', () => {
    expect(() => resolveBase('')).toThrow('BASE_PATH');
    expect(() => resolveBase(undefined)).toThrow('BASE_PATH');
  });
});
