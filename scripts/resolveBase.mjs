/**
 * The URL path GitHub Pages serves this site from.
 * Project sites live at /<repo>/; a "<user>.github.io" repo is served from /.
 * BASE_PATH overrides it (use "/" for a custom domain).
 */
export function resolveBase(remoteUrl, override) {
  if (override) {
    const trimmed = override.replace(/^\/+|\/+$/g, '');
    return trimmed ? `/${trimmed}/` : '/';
  }
  const repo = (remoteUrl ?? '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\.git$/, '')
    .split(/[/:]/)
    .pop();
  if (!repo) {
    throw new Error('Could not work out the repository name. Set BASE_PATH, e.g. BASE_PATH=/punchlist/ yarn deploy');
  }
  return repo.toLowerCase().endsWith('.github.io') ? '/' : `/${repo}/`;
}
