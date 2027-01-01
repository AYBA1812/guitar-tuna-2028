import test from 'node:test';
import assert from 'node:assert/strict';
import { makeChirp, findTemplate, agree, delaysFromBeats } from '../js/latency.js';
import { rng } from './synth.js';
test('finds a quiet chirp in noise, with an echo', () => {
  const sr = 48000, c = makeChirp(sr), r = rng(5), s = new Float32Array(sr).map(() => 0.01 * r());
  const at = Math.round(0.143 * sr);
  for (let i = 0; i < c.length; i++) { s[at + i] += 0.03 * c[i]; s[at + 700 + i] += 0.015 * c[i]; }
  const m = findTemplate(s, c, 0, 28800);
  assert.ok(Math.abs(m.index - at) <= 1); assert.ok(m.score > 0.5);
});
test('noise alone scores low', () => {
  const r = rng(9), s = new Float32Array(48000).map(() => 0.05 * r());
  assert.ok(findTemplate(s, makeChirp(48000), 0, 28800).score < 0.25);
});
test('agree ignores an outlier and rejects disagreement', () => {
  assert.equal(agree([0.1, 0.101, 0.1, 0.4, 0.1], 4, 10).ms, 100);
  assert.equal(agree([0.1, 0.2, 0.3, 0.4], 3, 10), null);
});
test('pairs picks with beats', () => {
  const d = delaysFromBeats([1.12, 1.87, 3.4], [1, 1.75, 2.5, 3.25]);
  assert.equal(d.length, 3); d.slice(0, 2).forEach((x) => assert.ok(Math.abs(x - 0.12) < 1e-9));
});
