import test from 'node:test';
import assert from 'node:assert/strict';
import { CHORDS, chordNotes, chroma, checkChord, closerChord, StrumListener, CHORD_WINDOW } from '../js/chords.js';
import { OnsetDetector, detectPitch } from '../js/pitch.js';
import { TUNINGS, noteName, midiToFreq } from '../js/theory.js';
import { strum } from './strum.js';
import { playedChord, pluckString } from '../js/pluck.js';
const S = TUNINGS.standard.strings, SR = 48000;
const hear = (id, o = {}, s = S) => chroma(strum(id, s, o).subarray(1440, 1440 + CHORD_WINDOW), SR);

test('every shape contains exactly the notes of its chord', () => {
  const want = { Em: 'EGB', E: 'EG♯B', Am: 'ACE', A: 'AC♯E', Dm: 'DFA', D: 'DF♯A', G: 'GBD', C: 'CEG', E7: 'EG♯BD', A7: 'AC♯EG', D7: 'DF♯AC', B7: 'BD♯F♯A', E5: 'EB', A5: 'AE', G5: 'GD', C5: 'CG', F: 'FAC', Bm: 'BDF♯' };
  const split = (x) => x.match(/[A-G]♯?/g).sort().join();
  for (const id of Object.keys(CHORDS)) assert.equal([...new Set(chordNotes(id, S).map((n) => noteName(n.midi)))].sort().join(), split(want[id]), id);
  for (const [id, c] of Object.entries(CHORDS)) c.frets.forEach((f, i) => assert.equal(f > 0, c.fingers[i] > 0, `${id} string ${6 - i}`));
});
test('clean strums: right chords pass, muted notes are named', () => {
  let n = 0, good = 0, mn = 0, found = 0;
  for (const id of Object.keys(CHORDS)) for (const seed of [1, 2]) {
    n++; if (checkChord(hear(id, { seed }), id, S).verdict === 'good') good++;
    const notes = chordNotes(id, S);
    for (const pc of new Set(notes.map((x) => x.midi % 12))) {
      const mute = notes.filter((x) => x.midi % 12 === pc).map((x) => x.string);
      mn++; if (checkChord(hear(id, { seed, mute }), id, S).missing.some((m) => m.strings.join() === mute.join())) found++;
    }
  }
  console.log(`  right chord accepted ${good}/${n}, muted note named ${found}/${mn}`);
  assert.ok(good / n > 0.93); assert.ok(found / mn > 0.9);
});
test('bright guitar sound: overtones are not taken for extra notes', () => {
  let n = 0, good = 0;
  for (const id of Object.keys(CHORDS)) for (const seed of [1, 2]) {
    const a = strum(id, S, { seed }), b = a.map((v, i) => v + 12 * (v - (a[i - 1] ?? 0)));
    n++; if (checkChord(chroma(b.subarray(1440, 1440 + CHORD_WINDOW), SR), id, S).verdict === 'good') good++;
  }
  console.log(`  bright: right chord accepted ${good}/${n}`);
  assert.ok(good / n > 0.9);
});
test('tells the two chords of a pair apart, also ½ step down', () => {
  const pairs = [['Em', 'Am'], ['C', 'G'], ['G', 'D'], ['D', 'A'], ['Am', 'C'], ['E', 'Em'], ['A', 'Am'], ['F', 'C'], ['E5', 'A5'], ['Em', 'G']];
  let n = 0, ok = 0, wrong = 0; const bad = [];
  for (const s of [S, TUNINGS.halfDown.strings]) for (const [a, b] of pairs) for (const id of [a, b]) for (const seed of [1, 2]) {
    const r = closerChord(hear(id, { seed }, s), a, b, s); n++;
    if (r === id) ok++; else { bad.push(`${id} of ${a}/${b}: ${r}`); if (r) wrong++; }
  }
  console.log(`  pairs ${ok}/${n} right, ${wrong} wrong`, bad);
  assert.ok(ok / n > 0.95); assert.equal(wrong, 0);
});
test('a chord outside the pair is usually not counted', () => {
  let n = 0, counted = 0;
  for (const [a, b, other] of [['Em', 'Am', 'D'], ['C', 'G', 'A'], ['G', 'D', 'F'], ['D', 'A', 'C'], ['E', 'A', 'G'], ['F', 'C', 'E'], ['Am', 'E', 'G'], ['Dm', 'C', 'A']]) for (const seed of [1, 2, 3]) { n++; if (closerChord(hear(other, { seed }), a, b, S)) counted++; }
  console.log(`  wrong chord counted ${counted}/${n}`);
  assert.ok(counted / n < 0.15);
});
test('one analysis per strum, at 1.5 changes a second', () => {
  const seq = ['Em', 'Am', 'Em', 'Am', 'Em', 'Am'], gap = 0.66, sig = new Float32Array(SR * 4.6);
  seq.forEach((id, k) => sig.set(strum(id, S, { seed: k + 1, dur: 0.6 }), Math.round((0.3 + k * gap) * SR)));
  const got = [];
  const l = new StrumListener(SR, OnsetDetector, (c) => got.push(closerChord(c, 'Em', 'Am', S)));
  for (let i = 0; i + 1024 <= sig.length; i += 1024) l.push(sig.subarray(i, i + 1024), i / SR, -50);
  assert.deepEqual(got, seq);
});
test('the chords the app plays: every string in tune, no stray notes', () => {
  for (const id of Object.keys(CHORDS)) {
    const notes = chordNotes(id, S);
    for (const n of notes) {
      const p = detectPitch(pluckString(midiToFreq(n.midi), 0.5, SR).subarray(9600, 9600 + 4096), SR);
      assert.ok(Math.abs(1200 * Math.log2(p.freq / midiToFreq(n.midi))) < 2, `${id} string ${n.string}`);
    }
    const a = playedChord(notes.map((n) => midiToFreq(n.midi)), 0.03, 2.5, SR);
    assert.ok(a.every((v) => Math.abs(v) <= 0.91), id);
    assert.deepEqual(checkChord(chroma(a.subarray(9600, 9600 + CHORD_WINDOW), SR), id, S).extra, [], id);
  }
});
