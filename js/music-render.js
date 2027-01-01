// Plays an exercise into samples, techniques included. No browser APIs.
import { pluckString } from './pluck.js';
import { midiToFreq } from './theory.js';

const LEGATO = 'hps';

// spb: seconds per beat. shift(i): optional timing error in seconds, used by the tests.
// voice: the string sound.
export function renderMusic(music, spb, sr, shift = () => 0, voice = pluckString) {
  const out = new Float32Array(Math.ceil((music.beats * spb + 1) * sr));
  const { events } = music;
  const add = (from, count, freq, rate, level, fade) => {
    const src = voice(freq, (count / sr) * 1.35 + 0.1, sr);
    let pos = 0;
    for (let i = 0; i < count && from + i < out.length; i++) {
      const k = Math.floor(pos);
      if (k + 1 >= src.length) break;
      const tail = Math.min(1, (count - i) / (0.02 * sr));
      if (from + i >= 0) out[from + i] += (src[k] + (src[k + 1] - src[k]) * (pos - k)) * level * tail * fade(i / sr);
      pos += rate(i / sr);
    }
  };
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    const start = e.beat * spb + shift(i);
    if (e.chord) {
      e.notes.forEach((n, k) => add(Math.round((start + k * 0.01) * sr), Math.round(e.dur * spb * sr), midiToFreq(n.midi), () => 1, 0.45, () => 1));
      continue;
    }
    // A picked note and the legato notes that follow it are one sounding string.
    const chain = [{ at: 0, midi: e.notes[0].midi, e }];
    let length = e.dur * spb;
    while (events[i + 1] && events[i + 1].tech && LEGATO.includes(events[i + 1].tech) && events[i + 1].notes[0].string === e.notes[0].string) {
      const n = events[++i];
      chain.push({ at: n.beat * spb + shift(i) - start, midi: n.midi, e: n });
      length = n.beat * spb + shift(i) - start + n.dur * spb;
    }
    const base = chain[0].midi;
    const semis = (t) => {
      let k = chain.length - 1;
      while (k > 0 && t < chain[k].at) k--;
      const c = chain[k], into = t - c.at;
      let s = c.midi - base;
      const next = chain[k + 1];
      if (next?.e.tech === 's') s += (next.midi - c.midi) * Math.max(0, 1 - (next.at - t) / 0.08);
      if (c.e.tech === 'b') s += c.e.rise * Math.min(1, Math.max(0, (into - 0.1) / 0.25));
      if (c.e.tech === 'v') s += into > 0.3 ? 0.35 * Math.sin(2 * Math.PI * 5 * (into - 0.3)) : 0;
      return s;
    };
    add(Math.round(start * sr), Math.round(length * sr), midiToFreq(base), (t) => 2 ** (semis(t) / 12), 0.9, e.mute ? (t) => Math.exp(-t * 11) : () => 1);
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  return peak ? out.map((v) => (v / peak) * 0.9) : out;
}
