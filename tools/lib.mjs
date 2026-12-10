// Outils communs aux dessins du profil : couleurs, polices, texte enrichi.
// Chaque SVG est autonome (polices et images intégrées en data URI) : GitHub l'affiche
// comme une image, sans rien charger d'autre.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36';

// ── Couleurs : celles de l'avatar, noir, marbre, or ──
export const V = {
  black: '#0a0a0b',
  panel: '#111113',
  marble: '#e6e6e9',
  stone: '#a2a2a8',
  dim: '#6e6e74',
  faint: '#3a3a3f',
  gold: '#e0b84c',
  goldHi: '#f5d77e',
  goldLo: '#a07e2a',
};

// ── Étalonnage : noir, gris, et le jaune doré pour seul accent ──

/** Les couleurs qui donnent de la lumière : elles deviennent or. Toutes les autres, gris. */
const LIGHTS = new Set([
  // or et lumières de la place
  '#d8b45e', '#f4dd9b', '#8f6e2a', '#f2c674', '#e7b75e', '#f0c26a', '#f6d08a', '#c89a52', '#ffd28a', '#ffe2a2', '#ffcf7a',
  // soleil, lune, horizon de l'aube et du soir
  '#fffaf0', '#ffe1b3', '#fff6dc', '#f4eedd', '#f1ead8', '#f6f0de', '#f1b285', '#f4a75c', '#ff9e5e',
  // flammes, braises, mosaïque d'or
  '#ffd27a', '#ffae3a', '#fff4cc', '#ffc06a', '#ff9a4a', '#ffb35c', '#fff1c4', '#f6e0a2', '#f3dc9a', '#d6b25e', '#977638', '#ffd590',
]);
const KEEP = new Set([V.gold, V.goldHi, V.goldLo].map((c) => c.toLowerCase()));
const GOLD_RAMP = [[0, '#17130a'], [0.25, '#5a4716'], [0.45, '#a07e2a'], [0.62, '#e0b84c'], [0.8, '#f5d77e'], [1, '#fff6dc']];

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
function goldAt(y) {
  for (let i = 1; i < GOLD_RAMP.length; i++) {
    const [y1, c1] = GOLD_RAMP[i];
    const [y0, c0] = GOLD_RAMP[i - 1];
    if (y <= y1) {
      const t = (y - y0) / (y1 - y0);
      const a = rgb(c0);
      const b = rgb(c1);
      return `#${a.map((v, k) => hex2((v + (b[k] - v) * t) * 255)).join('')}`;
    }
  }
  return GOLD_RAMP.at(-1)[1];
}

/** Repasse un SVG à la palette : chaque couleur devient un gris de même clarté, ou un or si c'est une lumière. */
export function grade(svg) {
  return svg.replace(/#[0-9a-fA-F]{6}\b/g, (c) => {
    const k = c.toLowerCase();
    if (KEEP.has(k)) return c;
    const [r, g, b] = rgb(k);
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (LIGHTS.has(k)) return goldAt(y);
    const v = y * 255;
    return `#${hex2(v)}${hex2(v)}${hex2(v + 2)}`;
  });
}

// ── Faces de police ──
const FACES = {
  disp: { family: 'Cormorant Garamond', weight: 300 },
  caps: { family: 'Cormorant Garamond', weight: 600 },
  body: { family: 'EB Garamond', weight: 400 },
  it: { family: 'EB Garamond', weight: 400, italic: true },
  unc: { family: 'Uncial Antiqua', weight: 400 },
};

const fontCache = new Map();

/** Police Google réduite aux seuls caractères donnés, en data URI woff2. */
async function fetchFont({ family, weight, italic }, chars) {
  const axis = italic ? `ital,wght@1,${weight}` : `wght@${weight}`;
  const url = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}:${axis}&text=${encodeURIComponent(chars)}`;
  if (fontCache.has(url)) return fontCache.get(url);
  const css = await (await fetch(url, { headers: { 'user-agent': UA } })).text();
  const src = css.match(/url\((https:[^)]+)\)/)?.[1];
  if (!src) throw new Error(`police introuvable : ${family} ${weight}${italic ? ' italique' : ''}`);
  const data = `data:font/woff2;base64,${Buffer.from(await (await fetch(src)).arrayBuffer()).toString('base64')}`;
  fontCache.set(url, data);
  return data;
}

/**
 * Encrier : note les caractères écrits dans chaque face, puis produit les @font-face
 * réduits à ces caractères. `ink.t('caps', 'DE ME')` renvoie le texte échappé.
 * Appeler css() après avoir écrit tout le texte.
 */
export class Ink {
  constructor() {
    this.used = new Map();
  }
  t(face, text) {
    if (!FACES[face]) throw new Error(`face inconnue : ${face}`);
    const set = this.used.get(face) ?? new Set();
    for (const ch of text) set.add(ch);
    this.used.set(face, set);
    return esc(text);
  }
  async css() {
    const faces = [];
    const classes = [];
    for (const [face, set] of this.used) {
      const f = FACES[face];
      classes.push(`.${face}{font-family:F${face},Garamond,'Times New Roman',serif;font-weight:${f.weight};font-style:${f.italic ? 'italic' : 'normal'};font-variant-numeric:lining-nums}`);
      try {
        const src = await fetchFont(f, [...set].sort().join(''));
        faces.push(`@font-face{font-family:F${face};src:url(${src}) format('woff2');font-weight:${f.weight};font-style:${f.italic ? 'italic' : 'normal'}}`);
      } catch (e) {
        console.warn(`  ⚠ ${e.message} : police de secours`);
      }
    }
    return [...faces, ...classes].join('\n');
  }
}

/** Texte enrichi en tspans : *mot* → petites capitales d'or, _mot_ → italique. */
export function rich(ink, text, base = 'body') {
  return text
    .split(/(\*[^*]+\*|_[^_]+_)/)
    .filter(Boolean)
    .map((part) => {
      if (part.startsWith('*')) return `<tspan class="caps" font-size=".86em" letter-spacing=".09em" fill="${V.gold}">${ink.t('caps', part.slice(1, -1).toUpperCase())}</tspan>`;
      if (part.startsWith('_')) return `<tspan class="it">${ink.t('it', part.slice(1, -1))}</tspan>`;
      return `<tspan class="${base}">${ink.t(base, part)}</tspan>`;
    })
    .join('');
}

// ── Petits utilitaires ──
export const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const r1 = (n) => Math.round(n * 10) / 10;
export const plain = (t) => t.replace(/[*_]/g, '');

/** Hasard reproductible. */
export function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Chiffres romains ; 0 → N (nulla, comme chez Bède). */
export function roman(n) {
  const k = Math.round(n);
  if (k === 0) return 'N';
  const sign = k < 0 ? '−' : '';
  let v = Math.abs(k);
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '';
  for (const [k2, r] of map) while (v >= k2) (s += r), (v -= k2);
  return sign + s;
}

/** Mélange de deux couleurs #rrggbb. */
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, t) => `#${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;

/** Ce qui ne doit pas bouger quand le visiteur réduit les animations. */
export const REDUCED = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';

export const svgOpen = (W, H, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">`;
