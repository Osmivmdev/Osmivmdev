// Fait entendre le plain-chant du bandeau : les mêmes neumes, chantés par une voix douce
// (quelques harmoniques, un léger vibrato) dans la réverbération d'une église.
// Rien n'est publié : c'est pour écouter en local.
//
// Usage : node tools/cantus-audio.mjs [fichier.wav]

import { writeFileSync } from 'node:fs';
import { melody } from './bands.mjs';

const RATE = 44100;
// Hauteurs de la portée, clé d'ut sur la deuxième ligne : fa sol la si do ré mi fa
const FREQ = [174.61, 196.0, 220.0, 246.94, 261.63, 293.66, 329.63, 349.23];

/** La suite des notes : [hauteur, durée] ; un silence après chaque barre. */
function notes() {
  const { groups, bars } = melody();
  const rests = new Set(bars.map((b) => b.after));
  const out = [];
  groups.forEach((g, i) => {
    const last = i === groups.length - 1;
    if (g.kind === 'punctum') out.push([g.notes[0], last ? 1.6 : 0.62]);
    else g.notes.forEach((p, k) => out.push([p, last && k === 1 ? 1.6 : 0.4]));
    if (rests.has(i)) {
      out[out.length - 1][1] += 0.35;
      out.push([null, 0.45]);
    }
  });
  return out;
}

function sing(seq) {
  const total = seq.reduce((t, [, d]) => t + d, 0) + 4;
  const buf = new Float32Array(Math.ceil(total * RATE));
  const harmonics = [1, 0.5, 0.28, 0.16, 0.09, 0.05];
  let t0 = 0.3;
  for (const [p, d] of seq) {
    if (p !== null) {
      const f = FREQ[p];
      const start = Math.floor(t0 * RATE);
      const len = Math.floor((d + 0.12) * RATE); // un léger legato
      for (let i = 0; i < len; i++) {
        const t = i / RATE;
        const env = Math.min(1, t / 0.07) * Math.min(1, (d + 0.12 - t) / 0.16);
        const vib = 1 + 0.0035 * Math.sin(2 * Math.PI * 5.2 * t) * Math.min(1, t / 0.3);
        let v = 0;
        harmonics.forEach((a, h) => (v += a * Math.sin(2 * Math.PI * f * (h + 1) * vib * t)));
        buf[start + i] += 0.22 * env * v;
      }
    }
    t0 += d;
  }
  return buf;
}

/** Réverbération de Schroeder : quatre filtres en peigne, deux passe-tout. */
function church(dry) {
  const comb = (input, ms, g) => {
    const n = Math.floor((ms / 1000) * RATE);
    const out = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) out[i] = input[i] + (i >= n ? g * out[i - n] : 0);
    return out;
  };
  const allpass = (input, ms, g) => {
    const n = Math.floor((ms / 1000) * RATE);
    const out = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) out[i] = -g * input[i] + (i >= n ? input[i - n] + g * out[i - n] : 0);
    return out;
  };
  const combs = [[49.7, 0.84], [57.1, 0.83], [61.1, 0.82], [67.3, 0.81]].map(([ms, g]) => comb(dry, ms, g));
  let wet = new Float32Array(dry.length);
  for (const c of combs) for (let i = 0; i < wet.length; i++) wet[i] += c[i] / combs.length;
  wet = allpass(allpass(wet, 5, 0.7), 1.7, 0.7);
  const mix = new Float32Array(dry.length);
  let peak = 0;
  for (let i = 0; i < mix.length; i++) {
    mix[i] = 0.62 * dry[i] + 0.5 * wet[i];
    peak = Math.max(peak, Math.abs(mix[i]));
  }
  for (let i = 0; i < mix.length; i++) mix[i] = (mix[i] / peak) * 0.85;
  return mix;
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const file = process.argv[2] ?? 'dist/cantus.wav';
const seq = notes();
writeFileSync(file, wav(church(sing(seq))));
const names = ['fa', 'sol', 'la', 'si', 'do', 'ré', 'mi', 'fa'];
console.log(`${file} : ${seq.filter(([p]) => p !== null).length} notes, ${seq.reduce((t, [, d]) => t + d, 0).toFixed(1)} s`);
console.log(seq.map(([p]) => (p === null ? '|' : names[p])).join(' '));
