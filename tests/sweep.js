import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch } from '../js/pitch.js';
import { midiToFreq, freqToMidi, fullName } from '../js/theory.js';
import { pluck } from './synth.js';

export const FRAME = 3072, HOP = 1024;
export function readings(sig, sr, from = 0.1) {
  const out = [];
  for (let i = Math.round(from * sr); i + FRAME <= sig.length; i += HOP) out.push(detectPitch(sig.subarray(i, i + FRAME), sr));
  return out;
}
export function sweep(name, opts, { maxCents, minRate }) {
  for (const sr of [44100, 48000]) test(`${name} @${sr}: every note D2 to E6`, () => {
    let ok = 0, all = 0, worst = 0; const bad = {};
    for (let m = 38; m <= 88; m++) {
      for (const p of readings(pluck(midiToFreq(m), { sr, dur: 0.6, seed: m, ...opts }), sr)) {
        all++;
        const c = p ? (freqToMidi(p.freq) - m) * 100 : NaN;
        if (Math.abs(c) < 50) { ok++; worst = Math.max(worst, Math.abs(c)); } else bad[fullName(m)] = Math.round(c);
      }
    }
    console.log(`  ${name}: ${(100 * ok / all).toFixed(1)}% right, worst ${worst.toFixed(1)} cents`, bad);
    assert.ok(ok / all >= minRate); assert.ok(worst <= maxCents);
  });
}
