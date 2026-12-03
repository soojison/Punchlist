import { execSync } from 'node:child_process';
import ghpages from 'gh-pages';
import { resolveBase } from './resolveBase.mjs';

function remoteUrl() {
  try {
    return execSync('git config --get remote.origin.url', { encoding: 'utf8' });
  } catch {
    return '';
  }
}

const base = resolveBase(remoteUrl(), process.env.BASE_PATH);
console.log(`Building for ${base}`);

// Vite bakes the base path into asset URLs, so build with it before publishing.
execSync('yarn build', { stdio: 'inherit', env: { ...process.env, BASE_PATH: base } });

console.log('Publishing dist/ to the gh-pages branch...');
ghpages.publish('dist', { dotfiles: true, message: 'Deploy to GitHub Pages' }, (err) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  console.log('Published. GitHub Pages can take a minute to update.');
});
