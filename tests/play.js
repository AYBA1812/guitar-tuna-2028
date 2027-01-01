// Runs the real listening chain on samples, as the app does.
import { detectPitch, OnsetDetector, rms, dbOf } from '../js/pitch.js';
import { Scorer, strumVerdict, PickFinder, CLICK_HZ } from '../js/scoring.js';
import { parseTab } from '../js/lessons.js';
import { renderMusic } from '../js/music-render.js';
import { StrumListener, checkChord } from '../js/chords.js';
export const SR = 48000;
export function listen(sig, events, { latency = 0, calibrated = true, strings } = {}) {
  const sc = new Scorer(events, { latency, calibrated });
  const finder = new PickFinder(SR);
  const strum = new StrumListener(SR, OnsetDetector, (ch, t) => { const c = sc.chordAt(t); if (c) sc.strum(strumVerdict(checkChord(ch, c, strings)), t); });
  for (let i = 0; i + 1024 <= sig.length; i += 1024) {
    const data = sig.subarray(i, i + 1024), t = i / SR;
    const picks = finder.process(data, t, -50);
    picks.forEach((p) => sc.onset(p));
    strum.push(data, t, -50, picks.filter((o) => sc.chordAt(o)));
    const end = i + 1024;
    if (end >= 3072) { const b = sig.subarray(end - 3072, end); if (dbOf(rms(b, 1024)) > -50) sc.frame(end / SR, detectPitch(b, SR)); }
    sc.update(end / SR);
  }
  sc.update(1e9);
  return sc;
}
// Delay and click leakage, as a phone microphone would pick them up.
export function room(sig, { delay = 0, click = null, noise = 0.002, clickLevel = 0.2 } = {}) {
  const d = Math.round(delay * SR), out = new Float32Array(sig.length + d + SR / 2);
  out.set(sig, d);
  for (let i = 0; i < out.length; i++) out[i] = out[i] * 0.35 + noise * (((i * 7919) % 1000) / 1000 - 0.5);
  for (const t of click ?? []) for (let i = 0; i < 0.012 * SR; i++) { const k = Math.round((t + delay) * SR) + i; if (k < out.length) out[k] += clickLevel * Math.sin((2 * Math.PI * CLICK_HZ * i) / SR) * Math.sin((Math.PI * i) / (0.012 * SR)) ** 2; }
  return out;
}

// A more lifelike string than the app's own demo sound: high overtones die first.
const strings = new Map();
export function realString(freq, seconds, sr) {
  const n = Math.round(seconds * sr), known = strings.get(freq);
  if (known?.length >= n) return known.subarray(0, n);
  const out = new Float32Array(Math.max(n, 2 * sr));
  for (let h = 1; h <= 20 && freq * h < 9000; h++) {
    const life = (1.6 / (1 + h * h * 0.012 + h * 0.25)) * Math.sqrt(110 / freq) * sr;
    const a = (0.25 * Math.abs(Math.sin(Math.PI * h * 0.2))) / h ** 0.8, phase = h * h * 1.7;
    for (let i = 0; i < out.length; i++) out[i] += a * Math.sin((2 * Math.PI * freq * h * i) / sr + phase) * Math.exp(-i / life) * Math.min(1, i / 96);
  }
  strings.set(freq, out);
  return out.subarray(0, n);
}

// Plays one exercise to the scorer. change(music) can put in mistakes; shift(i) is a timing error in seconds.
export function perform(exercise, { shift, change = (m) => m, scoreLatency = 0.14, calibrated = true, clickLevel = 0.2, speed = 1, silent = false } = {}) {
  const S = [40, 45, 50, 55, 59, 64], lead = 0.5, spb = 60 / (exercise.bpm * speed);
  const music = parseTab(exercise, S);
  const events = music.events.map((e) => ({ ...e, t: lead + e.beat * spb, len: e.dur * spb }));
  const played = renderMusic(change(music), spb, SR, shift, realString), sig = new Float32Array(played.length + lead * SR);
  if (!silent) sig.set(played, lead * SR);
  const click = Array.from({ length: music.beats }, (_, k) => lead + k * spb);
  const scorer = listen(room(sig, { delay: 0.14, click, clickLevel }), events, { latency: scoreLatency, calibrated, strings: S });
  return { ...scorer.summary(), results: scorer.results, scorer };
}
