// Decides which string is sounding and how far off it is. No browser APIs, so it can be tested in Node.
import { freqToMidi } from './theory.js';
import { median } from './pitch.js';

export const IN_TUNE = 5; // cents
export const CLOSE = 20; // cents
export const HOLD = 0.5; // seconds in tune before a string counts as done

const KEEP = 5; // readings in the median filter (about 0.1 s)
const SETTLE = 4; // matching readings needed before anything is shown
const MAX_AUTO = 450; // cents; further than this from every string is not a string

export const levelOf = (cents) => (Math.abs(cents) <= IN_TUNE ? 'ok' : Math.abs(cents) <= CLOSE ? 'near' : 'off');

export class TunerLogic {
  constructor() { this.reset(); }
  reset() {
    this.recent = [];
    this.stable = false;
    this.jump = null;
    this.lastGood = -Infinity;
    this.tunedSince = null;
    this.string = null;
  }
  restart() { this.recent = []; this.stable = false; this.jump = null; }

  // frame: {t, pitch, onset}. strings: MIDI numbers, string 6 first. locked: index or null for Auto.
  // Returns { string, cents, done } or null when there is nothing trustworthy to show.
  push({ t, pitch, onset }, strings, locked) {
    if (!pitch || pitch.clarity < 0.8) {
      if (t - this.lastGood > 0.15) { this.restart(); this.tunedSince = null; }
      return null;
    }
    this.lastGood = t;
    const exact = freqToMidi(pitch.freq);
    if (onset) this.restart();

    // A sudden leap without a new pick is usually a misreading, and a leap of exactly one
    // octave nearly always is. Hold the old note until the new one proves itself.
    if (this.recent.length) {
      const leap = exact - median(this.recent);
      if (Math.abs(leap) > 0.8) {
        if (!this.jump || Math.abs(exact - this.jump.at) > 0.5) this.jump = { at: exact, t, n: 0 };
        this.jump.n++;
        const octave = Math.abs(Math.abs(leap) - 12) < 0.5;
        if (octave ? t - this.jump.t < 1 : this.jump.n < 5) return null;
        this.restart();
      } else this.jump = null;
    }

    this.recent.push(exact);
    if (this.recent.length > KEEP) this.recent.shift();
    if (!this.stable) {
      // Speech and room noise wander; a string holds still.
      if (this.recent.length < SETTLE || Math.max(...this.recent) - Math.min(...this.recent) > 0.35) return null;
      this.stable = true;
    }

    const now = median(this.recent);
    const string = locked ?? strings.reduce((b, m, i) => (Math.abs(now - m) < Math.abs(now - strings[b]) ? i : b), 0);
    const cents = Math.round((now - strings[string]) * 100);
    if (locked === null && Math.abs(cents) > MAX_AUTO) return null;
    if (string !== this.string) { this.string = string; this.tunedSince = null; }
    if (levelOf(cents) === 'ok') this.tunedSince ??= t;
    else this.tunedSince = null;
    return { string, cents, done: this.tunedSince !== null && t - this.tunedSince >= HOLD };
  }
}
