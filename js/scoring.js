// Judges a performance against an exercise. No browser APIs.
import { freqToMidi } from './theory.js';
import { median, OnsetDetector, rms, dbOf } from './pitch.js';

const LEGATO = new Set(['h', 'p', 's']);
const NEAR = 0.6; // semitones
const FRAME_LAG = 0.045; // a pitch reading describes sound this long ago
const isHit = (m, target) => Math.abs(m - target) < NEAR || Math.abs(Math.abs(m - target) - 12) < NEAR; // an octave slip is the detector's fault, not the player's
const isBend = (m, target) => Math.abs(m - target) < 0.4;
const swing = (list) => (list.length < 6 ? 0 : 100 * (Math.max(...list) - Math.min(...list)));
const VIBRATO = 18; // cents, from lowest to highest

// A strum with a note missing or one too many may still be the right chord. With both, it is not.
export const strumVerdict = ({ verdict, missing, extra }) => (verdict === 'close' && missing.length && extra.length ? 'wrong' : verdict);

// 1 for on time, falling to 0. Errors in seconds.
export const timingPoints = (err) => { const a = Math.abs(err); return a <= 0.06 ? 1 : a <= 0.12 ? 0.7 : a <= 0.2 ? 0.35 : 0; };

// Finds picks even while the last note still rings, and even while the app clicks. A new pick
// shows up in the low band, or as fresh overtones in the middle band, which fade fastest.
// The app's click sits at 6.5 kHz, above both, and what still leaks through is recognised by
// being over 24 dB stronger up there.
export const CLICK_HZ = 6500;
export class PickFinder {
  constructor(sr, rise = 4) {
    this.low = [biquad(sr, 1200), biquad(sr, 1200)];
    this.mid = [biquad(sr, 2600), biquad(sr, 2600), biquad(sr, 900, true), biquad(sr, 900, true)];
    this.high = [biquad(sr, 4500, true), biquad(sr, 4500, true)];
    this.sr = sr;
    this.lowOnsets = new OnsetDetector(sr, { riseDb: 6, refractory: 0.1 });
    this.midOnsets = new OnsetDetector(sr, { riseDb: rise, refractory: 0.1 });
    this.last = -Infinity;
  }
  process(data, t, thresholdDb) {
    const run = (chain) => chain.reduce((x, f) => f(x), data);
    const high = run(this.high);
    const guitar = (band) => (o) => {
      const i = Math.round((o - t) * this.sr);
      return dbOf(rms(high, i, i + 128)) < dbOf(rms(band, i, i + 128)) + 24;
    };
    const low = run(this.low), mid = run(this.mid);
    const found = [...this.lowOnsets.process(low, t, thresholdDb).filter(guitar(low)), ...this.midOnsets.process(mid, t, thresholdDb - 12).filter(guitar(mid))];
    return found.sort((x, y) => x - y).filter((o) => {
      if (o - this.last < 0.1) return false;
      this.last = o;
      return true;
    });
  }
}
function biquad(sr, cutoff, high = false) {
  const w = (2 * Math.PI * cutoff) / sr, c = Math.cos(w), a = Math.sin(w) / Math.SQRT2, g = 1 + a;
  const b1 = (high ? -(1 + c) : 1 - c) / g, b0 = Math.abs(b1) / 2, a1 = (-2 * c) / g, a2 = (1 - a) / g;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (data) => data.map((x) => {
    const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  });
}

// Plays-along scoring. Event times `t` are audio-clock seconds; latency is the round trip.
export class Scorer {
  constructor(events, { latency, calibrated }) {
    Object.assign(this, { events, latency, calibrated });
    this.onsets = [];
    this.frames = [];
    this.strums = [];
    this.results = [];
  }
  onset(t) { this.onsets.push({ t: t - this.latency, used: false }); }
  frame(t, pitch) { if (pitch && pitch.clarity > 0.75) this.frames.push({ t: t - this.latency, m: freqToMidi(pitch.freq) }); }
  strum(verdict, t) { this.strums.push({ t: t - this.latency, verdict, used: false }); }

  judgeTime(i) {
    const e = this.events[i];
    const wait = e.chord ? 0.62 : e.tech === 'b' || e.tech === 'v' ? Math.max(0.5, Math.min(e.len, 1.2)) : 0.4;
    return e.t + wait + 0.22 + this.latency;
  }
  // Judges every event whose time has passed. Returns the newly judged indexes.
  update(now) {
    const fresh = [];
    while (this.results.length < this.events.length && now >= this.judgeTime(this.results.length)) {
      fresh.push(this.results.length);
      this.results.push(this.judge(this.results.length));
    }
    return fresh;
  }
  // The chord a strum at time t belongs to, or null if a single note is due then.
  chordAt(t) {
    const at = t - this.latency - (this.calibrated ? 0 : 0.08);
    let best = null;
    for (const e of this.events) if (!best || Math.abs(e.t - at) < Math.abs(best.t - at)) best = e;
    return best?.shape ?? best?.chord ?? null;
  }
  claim(list, t, reach) {
    let best = null;
    for (const o of list) if (!o.used && Math.abs(o.t - t) < reach && (!best || Math.abs(o.t - t) < Math.abs(best.t - t))) best = o;
    if (best) best.used = true;
    return best;
  }
  judge(i) {
    const e = this.events[i], prev = this.events[i - 1], next = this.events[i + 1];
    // Without a measured delay, allow more room: the whole performance may sit late.
    const late = this.calibrated ? 0 : 0.08;
    const gap = Math.min(prev ? e.t - prev.t : 9, next ? next.t - e.t : 9);
    const reach = Math.min(0.25, gap * 0.48);
    if (e.chord) {
      const s = this.claim(this.strums, e.t + late, reach + 0.03);
      return s ? { pitch: s.verdict !== 'wrong', err: s.t - e.t, tech: true, close: s.verdict === 'close' } : { pitch: false, err: null, silent: true };
    }
    const legato = LEGATO.has(e.tech);
    const on = legato ? null : this.claim(this.onsets, e.t + late, reach);
    const from = on ? on.t + 0.02 : e.t - (legato ? 0.12 : 0.05);
    // Stop at the next pick, or a right note after a wrong one would count for both.
    const after = on && this.onsets.find((o) => o.t > on.t + 0.08);
    const to = Math.min(next ? next.t + 0.12 : Infinity, e.t + Math.max(0.5, e.len) + 0.15, after ? after.t + 0.03 : Infinity);
    const heard = this.frames.filter((f) => f.t >= from && f.t <= to);
    const fits = e.tech === 'b' ? isBend : isHit;
    const hits = heard.filter((f) => fits(f.m, e.midi));
    const r = { pitch: hits.length >= 2, err: null, tech: true };
    if (!heard.length && !on) r.silent = true;
    if (!r.pitch && heard.length) r.heard = Math.round(median(heard.map((f) => f.m)));
    if (on) r.err = on.t - e.t;
    else if (r.pitch) {
      // No pick was heard. A repeated note that only rings on was not played again.
      if (!legato && prev && prev.midi === e.midi) return { pitch: false, err: null, silent: true };
      r.err = hits[0].t - FRAME_LAG - e.t;
    }
    if (e.tech === 'b') {
      const top = heard.length ? Math.max(...heard.map((f) => f.m).filter((m) => m < e.midi + 1.5)) : -Infinity;
      r.reached = Math.max(0, Math.min(e.rise + 1, top - (e.midi - e.rise)));
      const start = heard.filter((f) => Math.abs(f.m - (e.midi - e.rise)) < e.rise + 0.5);
      if (!r.pitch && start.length >= 2) { r.pitch = true; r.tech = false; r.heard = undefined; } // right fret, not bent far enough
    }
    if (e.tech === 'v' && r.pitch) r.tech = swing(hits.filter((f) => f.t > e.t + 0.35 && Math.abs(f.m - e.midi) < 1.2).map((f) => f.m)) >= VIBRATO;
    return r;
  }
  // Call when every event has been judged.
  summary() {
    const errs = this.results.filter((r) => r.pitch && r.err !== null).map((r) => r.err);
    const offset = errs.length ? median(errs) : 0;
    // With no measured delay, judge steadiness around the player's own average.
    const base = this.calibrated || errs.length < 4 ? 0 : offset;
    const n = this.results.length || 1;
    let notes = 0, time = 0, total = 0;
    for (const r of this.results) {
      r.points = r.pitch && r.err !== null ? timingPoints(r.err - base) : 0;
      r.place = r.points === 1 || r.err === null ? '' : r.err - base < 0 ? 'early' : 'late';
      if (r.pitch) notes++;
      time += r.points;
      total += r.pitch ? (0.5 + 0.5 * r.points) * (r.tech ? 1 : 0.6) * (r.close ? 0.8 : 1) : 0;
    }
    return { score: Math.round((100 * total) / n), notes: Math.round((100 * notes) / n), timing: Math.round((100 * time) / (notes || 1)), offsetMs: Math.round(offset * 1000), relative: !this.calibrated };
  }
}

// Wait-for-me: stays on each event until it has been played.
export class Waiter {
  constructor(events) {
    this.events = events;
    this.i = 0;
    this.begin();
  }
  begin() { this.picked = false; this.hits = 0; this.free = 0; this.shape = []; this.top = 0; }
  get done() { return this.i >= this.events.length; }
  next() { this.i++; this.begin(); return true; }
  onset() { this.picked = true; this.hits = 0; this.shape = []; return false; }
  strum(verdict) { return !this.done && !!this.events[this.i].chord && verdict !== 'wrong' ? this.next() : false; }
  // Returns true when the event has just been completed.
  frame(pitch) {
    const e = this.events[this.i];
    if (this.done || e.chord || !pitch || pitch.clarity < 0.75) return false;
    const m = freqToMidi(pitch.freq);
    if (e.tech === 'b' && m < e.midi + 1) this.top = Math.max(0, Math.max(this.top, m - (e.midi - e.rise)));
    if (!(e.tech === 'b' ? isBend : isHit)(m, e.midi)) { this.hits = this.free = 0; return false; }
    this.hits++;
    this.free++;
    if (e.tech === 'v') {
      this.shape.push(m);
      if (this.shape.length > 30) this.shape.shift();
      return this.shape.length > 14 && swing(this.shape.slice(5)) >= VIBRATO ? this.next() : false;
    }
    if (LEGATO.has(e.tech) || this.picked) return this.hits >= 2 ? this.next() : false;
    // No pick heard: accept it only if the note differs from the one before.
    const prev = this.events[this.i - 1];
    return this.free >= 5 && (!prev || prev.midi !== e.midi) ? this.next() : false;
  }
}
