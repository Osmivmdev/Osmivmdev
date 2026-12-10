// Les bandeaux du profil, entre les sections de texte. Une seule palette, celle de l'avatar et
// des cierges : le noir, l'or, la lumière chaude. Pas d'heure du jour, pas de personnages.
// - tessellae : une mosaïque d'or que balaie lentement un reflet ; quelques tesselles scintillent ;
// - incensum : la fumée d'encens qui monte dans un rai de lumière ;
// - finis : une bande de mosaïque où paraît la croix, pour finir.

import { Ink, REDUCED, V, grade, r1, random, svgOpen } from './lib.mjs';

const W = 830;
const BG = ['#110e0b', '#0a0807'];
const GOLDS = ['#16120d', '#2a2014', '#56421f', '#977638', '#d6b25e'];

const wrap = (h, label, defs, style, body) => grade(`${svgOpen(W, h, label)}
<defs>
<clipPath id="frame"><rect width="${W}" height="${h}" rx="8"/></clipPath>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>
${defs}
<style>
${style}
${REDUCED}
</style>
</defs>
<g clip-path="url(#frame)">
<rect width="${W}" height="${h}" fill="url(#bg)"/>
${body}
</g>
</svg>
`);

/**
 * Mosaïque d'or : des tesselles un peu irrégulières, plus ou moins dorées selon une onde douce,
 * éteintes vers les bords. `shape(x, y)` peut forcer l'éclat (la croix de la fin).
 */
function mosaic(H, seed, shape = null, regular = false) {
  const rand = random(seed);
  const step = 8;
  const levels = [[], [], [], [], []];
  const bright = [];
  const glints = [];
  // en grille régulière : des carrés tous égaux, tous à la même distance, la grille centrée
  const g = regular ? 9 : step;
  const ox = regular ? r1((W - (Math.floor((W - 6) / g) * g - (g - 6))) / 2) : 3;
  const oy = regular ? r1((H - (Math.floor((H - 6) / g) * g - (g - 6))) / 2) : 3;
  for (let y = oy; y + (regular ? 6 : 0) <= H; y += g) {
    for (let x = ox; x + (regular ? 6 : 0) <= W; x += g) {
      const s = regular ? 6 : r1(5.2 + rand() * 1.1);
      const tx = regular ? r1(x) : r1(x + (rand() - 0.5) * 1.2);
      const ty = regular ? r1(y) : r1(y + (rand() - 0.5) * 1.2);
      const nx = tx / W;
      const ny = ty / H;
      // l'or ne s'allume qu'au centre, comme sous une lumière de cierge, et se perd dans le noir
      const glow = Math.exp(-(((nx - 0.5) / 0.26) ** 2)) * (0.5 + 0.5 * Math.sin(ny * Math.PI));
      let v = (0.55 + 0.2 * Math.sin(nx * 11 + ny * 2.5) + 0.12 * Math.sin(nx * 29 - ny * 7 + 1.3) + (rand() - 0.5) * 0.3) * glow * 1.25;
      if (shape) {
        const dx = (tx + s / 2 - W / 2) / 150;
        const dy = (ty + s / 2 - H / 2) / 60;
        v = shape(tx + s / 2, ty + s / 2) ? 0.92 + rand() * 0.08 : 0.06 + 0.3 * Math.exp(-(dx * dx + dy * dy)) + (rand() - 0.5) * 0.04;
      }
      const level = Math.max(0, Math.min(4, Math.floor(v * 5)));
      const d = `M${tx} ${ty}h${s}v${s}h-${s}Z`;
      levels[level].push(d);
      if (level >= 2) bright.push(d);
      if (level >= 3 && rand() < (shape ? 0.15 : 0.04)) glints.push(`<rect class="tw" x="${tx}" y="${ty}" width="${s}" height="${s}" fill="#fff1c4" style="animation-delay:-${r1(rand() * 5)}s;animation-duration:${r1(2.5 + rand() * 3)}s"/>`);
    }
  }
  const tiles = levels.map((list, i) => (list.length ? `<path d="${list.join('')}" fill="${GOLDS[i]}"/>` : '')).join('');
  return { tiles, bright: bright.join(''), glints: glints.join('') };
}

const SWEEP_DEFS = (H) => `
<linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="sweep"><rect x="-260" y="-20" width="220" height="${H + 40}" fill="url(#sweepGrad)" transform="skewX(-20)"><animateTransform attributeName="transform" type="translate" from="-100 0" to="${W + 380} 0" dur="11s" repeatCount="indefinite" additive="sum"/></rect></mask>`;

const TW_STYLE = `
.tw{opacity:0;animation:tw 4s ease-in-out infinite}
@keyframes tw{0%,100%{opacity:0}50%{opacity:.85}}`;

// ── Cantus : le plain-chant, ses neumes qui s'allument comme on les chante ──

/**
 * La mélodie du plain-chant : une suite de neumes (punctum, podatus, clivis) sur une portée de
 * quatre lignes, clé d'ut sur la deuxième ligne. Hauteurs : 0 = fa (ligne du bas) … 4 = do … 7 = fa.
 * Sert au dessin et au son (tools/cantus-audio.mjs), pour qu'ils chantent la même chose.
 */
export function melody() {
  const rand = random(1170);
  const words = ['O-', 'ra', 'et', 'com-', 'pi-', 'la.'];
  const groups = [];
  const bars = [];
  let x = 74;
  let p = 3;
  let i = 0;
  while (x < W - 56) {
    const k = rand();
    let kind;
    let notes;
    let w;
    if (k < 0.5) {
      kind = 'punctum';
      notes = [p];
      w = 6;
    } else if (k < 0.75) {
      const q = Math.min(7, p + 1 + Math.floor(rand() * 2));
      kind = 'podatus';
      notes = [p, q];
      w = 6;
      p = q;
    } else {
      const q = Math.max(0, p - 1 - Math.floor(rand() * 2));
      kind = 'clivis';
      notes = [p, q];
      w = 12;
      p = q;
    }
    groups.push({ x, w, kind, notes, syllable: words[i % words.length] });
    i++;
    p = Math.max(0, Math.min(7, p + Math.floor(rand() * 3) - 1));
    x += w + 13 + rand() * 6;
    if (i % words.length === 0 && x < W - 70) {
      bars.push({ x: x - 7, after: groups.length - 1 });
      x += 10;
    }
  }
  // Des phrases entières seulement (« O-ra et com-pi-la. »), étalées sur toute la portée.
  const whole = groups.length - (groups.length % words.length);
  groups.length = whole;
  const kept = bars.filter((b) => b.after < whole - 1);
  bars.length = 0;
  bars.push(...kept);
  const end = W - 56 - groups.at(-1).w;
  const k = (end - 74) / (groups.at(-1).x - 74);
  for (const g of groups) g.x = r1(74 + (g.x - 74) * k);
  for (const b of bars) b.x = r1(74 + (b.x - 74) * k);
  // Le chant se repose sur sa finale : sol, comme le huitième mode.
  const last = groups.at(-1);
  last.kind = 'punctum';
  last.notes = [1];
  last.w = 6;
  return { groups, bars };
}

export async function cantus() {
  const H = 110;
  const ink = new Ink();
  const top = 36;
  const gap = 9;
  const T = 16;
  const pitchY = (p) => r1(top + 3 * gap - (p * gap) / 2);
  const delay = (x) => r1(0.48 - (x / W) * T);
  const sq = (x, p) => `M${r1(x)} ${r1(pitchY(p) - 2.6)}h5.6v5.2h-5.6Z`;
  const { groups, bars } = melody();
  const neumes = groups.map(({ x, kind, notes }) => {
    const [a, b2] = notes;
    const d =
      kind === 'punctum'
        ? sq(x, a)
        : kind === 'podatus'
          ? `${sq(x, a)}${sq(x, b2)}M${r1(x + 4.8)} ${pitchY(b2)}h.8V${pitchY(a)}h-.8Z`
          : `M${r1(x)} ${r1(pitchY(a) - 2.6)}h.8v12h-.8Z${sq(x, a)}${sq(x + 6, b2)}`;
    return `<path class="n" d="${d}" style="animation-delay:${delay(x)}s"/>`;
  });
  for (const bar of bars) neumes.push(`<path d="M${r1(bar.x)} ${top}V${top + 3 * gap}" stroke="${V.gold}" stroke-opacity=".45" stroke-width=".9"/>`);
  const syllables = groups.map(({ x, w, syllable }) => `<text class="it n" x="${r1(x + w / 2)}" y="88" font-size="13.5" text-anchor="middle" style="animation-delay:${delay(x)}s">${ink.t('it', syllable)}</text>`);
  const staff = [0, 1, 2, 3].map((l) => `M34 ${top + l * gap}H${W - 34}`).join('');
  const clef = `M42 ${top + gap - 5}h1.6v10h-1.6ZM45 ${top + gap - 5}h5v4h-5ZM45 ${top + gap + 1}h5v4h-5Z`;
  const defs = `
<radialGradient id="warmC" cx=".5" cy=".5" r=".7"><stop offset="0" stop-color="#ffb35c" stop-opacity=".07"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></radialGradient>`;
  const style = `${await ink.css()}
.n{opacity:.5;animation:sing ${T}s linear infinite}
@keyframes sing{0%,12%,100%{opacity:.5}3%{opacity:1}}`;
  const body = `<rect width="${W}" height="${H}" fill="url(#warmC)"/>
<path d="${staff}" stroke="${V.gold}" stroke-opacity=".32" stroke-width=".8"/>
<path d="${clef}" fill="${V.gold}"/>
<g fill="${V.gold}">${neumes.join('')}</g>
<g fill="${V.stone}">${syllables.join('')}</g>`;
  return wrap(H, 'Cantus: ora et compila', defs, style, body);
}

// ── Verbum : « In principio erat Verbum », écrit à l'or, comme un copiste ──

export async function verbum() {
  const H = 96;
  const ink = new Ink();
  const ls = 7;
  const words = 'IN·PRINCIPIO·ERAT·VERBVM';
  const letters = [...words]
    .map((ch, i) => `<tspan class="ch" style="animation-delay:${r1(0.3 + i * 0.13)}s">${ink.t('caps', ch)}</tspan>`)
    .join('');
  const text = `<text class="caps" x="${W / 2 + ls / 2}" y="57" font-size="25" letter-spacing="${ls}" text-anchor="middle" fill="${V.gold}">${letters}<tspan class="caret" dx="2">${ink.t('caps', '|')}</tspan></text>`;
  const defs = `
<radialGradient id="page" cx=".5" cy=".55" r=".55"><stop offset="0" stop-color="${V.gold}" stop-opacity=".07"/><stop offset="1" stop-color="${V.gold}" stop-opacity="0"/></radialGradient>`;
  const style = `${await ink.css()}
.ch{animation:ch 13s linear infinite}
@keyframes ch{0%{fill-opacity:0}2%,78%{fill-opacity:1}84%,100%{fill-opacity:0}}
.caret{animation:caret 1.1s steps(1,end) infinite}
@keyframes caret{0%{fill-opacity:1}50%{fill-opacity:0}}`;
  const body = `<rect width="${W}" height="${H}" fill="url(#page)"/>
${text}`;
  return wrap(H, 'In principio erat Verbum', defs, style, body);
}

// ── Incensum : la fumée qui monte, éclairée par en dessous ──

/** Un ruban de fumée : une ligne qui monte en ondulant, de plus en plus large, en courbes lisses. */
function ribbon(H, x0, dir, spread, amp, freq, phase, maxW) {
  const n = 22;
  const center = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = H + 6 - t * (H + 26);
    const x = x0 + dir * spread * t ** 1.5 + Math.sin(t * Math.PI * freq + phase) * amp * t;
    center.push([x, y, 1.2 + maxW * t ** 1.15]);
  }
  const left = [];
  const right = [];
  center.forEach(([x, y, w], i) => {
    const [px, py] = center[Math.max(0, i - 1)];
    const [nx, ny] = center[Math.min(n, i + 1)];
    const dx = nx - px;
    const dy = ny - py;
    const len = Math.hypot(dx, dy) || 1;
    left.push([x - (dy / len) * w * -0.5, y + (dx / len) * w * -0.5]);
    right.push([x + (dy / len) * w * -0.5, y - (dx / len) * w * -0.5]);
  });
  // Catmull-Rom → courbes de Bézier, pour des bords lisses
  const smooth = (pts) =>
    pts
      .map((p, i) => {
        if (i === 0) return `M${r1(p[0])} ${r1(p[1])}`;
        const p0 = pts[Math.max(0, i - 2)];
        const p1 = pts[i - 1];
        const p3 = pts[Math.min(pts.length - 1, i + 1)];
        const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6];
        const c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6];
        return `C${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p[0])} ${r1(p[1])}`;
      })
      .join('');
  const back = right.reverse();
  return `${smooth(left)}L${r1(back[0][0])} ${r1(back[0][1])}${smooth(back).slice(smooth(back).indexOf('C'))}Z`;
}

export function incensum() {
  const H = 124;
  const cx = W / 2;
  const rand = random(17);
  const ribbons = [
    [cx - 4, -1, 70, 24, 2.4, 0.3, 20],
    [cx + 4, 1, 86, 20, 2.8, 1.7, 22],
    [cx - 2, -1, 18, 30, 2.0, 2.6, 16],
    [cx + 2, 1, 30, 26, 2.3, 4.1, 18],
  ]
    .map(([x0, dir, spread, amp, freq, phase, maxW], i) => `<path d="${ribbon(H, x0, dir, spread, amp, freq, phase, maxW)}" fill="url(#flow${i % 2})" opacity="${i < 2 ? 0.9 : 0.6}"/>`)
    .join('');
  const motes = Array.from({ length: 22 }, () => `<circle class="mote" cx="${r1(cx - 130 + rand() * 260)}" cy="${r1(H * 0.35 + rand() * H * 0.6)}" r="${r1(0.5 + rand() * 0.8)}" style="animation-delay:-${r1(rand() * 16)}s;animation-duration:${r1(12 + rand() * 8)}s"/>`).join('');
  const flow = (id, dur) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${H}" x2="0" y2="${H - 64}" spreadMethod="repeat"><stop offset="0" stop-color="#f3e6cc" stop-opacity=".1"/><stop offset=".5" stop-color="#f3e6cc" stop-opacity=".42"/><stop offset="1" stop-color="#f3e6cc" stop-opacity=".1"/><animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="0 -64" dur="${dur}s" repeatCount="indefinite"/></linearGradient>`;
  const defs = `${flow('flow0', 5)}${flow('flow1', 6.5)}
<linearGradient id="fadeUp" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".12" stop-color="#fff"/><stop offset=".6" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="fade"><rect width="${W}" height="${H}" fill="url(#fadeUp)"/></mask>
<radialGradient id="ember" cx=".5" cy="1" r=".5"><stop offset="0" stop-color="#ffb35c" stop-opacity=".3"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></radialGradient>
<filter id="soft" x="-20%" y="-10%" width="140%" height="120%"><feGaussianBlur stdDeviation="1.1"/></filter>`;
  const style = `
.curl{transform-origin:${cx}px ${H}px;animation:curl 10s ease-in-out infinite alternate}
@keyframes curl{from{transform:skewX(-5deg) scaleY(.97)}to{transform:skewX(5deg) scaleY(1.03)}}
.ember{animation:ember 4s ease-in-out infinite}
@keyframes ember{0%,100%{opacity:.8}50%{opacity:1}}
.mote{fill:#f3dc9a;opacity:.2;animation:mote 16s ease-in-out infinite alternate}
@keyframes mote{0%{opacity:.05;transform:translate(0,0)}40%{opacity:.7}100%{opacity:.15;transform:translate(8px,-26px)}}`;
  const body = `<rect class="ember" x="${cx - 260}" y="${H - 120}" width="520" height="150" fill="url(#ember)"/>
<g mask="url(#fade)"><g class="curl" filter="url(#soft)">${ribbons}</g></g>
<g>${motes}</g>`;
  return wrap(H, 'Dirigatur oratio mea sicut incensum', defs, style, body);
}

// ── Finis : la croix dans la mosaïque ──

export function finis() {
  const H = 78;
  const cx = W / 2;
  const cross = (x, y) => (Math.abs(x - cx) < 4.5 && y > 4 && y < H - 8) || (Math.abs(y - 27) < 4.5 && Math.abs(x - cx) < 21);
  const m = mosaic(H, 11, cross, true);
  const body = `<circle cx="${cx}" cy="${H / 2}" r="120" fill="url(#halo)"/>
${m.tiles}
<path d="${m.bright}" fill="#f6e0a2" mask="url(#sweep)" opacity=".7"/>
${m.glints}`;
  const defs = `${SWEEP_DEFS(H)}
<radialGradient id="halo"><stop offset="0" stop-color="#ffc06a" stop-opacity=".16"/><stop offset="1" stop-color="#ffc06a" stop-opacity="0"/></radialGradient>`;
  return wrap(H, 'Finis', defs, TW_STYLE, body);
}
