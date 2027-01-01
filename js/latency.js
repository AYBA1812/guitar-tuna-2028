// Latency measurement maths. No browser APIs.
import { median } from './pitch.js';

// A short rising chirp: easy to find in a noisy recording.
export function makeChirp(sampleRate, seconds = 0.03, f0 = 1200, f1 = 4500) {
  const n = Math.round(sampleRate * seconds);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const phase = 2 * Math.PI * (f0 * t + ((f1 - f0) * t * t) / (2 * seconds));
    out[i] = Math.sin(phase) * 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  }
  return out;
}

// Best match of template in signal[from, to). Returns { index, score }, score 0..1.
export function findTemplate(signal, template, from, to) {
  const n = template.length;
  to = Math.min(to, signal.length - n);
  let eT = 0;
  for (const v of template) eT += v * v;
  let eS = 0;
  for (let i = 0; i < n; i++) eS += signal[from + i] ** 2;
  let index = -1, score = 0;
  for (let s = from; s < to; s++) {
    let dot = 0;
    for (let i = 0; i < n; i++) dot += signal[s + i] * template[i];
    const c = Math.abs(dot) / Math.sqrt(eT * Math.max(eS, 1e-9));
    if (c > score) { score = c; index = s; }
    eS += signal[s + n] ** 2 - signal[s] ** 2;
  }
  return { index, score };
}

// Combines several measurements (seconds). Returns { ms, spreadMs } or null if they disagree.
export function agree(values, minCount, maxSpreadMs) {
  if (values.length < minCount) return null;
  const m = median(values);
  const close = values.filter((v) => Math.abs(v - m) * 1000 <= maxSpreadMs);
  if (close.length < minCount) return null;
  const mid = median(close);
  return { ms: Math.round(mid * 1000), spreadMs: Math.round(Math.max(...close.map((v) => Math.abs(v - mid))) * 1000) };
}

// Pairs each pick attack with the beat it belongs to and returns the delays in seconds.
export function delaysFromBeats(onsets, beats, early = 0.1, late = 0.5) {
  const out = [];
  for (const b of beats) {
    const o = onsets.find((t) => t >= b - early && t < b + late);
    if (o !== undefined) out.push(o - b);
  }
  return out;
}
