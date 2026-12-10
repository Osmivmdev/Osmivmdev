// La place Saint-Pierre, en ce moment : la basilique, la colonnade du Bernin, l'obélisque,
// les fontaines, la chapelle Sixtine et sa fumée blanche, les pins parasols, les pèlerins,
// les pigeons. Le ciel suit l'heure de Rome (soleil, lune et sa phase), la météo du Vatican
// (pluie, neige, brouillard, orage, vent) et les horloges de la façade donnent l'heure.
// Sous la scène, une plaque de marbre noir : l'office de l'heure, le ciel, la température.
// Redessinée chaque heure par .github/workflows/sky.yml, publiée sur la branche `sky`.
//
// Usage : node tools/sky.mjs <dossier>             → sky-la.svg et sky-en.svg pour maintenant
//         node tools/sky.mjs <dossier> --gallery   → toutes les variantes, pour vérifier le dessin

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Ink, REDUCED, V, grade, mix, r1, random, roman, svgOpen } from './lib.mjs';

const W = 830;
const H = 444;
const GROUND = 300; // pied de la façade
const SCENE = 370; // bas de la place
const BAND = { x: 16, y: 378, w: W - 32, h: 58 };
const CX = W / 2;
const LAT = 41.9029;
const LON = 12.4534;
const TZ = 'Europe/Rome';

// ── Temps ──

/** Heure de Rome en heures décimales, minutes, et décalage UTC. */
export function romeClock(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const offset = (Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute) - Math.floor(date.getTime() / 60000) * 60000) / 3600000;
  return { hour: +parts.hour, minute: +parts.minute, time: +parts.hour + +parts.minute / 60, offset };
}

/** Lever et coucher du soleil au Vatican (heures locales décimales), formule de la NOAA. */
export function sunTimes(date = new Date(), offset = 1) {
  const rad = Math.PI / 180;
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const doy = Math.floor((date.getTime() - start) / 86400000);
  const g = ((2 * Math.PI) / 365) * (doy - 1);
  const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(LAT * rad) * Math.cos(decl)) - Math.tan(LAT * rad) * Math.tan(decl)) / rad;
  return { rise: (720 - 4 * (LON + ha) - eqtime) / 60 + offset, set: (720 - 4 * (LON - ha) - eqtime) / 60 + offset };
}

/** Âge de la lune, de 0 (nouvelle) à 1. */
export function moonPhase(date = new Date()) {
  const days = (date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  return (((days / 29.530588853) % 1) + 1) % 1;
}

const OFFICE = [
  [5, 'VIGILIAE', 'VIGILS'],
  [7, 'LAVDES', 'LAUDS'],
  [9, 'PRIMA', 'PRIME'],
  [12, 'TERTIA', 'TERCE'],
  [15, 'SEXTA', 'SEXT'],
  [17, 'NONA', 'NONE'],
  [20, 'VESPERAE', 'VESPERS'],
  [24, 'COMPLETORIVM', 'COMPLINE'],
];
const office = (h, lang) => OFFICE.find(([end]) => h < end)[lang === 'la' ? 1 : 2];

// ── Météo (Open-Meteo, sans clé) ──

export async function weather() {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m&timezone=${encodeURIComponent(TZ)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { current: c } = await res.json();
    return { code: c.weather_code, temp: c.temperature_2m, wind: c.wind_speed_10m, windDir: c.wind_direction_10m };
  } catch (e) {
    console.warn(`météo indisponible (${e.message}) : ciel sans météo`);
    return null;
  }
}

export function kindOf(code) {
  if (code == null) return 'none';
  if (code === 0) return 'clear';
  if (code <= 2) return 'partly';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'partly';
}

const SAY = {
  la: {
    phase: { late: 'urbs dormit', dawn: 'aurora surgit', day: 'sol lucet', dusk: 'sol occidit', evening: 'nox venit' },
    kind: { partly: 'paucae nubes', overcast: 'caelum nubilum', fog: 'nebula', drizzle: 'rorat', rain: 'pluit', snow: 'ningit', storm: 'tonat' },
    clearNight: 'caelum serenum',
    clock: (h) => (h === 0 ? 'In Vaticano, media nocte' : h === 12 ? 'In Vaticano, meridie' : `In Vaticano hora ${roman(h)}`),
    temp: (t) => `${roman(t)}°`,
  },
  en: {
    phase: { late: 'the city sleeps', dawn: 'dawn is breaking', day: 'the sun is shining', dusk: 'the sun is setting', evening: 'night is falling' },
    kind: { partly: 'a few clouds', overcast: 'overcast', fog: 'fog', drizzle: 'drizzle', rain: 'rain', snow: 'snow', storm: 'thunderstorm' },
    clearNight: 'clear night',
    clock: (h) => (h === 0 ? 'midnight in the Vatican' : h === 12 ? 'noon in the Vatican' : `${h % 12} ${h < 12 ? 'am' : 'pm'} in the Vatican`),
    temp: (t) => `${Math.round(t) < 0 ? '−' : ''}${Math.abs(Math.round(t))}°C`,
  },
};

// ── Couleurs du ciel et de la pierre ──

const SKY = {
  late: { top: '#03050c', mid: '#0a1022', bottom: '#172039', dark: true },
  dawn: { top: '#272e58', mid: '#8a6d90', bottom: '#f1b285' },
  day: { top: '#2f6fb8', mid: '#6ea3d6', bottom: '#d5e6f1' },
  dusk: { top: '#2a2856', mid: '#a45f7a', bottom: '#f4a75c' },
  evening: { top: '#05070f', mid: '#0e152c', bottom: '#222b4b', dark: true },
};

function phaseOf(time, rise, set) {
  if (time < rise - 1) return 'late';
  if (time < rise + 0.75) return 'dawn';
  if (time < set - 0.75) return 'day';
  if (time < set + 1) return 'dusk';
  return 'evening';
}

/** Les teintes des monuments : travertin au soleil, éclairé d'or la nuit. */
function tones(phase, grey) {
  const DAY = {
    stone: '#ebe3cf', shade: '#bdb198', deep: '#8d8370', dome: '#93a0a8', domeShade: '#66737b',
    palace: '#ddd0b3', brick: '#b5876a', obelisk: '#a8948a', groundTop: '#a39d90', groundBottom: '#7e786d',
    pine: '#2b3827', door: '#3b3328', window: '#5d554a', water: '#eef6ff', people: '#1d1c1a', bird: '#2c2c32',
  };
  const NIGHT = {
    stone: '#e9cf94', shade: '#a6874e', deep: '#5c4a2c', dome: '#c3ae80', domeShade: '#6f6046',
    palace: '#2c2a2f', brick: '#3b2f2b', obelisk: '#bea07a', groundTop: '#2f2b25', groundBottom: '#1b1916',
    pine: '#0b0e0b', door: '#e7b75e', window: '#f2c674', water: '#fff0cc', people: '#0c0c0c', bird: '#101012',
  };
  let t;
  if (phase === 'day') t = { ...DAY };
  else if (phase === 'late' || phase === 'evening') t = { ...NIGHT };
  else t = Object.fromEntries(Object.entries(DAY).map(([k, v]) => [k, mix(mix(v, '#ff9e5e', 0.2), '#1a1220', 0.28)]));
  if (grey) for (const k of Object.keys(t)) if (!['door', 'window', 'water'].includes(k)) t[k] = mix(t[k], phase === 'day' ? '#8e8f92' : '#3a3a40', grey * 0.45);
  return t;
}

// ── La basilique ──

function basilica(T, hour, minute, dark) {
  const out = [];
  // Petites coupoles, derrière la façade
  for (const x of [338, 492]) {
    out.push(`<rect x="${x - 11}" y="214" width="22" height="22" fill="${T.shade}"/>`);
    out.push(`<path d="M${x - 12} 214Q${x - 12} 199 ${x} 196Q${x + 12} 199 ${x + 12} 214Z" fill="${T.dome}"/>`);
    out.push(`<rect x="${x - 2.5}" y="189" width="5" height="7" fill="${T.shade}"/><path d="M${x - 3} 189Q${x} 184 ${x + 3} 189Z" fill="${T.dome}"/>`);
  }
  // La coupole : tambour, calotte côtelée, lanterne, croix d'or
  out.push(`<rect x="364" y="188" width="102" height="48" fill="url(#drum)"/>`);
  for (let i = 0; i < 8; i++) {
    const x = 368 + i * 13;
    out.push(`<rect x="${x}" y="190" width="2.2" height="44" fill="${T.stone}" opacity=".9"/><rect x="${x + 3}" y="190" width="2.2" height="44" fill="${T.stone}" opacity=".9"/>`);
    if (i < 7) out.push(`<path d="M${x + 7.5} 230V214Q${x + 9.3} 210 ${x + 11.1} 214V230Z" fill="${dark ? '#f0c26a' : T.deep}" opacity="${dark ? 0.8 : 0.7}"/>`);
  }
  out.push(`<rect x="361" y="184" width="108" height="5" fill="${T.stone}"/>`);
  out.push(`<path d="M362 186C362 150 393 126 415 122C437 126 468 150 468 186Z" fill="url(#cupola)"/>`);
  const ribs = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((k) => `M${r1(415 + k * 20)} 186Q${r1(415 + k * 15)} 140 415 122`).join('');
  out.push(`<path d="${ribs}" stroke="${T.stone}" stroke-width="1.6" fill="none" opacity=".85"/>`);
  for (const [y, n, step] of [[172, 5, 18], [154, 4, 17], [138, 3, 15]]) {
    for (let i = 0; i < n; i++) out.push(`<rect x="${r1(415 + (i - (n - 1) / 2) * step - 1.5)}" y="${y}" width="3" height="3.4" rx="1" fill="${dark ? '#f6d08a' : T.domeShade}"/>`);
  }
  out.push(`<rect x="406" y="104" width="18" height="19" fill="${T.stone}"/><path d="M408 106V121M412 106V121M418 106V121M422 106V121" stroke="${T.shade}" stroke-width="1.2"/>`);
  out.push(`<path d="M403 105Q415 92 427 105Z" fill="${T.dome}"/><circle cx="415" cy="91" r="2.8" fill="${V.gold}"/>`);
  out.push(`<path d="M415 74V89M410.5 79H419.5" stroke="${V.gold}" stroke-width="1.8" stroke-linecap="round"/>`);

  // La façade de Maderno
  out.push(`<rect x="296" y="248" width="238" height="${GROUND - 248}" fill="${T.stone}"/>`);
  out.push(`<rect x="300" y="235" width="230" height="13" fill="${T.shade}"/>`);
  for (let x = 306; x < 528; x += 13) out.push(`<rect x="${x}" y="239" width="3.5" height="5" fill="${T.deep}" opacity=".7"/>`);
  // statues de la balustrade : le Christ au milieu, les apôtres
  for (let i = 0; i < 13; i++) {
    const x = 338 + i * 12.8;
    const s = i === 6 ? 1.25 : 1;
    out.push(`<path d="M${r1(x - 2 * s)} 235L${r1(x - 1.4 * s)} ${r1(235 - 9 * s)}H${r1(x + 1.4 * s)}L${r1(x + 2 * s)} 235Z" fill="${T.shade}"/><circle cx="${r1(x)}" cy="${r1(235 - 10.8 * s)}" r="${r1(1.7 * s)}" fill="${T.shade}"/>`);
  }
  // horloges aux deux bouts, à l'heure de Rome
  const ha = (((hour % 12) + minute / 60) * 30 * Math.PI) / 180;
  const ma = (minute * 6 * Math.PI) / 180;
  for (const x of [304, 526]) {
    out.push(`<path d="M${x - 9} 236V226Q${x - 9} 215 ${x} 213Q${x + 9} 215 ${x + 9} 226V236Z" fill="${T.shade}"/>`);
    out.push(`<circle cx="${x}" cy="225" r="6" fill="${dark ? '#f8e7bf' : '#f3eee2'}" stroke="${V.gold}" stroke-width=".8"/>`);
    out.push(`<path d="M${x} 225l${r1(Math.sin(ha) * 3.4)} ${r1(-Math.cos(ha) * 3.4)}M${x} 225l${r1(Math.sin(ma) * 5)} ${r1(-Math.cos(ma) * 5)}" stroke="#2a2620" stroke-width=".9" stroke-linecap="round"/>`);
  }
  // fronton, entablement et son inscription
  out.push(`<path d="M376 248L415 235L454 248Z" fill="${T.stone}" stroke="${T.shade}" stroke-width=".8"/>`);
  out.push(`<rect x="292" y="246" width="246" height="3" fill="${T.stone}"/><rect x="294" y="249" width="242" height="7" fill="${T.shade}" opacity=".55"/>`);
  out.push(`<path d="M318 252.5H512" stroke="${T.deep}" stroke-width="1.6" stroke-dasharray="2.2 1.3" opacity=".6"/>`);
  // colonnes et pilastres
  for (let i = 0; i < 10; i++) {
    const x = 303 + i * 24.5;
    out.push(`<rect x="${r1(x)}" y="256" width="6.5" height="${GROUND - 256}" fill="${T.stone}"/><rect x="${r1(x + 5)}" y="256" width="1.5" height="${GROUND - 256}" fill="${T.shade}"/><rect x="${r1(x - 1)}" y="256" width="8.5" height="2.5" fill="${T.shade}" opacity=".8"/>`);
  }
  // loge des bénédictions et fenêtres
  for (const x of [342, 366, 391, 439, 464, 488]) out.push(`<rect x="${x - 3.5}" y="262" width="7" height="9" fill="${dark ? '#c89a52' : T.window}" opacity="${dark ? 0.55 : 0.85}"/>`);
  out.push(`<path d="M408 276V264Q415 257 422 264V276Z" fill="${dark ? '#f0c26a' : T.door}" opacity="${dark ? 0.85 : 1}"/><rect x="405" y="276" width="20" height="2" fill="${T.shade}"/>`);
  // portails
  for (const [x, w] of [[342, 9], [378, 10], [415, 13], [452, 10], [488, 9]]) {
    out.push(`<path d="M${x - w / 2} ${GROUND}V${GROUND - 12}Q${x} ${r1(GROUND - 12 - w * 0.7)} ${x + w / 2} ${GROUND - 12}V${GROUND}Z" fill="${T.door}" opacity="${dark ? 0.75 : 1}"/>`);
  }
  // l'escalier
  out.push(`<path d="M288 ${GROUND}h254v3h-254ZM282 ${GROUND + 3}h266v3h-266Z" fill="${T.shade}"/>`);
  return out.join('');
}

/** Palais apostolique et chapelle Sixtine, sa cheminée ; à gauche, les toits du Saint-Office. */
function palaces(T, dark, rand) {
  const out = [];
  out.push(`<path d="M544 200L584 186L624 200Z" fill="${T.brick}"/><rect x="548" y="199" width="72" height="20" fill="${mix(T.brick, '#000000', 0.12)}"/>`);
  out.push(`<rect x="596" y="177" width="4" height="13" fill="${T.deep}"/><rect x="595" y="175.5" width="6" height="2" fill="${T.deep}"/>`);
  out.push(`<rect x="548" y="208" width="152" height="${GROUND - 208}" fill="${T.palace}"/><rect x="546" y="205" width="156" height="4" fill="${mix(T.palace, '#000000', 0.2)}"/>`);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 10; col++) {
      const lit = dark && (rand() < 0.35 || (row === 0 && col === 8));
      out.push(`<rect${lit ? ' class="win"' : ''} x="${r1(553 + col * 14.6)}" y="${214 + row * 14}" width="4.4" height="6.5" fill="${lit ? T.window : dark ? '#16151a' : T.window}" opacity="${lit ? 0.9 : 0.75}" style="animation-delay:${r1(rand() * 12)}s"/>`);
    }
  }
  out.push(`<rect x="96" y="240" width="190" height="${GROUND - 240}" fill="${mix(T.palace, T.shade, 0.3)}"/><rect x="94" y="237" width="194" height="4" fill="${mix(T.palace, '#000000', 0.25)}"/>`);
  for (let col = 0; col < 13; col++) {
    const lit = dark && rand() < 0.3;
    out.push(`<rect${lit ? ' class="win"' : ''} x="${102 + col * 14}" y="246" width="4" height="6" fill="${lit ? T.window : dark ? '#16151a' : T.window}" opacity=".8" style="animation-delay:${r1(rand() * 12)}s"/>`);
  }
  return out.join('');
}

/** La fumée blanche de la Sixtine, poussée par le vent. */
function smoke(drift, rand) {
  const n = 7;
  const sx = r1(drift * 60);
  return `<g filter="url(#puff)">${Array.from({ length: n }, (_, i) => {
    const k = (i + 0.5) / n;
    return `<circle class="smoke" cx="598" cy="172" r="${r1(3 + rand())}" fill="#f4f3ef" style="--sx:${sx}px;animation-delay:-${r1(i * (9 / n))}s" transform="translate(${r1(sx * k)} ${r1(-90 * k)}) scale(${r1(1 + k * 1.8)})" opacity="${r1(0.55 * (1 - k))}"/>`;
  }).join('')}</g>`;
}

/** La colonnade : un bras courbe à gauche, son miroir à droite. */
function colonnade(T) {
  const P = [[292, 262], [150, 252], [0, 222]];
  const Q = [[292, 300], [150, 318], [0, 352]];
  const bez = (A, t) => [(1 - t) ** 2 * A[0][0] + 2 * (1 - t) * t * A[1][0] + t * t * A[2][0], (1 - t) ** 2 * A[0][1] + 2 * (1 - t) * t * A[1][1] + t * t * A[2][1]];
  const pts = (A) => Array.from({ length: 31 }, (_, i) => bez(A, i / 30));
  const fmt = (list) => list.map((p) => p.map(r1).join(' ')).join('L');
  const topPts = pts(P);
  const botPts = pts(Q);
  const arm = [`<path d="M${fmt(topPts)}L${fmt([...botPts].reverse())}Z" fill="${T.deep}"/>`];
  // colonnes, plus espacées à mesure qu'elles approchent
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) ** 1.3;
    const [xt, yt] = bez(P, t);
    const [, yb] = bez(Q, t);
    const s = (yb - yt) / 38;
    const e = 4 + 9 * t;
    arm.push(`<rect x="${r1(xt - 1.2 * s)}" y="${r1(yt + e)}" width="${r1(2.6 * s)}" height="${r1(yb - yt - e)}" fill="${T.stone}"/><rect x="${r1(xt + 0.6 * s)}" y="${r1(yt + e)}" width="${r1(0.8 * s)}" height="${r1(yb - yt - e)}" fill="${T.shade}"/>`);
  }
  // entablement et balustrade
  const ent = topPts.map(([x, y], i) => [x, y + 4 + 9 * (i / 30)]);
  arm.push(`<path d="M${fmt(topPts)}L${fmt([...ent].reverse())}Z" fill="${T.stone}"/>`);
  // statues des saints, sur la balustrade
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) ** 1.25;
    const [x, y] = bez(P, t);
    const h = 5 + 15 * t;
    arm.push(`<path d="M${r1(x - h * 0.2)} ${r1(y)}L${r1(x - h * 0.13)} ${r1(y - h * 0.8)}H${r1(x + h * 0.13)}L${r1(x + h * 0.2)} ${r1(y)}Z" fill="${T.shade}"/><circle cx="${r1(x)}" cy="${r1(y - h * 0.92)}" r="${r1(h * 0.14)}" fill="${T.shade}"/>`);
  }
  const left = arm.join('');
  return `<g>${left}</g><g transform="translate(${W} 0) scale(-1 1)">${left}</g>`;
}

function pine(x, y, s, T, sway, delay) {
  const canopy = `M${r1(x - 42 * s)} ${r1(y + 4 * s)}Q${r1(x - 46 * s)} ${r1(y - 8 * s)} ${r1(x - 26 * s)} ${r1(y - 12 * s)}Q${r1(x - 14 * s)} ${r1(y - 22 * s)} ${r1(x + 4 * s)} ${r1(y - 18 * s)}Q${r1(x + 22 * s)} ${r1(y - 24 * s)} ${r1(x + 34 * s)} ${r1(y - 12 * s)}Q${r1(x + 50 * s)} ${r1(y - 6 * s)} ${r1(x + 40 * s)} ${r1(y + 5 * s)}Q${x} ${r1(y + 12 * s)} ${r1(x - 42 * s)} ${r1(y + 4 * s)}Z`;
  const trunk = `M${r1(x - 2 * s)} ${r1(y + 6 * s)}Q${r1(x - 6 * s)} ${r1(y + 40 * s)} ${r1(x - 3 * s)} ${r1(y + 90 * s)}h${r1(5 * s)}Q${r1(x - 1 * s)} ${r1(y + 40 * s)} ${r1(x + 3 * s)} ${r1(y + 6 * s)}Z`;
  return `<g class="sway" style="--a:${sway}deg;transform-origin:${x}px ${r1(y + 90 * s)}px;animation-delay:-${delay}s"><path d="${trunk}" fill="${mix(T.pine, '#3a2a1c', 0.4)}"/><path d="${canopy}" fill="${T.pine}"/><path d="M${r1(x - 30 * s)} ${r1(y - 4 * s)}Q${x} ${r1(y - 16 * s)} ${r1(x + 30 * s)} ${r1(y - 5 * s)}" stroke="${mix(T.pine, '#ffffff', 0.12)}" stroke-width="${r1(2 * s)}" fill="none" opacity=".5"/></g>`;
}

// ── La place ──

function square(T, dark) {
  const ox = CX;
  const oy = 352;
  const rays = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return `M${ox} ${oy}L${r1(ox + Math.cos(a) * 900)} ${r1(oy + Math.sin(a) * 70)}`;
  }).join('');
  return `<rect x="0" y="${GROUND}" width="${W}" height="${H - GROUND}" fill="url(#ground)"/>
<g clip-path="url(#groundClip)" stroke="${mix(T.groundTop, '#ffffff', 0.25)}" fill="none" opacity="${dark ? 0.18 : 0.35}"><path d="${rays}" stroke-width=".8"/><ellipse cx="${ox}" cy="${oy}" rx="130" ry="12"/><ellipse cx="${ox}" cy="${oy}" rx="290" ry="27"/><ellipse cx="${ox}" cy="${oy}" rx="470" ry="44"/></g>`;
}

function obelisk(T) {
  return `<path d="M398 352h34v4h-34ZM403 340h24v12h-24Z" fill="${T.shade}"/>
<path d="M409.5 340L411.5 250H418.5L420.5 340Z" fill="${T.obelisk}"/><path d="M415 250H418.5L420.5 340H416Z" fill="${mix(T.obelisk, '#000000', 0.25)}"/>
<path d="M411.5 250L415 243L418.5 250Z" fill="${T.obelisk}"/><circle cx="415" cy="241.5" r="1.8" fill="${V.gold}"/>
<path d="M415 230V240M411.8 233.5H418.2" stroke="${V.gold}" stroke-width="1.4" stroke-linecap="round"/>`;
}

function fountain(x, T, rand) {
  const y = 346;
  const drops = Array.from({ length: 14 }, (_, i) => {
    const dx = r1((i % 2 ? 1 : -1) * (6 + rand() * 9));
    const delay = r1(rand() * 1.2);
    return `<g class="jx" style="--dx:${dx}px;animation-delay:-${delay}s"><circle class="jy" cx="${x}" cy="${y - 30}" r="${r1(0.7 + rand() * 0.6)}" style="animation-delay:-${delay}s"/></g>`;
  }).join('');
  return `<ellipse cx="${x}" cy="${y}" rx="25" ry="4.5" fill="${T.shade}"/><ellipse cx="${x}" cy="${y - 1}" rx="22" ry="3.2" fill="${mix(T.water, T.shade, 0.55)}"/>
<rect x="${x - 3}" y="${y - 22}" width="6" height="20" fill="${T.stone}"/>
<path d="M${x - 15} ${y - 22}Q${x} ${y - 14} ${x + 15} ${y - 22}Z" fill="${T.stone}"/><ellipse cx="${x}" cy="${y - 27}" rx="5" ry="2.5" fill="${T.stone}"/>
<path class="veil" d="M${x - 15} ${y - 22}Q${x - 20} ${y - 14} ${x - 22} ${y - 3}M${x + 15} ${y - 22}Q${x + 20} ${y - 14} ${x + 22} ${y - 3}M${x - 8} ${y - 21}Q${x - 11} ${y - 12} ${x - 12} ${y - 3}M${x + 8} ${y - 21}Q${x + 11} ${y - 12} ${x + 12} ${y - 3}" stroke="${T.water}" stroke-width="1.1" stroke-dasharray="3 2" fill="none" opacity=".7"/>
<path d="M${x} ${y - 29}V${y - 44}" stroke="${T.water}" stroke-width="1.4" opacity=".8"/>
<g fill="${T.water}" opacity=".9">${drops}</g>`;
}

function lamps(dark) {
  return [250, 352, 478, 580]
    .map((x, i) => {
      const y = 342 + (i % 2) * 6;
      return `${dark ? `<circle class="lamp" cx="${x}" cy="${y - 22}" r="16" fill="url(#lampGlow)" style="animation-delay:-${i}s"/>` : ''}<path d="M${x} ${y}V${y - 20}M${x - 4} ${y - 21}h8" stroke="${dark ? '#1a1712' : '#2a2824'}" stroke-width="1.2"/><circle cx="${x}" cy="${y - 23}" r="1.9" fill="${dark ? '#ffe2a2' : '#2a2824'}"/>`;
    })
    .join('');
}

/** Pèlerins sur la place : un parapluie quand il pleut, un cardinal en rouge. */
function pilgrims(n, T, wet, rand) {
  const umbrellas = ['#1c1c22', '#2c2c36', '#6a1c1c', '#1d2c48', '#3a3a3a'];
  return Array.from({ length: n }, (_, i) => {
    const y = r1(322 + rand() * 46);
    const s = 0.55 + ((y - 322) / 46) * 0.7;
    const x = r1(30 + rand() * (W - 60));
    const dir = rand() < 0.5 ? 1 : -1;
    const dur = r1(70 + rand() * 70);
    const color = i === 2 ? '#8c1c1c' : T.people;
    const body = `<circle cx="${x}" cy="${r1(y - 11 * s)}" r="${r1(1.6 * s)}" fill="${color}"/><path d="M${r1(x - 2.4 * s)} ${y}L${r1(x - 1.6 * s)} ${r1(y - 9 * s)}H${r1(x + 1.6 * s)}L${r1(x + 2.4 * s)} ${y}Z" fill="${color}"/>`;
    const umb = wet ? `<path d="M${r1(x - 6 * s)} ${r1(y - 13 * s)}Q${x} ${r1(y - 20 * s)} ${r1(x + 6 * s)} ${r1(y - 13 * s)}Z" fill="${umbrellas[i % umbrellas.length]}"/><path d="M${x} ${r1(y - 13 * s)}V${r1(y - 8 * s)}" stroke="#111" stroke-width=".5"/>` : '';
    const from = dir > 0 ? -40 - x : W + 40 - x;
    const to = dir > 0 ? W + 40 - x : -40 - x;
    return `<g class="walk" style="--from:${r1(from)}px;--to:${r1(to)}px;animation-duration:${dur}s;animation-delay:-${r1(rand() * dur)}s"><g class="bob" style="animation-delay:-${r1(rand())}s">${body}${umb}</g></g>`;
  }).join('');
}

/** Un vol de pigeons. */
function pigeons(T, rand) {
  const birds = Array.from({ length: 9 }, (_, i) => {
    const x = r1(300 + (i % 3) * 16 + rand() * 30 - Math.floor(i / 3) * 10);
    const y = r1(150 + Math.floor(i / 3) * 14 + rand() * 10);
    const s = r1(0.8 + rand() * 0.5);
    return `<g transform="translate(${x} ${y}) scale(${s})"><g class="bobb" style="animation-delay:-${r1(rand() * 2)}s"><path class="flap" style="animation-delay:-${r1(rand() * 0.5)}s" d="M-6 0Q-3 -3.5 0 0Q3 -3.5 6 0" stroke="${T.bird}" stroke-width="1.3" fill="none" stroke-linecap="round"/></g></g>`;
  }).join('');
  return `<g class="flock">${birds}</g>`;
}

// ── Le ciel ──

function stars(n) {
  const rand = random(7);
  return `<g fill="#fffbe9">${Array.from({ length: n }, () => `<circle class="tw" cx="${r1(rand() * W)}" cy="${r1(rand() * 230)}" r="${r1(0.4 + rand() * 0.9)}" style="animation-delay:${r1(rand() * 4)}s;animation-duration:${r1(3 + rand() * 3)}s"/>`).join('')}</g>`;
}

function clouds(n, color, light, opacity, windDur, seed = 75) {
  if (!n) return '';
  const rand = random(seed);
  return `<g opacity="${opacity}" filter="url(#cloud)">${Array.from({ length: n }, (_, i) => {
    const x = r1(((i + rand() * 0.7) / n) * W);
    const y = r1(40 + rand() * 150);
    const rx = r1(40 + rand() * 60);
    const ry = r1(9 + rand() * 10);
    const dur = r1(windDur * (0.8 + rand() * 0.5));
    return `<g transform="translate(${x} 0)"><g class="drift" style="--x:${x}px;--from:-140px;--to:${W + 140}px;animation-duration:${dur}s;animation-delay:-${r1(rand() * dur)}s"><ellipse cx="0" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}"/><ellipse cx="${r1(rx * 0.3)}" cy="${r1(y - ry * 0.7)}" rx="${r1(rx * 0.55)}" ry="${r1(ry * 0.9)}" fill="${color}"/><ellipse cx="${r1(rx * 0.25)}" cy="${r1(y - ry * 1.1)}" rx="${r1(rx * 0.35)}" ry="${r1(ry * 0.45)}" fill="${light}" opacity=".6"/></g></g>`;
  }).join('')}</g>`;
}

function rain(n, len, opacity, slant, seed = 301) {
  const rand = random(seed);
  return `<g stroke="#d6dde8" stroke-width=".9" stroke-linecap="round" opacity="${opacity}" style="--fall:${H + 40}px;--slant:${r1(slant * 40)}px">${Array.from({ length: n }, () => {
    const x = r1(-40 + rand() * (W + 80));
    const y = r1(-30 + rand() * 40);
    return `<path class="drop" d="M${x} ${y}l${r1(slant * len * 0.3)} ${len}" style="animation-delay:-${r1(rand() * 1.2)}s;animation-duration:${r1(0.8 + rand() * 0.4)}s"/>`;
  }).join('')}</g>`;
}

function snow(n, slant, seed = 41) {
  const rand = random(seed);
  return `<g fill="#fff" opacity=".9" style="--fall:${H + 20}px;--slant:${r1(slant * 30)}px">${Array.from({ length: n }, () => `<circle class="flake" cx="${r1(rand() * W)}" cy="${r1(-20 + rand() * 30)}" r="${r1(0.8 + rand() * 1.3)}" style="animation-delay:-${r1(rand() * 12)}s;animation-duration:${r1(9 + rand() * 6)}s"/>`).join('')}</g>`;
}

function moonPath(x, y, r, phase) {
  const k = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  const waxing = phase < 0.5;
  const rx = r1(Math.abs(1 - 2 * k) * r);
  return `M${x} ${y - r}A${r} ${r} 0 0 ${waxing ? 1 : 0} ${x} ${y + r}A${rx} ${r} 0 0 ${waxing ? (k < 0.5 ? 0 : 1) : k < 0.5 ? 1 : 0} ${x} ${y - r}Z`;
}

// ── L'emblème météo de la plaque, au trait d'or ──

const cloudPath = (cx, cy, s = 1) =>
  `M${r1(cx - 14 * s)} ${r1(cy + 6 * s)}a${r1(6 * s)} ${r1(6 * s)} 0 0 1 ${r1(s)} ${r1(-11.5 * s)}a${r1(8.5 * s)} ${r1(8.5 * s)} 0 0 1 ${r1(15.5 * s)} ${r1(-4 * s)}a${r1(7 * s)} ${r1(7 * s)} 0 0 1 ${r1(12 * s)} ${r1(5.5 * s)}a${r1(5.5 * s)} ${r1(5.5 * s)} 0 0 1 ${r1(-1.5 * s)} ${r1(10 * s)}Z`;

function emblem(kind, isSun, moon, cx, cy) {
  const back = V.black;
  const sun = (x, y, r = 6) =>
    `<g class="spin" style="transform-origin:${x}px ${y}px">${Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6;
      return `<path d="M${r1(x + Math.cos(a) * (r + 3.5))} ${r1(y + Math.sin(a) * (r + 3.5))}L${r1(x + Math.cos(a) * (r + 7))} ${r1(y + Math.sin(a) * (r + 7))}"/>`;
    }).join('')}</g><circle cx="${x}" cy="${y}" r="${r}" fill="${back}"/>`;
  const luna = (x, y, r = 7) => `<path d="${moonPath(x, y, r, moon < 0.04 || moon > 0.96 ? 0.12 : moon)}" fill="${V.gold}" stroke="none"/>`;
  const sky = (x, y) => (isSun ? sun(x, y) : luna(x, y));
  const cloud = (x, y, s = 0.8) => `<path d="${cloudPath(x, y, s)}" fill="${back}"/>`;
  let art = '';
  if (kind === 'clear' || kind === 'none') art = sky(cx, cy);
  else if (kind === 'partly') art = `${isSun ? sun(cx - 5, cy - 5, 5) : luna(cx - 5, cy - 5, 6)}${cloud(cx + 2, cy + 4)}`;
  else if (kind === 'overcast') art = `${cloud(cx - 5, cy - 4, 0.62)}${cloud(cx + 3, cy + 4, 0.8)}`;
  else if (kind === 'fog') art = [-6, 0, 6].map((d, i) => `<path class="fogl" style="animation-delay:-${i}s" d="M${cx - 14} ${cy + d}q3.5 -2.5 7 0t7 0t7 0t7 0"/>`).join('');
  else {
    const c = cloud(cx, cy - 5);
    const xs = [-7, 0, 7];
    if (kind === 'rain' || kind === 'drizzle') art = `${c}<g class="edrop">${xs.map((d, i) => `<path style="animation-delay:-${r1(i * 0.33)}s" d="M${cx + d} ${cy + 7}l-1.6 ${kind === 'drizzle' ? 3.5 : 6}"/>`).join('')}</g>`;
    if (kind === 'snow') art = `${c}<g class="eflake">${xs.map((d, i) => `<path style="animation-delay:-${r1(i * 0.7)}s" d="M${cx + d - 2} ${cy + 10}h4M${cx + d} ${cy + 8}v4"/>`).join('')}</g>`;
    if (kind === 'storm') art = `${c}<path class="ebolt" d="M${cx + 1} ${cy + 5}l-4 7h3l-2 7 7-9h-3l2-5z" fill="${V.goldHi}" stroke="none"/>`;
  }
  return `<g fill="none" stroke="${V.gold}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${art}</g>`;
}

/**
 * Dessine la place. `time` en heures décimales (heure de Rome), `minute`, `rise`/`set`,
 * `kind` : type de ciel, `temp`, `wind` (km/h), `windDir` (degrés, d'où il souffle), `moon` (0–1).
 */
async function skyRaw({ lang, time, minute = 0, rise, set, kind = 'none', temp = null, wind = 6, windDir = 270, moon = 0.3 }) {
  const ink = new Ink();
  const hour = Math.floor(time);
  const phase = phaseOf(time, rise, set);
  const base = SKY[phase];
  const dark = !!base.dark;
  const greyK = ['overcast', 'rain', 'drizzle', 'snow', 'storm', 'fog'].includes(kind) ? (kind === 'storm' ? 0.72 : 0.58) : kind === 'partly' ? 0.12 : 0;
  const greyTo = dark ? '#15171d' : '#9a9da3';
  const [top, mid, bottom] = [base.top, base.mid, base.bottom].map((c) => (greyK ? mix(c, greyTo, greyK) : c));
  const T = tones(phase, greyK);
  const say = SAY[lang];
  const wet = kind === 'rain' || kind === 'drizzle' || kind === 'storm';

  // Le vent : il penche la pluie, pousse la fumée et les nuages, fait plier les pins.
  // On regarde vers l'ouest : le nord est à droite. La fumée part à l'opposé d'où vient le vent.
  const drift = Math.max(-1, Math.min(1, -Math.cos((windDir * Math.PI) / 180) * Math.min(wind / 20, 1)));
  const sway = r1(Math.min(0.6 + wind / 8, 5));
  const windDur = r1(Math.max(90, 320 / (1 + wind / 8)));

  // L'astre
  const isSun = time >= rise && time < set;
  const p = isSun ? (time - rise) / (set - rise) : ((time - set + 24) % 24) / (24 - set + rise);
  const ax = r1(40 + p * (W - 80));
  const ay = r1(255 - Math.sin(p * Math.PI) * 152);
  const veiled = greyK >= 0.55;
  const body = isSun
    ? `<circle cx="${ax}" cy="${ay}" r="70" fill="url(#sunGlow)"/><circle cx="${ax}" cy="${ay}" r="12" fill="${phase === 'day' ? V.goldHi : V.gold}"/>`
    : `<circle cx="${ax}" cy="${ay}" r="40" fill="url(#moonGlow)"/><circle cx="${ax}" cy="${ay}" r="10" fill="#f1ead8" opacity=".08"/><path d="${moonPath(ax, ay, 10, moon)}" fill="#f4eedd"/>`;

  // Le monde
  const nClouds = { partly: 5, overcast: 11, drizzle: 10, rain: 11, snow: 10, storm: 11, fog: 4 }[kind] ?? (phase === 'day' ? 2 : 0);
  const heavy = nClouds > 6;
  const cloudColor = dark ? (heavy ? '#22242c' : '#2c2f3d') : heavy ? '#a9abb0' : phase === 'day' ? '#ffffff' : '#f6cfb4';
  const cloudLight = dark ? '#3a3d4c' : heavy ? '#c9cbcf' : '#ffffff';
  const people = dark ? 4 : phase === 'day' ? (wet ? 10 : 14) : 8;
  const birds = !dark && !wet && kind !== 'snow' && kind !== 'fog';

  // La plaque : office, heure et ciel, température
  const state = say.kind[kind] ?? (kind === 'clear' && dark ? say.clearNight : say.phase[phase]);
  const officeText = office(hour, lang);
  const line2 = `${say.clock(hour)} · ${state}`;
  const tempText = temp != null ? say.temp(temp) : '';
  const label = [officeText, say.clock(hour), state, tempText].filter(Boolean).join(' · ');
  const B = BAND;
  const veins = [0, 1, 2, 3]
    .map((i) => `<path d="M${B.x + i * 210 - 40} ${B.y + B.h}C${B.x + i * 210 + 30} ${B.y + 30} ${B.x + i * 210 + 80} ${B.y + 40} ${B.x + i * 210 + 170} ${B.y}" stroke="#ffffff" stroke-width=".6" fill="none" opacity="${r1(0.04 + (i % 2) * 0.03)}"/>`)
    .join('');
  const plaque = `<g>
<rect x="${B.x}" y="${B.y}" width="${B.w}" height="${B.h}" rx="3" fill="url(#marble)"/>
<g clip-path="url(#plaqueClip)">${veins}</g>
<rect x="${B.x + 0.5}" y="${B.y + 0.5}" width="${B.w - 1}" height="${B.h - 1}" rx="3" fill="none" stroke="${V.gold}" stroke-opacity=".55"/>
<rect x="${B.x + 5.5}" y="${B.y + 5.5}" width="${B.w - 11}" height="${B.h - 11}" rx="1.5" fill="none" stroke="${V.gold}" stroke-opacity=".2"/>
<circle cx="${B.x + 44}" cy="${B.y + B.h / 2}" r="20" fill="${V.black}" stroke="${V.gold}" stroke-opacity=".6"/>
${emblem(kind, isSun, moon, B.x + 44, B.y + B.h / 2)}
<text class="caps" x="${CX + 3}" y="${B.y + 25}" font-size="16" letter-spacing="6" text-anchor="middle" fill="${V.gold}">${ink.t('caps', officeText)}</text>
<text class="it" x="${CX}" y="${B.y + 46}" font-size="15.5" text-anchor="middle" fill="${V.marble}">${ink.t('it', line2)}</text>
${tempText ? `<text class="disp" x="${B.x + B.w - 52}" y="${B.y + 39}" font-size="30" text-anchor="middle" fill="${V.marble}">${ink.t('disp', tempText)}</text>` : ''}
</g>`;

  // Le nom, dans le ciel
  // Habemus Pompom : de temps en temps, la fumée blanche de la Sixtine annonce la nouvelle.
  // Toujours à droite de la cheminée, pour ne jamais passer sur la coupole.
  const smokeTop = 598 + drift * 60;
  const habemus = `<text class="caps habemus" x="${r1(Math.max(smokeTop, 598) + 14)}" y="110" font-size="11" letter-spacing="3" text-anchor="start" fill="${V.marble}">${ink.t('caps', 'HABEMVS POMPOM')}</text>`;

  const name = `<g class="title">
<text class="disp" x="40" y="74" font-size="46" letter-spacing="13" fill="${V.marble}">${ink.t('disp', 'OSMIVM')}</text>
<rect x="42" y="88" width="40" height=".9" fill="${V.gold}"/>
<text class="caps" x="42" y="110" font-size="11" letter-spacing="3" fill="${V.marble}" opacity=".9">${ink.t('caps', lang === 'la' ? 'PROGRAMMATOR · CIVITAS VATICANA' : 'DEVELOPER · VATICAN CITY')}</text>
</g>`;

  const defs = `
<clipPath id="frame"><rect width="${W}" height="${H}" rx="8"/></clipPath>
<clipPath id="groundClip"><rect x="0" y="${GROUND}" width="${W}" height="${SCENE - GROUND + 6}"/></clipPath>
<clipPath id="plaqueClip"><rect x="${B.x}" y="${B.y}" width="${B.w}" height="${B.h}" rx="3"/></clipPath>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="${GROUND}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${top}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>
<linearGradient id="ground" x1="0" y1="${GROUND}" x2="0" y2="${SCENE + 70}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${T.groundTop}"/><stop offset=".6" stop-color="${T.groundBottom}"/><stop offset="1" stop-color="${V.black}"/></linearGradient>
<linearGradient id="drum" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${T.stone}"/><stop offset="1" stop-color="${T.shade}"/></linearGradient>
<linearGradient id="cupola" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(T.dome, '#ffffff', 0.18)}"/><stop offset=".55" stop-color="${T.dome}"/><stop offset="1" stop-color="${T.domeShade}"/></linearGradient>
<linearGradient id="marble" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121216"/><stop offset="1" stop-color="#07070a"/></linearGradient>
<radialGradient id="sunGlow"><stop offset="0" stop-color="#fff6dc" stop-opacity="${veiled ? 0.25 : 0.55}"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></radialGradient>
<radialGradient id="moonGlow"><stop offset="0" stop-color="#f6f0de" stop-opacity=".25"/><stop offset="1" stop-color="#f6f0de" stop-opacity="0"/></radialGradient>
<radialGradient id="lampGlow"><stop offset="0" stop-color="#ffd28a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd28a" stop-opacity="0"/></radialGradient>
<radialGradient id="floodlight" cx=".5" cy="1" r=".6"><stop offset="0" stop-color="#ffcf7a" stop-opacity="${dark ? 0.22 : 0}"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${V.black}" stop-opacity="0"/><stop offset="1" stop-color="${V.black}"/></linearGradient>
<filter id="cloud" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="5"/></filter>
<filter id="haze" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="puff" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="1.6"/></filter>`;

  const style = `${await ink.css()}
.title text{paint-order:stroke;stroke:#000;stroke-opacity:${dark ? 0 : 0.18};stroke-width:3px}
.tw{animation:tw 4s ease-in-out infinite}
@keyframes tw{0%,100%{opacity:.25}50%{opacity:.95}}
.drift{animation:drift 200s linear infinite}
@keyframes drift{from{transform:translateX(calc(var(--from) - var(--x)))}to{transform:translateX(calc(var(--to) - var(--x)))}}
.drop{animation:drop .9s linear infinite}
@keyframes drop{from{transform:translate(0,0)}to{transform:translate(var(--slant),var(--fall))}}
.flake{animation:flake 11s linear infinite}
@keyframes flake{0%{transform:translate(0,0)}50%{transform:translate(calc(var(--slant) / 2 + 10px),calc(var(--fall) / 2))}100%{transform:translate(var(--slant),var(--fall))}}
.smoke{transform-box:fill-box;transform-origin:center;animation:smoke 9s ease-out infinite}
@keyframes smoke{0%{opacity:0;transform:translate(0,0) scale(.6)}12%{opacity:.75}100%{opacity:0;transform:translate(var(--sx),-95px) scale(3)}}
.sway{animation:sway 5s ease-in-out infinite alternate}
@keyframes sway{from{transform:rotate(calc(var(--a) * -1))}to{transform:rotate(var(--a))}}
.walk{animation:walk 100s linear infinite}
@keyframes walk{from{transform:translateX(var(--from))}to{transform:translateX(var(--to))}}
.bob{animation:bob .55s ease-in-out infinite alternate}
@keyframes bob{to{transform:translateY(-.6px)}}
.flock{animation:flock 34s linear infinite}
@keyframes flock{0%{transform:translate(-420px,30px)}50%{transform:translate(60px,-10px)}100%{transform:translate(620px,20px)}}
.bobb{animation:bobb 2.4s ease-in-out infinite alternate}
@keyframes bobb{to{transform:translateY(-4px)}}
.flap{transform-box:fill-box;transform-origin:center;animation:flap .32s ease-in-out infinite alternate}
@keyframes flap{to{transform:scaleY(-.7)}}
.jx{animation:jx 1.2s linear infinite}
@keyframes jx{to{transform:translateX(var(--dx))}}
.jy{animation:jy 1.2s infinite}
@keyframes jy{0%{transform:translateY(0);animation-timing-function:ease-out}45%{transform:translateY(-14px);animation-timing-function:ease-in}100%{transform:translateY(16px)}}
.veil{animation:veil .6s linear infinite}
@keyframes veil{to{stroke-dashoffset:-5}}
.lamp{animation:lamp 3s ease-in-out infinite}
@keyframes lamp{0%,100%{opacity:.85}50%{opacity:1}}
.win{animation:win 13s steps(1,end) infinite}
@keyframes win{0%,100%{opacity:.9}37%{opacity:.3}41%{opacity:.9}}
.flash{opacity:0;animation:flash 8s linear infinite 2s}
@keyframes flash{0%,90%,100%{opacity:0}91%{opacity:.6}92%{opacity:.1}93.5%{opacity:.5}95%{opacity:0}}
.bolt,.ebolt{animation:bolt 8s linear infinite 2s}
@keyframes bolt{0%,90%,96%,100%{opacity:0}91%,95%{opacity:1}}
.edrop path,.eflake path{animation:edrop 1s linear infinite}
.eflake path{animation-duration:2.4s}
@keyframes edrop{0%{opacity:0;transform:translateY(-3px)}30%{opacity:1}100%{opacity:0;transform:translateY(5px)}}
.fogl{animation:fogl 6s ease-in-out infinite alternate}
@keyframes fogl{from{transform:translateX(-3px)}to{transform:translateX(3px)}}
.spin{animation:spin 40s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.habemus{paint-order:stroke;stroke:#000;stroke-opacity:.35;stroke-width:2.5px;opacity:.9;animation:habemus 18s ease-in-out infinite}
@keyframes habemus{0%,45%{opacity:0;transform:translateY(8px)}55%,85%{opacity:.95;transform:translateY(0)}95%,100%{opacity:0;transform:translateY(-6px)}}
.mist{animation:mist 60s ease-in-out infinite alternate}
@keyframes mist{from{transform:translateX(-60px)}to{transform:translateX(60px)}}
${REDUCED}
@media (prefers-reduced-motion:reduce){.flash{opacity:0}.bolt,.ebolt{opacity:1}}`;

  const boltPath = 'M664 28l-9 30l7 3l-13 34l5 2l-9 30';
  const storm = kind === 'storm' ? `<g class="bolt"><path d="${boltPath}" stroke="#dfe4ff" stroke-width="6" fill="none" opacity=".35" filter="url(#puff)"/><path d="${boltPath}" stroke="#fffbe8" stroke-width="1.6" fill="none" stroke-linejoin="round"/></g><rect class="flash" width="${W}" height="${H}" fill="#eef0ff"/>` : '';
  const fogLayer = kind === 'fog' ? `<g filter="url(#haze)" fill="${dark ? '#2a2c33' : '#dad8d2'}"><rect class="mist" x="-100" y="190" width="${W + 200}" height="60" opacity=".55"/><rect class="mist" x="-100" y="260" width="${W + 200}" height="70" opacity=".7" style="animation-delay:-20s"/></g>` : '';

  return `${svgOpen(W, H, label)}
<defs>${defs}
<style>
${style}
</style>
</defs>
<g clip-path="url(#frame)">
<rect width="${W}" height="${H}" fill="${V.black}"/>
<rect width="${W}" height="${GROUND + 10}" fill="url(#sky)"/>
${dark && (kind === 'clear' || kind === 'none' || kind === 'partly') ? stars(kind === 'partly' ? 40 : 90) : ''}
${veiled ? `<g opacity=".3">${body}</g>` : body}
${storm}
${clouds(nClouds, cloudColor, cloudLight, heavy ? 0.95 : 0.85, windDur)}
${pine(44, 202, 1.05, T, sway, 0)}${pine(126, 218, 0.8, T, sway, 1.7)}${pine(790, 200, 1.05, T, sway, 0.9)}${pine(724, 222, 0.75, T, sway, 2.4)}
${smoke(drift, random(5))}
${habemus}
${palaces(T, dark, random(11))}
${basilica(T, hour, minute, dark)}
<rect x="250" y="180" width="330" height="${GROUND - 170}" fill="url(#floodlight)"/>
${square(T, dark)}
${colonnade(T)}
${lamps(dark)}
${obelisk(T)}
${fountain(322, T, random(31))}${fountain(508, T, random(32))}
${pilgrims(people, T, wet || kind === 'snow', random(19))}
${birds ? pigeons(T, random(23)) : ''}
${fogLayer}
<rect x="0" y="${SCENE - 20}" width="${W}" height="${H - SCENE + 20}" fill="url(#fade)"/>
${name}
${plaque}
${wet ? rain(kind === 'drizzle' ? 90 : 180, kind === 'drizzle' ? 6 : 11, kind === 'drizzle' ? 0.35 : 0.5, drift) : ''}
${kind === 'snow' ? snow(120, drift) : ''}
</g>
</svg>
`;
}

/** La place, passée à la palette noir, gris et or. */
export const sky = async (o) => grade(await skyRaw(o));

/** La place de maintenant, pour les deux langues. */
export async function skyNow(date = new Date()) {
  const { time, minute, offset } = romeClock(date);
  const { rise, set } = sunTimes(date, offset);
  const w = await weather();
  const common = { time, minute, rise, set, kind: kindOf(w?.code), temp: w?.temp ?? null, wind: w?.wind ?? 6, windDir: w?.windDir ?? 270, moon: moonPhase(date) };
  return { la: await sky({ lang: 'la', ...common }), en: await sky({ lang: 'en', ...common }), info: { ...common, code: w?.code } };
}

/** Toutes les variantes d'un coup, pour vérifier le dessin. */
async function gallery(dir) {
  const rise = 7.4;
  const set = 16.7;
  const cases = [
    [3, 2, 'clear', 4, 0.1, 5], [7.2, 12, 'partly', 6, 0.3, 8], [10, 20, 'clear', 12, 0.5, 4], [12.5, 30, 'overcast', 11, 0.5, 15],
    [14, 5, 'rain', 9, 0.5, 25], [16.4, 24, 'partly', 10, 0.6, 10], [17.2, 12, 'clear', 9, 0.75, 6], [21, 2, 'clear', 7, 0.5, 3],
    [22, 2, 'rain', 8, 0.9, 20], [23, 2, 'snow', -1, 0.25, 12], [9, 2, 'fog', 5, 0.5, 2], [19, 2, 'storm', 13, 0.6, 40], [0, 2, 'drizzle', 6, 0.97, 9],
  ];
  const rows = [];
  for (const [time, minute, kind, temp, moon, wind] of cases) {
    for (const lang of ['la', 'en']) {
      const name = `sky-${String(time).replace('.', '_')}-${kind}-${lang}.svg`;
      writeFileSync(join(dir, name), await sky({ lang, time, minute, rise, set, kind, temp, moon, wind, windDir: 200 }));
      rows.push(`<figure><img src="${name}" width="830"><figcaption>${time} h · ${kind} · ${lang}</figcaption></figure>`);
    }
  }
  writeFileSync(join(dir, 'sky-gallery.html'), `<!doctype html><meta charset="utf-8"><title>Caelum</title><style>body{background:#0d1117;color:#9c9584;font:13px sans-serif;margin:24px}figure{margin:0 0 18px}</style>${rows.join('\n')}`);
  console.log(`galerie : ${rows.length} vues dans ${dir}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = process.argv[2] ?? 'dist';
  mkdirSync(dir, { recursive: true });
  if (process.argv.includes('--gallery')) {
    await gallery(dir);
  } else {
    const { la, en, info } = await skyNow();
    writeFileSync(join(dir, 'sky-la.svg'), la);
    writeFileSync(join(dir, 'sky-en.svg'), en);
    console.log(`Vatican : ${info.time.toFixed(2)} h, lever ${info.rise.toFixed(2)}, coucher ${info.set.toFixed(2)}, ${info.kind} (${info.code ?? '—'}), ${info.temp ?? '—'}°, vent ${info.wind} km/h`);
  }
}
