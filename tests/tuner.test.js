// The 54 required cases: 6 strings x 3 tunings x in tune / 20 flat / 20 sharp, in Auto and manual.
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch, OnsetDetector } from '../js/pitch.js';
import { TunerLogic, levelOf } from '../js/tuner-logic.js';
import { TUNINGS, midiToFreq, noteName } from '../js/theory.js';
import { pluck, rng } from './synth.js';

const SR = 48000, FRAME = 3072, HOP = 1024;
function frames(sig) {
  const od = new OnsetDetector(SR), out = [];
  for (let i = FRAME; i <= sig.length; i += HOP) {
    out.push({ t: i / SR, pitch: detectPitch(sig.subarray(i - FRAME, i), SR), onset: od.process(sig.subarray(i - HOP, i), (i - HOP) / SR, -50).length > 0 });
  }
  return out;
}
const sine = (f) => new Float32Array(SR).map((_, i) => 0.2 * Math.sin((2 * Math.PI * f * i) / SR));
const SOUNDS = { 'pure tone': sine, 'string, weak bass and noise': (f) => pluck(f, { dur: 1, micLowCut: 180, noise: 0.003 }) };

for (const [sound, make] of Object.entries(SOUNDS)) for (const [id, tn] of Object.entries(TUNINGS)) {
  test(`${tn.label}, ${sound}`, () => {
    const rows = [];
    tn.strings.forEach((midi, i) => {
      const got = [0, -20, 20].map((off) => {
        const fr = frames(make(midiToFreq(midi) * 2 ** (off / 1200)));
        let shown;
        for (const locked of [null, i]) {
          const logic = new TunerLogic();
          const r = fr.map((f) => logic.push(f, tn.strings, locked)).filter(Boolean);
          const why = `string ${6 - i} ${off} ${locked === null ? 'auto' : 'manual'}`;
          assert.ok(r.length > 30, why);
          for (const x of r) { // every single reading, not just the last
            assert.equal(x.string, i, why);
            assert.ok(Math.abs(x.cents - off) <= 4, `${why}: ${x.cents}`);
          }
          assert.equal(r.some((x) => x.done), off === 0, why);
          if (off === 0) assert.ok(r.every((x) => levelOf(x.cents) === 'ok'), why);
          shown = r.at(-1).cents;
        }
        return String(shown).padStart(4);
      });
      rows.push(`${6 - i} ${noteName(midi, tn.flats).padEnd(2)} ${midiToFreq(midi).toFixed(2).padStart(7)} Hz  ${got.join('  ')}`);
    });
    console.log(`${tn.label} | ${sound} | in tune, 20 flat, 20 sharp\n${rows.join('\n')}`);
  });
}
test('noise, speech-like wobble and far-away notes show nothing', () => {
  const r = rng(4), S = TUNINGS.standard.strings;
  const shows = (sig) => { const l = new TunerLogic(); return frames(sig).filter((f) => l.push(f, S, null)).length; };
  assert.equal(shows(new Float32Array(SR).map(() => 0.1 * r())), 0);
  let ph = 0;
  assert.equal(shows(new Float32Array(SR).map((_, i) => 0.2 * Math.sin((ph += (2 * Math.PI * 150 * 2 ** (0.25 * Math.sin((2 * Math.PI * 3 * i) / SR))) / SR)))), 0);
  assert.equal(shows(sine(900)), 0);
});
test('a false octave leap is held back, a real new pick is not', () => {
  const S = TUNINGS.dropD.strings, l = new TunerLogic();
  const at = (k, freq, onset = false) => l.push({ t: k * 0.021, pitch: { freq, clarity: 0.95 }, onset }, S, null);
  for (let k = 0; k < 20; k++) at(k, 73.42);
  for (let k = 20; k < 50; k++) assert.equal(at(k, 146.83), null);
  assert.equal(at(50, 73.42).string, 0);
  for (let k = 51; k < 55; k++) at(k, 146.83, k === 51);
  assert.equal(at(55, 146.83).string, 2);
});
test('string changes without a clear pick are still followed', () => {
  const S = TUNINGS.standard.strings, l = new TunerLogic();
  for (let k = 0; k < 20; k++) l.push({ t: k * 0.021, pitch: { freq: 82.41, clarity: 0.95 } }, S, null);
  let r;
  for (let k = 20; k < 30; k++) r = l.push({ t: k * 0.021, pitch: { freq: 110, clarity: 0.95 } }, S, null);
  assert.equal(r.string, 1);
});
