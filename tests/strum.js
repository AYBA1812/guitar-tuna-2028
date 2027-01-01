import { pluck, rng } from './synth.js';
import { chordNotes } from '../js/chords.js';
import { midiToFreq } from '../js/theory.js';
// Strums a chord; mute: strings left silent; detune: cents for each string, like a real guitar.
export function strum(id, strings, { mute = [], seed = 1, dur = 0.6, sr = 48000, drive = 0, noise = 0.002 } = {}) {
  const out = new Float32Array(Math.round(dur * sr)), r = rng(seed + 99);
  chordNotes(id, strings).filter((n) => !mute.includes(n.string)).forEach((n, k) => {
    const off = ((seed * 37 + n.string * 53) % 31) - 15;
    const a = pluck(midiToFreq(n.midi) * 2 ** (off / 1200), { dur, sr, amp: 0.1, micLowCut: 180, seed: seed * 7 + n.string, pickPos: 0.12 + 0.03 * (seed % 5) });
    const at = Math.round(k * 0.008 * sr), lvl = 0.75 + 0.25 * (((seed * 13 + n.string * 7) % 10) / 10);
    for (let i = 0; at + i < out.length; i++) out[at + i] += a[i] * lvl;
  });
  for (let i = 0; i < out.length; i++) out[i] = (drive ? 0.3 * Math.tanh(out[i] * drive) : out[i]) + (noise / 2) * r();
  return out;
}
