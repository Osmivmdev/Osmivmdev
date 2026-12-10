// Construit et publie le profil sans course de cache.
//
// Juste après un push, raw.githubusercontent.com sert encore quelques minutes l'ancien `main` :
// une image demandée à ce moment-là reste en cache avec l'ancien contenu, même sous une adresse
// neuve. On publie donc les images d'abord, puis des README qui pointent vers ce commit précis,
// une adresse dont le contenu ne change jamais.
//
// Usage : node tools/publish.mjs "message du commit"

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const REPO = 'Osmivmdev/Osmivmdev';
const READMES = ['README.md', 'README.en.md'];
const message = process.argv[2];
if (!message) throw new Error('Usage : node tools/publish.mjs "message du commit"');

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
const staged = () => git('diff', '--cached', '--name-only');

execFileSync('node', ['build.mjs'], { cwd: import.meta.dirname, stdio: 'inherit' });

git('add', '-A', ':!README.md', ':!README.en.md');
if (staged()) {
  git('commit', '-q', '-m', `Profil : images et outils\n\n${message}`);
  git('push', '-q', '-u', 'origin', 'main');
}
const sha = git('rev-parse', 'HEAD');

for (const file of READMES) {
  const path = join(ROOT, file);
  writeFileSync(path, readFileSync(path, 'utf8').replaceAll(`/${REPO}/main/assets/`, `/${REPO}/${sha}/assets/`));
}
git('add', ...READMES);
if (staged()) {
  git('commit', '-q', '-m', `Profil : README\n\n${message}`);
  git('push', '-q', '-u', 'origin', 'main');
}
console.log(`publié : images du commit ${sha.slice(0, 7)}`);
