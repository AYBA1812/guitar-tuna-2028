// Chord shapes, and chord recognition from sound. No browser APIs.
import { noteName } from './theory.js';
import { dbOf } from './pitch.js';

// frets and fingers run from string 6 (thickest) to string 1. null = do not play.
const shape = (name, group, frets, fingers, barre = null) => ({
  name, group, barre,
  frets: [...frets].map((c) => (c === 'x' ? null : Number(c))),
  fingers: [...fingers].map(Number),
});
export const CHORDS = {
  Em: shape('E minor', 'Open', '022000', '023000'),
  E: shape('E major', 'Open', '022100', '023100'),
  Am: shape('A minor', 'Open', 'x02210', '002310'),
  A: shape('A major', 'Open', 'x02220', '001230'),
  Dm: shape('D minor', 'Open', 'xx0231', '000231'),
  D: shape('D major', 'Open', 'xx0232', '000132'),
  G: shape('G major', 'Open', '320003', '210003'),
  C: shape('C major', 'Open', 'x32010', '032010'),
  E7: shape('E seventh', 'Seventh', '020100', '020100'),
  A7: shape('A seventh', 'Seventh', 'x02020', '002030'),
  D7: shape('D seventh', 'Seventh', 'xx0212', '000213'),
  B7: shape('B seventh', 'Seventh', 'x21202', '021304'),
  E5: shape('E power chord', 'Power', '022xxx', '012000'),
  A5: shape('A power chord', 'Power', 'x022xx', '001200'),
  G5: shape('G power chord', 'Power', '355xxx', '134000'),
  C5: shape('C power chord', 'Power', 'x355xx', '013400'),
  F: shape('F major', 'Barre', '133211', '134211', { fret: 1, from: 6, to: 1 }),
  Bm: shape('B minor', 'Barre', 'x24432', '013421', { fret: 2, from: 5, to: 1 }),
};
// id: a name from CHORDS, or a shape of the same form (imported tabs have their own).
export const chordNotes = (id, strings) => (typeof id === 'string' ? CHORDS[id] : id).frets
  .map((f, i) => (f === null ? null : { string: 6 - i, fret: f, midi: strings[i] + f }))
  .filter(Boolean);

const SIZE = 16384; // samples per analysis, about a third of a second
export const CHORD_WINDOW = SIZE;
const LOW = 38, HIGH = 78; // notes considered
const TOP = HIGH + 36; // highest semitone that holds their overtones
const HARMONICS = 20; // electric guitars are bright: fewer, and high overtones pass for extra notes

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = (-2 * Math.PI) / len;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(step * k), wi = Math.sin(step * k);
      for (let i = k; i < n; i += len) {
        const j = i + half;
        const xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr;
        re[j] = re[i] - xr; im[j] = im[i] - xi;
        re[i] += xr; im[i] += xi;
      }
    }
  }
}

// Every note the analysis considers, as the semitones its overtones land on.
const ATOMS = [];
for (let m = LOW; m <= HIGH; m++) {
  ATOMS.push(Array.from({ length: HARMONICS }, (_, h) => [m + Math.round(12 * Math.log2(h + 1)), 0.86 ** h]).filter(([s]) => s <= TOP));
}

// Returns strength (0..1) for each of the 12 pitch classes. Overtones are explained away
// first: a plain chroma would hear a G♯ inside every low E.
export function chroma(samples, sampleRate) {
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
  const from = samples.length - SIZE;
  for (let i = 0; i < SIZE; i++) re[i] = samples[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  fft(re, im);
  const mag = (k) => Math.hypot(re[k], im[k]);
  const seen = new Float64Array(TOP + 1);
  const last = Math.min(SIZE / 2 - 2, Math.ceil((4200 * SIZE) / sampleRate));
  let a = mag(1), b = mag(2);
  for (let k = 2; k < last; k++) {
    const c = mag(k + 1);
    if (b > a && b >= c) {
      const shift = (c - a) / (2 * (2 * b - a - c) || 1);
      const s = Math.round(69 + 12 * Math.log2(((k + shift) * sampleRate) / SIZE / 440));
      if (s >= LOW && s <= TOP) seen[s] = Math.max(seen[s], b);
    }
    a = b; b = c;
  }
  const peak = Math.max(...seen);
  if (!peak) return new Float64Array(12);
  for (let s = 0; s <= TOP; s++) seen[s] = seen[s] / peak > 0.006 ? Math.sqrt(seen[s] / peak) : 0;

  // Non-negative fit of the notes to the spectrum (multiplicative updates).
  const w = new Float64Array(ATOMS.length).fill(0.3);
  const fit = new Float64Array(TOP + 1);
  for (let round = 0; round < 80; round++) {
    fit.fill(1e-9);
    ATOMS.forEach((atom, i) => { for (const [s, g] of atom) fit[s] += w[i] * g; });
    ATOMS.forEach((atom, i) => {
      let up = 0, down = 0.08; // the constant favours few notes over many
      for (const [s, g] of atom) { up += g * seen[s]; down += g * fit[s]; }
      w[i] *= up / down;
    });
  }
  const out = new Float64Array(12);
  w.forEach((v, i) => { const pc = (LOW + i) % 12; out[pc] = Math.max(out[pc], v); });
  const max = Math.max(...out);
  return max ? out.map((v) => v / max) : out;
}

// Set between measured groups: in test strums nothing that sounded scored below 0.38, and
// 160 of 162 muted notes scored below 0.30.
const MISSING = 0.32, EXTRA = 0.55;
const LEAK = 0.35; // notes that are not played still show up to about this much

// How well a chroma fits a chord: presence of its notes, minus what does not belong.
export function similarity(ch, id, strings) {
  const want = new Set(chordNotes(id, strings).map((n) => n.midi % 12));
  let inside = 0, outside = 0;
  ch.forEach((v, pc) => { if (want.has(pc)) inside += Math.min(1, v / 0.6); else outside += Math.max(0, v - LEAK); });
  return inside / want.size - outside / 2;
}

// Compares a strum with the expected chord.
export function checkChord(ch, id, strings, flats) {
  const notes = chordNotes(id, strings);
  const classes = [...new Set(notes.map((n) => n.midi % 12))];
  const missing = classes.filter((pc) => ch[pc] < MISSING)
    .map((pc) => ({ name: noteName(pc, flats), strings: notes.filter((n) => n.midi % 12 === pc).map((n) => n.string) }));
  const extra = [...ch.keys()].filter((pc) => !classes.includes(pc) && ch[pc] > EXTRA).map((pc) => noteName(pc, flats));
  const verdict = missing.length === 0 && extra.length === 0 ? 'good' : missing.length * 2 >= classes.length || extra.length > 2 ? 'wrong' : 'close';
  return { verdict, missing, extra };
}

// Which of two chords does this sound more like? null when it fits neither.
export function closerChord(ch, a, b, strings) {
  const sa = similarity(ch, a, strings), sb = similarity(ch, b, strings);
  if (Math.max(sa, sb) < 0.75 || Math.abs(sa - sb) < 0.08) return null;
  return sa > sb ? a : b;
}

// Listens to microphone chunks and hands over one analysis per strum.
export class StrumListener {
  constructor(sampleRate, OnsetDetector, onstrum) {
    this.sr = sampleRate;
    this.onsets = new OnsetDetector(sampleRate, { riseDb: 6, refractory: 0.15 });
    this.ring = new Float32Array(SIZE);
    this.due = null;
    this.onstrum = onstrum;
  }
  // picks: onset times found elsewhere, if the caller already has them
  push(data, t, thresholdDb, picks = null) {
    this.ring.copyWithin(0, data.length);
    this.ring.set(data, SIZE - data.length);
    const end = t + data.length / this.sr;
    const hit = (picks ?? this.onsets.process(data, t, thresholdDb))[0];
    if (hit !== undefined && this.due === null) this.due = hit + 0.03 + SIZE / this.sr; // just after the pick noise
    if (this.due !== null && end >= this.due) {
      const at = this.due - SIZE / this.sr - 0.03;
      this.due = null;
      let s = 0;
      for (const v of this.ring) s += v * v;
      if (dbOf(Math.sqrt(s / SIZE)) > thresholdDb) this.onstrum(chroma(this.ring, this.sr), at);
    }
  }
}
