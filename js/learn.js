// Lesson list and lesson pages.
import { settings, getLog } from './store.js';
import { TUNINGS, noteName } from './theory.js';
import { CHORDS } from './chords.js';
import { LESSONS, EXERCISES, parseTab } from './lessons.js';
import { chordBox, chordTab } from './diagrams.js';
import { fretboard } from './fretboard.js';
import { preview } from './tabview.js';
import { el, svg } from './dom.js';
import * as play from './play.js';

// Exercises are written for standard string spacing. Drop D uses standard, with a note on screen.
export const lessonTuning = () => TUNINGS[settings.tuning === 'halfDown' ? 'halfDown' : 'standard'];

// Best full performance for each exercise: highest score, then highest speed.
export async function bestScores() {
  const best = {};
  for (const { type, data } of await getLog().catch(() => [])) {
    if (type !== 'play' || !data?.full || !Object.hasOwn(EXERCISES, data.id) || !Number.isFinite(data.score) || !Number.isFinite(data.speed)) continue;
    const b = best[data.id];
    if (!b || data.score > b.score || (data.score === b.score && data.speed > b.speed)) best[data.id] = { score: data.score, speed: data.speed };
    if (data.score >= 85 && data.speed >= 100) best[data.id].done = true;
    if (b?.done) best[data.id].done = true;
  }
  return best;
}

export function mount(root, path) {
  const lesson = LESSONS.find((l) => l.id === path[0]);
  const exercise = lesson?.exercises.find((e) => e.id === path[1]);
  if (exercise) return play.mount(root, lesson, exercise, lessonTuning());
  let gone = false;
  const fill = lesson ? showLesson(root, lesson) : showList(root);
  bestScores().then((best) => { if (!gone) fill(best); });
  return () => { gone = true; };
}

function showList(root) {
  const marks = new Map();
  root.append(el('div', { class: 'learn' },
    [...new Set(LESSONS.map((l) => l.group))].flatMap((g) => [el('h2', {}, g),
      el('div', { class: 'lesson-list' }, LESSONS.filter((l) => l.group === g).map((l) => {
        const mark = el('em');
        marks.set(l, mark);
        return el('a', { class: 'lesson-link', href: `#learn/${l.id}` }, el('span', {}, el('b', {}, l.title), el('small', {}, l.short)), mark);
      }))])));
  return (best) => marks.forEach((mark, l) => {
    const done = l.exercises.filter((e) => best[e.id]?.done).length, tried = l.exercises.filter((e) => best[e.id]);
    if (done === l.exercises.length) { mark.textContent = '✓ Done'; mark.className = 'done'; }
    else if (tried.length) mark.textContent = `${Math.max(...tried.map((e) => best[e.id].score))}%`;
  });
}

function showLesson(root, lesson) {
  const { strings, flats } = lessonTuning();
  const names = strings.map((m) => noteName(m, flats));
  const marks = {};
  root.append(el('div', { class: 'learn' },
    el('a', { class: 'back', href: '#learn' }, '‹ All lessons'),
    el('h2', {}, lesson.title),
    settings.tuning === 'dropD' ? el('p', { class: 'hint' }, 'Lessons need standard tuning. Tune string 6 back up to E.') : null,
    el('div', { class: 'figure' }, figure(lesson, names)),
    el('h3', {}, 'How to play it'), el('ol', {}, lesson.steps.map((t) => el('li', {}, t))),
    el('h3', {}, 'Common mistakes'), el('ul', {}, lesson.mistakes.map((t) => el('li', {}, t))),
    lesson.exercises.map((e) => el('section', { class: 'card exercise' },
      el('div', { class: 'top' }, el('h3', {}, e.title), marks[e.id] = el('span', { class: 'hint' }, `${e.bpm} BPM`)),
      preview(el, parseTab(e, strings), names, `Tab of ${e.title}, first bars`),
      el('a', { class: 'button', href: `#learn/${lesson.id}/${e.id}` }, 'Practise this')))));
  return (best) => lesson.exercises.forEach((e) => {
    const b = best[e.id];
    if (b) marks[e.id].textContent = `${b.done ? '✓ ' : ''}Best ${b.score}% at ${Math.round((e.bpm * b.speed) / 100)} of ${e.bpm} BPM`;
  });
}

function figure({ diagram }, names) {
  const { hand } = settings;
  if (diagram.chords) return el('div', { class: 'chord-row' }, diagram.chords.map((id) => el('div', { class: 'chord-card' }, chordBox(CHORDS[id], id, hand), chordTab(CHORDS[id], names, false))));
  if (diagram.palm) return palm(hand);
  const { from, to, dots, arrow, bend } = diagram.neck;
  const neck = fretboard(from, to, names, hand);
  neck.show(dots.map((d) => ({ ...d, label: String(d.finger) })));
  if (arrow) neck.arrow(arrow);
  if (bend) neck.bend(bend);
  return el('div', {}, neck.node, el('p', { class: 'hint' }, `Numbers are fingers: 1 index, 2 middle, 3 ring, 4 little.${dots.some((d) => d.root) ? ' White dots are the home note.' : ''}${dots.some((d) => !d.fret) ? ' 0 is an open string.' : ''}`));
}

function palm(hand) {
  const W = 340, X = (v) => (hand === 'left' ? W - v : v);
  const box = (x, w, attrs) => svg('rect', { x: hand === 'left' ? W - x - w : x, width: w, ...attrs });
  const root = svg('svg', { viewBox: `0 0 ${W} 190`, class: 'fretboard palm', role: 'img', 'aria-label': 'Rest the edge of your picking hand on the strings just in front of the bridge' });
  root.append(box(284, 26, { y: 26, height: 128, rx: 6, class: 'metal' }), svg('text', { x: X(297), y: 18 }, 'bridge'));
  for (let s = 1; s <= 6; s++) root.append(svg('line', { x1: X(0), x2: X(297), y1: 20 + s * 20, y2: 20 + s * 20, class: 'string', 'stroke-width': 1 + s * 0.45 }));
  root.append(svg('ellipse', { cx: X(266), cy: 100, rx: 28, ry: 68, class: 'hand' }),
    svg('text', { x: X(222), y: 185 }, 'rest your hand here'), svg('text', { x: X(150), y: 18 }, 'pick here'),
    svg('path', { class: 'move', d: `M${X(150)} 26 v98 m-8 -11 l8 11 l8 -11` }));
  return root;
}
