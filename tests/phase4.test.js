import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS } from '../js/songs.js';
import { EXERCISES, parseTab } from '../js/lessons.js';
import { importTab } from '../js/tab-import.js';
import { STYLES, BackingPlan, drum, guitar, chordLabel } from '../js/backing-core.js';
import { GAMES, question } from '../js/game-core.js';
import { makePlan, progress, addDays, dayOf } from '../js/plan.js';
import { noteName } from '../js/theory.js';
import { detectPitch } from '../js/pitch.js';
const S = [40, 45, 50, 55, 59, 64];
const show = (m) => m.events.map((e) => `${e.beat}:${e.chord ?? `${e.notes[0].string}.${e.tech}${e.notes[0].fret}${e.rise ? `+${e.rise}` : ''}`}`).join(' ');

test('tab import: notes, rhythm, techniques, chords', () => {
  const lick = `My riff
e|-----------------|-----------------|
B|---------5-------|-8p5-------------|
G|-5-h-7-------7b9-|-----7~--5-------|
D|-----------------|-------------7---|
A|-----------------|-----------------|
E|-----------------|-----------------|
some words`.replace('5-h-7', '5h7--');
  const m = importTab(lick, S);
  assert.equal(m.bars, 2);
  assert.equal(show(m), '0:3.5 0.5:3.h7 2:2.5 3:3.b7+2 4:2.8 4.5:2.p5 5:3.v7 6:3.5 7:4.7');
  const chords = importTab(`e|-0-------|
B|-0---3---|
G|-0---2---|
D|-2---0---|
A|-2-------|
E|-0-----3-|`, S);
  assert.equal(chords.events[0].chord, 'Em');
  assert.equal(chords.events[1].chord, 'D5'); // open D, A and D
  assert.equal(chords.events.length, 3);
  const two = importTab(['e|--------|', 'B|--------|', 'G|-12--9-|', 'D|-12--9-|', 'A|-10--7-|', 'E|--------|'].join('\n'), S);
  assert.deepEqual(two.events.map((e) => [e.chord, e.notes[0].fret]), [['G5', 10], ['E5', 7]]);
  assert.equal(importTab(lick, S, 'even').events[3].beat, 1.5);
  for (const [bad, why] of [['hello', /No tab/], ['e|-----|\nB|--3--|', /6 lines/], [Array(6).fill('|-------|').join('\n'), /no fret/]]) assert.throws(() => importTab(bad, S), why);
  // Techniques that cannot sound without a pick become plain notes
  assert.equal(show(importTab(['|-----|', '|--h5-|', '|-3---|', '|-----|', '|-----|', '|-----|'].join('\n'), S)).includes('h'), false);
});
test('tab import survives odd text', () => {
  let seed = 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, set = '--------0123579|hpb/\\~x()^r';
  for (let k = 0; k < 2000; k++) {
    const text = Array.from({ length: 6 }, () => '|---' + Array.from({ length: 20 }, () => set[Math.floor(r() * set.length)]).join('')).join('\n');
    let m; try { m = importTab(text, S, k % 2 ? 'even' : 'spacing'); } catch (e) { assert.match(e.message, /tab|lines|bars/); continue; }
    m.events.forEach((e, i) => { assert.ok(e.dur > 0 && e.beat >= 0 && e.beat < m.beats && e.notes.every((n) => n.fret <= 24)); if (i) assert.ok(e.beat > m.events[i - 1].beat); });
  }
});
test('songs read correctly and are playable', () => {
  for (const s of SONGS) {
    const m = parseTab(s, S);
    assert.ok(m.bars >= 8, s.id);
    m.events.forEach((e, i) => { if ('hps'.includes(e.tech || '-')) assert.equal(m.events[i - 1].notes[0].string, e.notes[0].string); });
  }
});
test('backing tracks keep time, stay in key and loop', () => {
  for (const [id, style] of Object.entries(STYLES)) {
    for (const p of ['kick', 'snare', 'hat', 'chord']) assert.equal(style[p].length, style.steps, `${id} ${p}`);
    const plan = new BackingPlan(id, style.key, 120), out = [];
    plan.start(1);
    for (let t = 1; t < 62; t += 0.03) out.push(...plan.take(t));
    const bars = out.filter((e) => e.part === 'bar');
    assert.equal(bars[0].t, 3); // after four counts at 120 BPM
    bars.forEach((b, i) => { assert.ok(Math.abs(b.t - 3 - i * 2) < 1e-6); assert.equal(b.bar, i % style.form.length); });
    for (const e of out) if (e.part === 'bass') assert.ok(e.midis[0] >= 33 && e.midis[0] <= 57);
  }
  const names = STYLES.blues.form.map((c) => chordLabel(c, 9, noteName)).join(' ');
  assert.equal(names, 'A7 D7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7');
  for (const p of ['kick', 'snare', 'hat']) assert.ok(drum(p, 48000).every((v) => Math.abs(v) <= 0.91));
  for (const drive of [0, 2, 30]) { const p = detectPitch(guitar([45], 0.6, 48000, drive).subarray(9600, 9600 + 4096), 48000); assert.ok(Math.abs(1200 * Math.log2(p.freq / 110)) < 5, `drive ${drive}`); }
});
test('game questions always have exactly one right answer', () => {
  let seed = 9; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const game of Object.keys(GAMES)) for (const level of ['easy', 'hard']) {
    let last = null; const seen = new Set();
    for (let i = 0; i < 400; i++) {
      const q = question(game, level, S, false, r, last);
      assert.notEqual(q.key, last?.key);
      if (q.options) { assert.equal(q.options.filter((o) => o === q.answer).length, 1); assert.equal(new Set(q.options).size, q.options.length); }
      if (q.string) assert.equal(noteName(S[6 - q.string] + q.fret), noteName(q.midi));
      seen.add(q.answer); last = q;
    }
    assert.ok(seen.size >= 2);
  }
});
test('plan: always 30 minutes, adapts, and stays put during the day', () => {
  const at = (day, type, data) => ({ date: new Date(`${day}T15:00:00`).toISOString(), type, data });
  const play = (day, id, score, speed = 80) => at(day, 'play', { mode: 'play', full: true, id, score, speed });
  const today = '2027-03-10', check = (p) => { assert.equal(p.reduce((a, i) => a + i.minutes, 0), 30); const t = p.filter((i) => i.target).map((i) => i.target); assert.equal(new Set(t).size, t.length); };
  const first = makePlan([], today);
  check(first);
  assert.equal(first.find((i) => i.id === 'weak').target, 'open-1');
  const log = [play('2027-03-08', 'open-1', 90, 100), play('2027-03-08', 'power-1', 72), play('2027-03-09', 'hammer-1', 41), at('2027-03-09', 'chord-changes', { pair: 'Am-Em', count: 12 })];
  const plan = makePlan(log, today);
  check(plan);
  assert.equal(plan.find((i) => i.id === 'weak').target, 'hammer-1');
  assert.match(plan.find((i) => i.id === 'weak').why, /41%/);
  assert.equal(plan.find((i) => i.id === 'next').target, 'alt-1');
  const later = makePlan([...log, play(today, 'hammer-1', 95, 120)], today);
  assert.deepEqual(later.map((i) => i.target), plan.map((i) => i.target));
  assert.ok(later.find((i) => i.id === 'weak').done && !plan.find((i) => i.id === 'weak').done);
  // A year of practice: every exercise comes up
  const long = []; const seen = new Set();
  for (let d = 0, day = '2027-01-01'; d < 120; d++, day = addDays(day, 1)) { const p = makePlan(long, day); check(p); for (const i of p) { if (i.kind === 'play') { seen.add(i.target); long.push(play(day, i.target, 88, 100)); } if (i.kind === 'chords') long.push(at(day, 'chord-changes', { pair: i.target, count: 31 })); } }
  for (const id of Object.keys(EXERCISES)) assert.ok(seen.has(id), id);
});
test('progress: streak, history and best speeds', () => {
  const e = (day, score, speed) => ({ date: new Date(`${day}T20:00:00`).toISOString(), type: 'play', data: { mode: 'play', full: true, id: 'alt-1', score, speed } });
  const log = [e('2027-03-01', 90, 80), e('2027-03-07', 60, 120), e('2027-03-08', 86, 100), e('2027-03-09', 88, 90), { date: 'broken', type: 'setup' }, { date: new Date().toISOString(), type: 'play' }];
  const p = progress(log.slice(0, 5), '2027-03-10');
  assert.deepEqual([p.streak, p.longest, p.rounds, p.speeds[0].speed, p.history.at(-2).score, p.history.at(-1).score], [3, 3, 4, 100, 88, null]);
  assert.equal(progress(log.slice(0, 4), '2027-03-11').streak, 0);
  assert.doesNotThrow(() => { progress(log, dayOf(new Date())); makePlan(log, dayOf(new Date())); });
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
});
