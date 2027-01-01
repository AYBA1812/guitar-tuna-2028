import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES } from '../js/lessons.js';
import { chordNotes } from '../js/chords.js';
import { perform } from './play.js';
// Shared out over four files so they run side by side.
const ids = Object.keys(EXERCISES).filter((_, i) => i % 4 === 3);
// Every third event wrong: notes three frets too high, chords swapped.
const wrong = (m) => ({ ...m, events: m.events.map((e, i) => {
  if (i % 3 !== 1) return e;
  if (e.chord) { const c = ['Em', 'E5', 'G5'].includes(e.chord) ? 'F' : 'B7'; return { ...e, chord: c, notes: chordNotes(c, [40, 45, 50, 55, 59, 64]) }; }
  const midi = e.notes[0].midi + 3;
  return { ...e, tech: '', rise: 0, midi, notes: [{ ...e.notes[0], midi }] };
}) });
test('this part has exercises', () => assert.ok(ids.length >= 4));
for (const id of ids) test(`play-along: ${id}`, () => {
  const x = EXERCISES[id];
  const clean = perform(x);
  const fast = perform(x, { speed: 1.2, clickLevel: 0.6 });
  const late = perform(x, { shift: (i) => (i % 4 === 1 ? 0.15 : 0) });
  const unmeasured = perform(x, { scoreLatency: 0.05, calibrated: false });
  const bad = perform(x, { change: wrong });
  const none = perform(x, { silent: true });
  const share = 100 * (1 - clean.results.filter((_, i) => i % 3 === 1).length / clean.results.length);
  console.log(`  ${id}: perfect ${clean.score}, fast with loud click ${fast.score}, some late ${late.score}, delay not measured ${unmeasured.score}, every third wrong ${bad.notes} (should be ${Math.round(share)}), silence ${none.score}`);
  assert.ok(clean.score >= 97 && fast.score >= 90 && unmeasured.score >= 95, 'good playing scores high');
  assert.ok(late.score <= clean.score - 4, 'late notes cost points');
  assert.ok(bad.notes <= share + 12, 'wrong notes are noticed');
  assert.equal(none.score, 0);
});
