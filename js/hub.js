// Learn: today's plan, songs, games and progress.
import { settings, setSetting, addLog, getLog, storageError } from './store.js';
import { noteName } from './theory.js';
import { SONGS } from './songs.js';
import { parseTab } from './lessons.js';
import { importTab } from './tab-import.js';
import { GAMES } from './game-core.js';
import { makePlan, progress, dayOf } from './plan.js';
import { startStep, currentStep } from './session.js';
import { preview } from './tabview.js';
import { el, svg, choice } from './dom.js';

const readLog = () => getLog().catch(() => []);
const today = () => dayOf(new Date());
const dayName = (day, style) => new Date(`${day}T12:00:00`).toLocaleDateString('en', style);
const back = (href, text) => el('a', { class: 'back', href }, text);

export async function showToday(root, isGone) {
  const box = el('div', { class: 'learn' });
  root.append(box);
  const log = await readLog();
  if (isGone()) return;
  const draw = (entries) => {
    const plan = makePlan(entries, today()), p = progress(entries, today());
    const left = plan.filter((i) => !i.done), next = left[0];
    const go = (i) => {
      if (i.kind === 'chords') { setSetting('changeFrom', i.pair[0]); setSetting('changeTo', i.pair[1]); }
      if (i.kind === 'backing') setSetting('backing', i.target);
      startStep(i);
      location.hash = i.href;
    };
    const tick = async (i) => { if (i.done) return; await addLog('plan', { id: i.id, minutes: 0 }); const fresh = await readLog(); if (!isGone()) draw(fresh); };
    box.replaceChildren(
      el('div', { class: 'top' }, el('h2', {}, '30-minute plan'), el('b', { class: 'streak' }, p.streak ? `${p.streak} day${p.streak > 1 ? 's' : ''} in a row` : 'New streak')),
      ...(storageError ? [el('p', { class: 'feedback' }, storageError)] : []),
      el('ol', { class: 'plan' }, plan.map((i) => el('li', { class: i.done ? 'done' : i === next ? 'next' : '' },
        el('button', { type: 'button', class: 'check', 'aria-label': `${i.done ? 'Done' : 'Mark as done'}: ${i.title}`, 'aria-pressed': String(i.done), onclick: () => tick(i) }, i.done ? '✓' : ''),
        el('button', { type: 'button', class: 'step', onclick: () => go(i) }, el('span', {}, el('b', {}, i.title), el('small', {}, i.why)), el('em', {}, currentStep() === i.id ? 'Now' : `${i.minutes} min`))))),
      next ? el('button', { type: 'button', class: 'go wide', onclick: () => go(next) }, left.length === plan.length ? 'Start practising' : 'Next step') : el('p', { class: 'verdict', 'data-v': 'good' }, 'All done for today. Well played!'),
      el('a', { class: 'lesson-link', href: '#learn/progress' }, el('span', {}, el('b', {}, 'Your progress'), el('small', {}, 'Streak, accuracy and best speeds')), el('em', {}, '›')));
  };
  draw(log);
}

export function showSongs(root, best, tuning) {
  const mark = (id) => { const b = best[id]; return el('em', { class: b?.done ? 'done' : '' }, b ? `${b.done ? '✓ ' : ''}${b.score}%` : ''); };
  const row = (s, href, about) => el('a', { class: 'lesson-link', href }, el('span', {}, el('b', {}, s.title), el('small', {}, about)), mark(s.id));
  root.append(el('div', { class: 'learn' },
    settings.tuning === 'dropD' ? el('p', { class: 'hint' }, 'Songs need standard tuning. Tune string 6 back up to E.') : null,
    el('h2', {}, 'Original songs'),
    el('div', { class: 'lesson-list' }, SONGS.map((s) => row(s, `#learn/songs/${s.id}`, `${s.style} · ${s.bpm} BPM · ${parseTab(s, tuning.strings).bars} bars`))),
    el('h2', {}, 'Your tabs'),
    settings.songs.length ? el('div', { class: 'lesson-list' }, settings.songs.map((s) => el('div', { class: 'own' }, row(s, `#learn/songs/${s.id}`, `${s.bpm} BPM`), el('a', { class: 'edit', href: `#learn/songs/edit/${s.id}`, 'aria-label': `Edit ${s.title}` }, 'Edit')))) : el('p', { class: 'hint' }, 'Paste a tab you have, and play along with it.'),
    el('a', { class: 'button', href: '#learn/songs/add' }, '+ Add your own tab')));
}

const EXAMPLE = `e|-----------------|
B|---------5-------|
G|-5---7-------7b9-|
D|-----------------|
A|-----------------|
E|-----------------|`;
export function showEditor(root, id, { strings, flats }) {
  const old = settings.songs.find((s) => s.id === id), names = strings.map((m) => noteName(m, flats));
  let timing = old?.timing ?? 'spacing', sure = false;
  const title = el('input', { type: 'text', maxlength: 60, placeholder: 'Name', 'aria-label': 'Name', value: old?.title ?? '' });
  const bpm = el('input', { type: 'number', inputmode: 'numeric', min: 30, max: 240, 'aria-label': 'Tempo in BPM', value: old?.bpm ?? 80 });
  const text = el('textarea', { rows: 9, maxlength: 20000, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off', 'aria-label': 'Tab', placeholder: EXAMPLE, oninput: check });
  text.value = old?.text ?? '';
  const status = el('p', { class: 'feedback', role: 'status' });
  const picture = el('div');
  const save = el('button', { type: 'button', class: 'go', onclick: store }, 'Save and play');
  const file = el('input', { type: 'file', accept: '.txt,.tab,text/plain', hidden: true, onchange: async () => {
    const [f] = file.files;
    file.value = '';
    if (!f) return;
    if (f.size > 20000) { status.textContent = 'This file is too long. Paste only the part you want.'; return; }
    text.value = await f.text();
    if (!title.value) title.value = f.name.replace(/\.\w+$/, '').slice(0, 60);
    check();
  } });
  const remove = old ? el('button', { type: 'button', onclick: async () => {
    if (!sure) { sure = true; remove.textContent = 'Tap again to delete'; return; }
    await setSetting('songs', settings.songs.filter((s) => s.id !== id));
    location.hash = '#learn/songs';
  } }, 'Delete') : null;
  root.append(el('div', { class: 'learn editor' }, back('#learn/songs', '‹ Songs'), el('h2', {}, old ? 'Edit your tab' : 'Add your own tab'),
    el('div', { class: 'row' }, title, bpm), text,
    el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => file.click() }, 'Open a file'), el('button', { type: 'button', onclick: () => { text.value = EXAMPLE; check(); } }, 'Use the example')), file,
    choice('Rhythm', [['spacing', 'Rhythm from spacing'], ['even', 'All notes equal']], timing, (t) => { timing = t; check(); }).node,
    status, picture, el('p', { class: 'hint' }, 'Most text tabs do not write down the rhythm, so the app guesses it from the spacing, four beats to a bar. Listen first, and if it sounds wrong, choose All notes equal. Muted notes (x) are left out.'),
    el('div', { class: 'row' }, remove, save)));

  function check() {
    save.disabled = true;
    picture.replaceChildren();
    if (!text.value.trim()) { status.textContent = ''; return; }
    try {
      const m = importTab(text.value, strings, timing);
      status.textContent = `${m.bars} bar${m.bars > 1 ? 's' : ''}, ${m.events.length} note${m.events.length > 1 ? 's' : ''} or chords${m.muted ? `, ${m.muted} muted left out` : ''}`;
      picture.append(preview(el, m, names, 'The start of your tab'));
      save.disabled = false;
    } catch (e) { status.textContent = e.message; }
  }
  async function store() {
    const tempo = Math.round(Number(bpm.value));
    if (!(tempo >= 30 && tempo <= 240)) { status.textContent = 'Choose a tempo from 30 to 240.'; return; }
    if (!old && settings.songs.length >= 50) { status.textContent = 'You have 50 tabs. Delete one first.'; return; }
    const song = { id: old?.id ?? `my-${Date.now()}`, title: title.value.trim().slice(0, 60) || 'My tab', bpm: tempo, timing, text: text.value };
    await setSetting('songs', old ? settings.songs.map((s) => (s.id === id ? song : s)) : [...settings.songs, song]);
    location.hash = `#learn/songs/${song.id}`;
  }
  check();
}

export async function showGames(root, isGone) {
  const list = (games) => Object.entries(GAMES).map(([id, g]) => el('a', { class: 'lesson-link', href: `#learn/games/${id}` },
    el('span', {}, el('b', {}, g.title), el('small', {}, `${g.about}${g.guitar ? '' : '. No guitar needed'}`)), el('em', {}, games[id] ? `${Math.round((100 * games[id].right) / games[id].total)}%` : '')));
  const box = el('div', { class: 'lesson-list' }, list({}));
  root.append(el('div', { class: 'learn' }, el('h2', {}, 'Ear and fretboard games'), box));
  const log = await readLog();
  if (!isGone()) box.replaceChildren(...list(progress(log, today()).games));
}

export async function showProgress(root, isGone) {
  const box = el('div', { class: 'learn' }, back('#learn/today', '‹ Today'), el('h2', {}, 'Your progress'));
  root.append(box);
  const p = progress(await readLog(), today());
  if (isGone()) return;
  const own = new Map(settings.songs.map((s) => [s.id, s])), tile = (n, text) => el('div', { class: 'tile' }, el('b', {}, String(n)), el('span', {}, text));
  const rows = (list) => el('ul', { class: 'results' }, list.map(([a, b]) => el('li', {}, el('b', {}, a), el('span', {}, b))));
  const speeds = p.speeds.map((s) => ({ ...s, title: s.title ?? own.get(s.id)?.title, bpm: s.bpm ?? own.get(s.id)?.bpm })).filter((s) => s.title);
  box.append(el('div', { class: 'tiles' }, tile(p.streak, p.streak === 1 ? 'day in a row' : 'days in a row'), tile(p.longest, 'longest streak'), tile(p.days, p.days === 1 ? 'day practised' : 'days practised')),
    el('section', { class: 'card' }, el('h3', {}, 'Accuracy, last 14 days'), p.history.some((d) => d.score !== null) ? chart(p.history) : el('p', { class: 'hint' }, 'Play along with an exercise to see your scores here.')),
    el('section', { class: 'card' }, el('h3', {}, 'Best clean speeds'), speeds.length ? rows(speeds.map((s) => [s.title, s.speed ? `${Math.round((s.bpm * s.speed) / 100)} BPM (${s.speed}%)` : `not yet, best ${s.score}%`])) : null,
      el('p', { class: 'hint' }, 'Clean means a whole exercise with a score of 85% or more.')),
    el('section', { class: 'card' }, el('h3', {}, 'Chord changes in a minute'), p.pairs.length ? rows(p.pairs.map(([pair, n]) => [pair.replace('-', ' and '), String(n)])) : el('p', { class: 'hint' }, 'Try 1-minute changes in Chords.')),
    el('section', { class: 'card' }, el('h3', {}, 'Games'), Object.keys(p.games).length ? rows(Object.entries(p.games).map(([id, g]) => [GAMES[id].title, `${Math.round((100 * g.right) / g.total)}% of ${g.total}`])) : el('p', { class: 'hint' }, 'No games played yet.')),
    el('p', { class: 'hint' }, 'Everything stays on this phone. Save a backup in Setup.'));
}

// One bar for each day; tap a day to read it.
function chart(days) {
  const W = 360, H = 170, TOP = 12, BASE = 140, LEFT = 42, step = (W - LEFT) / days.length, y = (v) => BASE - (v / 100) * (BASE - TOP);
  const read = el('p', { class: 'chart-read', role: 'status' });
  const say = (d, mark) => {
    read.textContent = `${dayName(d.day, { weekday: 'long', day: 'numeric', month: 'long' })}: ${d.score === null ? (d.practised ? 'practised, no scores' : 'no practice') : `${d.score}% over ${d.rounds} round${d.rounds > 1 ? 's' : ''}`}`;
    root.querySelectorAll('.bar-day').forEach((b) => b.classList.toggle('on', b === mark));
  };
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-days', role: 'group', 'aria-label': 'Average score for each day' });
  for (const v of [0, 50, 100]) root.append(svg('line', { x1: LEFT, x2: W, y1: y(v), y2: y(v) }), svg('text', { x: LEFT - 6, y: y(v) + 4, class: 'end' }, `${v}%`));
  let first = null;
  days.forEach((d, i) => {
    const x = LEFT + i * step, w = step - 6, h = d.score === null ? 0 : Math.max(3, BASE - y(d.score)), r = Math.min(4, h);
    const mark = svg('g', { class: 'bar-day', tabindex: 0, role: 'button', 'aria-label': `${d.day}: ${d.score === null ? 'no score' : `${d.score}%`}` },
      svg('rect', { x, y: 0, width: step, height: H, class: 'hit' }),
      h ? svg('path', { d: `M${x + 3} ${BASE} v${-(h - r)} q0 ${-r} ${r} ${-r} h${w - 2 * r} q${r} 0 ${r} ${r} v${h - r} z` }) : svg('circle', { cx: x + step / 2, cy: BASE - 4, r: d.practised ? 3 : 0 }),
      i % 2 ? svg('text', { x: x + step / 2, y: BASE + 20 }, String(Number(d.day.slice(8)))) : null);
    for (const type of ['click', 'focus']) mark.addEventListener(type, () => say(d, mark));
    mark.addEventListener('pointerenter', () => say(d, mark));
    if (d.score !== null) first = [d, mark];
    root.append(mark);
  });
  if (first) say(...first);
  return el('div', {}, root, read);
}
