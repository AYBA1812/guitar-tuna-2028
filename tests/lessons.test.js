import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, EXERCISES, parseTab, selectBars } from '../js/lessons.js';
import { CHORDS } from '../js/chords.js';
import { Waiter } from '../js/scoring.js';
import { midiToFreq } from '../js/theory.js';
import { perform } from './play.js';
const S = [40, 45, 50, 55, 59, 64];
test('every lesson is complete and every exercise reads correctly', () => {
  for (const l of LESSONS) {
    assert.ok(l.steps.length >= 3 && l.mistakes.length >= 2 && l.exercises.length && l.diagram, l.id);
    for (const c of l.diagram.chords ?? []) assert.ok(CHORDS[c]);
  }
  for (const x of Object.values(EXERCISES)) {
    const m = parseTab(x, S);
    let before = null;
    for (const e of m.events) {
      for (const n of e.notes) assert.ok(n.fret >= 0 && n.fret <= 12);
      // Legato notes need a note before them on the same string, in the right direction.
      if ('hps'.includes(e.tech || '-')) assert.equal(before.notes[0].string, e.notes[0].string, x.id);
      if (e.tech === 'h') assert.ok(before.midi < e.midi, x.id);
      if (e.tech === 'p') assert.ok(before.midi > e.midi, x.id);
      before = e;
    }
    const part = selectBars(m, 2, 3);
    assert.equal(part.beats, 8);
    assert.equal(part.events[0].beat, 0);
  }
  // Bends are practised against the same note played normally just before.
  for (const id of ['bend-1', 'bend-2']) { const ev = parseTab(EXERCISES[id], S).events; ev.forEach((e, i) => e.tech === 'b' && assert.equal(ev[i - 1].midi, e.midi)); }
});
test('unbent bends and flat vibrato lose points', () => {
  const plain = (m) => ({ ...m, events: m.events.map((e) => ({ ...e, tech: '', rise: 0, midi: e.notes[0].midi })) });
  const bend = perform(EXERCISES['bend-2'], { change: plain }), vib = perform(EXERCISES['vibrato-1'], { change: plain });
  assert.ok(bend.results.filter((r) => !r.tech).length >= 4 && bend.score <= 82, `bend ${bend.score}`);
  assert.ok(vib.score <= 62, `vibrato ${vib.score}`);
});
test('wait for me moves on only when the right note is played', () => {
  const ev = parseTab({ unit: 1, tab: '3.5 3.5 3.h7 -' }, S).events;
  const w = new Waiter(ev), hear = (m, n = 6) => { let moved = 0; for (let i = 0; i < n; i++) moved += w.frame({ freq: midiToFreq(m), clarity: 0.95 }); return moved; };
  w.onset(); assert.equal(hear(62), 0); // wrong note
  w.onset(); assert.equal(hear(60), 1); // right, and only one step although it rings on
  assert.equal(hear(60, 40), 0); // the same note must be picked again
  w.onset(); assert.equal(hear(60), 1);
  assert.equal(hear(62), 1); // hammer-on, no pick needed
  assert.ok(w.done);
});
