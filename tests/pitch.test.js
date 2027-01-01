import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch, OnsetDetector, NoteTracker } from '../js/pitch.js';
import { midiToFreq, positionsFor, noteName, fullName } from '../js/theory.js';
import { pluck, rng } from './synth.js';
import { FRAME, HOP, readings } from './sweep.js';


test('noise alone gives no note', () => {
  const r = rng(3), sig = new Float32Array(48000).map(() => 0.1 * r());
  assert.equal(readings(sig, 48000).filter(Boolean).length, 0);
});
test('tracker reports each note once, and again when re-picked', () => {
  const sr = 48000, sig = new Float32Array(sr * 3);
  [45, 45, 48].forEach((m, k) => sig.set(pluck(midiToFreq(m), { sr, dur: 1, noise: 0.002 }), k * sr));
  const od = new OnsetDetector(sr), nt = new NoteTracker(), got = [], onsets = [];
  for (let i = FRAME; i + HOP <= sig.length; i += HOP) {
    const on = od.process(sig.subarray(i, i + HOP), i / sr, -50); onsets.push(...on);
    if (on.length) nt.attack();
    const r = nt.push(detectPitch(sig.subarray(i + HOP - FRAME, i + HOP), sr));
    if (r.started) got.push(r.current.midi);
  }
  assert.deepEqual(got, [45, 45, 48]);
  assert.equal(onsets.length, 2); // the first attack is before the detector starts
  onsets.forEach((t, k) => assert.ok(Math.abs(t - (k + 1)) < 0.01, `onset ${t}`));
});
test('held low notes do not cause false attacks', () => {
  for (let m = 38; m < 60; m++) {
    const sig = pluck(midiToFreq(m), { dur: 2, noise: 0.002, seed: m }), od = new OnsetDetector(48000);
    assert.equal(od.process(sig, 0, -50).filter((t) => t > 0.1).length, 0, fullName(m));
  }
});
test('positions and names', () => {
  assert.deepEqual(positionsFor(64, 'standard', 24).map((p) => p.string + ':' + p.fret), ['6:24', '5:19', '4:14', '3:9', '2:5', '1:0']);
  assert.equal(noteName(39, true), 'E♭'); assert.equal(fullName(40), 'E2');
});
