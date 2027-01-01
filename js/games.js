// Ear and fretboard games.
import { engine } from './audio.js';
import { settings, setSetting, addLog } from './store.js';
import { noteName, fullName, midiToFreq } from './theory.js';
import { NoteTracker } from './pitch.js';
import { GAMES, ROUNDS, ECHO_DOTS, question } from './game-core.js';
import { playedChord } from './pluck.js';
import { fretboard } from './fretboard.js';
import { el, choice } from './dom.js';

export function mount(root, id, { strings, flats }) {
  const info = GAMES[id], tracker = new NoteTracker(), names = strings.map((m) => noteName(m, flats));
  let game = null, gone = false;

  const count = el('output');
  const ask = el('p', { class: 'verdict' });
  const neckBox = el('div', { class: 'game-neck' });
  const status = el('p', { class: 'game-status', role: 'status' });
  const answers = el('div', { class: 'answers' });
  const again = el('button', { type: 'button', hidden: true, onclick: () => sound() }, '▶ Hear it again');
  const skip = el('button', { type: 'button', hidden: true, onclick: () => settle(false, `It was ${where()}`) }, 'Skip');
  const go = el('button', { type: 'button', class: 'go', onclick: () => (game ? quit('Stopped') : begin()) }, 'Start');
  const level = choice('Level', [['easy', 'Easy'], ['hard', 'Hard']], settings.gameLevel, (v) => { setSetting('gameLevel', v); intro(); });
  root.append(el('div', { class: 'play game' }, el('div', { class: 'play-top' }, el('a', { class: 'back', href: '#learn/games' }, '‹ Games'), el('h2', {}, info.title), count),
    ask, neckBox, status, answers, level.node, el('div', { class: 'row play-go' }, again, skip, go)));

  const where = () => (game.q.string ? `string ${game.q.string}, ${game.q.fret ? `fret ${game.q.fret}` : 'open'}` : game.q.answer);
  const neck = fretboard(...(id === 'echo' && settings.gameLevel === 'easy' ? [4, 9] : [0, 5]), names, settings.hand);
  let wide = null;
  function board(dots) {
    if (id === 'interval' || id === 'quality') return;
    const hard = settings.gameLevel === 'hard';
    if (hard) wide ??= [fretboard(0, 6, names, settings.hand), fretboard(7, 12, names, settings.hand)];
    const used = !hard ? [neck] : dots.length ? [wide[dots[0].fret > 6 ? 1 : 0]] : []; // the half of the neck that matters
    used.forEach((n) => n.show(dots));
    neckBox.replaceChildren(...used.map((n) => n.node));
  }
  function intro(text = '') {
    const hard = settings.gameLevel === 'hard';
    ask.dataset.v = '';
    ask.textContent = info.about;
    status.textContent = text || { interval: hard ? 'All distances up to an octave' : 'Whole step, major third, fifth or octave', quality: hard ? 'Major, minor, seventh or power chord' : 'Major sounds bright, minor sounds dark', name: hard ? 'Every note up to fret 12' : 'Natural notes up to fret 5', find: hard ? 'Every note up to fret 12' : 'Natural notes up to fret 5', echo: hard ? 'Any note up to fret 12' : 'It is always one of the dots' }[id];
    answers.replaceChildren();
    count.textContent = `${ROUNDS} questions`;
    board(id === 'echo' && !hard ? ECHO_DOTS.map(([string, fret]) => ({ string, fret, label: '' })) : []);
  }

  async function begin() {
    const mine = game = { at: 0, right: 0, q: null, from: performance.now(), level: settings.gameLevel, sources: [] };
    go.textContent = 'Stop';
    level.node.hidden = true;
    status.textContent = 'Starting…';
    try {
      if (info.guitar) {
        if (!engine.listening) await engine.start(); // called inside the tap, as iOS requires
        if (game !== mine) return;
        if (!engine.listening) return quit(engine.message || 'The microphone did not start. Tap Start again.');
      } else if (info.sound) {
        if (engine.state !== 'off') engine.stop(); // only the speaker is needed
        if (game !== mine) return;
        mine.ctx = engine.openSpeaker();
        await mine.ctx.ready;
        if (game !== mine) return;
        mine.ctx.onstatechange = () => { if (game === mine && mine.ctx.state !== 'running') quit('iOS paused the sound. Tap Start again.'); };
      }
    } catch { if (game === mine) quit('iOS would not start the sound. Tap Start again.'); return; }
    again.hidden = !info.sound;
    skip.hidden = !info.guitar;
    next();
  }
  function next() {
    const before = game.q?.midi;
    game.q = question(id, game.level, strings, flats, Math.random, game.q);
    game.open = true;
    game.missed = false;
    const { q } = game;
    game.before = before;
    count.textContent = `${game.at + 1} of ${ROUNDS}`;
    ask.dataset.v = '';
    status.textContent = '';
    ask.textContent = { interval: 'How far apart are they?', quality: 'What kind of chord is it?', name: 'Which note is this?', find: `Play ${q.answer} on string ${q.string}`, echo: 'Find this note on your guitar' }[id];
    board(id === 'name' ? [{ string: q.string, fret: q.fret, label: '?' }] : id === 'echo' && game.level === 'easy' ? ECHO_DOTS.map(([string, fret]) => ({ string, fret, label: '' })) : []);
    if (q.options && !info.guitar) answers.replaceChildren(...q.options.map((o) => el('button', { type: 'button', onclick: (e) => choose(o, e.target) }, o)));
    if (info.sound) sound();
  }
  function sound() {
    if (!game?.q) return;
    const ctx = game.ctx ?? engine.ctx, { q } = game;
    if (!ctx) return;
    game.sources.forEach((s) => { try { s.stop(); } catch { /* already finished */ } });
    const a = playedChord(q.play.map(midiToFreq), q.together ? 0.03 : 0.7, 1.6, ctx.sampleRate), buffer = ctx.createBuffer(1, a.length, ctx.sampleRate);
    buffer.copyToChannel(a, 0);
    const src = new AudioBufferSourceNode(ctx, { buffer });
    src.connect(ctx.destination);
    src.start();
    game.sources = [src];
    if (!game.ctx) { engine.muteUntil = ctx.currentTime + buffer.duration + 0.3; tracker.reset(); } // do not hear ourselves
  }
  function choose(option, button) {
    if (!game?.open) return;
    const ok = option === game.q.answer;
    button.classList.add(ok ? 'right' : 'wrong');
    [...answers.children].find((b) => b.textContent === game.q.answer).classList.add('right');
    settle(ok, ok ? '✓ Right' : `It was ${game.q.answer}`);
  }
  function settle(ok, text) {
    if (!game?.open) return;
    game.open = false;
    game.at++;
    if (ok && !game.missed) game.right++;
    ask.dataset.v = ok ? 'good' : 'close';
    status.textContent = text;
    if (game.q.string) board([{ string: game.q.string, fret: game.q.fret, label: game.q.answer }]);
    const mine = game;
    mine.timer = setTimeout(() => { if (game !== mine) return; if (mine.at >= ROUNDS) finish(); else next(); }, ok ? 1100 : 2200);
  }
  function finish() {
    const { right, level: l, from } = game;
    addLog('game', { game: id, level: l, right, total: ROUNDS, seconds: Math.round((performance.now() - from) / 1000) });
    quit(right >= 9 ? (l === 'easy' ? 'Great! Try Hard next.' : 'Excellent!') : right >= 6 ? 'Good. Once more?' : 'Keep going, it gets easier.');
    ask.dataset.v = right >= 6 ? 'good' : 'close';
    ask.textContent = `${right} of ${ROUNDS} right first time`;
  }
  function quit(text) {
    const old = game;
    game = null;
    clearTimeout(old.timer);
    old.sources.forEach((s) => { try { s.stop(); } catch { /* already finished */ } });
    if (old.ctx) { old.ctx.onstatechange = null; engine.closeSpeaker(old.ctx); }
    if (gone) return;
    go.textContent = 'Start';
    again.hidden = skip.hidden = true;
    level.node.hidden = false;
    intro(text);
  }

  function onFrame({ detail: f }) {
    if (!info.guitar || !game?.open) return;
    if (f.onset) tracker.attack();
    const { current, started } = tracker.push(f.pitch);
    if (!started) return;
    const { midi } = game.q, heard = current.midi;
    if (heard === midi) return settle(true, game.missed ? '✓ Found it' : '✓ Right');
    // A whole octave off is more often the detector's slip than yours, so it does not count against you.
    if ([12, 19, 24].includes(Math.abs(heard - midi))) { status.textContent = `I heard ${fullName(heard, flats)}. Same note, other octave? Try again`; return; }
    if (game.before === heard) return; // the last answer still ringing
    game.missed = true;
    status.textContent = `I heard ${fullName(heard, flats)}. ${heard < midi ? 'Go higher' : 'Go lower'}`;
  }
  const onState = () => { if (info.guitar && game && engine.state === 'off') quit(engine.message || 'The microphone stopped.'); };
  const onHide = () => { if (document.hidden && game) quit('Stopped'); };
  engine.addEventListener('frame', onFrame);
  engine.addEventListener('state', onState);
  document.addEventListener('visibilitychange', onHide);
  intro();
  return () => {
    gone = true;
    if (game) quit('');
    engine.removeEventListener('frame', onFrame);
    engine.removeEventListener('state', onState);
    document.removeEventListener('visibilitychange', onHide);
  };
}
