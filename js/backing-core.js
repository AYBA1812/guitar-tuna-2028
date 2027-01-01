// Backing bands: what is played when, and the sounds, all made in code. No browser APIs.
import { pluckString } from './pluck.js';
import { midiToFreq } from './theory.js';

// Each letter is one step; x = play, o = quiet. Chords: [semitones above the key, quality].
const QUALITY = { 7: [0, 4, 7, 10], maj: [0, 4, 7, 12], m: [0, 3, 7, 12], m7: [0, 3, 7, 10], 5: [0, 7, 12] };
const SUFFIX = { 7: '7', maj: '', m: 'm', m7: 'm7', 5: '5' };
export const STYLES = {
  blues: { name: 'Blues', bpm: 80, key: 9, steps: 12, drive: 2,
    form: [[0, 7], [5, 7], [0, 7], [0, 7], [5, 7], [5, 7], [0, 7], [0, 7], [7, 7], [5, 7], [0, 7], [7, 7]],
    kick: 'x.....x....o', snare: '...x.....x..', hat: 'x.ox.ox.ox.o', chord: 'x....x......', chordSteps: 2,
    bass: [[0, 0], [3, 4], [6, 7], [9, 9]], bassSteps: 3 },
  rock: { name: 'Rock', bpm: 110, key: 9, steps: 16, drive: 8,
    form: [[0, 'm'], [8, 'maj'], [3, 'maj'], [10, 'maj']],
    kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.', chord: 'x.....x.........', chordSteps: 6,
    bass: [0, 2, 4, 6, 8, 10, 12, 14].map((s) => [s, 0]), bassSteps: 2 },
  metal: { name: 'Metal', bpm: 120, key: 4, steps: 16, drive: 30, power: true,
    form: [[0, 5], [0, 5], [8, 5], [10, 5]],
    kick: 'x.xxx.xxx.xxx.xx', snare: '....x.......x...', hat: 'x...x...x...x...', chord: 'x.xxx.xxx.xxx.x.', chordSteps: 1,
    bass: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14].map((s) => [s, 0]), bassSteps: 1 },
  funk: { name: 'Funk', bpm: 96, key: 4, steps: 16, drive: 0,
    form: [[0, 'm7'], [0, 'm7'], [5, 7], [0, 'm7']],
    kick: 'x..x......x.....', snare: '....x..o.o..x...', hat: 'xoxoxoxoxoxoxoxo', chord: '..x..x....x..x..', chordSteps: 1,
    bass: [[0, 0], [3, 0], [6, 12], [10, 10], [14, 7]], bassSteps: 2 },
};
export const chordLabel = ([up, quality], key, name) => name(key + up) + SUFFIX[quality];
// Lowest note of this pitch class that is at least `low`.
const place = (pc, low) => low + ((((pc - low) % 12) + 12) % 12);

export class BackingPlan {
  constructor(style, key, bpm) { Object.assign(this, { style: STYLES[style], key, bpm }); }
  start(t) { this.next = t; this.step = 0; this.bar = 0; this.count = 0; }
  // Everything that sounds before `until`. A new tempo or key counts from the next step.
  take(until) {
    const out = [], { style } = this;
    while (this.next < until) {
      const t = this.next, len = 240 / this.bpm / style.steps, s = this.step;
      if (this.count < 4) { // four clicks to count in
        out.push({ t, part: 'count', level: 0.7, count: this.count });
        this.count++;
        this.next += 60 / this.bpm;
        continue;
      }
      const [up, quality] = style.form[this.bar], root = this.key + up;
      if (s === 0) out.push({ t, part: 'bar', bar: this.bar });
      for (const part of ['kick', 'snare', 'hat']) if (style[part][s] !== '.') out.push({ t, part, level: style[part][s] === 'x' ? 1 : 0.35 });
      if (style.chord[s] === 'x') {
        const base = place(root, style.power ? 40 : 45);
        out.push({ t, part: 'chord', midis: QUALITY[quality].map((i) => base + i), dur: len * style.chordSteps, level: 1 });
      }
      const low = style.bass.find(([at]) => at === s);
      if (low) out.push({ t, part: 'bass', midis: [place(root, 33) + low[1]], dur: len * style.bassSteps, level: 1 });
      this.next += len;
      if (++this.step >= style.steps) { this.step = 0; this.bar = (this.bar + 1) % style.form.length; }
    }
    return out;
  }
}

const normal = (a, top) => { let p = 0; for (const v of a) p = Math.max(p, Math.abs(v)); return p ? a.map((v) => (v / p) * top) : a; };
const make = (sr, seconds, f) => Float32Array.from({ length: Math.round(sr * seconds) }, (_, i) => f(i / sr));
export function drum(part, sr) {
  const noise = () => Math.random() * 2 - 1;
  if (part === 'kick') { let ph = 0; return normal(make(sr, 0.28, (t) => { ph += (2 * Math.PI * (48 + 130 * Math.exp(-t * 32))) / sr; return Math.sin(ph) * Math.exp(-t * 13) + 0.25 * noise() * Math.exp(-t * 400); }), 0.9); }
  if (part === 'snare') return normal(make(sr, 0.2, (t) => noise() * Math.exp(-t * 22) + 0.7 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 28)), 0.6);
  let before = 0; // hat: noise with the low end taken away
  return normal(make(sr, 0.06, (t) => { const n = noise(), v = n - before; before = n; return v * Math.exp(-t * 75); }), 0.28);
}
// One or more strings together, with optional distortion.
export function guitar(midis, seconds, sr, drive) {
  const out = new Float32Array(Math.round(sr * seconds));
  midis.forEach((m) => pluckString(midiToFreq(m), seconds, sr).forEach((v, i) => { out[i] += v; }));
  const clean = normal(out, 1);
  if (!drive) return clean.map((v) => v * 0.8);
  let a = 0, b = 0; // a soft speaker: rolls off the fizz of the distortion
  const k = 1 - Math.exp((-2 * Math.PI * 3200) / sr);
  return normal(clean.map((v) => { a += k * (Math.tanh(v * drive) - a); b += k * (a - b); return b; }), 0.8);
}
