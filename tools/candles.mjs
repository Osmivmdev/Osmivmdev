// Les cierges : une bande sombre et fine, une petite flamme par jour sur l'année écoulée,
// rangée comme le graphe de GitHub (une colonne par semaine, une rangée par jour).
// La flamme s'allume les jours de contributions, plus haute les jours chargés ; les autres
// jours, une braise à peine visible. Aucune légende : le titre au-dessus suffit.
// Redessinée toutes les 4 heures par .github/workflows/cerei.yml, publiée sur la branche `cerei`.
//
// Usage : node tools/candles.mjs <dossier> [--demo]
// Jeton : GITHUB_TOKEN (dans l'action), sinon celui de `gh auth token`.

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REDUCED, grade, r1, random, svgOpen } from './lib.mjs';

const W = 830;
const H = 124;
const WEEKS = 53;
const LOGIN = 'Osmivmdev';

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

/** Le calendrier des contributions : semaines de 7 jours { date, count, level }. */
export async function calendar(token) {
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount contributionLevel weekday}}}}}}`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'osmivm-profile' },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GitHub : ${res.status} ${JSON.stringify(json.errors ?? json).slice(0, 200)}`);
  return json.data.user.contributionsCollection.contributionCalendar.weeks.map((w) =>
    w.contributionDays.map((d) => ({ date: d.date, weekday: d.weekday, count: d.contributionCount, level: LEVEL[d.contributionLevel] ?? 0 })),
  );
}

/** Un faux calendrier, pour voir le présentoir bien garni. */
function demo() {
  const rand = random(9);
  const start = new Date(Date.UTC(2025, 9, 26));
  return Array.from({ length: 60 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = new Date(start.getTime() + (w * 7 + d) * 86400000).toISOString().slice(0, 10);
      const level = rand() < 0.45 ? 0 : 1 + Math.floor(rand() * 4);
      return { date, weekday: d, count: level * 2, level };
    }),
  );
}

/** Le dessin. `weeks` : les WEEKS dernières semaines. */
export function candles(weeks) {
  const rand = random(31);
  const gap = 14.4;
  const x0 = r1((W - (WEEKS - 1) * gap) / 2);
  const y0 = 22;
  const lights = [];
  weeks.forEach((week, w) => {
    for (const day of week) {
      const x = r1(x0 + w * gap);
      const y = r1(y0 + day.weekday * 13.4);
      if (day.count > 0) {
        const f = [0, 0.8, 0.95, 1.1, 1.28][day.level || 1];
        const d = r1(rand() * 2);
        lights.push(`<circle class="glow" cx="${x}" cy="${r1(y - 2)}" r="${r1(8.5 * f)}" fill="url(#halo)" style="animation-delay:-${d}s"/>`);
        lights.push(`<path class="flame" d="M${x} ${r1(y - 7.2 * f)}c${r1(2.3 * f)} ${r1(2.5 * f)} ${r1(2.5 * f)} ${r1(5 * f)} 0 ${r1(6.8 * f)}c${r1(-2.5 * f)} ${r1(-1.8 * f)} ${r1(-2.3 * f)} ${r1(-4.3 * f)} 0 ${r1(-6.8 * f)}z" fill="url(#flame)" style="transform-origin:${x}px ${y}px;animation-delay:-${d}s"/>`);
      } else {
        lights.push(`<circle cx="${x}" cy="${y}" r="1.5" fill="#4a3a2c"/>`);
      }
    }
  });
  const lit = weeks.flat().filter((d) => d.count > 0).length;
  const defs = `
<clipPath id="frame"><rect width="${W}" height="${H}" rx="8"/></clipPath>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#110e0b"/><stop offset="1" stop-color="#0a0807"/></linearGradient>
<radialGradient id="warm" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#ff9a4a" stop-opacity="${r1(Math.min(0.03 + lit / 600, 0.14) * 100) / 100}"/><stop offset="1" stop-color="#ff9a4a" stop-opacity="0"/></radialGradient>
<linearGradient id="flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd27a"/><stop offset=".6" stop-color="#ffae3a"/><stop offset="1" stop-color="#fff4cc"/></linearGradient>
<radialGradient id="halo"><stop offset="0" stop-color="#ffc06a" stop-opacity=".55"/><stop offset="1" stop-color="#ffc06a" stop-opacity="0"/></radialGradient>`;
  const style = `
.flame{animation:flame 1.5s ease-in-out infinite}
@keyframes flame{0%,100%{transform:scale(1,1)}30%{transform:scale(.86,1.12)}60%{transform:scale(1.08,.9)}}
.glow{animation:glow 2.2s ease-in-out infinite}
@keyframes glow{0%,100%{opacity:.7}50%{opacity:1}}
${REDUCED}`;
  return grade(`${svgOpen(W, H, `cerei: ${lit} / ${weeks.flat().length}`)}
<defs>${defs}
<style>
${style}
</style>
</defs>
<g clip-path="url(#frame)">
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#warm)"/>
${lights.join('')}
</g>
</svg>
`);
}

/** Les cierges de maintenant, pour les deux langues. */
export async function candlesNow({ demoMode = false } = {}) {
  let all;
  if (demoMode) all = demo();
  else {
    let token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    if (!token) {
      try {
        token = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
      } catch {}
    }
    if (!token) throw new Error('pas de jeton GitHub : définir GITHUB_TOKEN ou se connecter avec gh');
    all = await calendar(token);
  }
  const weeks = all.slice(-WEEKS);
  return { svg: candles(weeks), lit: weeks.flat().filter((d) => d.count > 0).length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = process.argv[2] ?? 'dist';
  mkdirSync(dir, { recursive: true });
  const { svg, lit } = await candlesNow({ demoMode: process.argv.includes('--demo') });
  writeFileSync(join(dir, process.argv.includes('--demo') ? 'cerei-demo.svg' : 'cerei.svg'), svg);
  console.log(`cierges : ${lit} allumés`);
}
