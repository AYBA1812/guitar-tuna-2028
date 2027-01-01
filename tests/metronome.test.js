import test from 'node:test';
import assert from 'node:assert/strict';
import { ClickPlan, TapTempo } from '../js/metronome-core.js';
test('clicks stay exact for ten minutes, however they are collected', () => {
  const p = new ClickPlan({ bpm: 137, beats: 4, division: 3 }); p.start(1);
  const all = []; for (let t = 1; t < 601; t += 0.0253) all.push(...p.take(t));
  all.forEach((c, i) => { assert.ok(Math.abs(c.t - (1 + (i * 60) / 137 / 3)) < 1e-6); assert.equal(c.sub, i % 3); assert.equal(c.beat, Math.floor(i / 3) % 4); });
});
test('accents', () => {
  const p = new ClickPlan({ bpm: 120, beats: 6, division: 1 }); p.start(0);
  assert.deepEqual(p.take(2.9).map((c) => c.level), ['bar', 'beat', 'beat', 'bar', 'beat', 'beat']);
});
test('tap tempo', () => {
  const t = new TapTempo(); assert.equal(t.tap(0), null); t.tap(0.5); assert.equal(t.tap(1.0), 120);
  assert.equal(t.tap(9), null);
});
