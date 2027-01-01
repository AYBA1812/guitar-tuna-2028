// Pitch detection (YIN), note tracking and pick-attack detection.
// Pure functions and classes: no browser APIs, so they can be tested in Node.
import { freqToMidi } from './theory.js';

const MIN_FREQ = 65; // below Drop D (73.4 Hz)
const MAX_FREQ = 1500; // above the 24th fret of the high E string (1318.5 Hz)
const MAX_APERIODICITY = 0.35;

export const dbOf = (linear) => 20 * Math.log10(Math.max(linear, 1e-7));

export function rms(buf, from = 0, to = buf.length) {
  let s = 0;
  for (let i = from; i < to; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / (to - from));
}

let cmnd = new Float32Array(0); // reused between calls to avoid garbage

// Fits a parabola through three points h apart. A wider h is less sensitive to noise.
function interpolateMin(a, i, h) {
  const l = a[i - h], c = a[i], r = a[i + h];
  const den = l - 2 * c + r;
  const shift = den > 0 ? (h * (l - r)) / (2 * den) : 0;
  return i + Math.max(-h, Math.min(h, shift));
}

// Returns { freq, clarity } or null. clarity is 0..1, where 1 is a perfectly periodic sound.
export function detectPitch(buf, sampleRate) {
  const tauMax = Math.ceil(sampleRate / MIN_FREQ);
  const tauMin = Math.floor(sampleRate / MAX_FREQ);
  const W = buf.length - tauMax - 1;
  if (W < tauMax) throw new Error('pitch buffer too short');
  if (cmnd.length < tauMax + 2) cmnd = new Float32Array(tauMax + 2);
  const d = cmnd;

  // YIN steps 2 and 3: difference function, normalised by its running mean.
  let running = 0;
  d[0] = 1;
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) {
      const x = buf[i] - buf[i + tau];
      sum += x * x;
    }
    running += sum;
    d[tau] = running > 0 ? (sum * tau) / running : 1;
  }

  // Step 4: first dip that is nearly as good as the best one. The threshold follows the
  // best dip so noisy or distorted notes do not fall to a lower octave.
  let best = Infinity;
  for (let t = tauMin; t <= tauMax; t++) if (d[t] < best) best = d[t];
  if (best > MAX_APERIODICITY) return null;
  const limit = Math.max(0.15, best + 0.07);
  let tau = tauMin;
  while (tau <= tauMax && d[tau] >= limit) tau++;
  // Take the bottom of the whole dip, not the first small jag that noise puts in its side.
  const dipEnd = Math.min(tauMax, Math.round(tau * 1.25));
  for (let t = tau; t <= dipEnd && d[t] < limit + 0.05; t++) if (d[t] < d[tau]) tau = t;
  if (tau <= tauMin || tau >= tauMax) return null;
  const aperiodicity = d[tau];

  // Step 5: interpolate. For high notes the period is only ~36 samples, so measure
  // across several periods to get a finer reading.
  const h = Math.max(1, Math.round(tau * 0.015));
  let period = interpolateMin(d, tau, Math.min(h, tauMax + 1 - tau));
  for (let k = 2; k <= 8 && period * k < tauMax - h - 2; k++) {
    const guess = Math.round(period * k);
    const reach = Math.max(2, Math.round(period * 0.1));
    let m = guess;
    for (let t = guess - reach; t <= Math.min(guess + reach, tauMax - h); t++) if (d[t] < d[m]) m = t;
    if (Math.abs(m - guess) >= reach || d[m] > limit + 0.1) break;
    period = interpolateMin(d, m, h) / k;
  }
  return { freq: sampleRate / period, clarity: 1 - aperiodicity };
}

// Finds the moment the pick hits a string: a sudden rise in level.
export class OnsetDetector {
  constructor(sampleRate, { riseDb = 9, refractory = 0.12 } = {}) {
    this.sr = sampleRate;
    this.block = 128;
    this.riseDb = riseDb;
    this.refractory = refractory;
    this.history = []; // dB of the last ~45 ms of blocks
    this.keep = Math.round((0.045 * sampleRate) / this.block);
    this.last = -Infinity;
  }
  // t is the time of data[0] in seconds. Returns an array of onset times.
  process(data, t, thresholdDb) {
    const out = [];
    for (let i = 0; i + this.block <= data.length; i += this.block) {
      const db = dbOf(rms(data, i, i + this.block));
      const time = t + i / this.sr;
      if (this.history.length === this.keep) {
        // Compare with the loudest recent block: a decaying low string wobbles
        // inside one cycle, and the quietest block would look like an attack.
        const before = Math.max(...this.history.slice(0, -4));
        if (db > thresholdDb && db > before + this.riseDb && time - this.last > this.refractory) {
          out.push(time);
          this.last = time;
        }
        this.history.shift();
      }
      this.history.push(db);
    }
    return out;
  }
}

// Turns a stream of pitch readings into stable notes. Strings left ringing make the detector
// slip by an octave (or an octave and a fifth, or two octaves), so such a leap needs a new
// pick or a much longer confirmation.
const SLIPS = [12, 19, 24];
const SLIP_FRAMES = 24; // about half a second
export class NoteTracker {
  constructor({ confirm = 4 } = {}) {
    this.confirm = confirm; // frames that must agree before a note counts
    this.reset();
  }
  reset() {
    this.candidate = null;
    this.count = 0;
    this.misses = 0;
    this.current = null;
    this.last = null; // last confirmed note
    this.attacked = false;
  }
  attack() {
    this.attacked = true;
    this.count = 0;
  }
  // pitch: {freq, clarity} or null. Returns { current, started } where started is
  // true on the single frame in which a new note is confirmed.
  push(pitch) {
    if (!pitch || pitch.clarity < 0.75) {
      if (++this.misses >= 4) {
        this.current = null;
        this.candidate = null;
        this.count = 0;
      }
      return { current: this.current, started: false };
    }
    this.misses = 0;
    const exact = freqToMidi(pitch.freq);
    const midi = Math.round(exact);
    if (midi === this.candidate) this.count++;
    else {
      this.candidate = midi;
      this.count = 1;
    }
    let started = false;
    const slip = !this.attacked && this.last !== null && SLIPS.includes(Math.abs(midi - this.last));
    if (this.count >= (slip ? SLIP_FRAMES : this.confirm) && (this.current?.midi !== midi || this.attacked)) {
      started = true;
      this.last = midi;
      this.attacked = false;
    }
    if (started || this.current?.midi === midi) {
      this.current = { midi, freq: pitch.freq, cents: (exact - midi) * 100, clarity: pitch.clarity };
    }
    return { current: this.current, started };
  }
}

export function median(list) {
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
