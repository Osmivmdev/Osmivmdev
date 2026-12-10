// Génère les bandeaux (assets/) et les deux README : README.md (latin) et README.en.md (anglais).
// Le texte reste du vrai texte GitHub ; les bandeaux illustrés s'intercalent entre les sections.
// Écrit aussi preview.html et dist/ (la place Saint-Pierre et les cierges de maintenant)
// pour regarder le profil en local.
//
// Usage : node tools/build.mjs [ref]   (ref : branche ou commit des images, `main` par défaut)
// Pour publier, passer par publish.mjs : il épingle les images à leur commit.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { langSwitch } from './art.mjs';
import { cantus, finis, incensum, verbum } from './bands.mjs';
import { candlesNow } from './candles.mjs';
import { skyNow } from './sky.mjs';
import { EN, LA } from './text.mjs';

const ROOT = join(import.meta.dirname, '..');
const USER = 'Osmivmdev';
const REPO = `${USER}/${USER}`;
const REF = process.argv[2] ?? 'main';
const RAW = `https://raw.githubusercontent.com/${REPO}`;
const SKY = `${RAW}/sky`; // la place Saint-Pierre, redessinée chaque heure (sky.yml)
const CEREI = `${RAW}/cerei`; // les cierges, redessinés plusieurs fois par jour (cerei.yml)

/** Écrit un dessin dans assets/ et renvoie son adresse publique, avec un hash contre le cache. */
const asset = (path, content) => {
  const file = join(ROOT, 'assets', path);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, content);
  return `${RAW}/${REF}/assets/${path}?v=${createHash('sha1').update(content).digest('hex').slice(0, 8)}`;
};

// GitHub entoure chaque image d'un lien vers sa copie (nouvel onglet), sauf dans un <picture>.
const still = (src, alt, extra = ' width="100%"') => `<picture><img src="${src}"${extra} alt="${alt.replace(/"/g, '&quot;')}" /></picture>`;
const labelOf = (svg) => svg.match(/aria-label="([^"]*)"/)[1];

rmSync(join(ROOT, 'assets'), { recursive: true, force: true });
const chant = await cantus();
const chantUrl = asset('cantus.svg', chant);
const word = await verbum();
const wordUrl = asset('verbum.svg', word);
const smoke = incensum();
const smokeUrl = asset('incensum.svg', smoke);
const end = finis();
const endUrl = asset('finis.svg', end);
const pages = {};

for (const t of [LA, EN]) {
  const L = t.lang;
  const lang = asset(`${L}/lang.svg`, await langSwitch(t));
  const other = L === 'la' ? `https://github.com/${REPO}/blob/main/README.en.md` : `https://github.com/${USER}`;
  const m = t.md;

  const readme = `${still(`${SKY}/sky-${L}.svg`, t.skyAlt)}

<p align="center"><a href="${other}">${still(lang, 'LATINE · ENGLISH', ' width="280"')}</a></p>

${m.about}

${still(chantUrl, labelOf(chant))}

${m.works}

${m.worksList}

${still(smokeUrl, labelOf(smoke))}

${m.tools}

${m.toolsCaption}

${still(wordUrl, labelOf(word))}

${m.now}

${m.candles}

${still(`${CEREI}/cerei.svg`, L === 'la' ? 'cerei: dies operis' : 'candles: days of work')}

${m.bye}

${still(endUrl, labelOf(end))}
`;
  writeFileSync(join(ROOT, t.file), readme);
  pages[L] = readme;
  console.log(`${t.file} : prêt`);
}

// ── Aperçu local : le Markdown rendu par GitHub, les images servies depuis le disque ──

mkdirSync(join(ROOT, 'dist'), { recursive: true });
const sky = await skyNow();
writeFileSync(join(ROOT, 'dist', 'sky-la.svg'), sky.la);
writeFileSync(join(ROOT, 'dist', 'sky-en.svg'), sky.en);
try {
  const c = await candlesNow();
  writeFileSync(join(ROOT, 'dist', 'cerei.svg'), c.svg);
} catch (e) {
  console.warn(`cierges non dessinés pour l'aperçu : ${e.message}`);
}

const render = (md) => {
  try {
    return execFileSync('gh', ['api', 'markdown', '-f', 'mode=gfm', '-f', `context=${REPO}`, '-f', `text=${md}`], { encoding: 'utf8' });
  } catch {
    return md;
  }
};
const local = (html) =>
  html
    .replace(/<a[^>]*href="https:\/\/camo[^"]*"[^>]*>(<img[^>]*>)<\/a>/g, '$1')
    .replace(/src="https:\/\/camo[^"]*"([^>]*?)data-canonical-src="([^"]+)"/g, 'src="$2"$1')
    .replace(new RegExp(`${RAW}/${REF}/assets/([^"?]+)(\\?v=[0-9a-f]+)?`, 'g'), 'assets/$1')
    .replace(new RegExp(`${SKY}/`, 'g'), 'dist/')
    .replace(new RegExp(`${CEREI}/`, 'g'), 'dist/');

writeFileSync(
  join(ROOT, 'preview.html'),
  readFileSync(join(import.meta.dirname, 'preview.template.html'), 'utf8')
    .replace('%LA%', local(render(pages.la)))
    .replace('%EN%', local(render(pages.en))),
);
console.log('preview.html : prêt');
