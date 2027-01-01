// Chords: check a strum, and count chord changes for one minute.
import { engine } from './audio.js';
import { settings, setSetting, addLog, getLog } from './store.js';
import { TUNINGS, fullName, noteName, midiToFreq } from './theory.js';
import { OnsetDetector } from './pitch.js';
import { CHORDS, chordNotes, checkChord, closerChord, StrumListener } from './chords.js';
import { playedChord } from './pluck.js';
import { chordBox, chordTab } from './diagrams.js';
import { el, choice } from './dom.js';

const SECONDS = 60;
let mode = 'check'; // remembered while the app is open

export function mount(root) {
  // Chord shapes only make sense with standard string spacing, so Drop D uses the standard names.
  const tuning = TUNINGS[settings.tuning === 'halfDown' ? 'halfDown' : 'standard'];
  const { strings, flats } = tuning;
  let listener = null, game = null, onStrum = null, gone = false;

  const body = el('div', { class: 'chord-body' });
  const tabs = choice('Exercise', [['check', 'Check a chord'], ['change', '1-minute changes']], mode, (m) => { mode = m; show(); });
  const note = settings.tuning === 'dropD' ? 'These shapes need standard tuning. Tune string 6 back up to E.'
    : settings.tuning === 'halfDown' ? 'You are tuned ½ step down: use the same shapes, they just sound lower.' : '';
  root.append(el('div', { class: 'chords' }, tabs.node, note ? el('p', { class: 'hint' }, note) : null, body));

  const groups = [...new Set(Object.values(CHORDS).map((c) => c.group))];
  const menu = (key, label, after, short = false) => {
    const s = el('select', { 'aria-label': label, onchange: () => { setSetting(key, s.value); after(); } },
      groups.map((g) => el('optgroup', { label: g }, Object.entries(CHORDS).filter(([, c]) => c.group === g)
        .map(([id, c]) => el('option', { value: id, selected: id === settings[key] }, short ? id : c.name)))));
    return s;
  };
  // Hear a chord, with or without the microphone on.
  let sound = null;
  function hush() {
    if (!sound) return;
    const { src, ctx, own, button, text } = sound;
    sound = null;
    if (src) { src.onended = null; try { src.stop(); } catch { /* already finished */ } }
    button.textContent = text;
    if (own) engine.closeSpeaker(ctx);
    else if (engine.ctx === ctx) engine.muteUntil = ctx.currentTime + 0.4; // let the speaker fall silent
  }
  async function hear(id, oneByOne, button) {
    const again = sound?.button === button;
    hush();
    if (again || engine.state === 'starting') return;
    const own = !engine.listening;
    const me = { own, ctx: own ? engine.openSpeaker() : engine.ctx, button, text: button.textContent };
    sound = me;
    button.textContent = '■';
    try {
      if (own) await me.ctx.ready;
      if (sound !== me) return;
      const freqs = chordNotes(id, strings).map((n) => midiToFreq(n.midi));
      const samples = oneByOne ? playedChord(freqs, 0.6, 1.6, me.ctx.sampleRate) : playedChord(freqs, 0.03, 2.5, me.ctx.sampleRate);
      const buffer = me.ctx.createBuffer(1, samples.length, me.ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      me.src = new AudioBufferSourceNode(me.ctx, { buffer });
      me.src.connect(me.ctx.destination);
      me.src.onended = hush;
      if (!own) engine.muteUntil = me.ctx.currentTime + buffer.duration + 0.5; // do not grade our own sound
      me.src.start();
    } catch {
      if (sound === me) { hush(); button.textContent = 'Tap again'; setTimeout(() => { button.textContent = me.text; }, 1500); }
    }
  }
  const hearButton = (id, text, oneByOne = false) => {
    const b = el('button', { type: 'button', class: 'hear-chord', 'aria-label': `Hear ${CHORDS[id].name}${oneByOne ? ' one string at a time' : ''}`, onclick: () => hear(id, oneByOne, b) }, text);
    return b;
  };
  const names = strings.map((m) => noteName(m, flats));
  const card = (id, pick) => el('div', { class: 'chord-card' }, chordBox(CHORDS[id], id, settings.hand), chordTab(CHORDS[id], names, pick),
    pick ? el('div', { class: 'row' }, hearButton(id, '▶ Hear strum'), hearButton(id, '▶ One by one', true)) : hearButton(id, '▶ Hear it'));

  function show() {
    hush();
    endGame();
    onStrum = null;
    if (mode === 'check') showCheck();
    else showChange();
  }

  function showCheck() {
    const art = el('div', { class: 'box-wrap' });
    const verdict = el('p', { class: 'verdict', role: 'status' });
    const detail = el('div', { class: 'detail' });
    const ids = Object.keys(CHORDS);
    const pick = menu('chord', 'Chord', reset);
    const move = (d) => { const id = ids[(ids.indexOf(settings.chord) + d + ids.length) % ids.length]; setSetting('chord', id); pick.value = id; reset(); };
    function reset() {
      hush();
      art.replaceChildren(card(settings.chord, true));
      verdict.dataset.v = '';
      verdict.textContent = engine.listening ? 'Strum once and let it ring' : 'Turn the microphone on, then strum';
      const played = chordNotes(settings.chord, strings);
      detail.replaceChildren(el('p', { class: 'hint' }, `Notes: ${played.map((n) => fullName(n.midi, flats)).join(' ')}`));
    }
    onStrum = (ch) => {
      const r = checkChord(ch, settings.chord, strings, flats);
      verdict.dataset.v = r.verdict;
      verdict.textContent = { good: '✓ Sounds right', close: 'Almost', wrong: `Does not sound like ${settings.chord}` }[r.verdict];
      if (r.verdict === 'wrong') return detail.replaceChildren(el('p', {}, 'Compare your fingers with the diagram, then pick the strings one by one.'));
      detail.replaceChildren(
        ...r.missing.map((m) => el('p', {}, el('b', {}, `Likely missing: ${m.name}`), ` Check string${m.strings.length > 1 ? 's' : ''} ${m.strings.join(', ')}.`)),
        ...(r.extra.length ? [el('p', {}, el('b', {}, `Extra note: ${r.extra.join(', ')}`), ' Mute strings marked ✕ and check your frets.')] : []));
    };
    body.className = 'chord-body check';
    body.replaceChildren(
      el('div', { class: 'picker' }, el('button', { type: 'button', 'aria-label': 'Previous chord', onclick: () => move(-1) }, '‹'), pick, el('button', { type: 'button', 'aria-label': 'Next chord', onclick: () => move(1) }, '›')),
      art, el('div', { class: 'result' }, verdict, detail),
      el('p', { class: 'hint small' }, 'A guess, not a verdict. Use a clean sound. If two strings share a note, a muted one can go unnoticed.'));
    body.reset = reset;
    reset();
  }

  function showChange() {
    const art = el('div', { class: 'pair' });
    const count = el('output', { class: 'count' }, '0');
    const clock = el('div', { class: 'clock' }, `${SECONDS} s`);
    const status = el('p', { class: 'verdict', role: 'status' });
    const best = el('p', { class: 'hint' });
    const a = menu('changeFrom', 'First chord', reset, true), b = menu('changeTo', 'Second chord', reset, true);
    const go = el('button', { type: 'button', class: 'go', onclick: () => (game ? finish(true) : begin()) }, 'Start');
    const plus = el('button', { type: 'button', disabled: true, onclick: () => add() }, '+1 by hand');
    const same = () => settings.changeFrom === settings.changeTo;
    let boxes = [];

    async function drawBest() {
      const key = [settings.changeFrom, settings.changeTo].sort().join('-');
      const log = await getLog().catch(() => []);
      const mine = log.filter((e) => e.type === 'chord-changes' && e.data?.pair === key).map((e) => e.data.count);
      if (!gone) best.textContent = mine.length ? `Your best for this pair: ${Math.max(...mine)}. Last time: ${mine.at(-1)}.` : 'No score for this pair yet.';
    }
    function reset() {
      hush();
      endGame();
      boxes = [card(settings.changeFrom, false), card(settings.changeTo, false)];
      art.replaceChildren(...boxes);
      count.textContent = '0';
      clock.textContent = `${SECONDS} s`;
      go.textContent = 'Start';
      go.disabled = same();
      plus.disabled = true;
      status.dataset.v = '';
      status.textContent = same() ? 'Choose two different chords' : engine.listening ? 'Strum each chord once, then change' : 'Mic off: count with +1';
      drawBest();
    }
    const light = (i) => boxes.forEach((x, k) => x.classList.toggle('next', k === i));
    function begin() {
      hush();
      art.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      count.textContent = '0';
      a.disabled = b.disabled = true;
      go.textContent = 'Stop';
      status.dataset.v = '';
      game = { count: 0, last: null, hand: 0, starts: performance.now() + 3000, timer: setInterval(tick, 100) };
      light(0);
      tick();
    }
    function tick() {
      const t = (performance.now() - game.starts) / 1000;
      if (t < 0) { clock.textContent = 'Ready'; status.textContent = `Starting in ${Math.ceil(-t)}`; return; }
      if (plus.disabled) { plus.disabled = false; status.textContent = 'Go!'; }
      clock.textContent = `${Math.max(0, Math.ceil(SECONDS - t))} s`;
      if (t >= SECONDS) finish(false);
    }
    function add(chord = null) {
      if (!game || performance.now() < game.starts) return;
      game.count++;
      if (!chord) game.hand++;
      count.textContent = game.count;
    }
    function finish(early) {
      const { count: n, hand } = game;
      const ran = performance.now() > game.starts;
      endGame();
      a.disabled = b.disabled = false;
      art.querySelectorAll('button').forEach((x) => { x.disabled = false; });
      plus.disabled = true;
      go.textContent = 'Start';
      light(-1);
      if (early) { clock.textContent = `${SECONDS} s`; status.textContent = ran ? 'Stopped early, so not saved' : 'Stopped'; return; }
      clock.textContent = 'Time!';
      status.dataset.v = 'good';
      status.textContent = `${n} change${n === 1 ? '' : 's'} in a minute`;
      addLog('chord-changes', { pair: [settings.changeFrom, settings.changeTo].sort().join('-'), count: n, byHand: hand }).then(drawBest);
    }
    onStrum = (ch) => {
      const heard = closerChord(ch, settings.changeFrom, settings.changeTo, strings);
      if (!game) { if (heard && !same()) status.textContent = `I hear ${heard}`; return; }
      if (performance.now() < game.starts) return;
      if (!heard) { status.textContent = 'Not clear, strum again'; return; }
      status.textContent = `Heard ${heard}`;
      light(heard === settings.changeFrom ? 1 : 0);
      if (game.last && heard !== game.last) add(heard);
      game.last = heard;
    };
    body.className = 'chord-body change';
    body.replaceChildren(el('div', { class: 'picker' }, a, el('span', {}, '↔'), b), art,
      el('div', { class: 'result' }, el('div', { class: 'score' }, count, clock), status, best),
      el('div', { class: 'row' }, plus, go));
    body.reset = () => { if (!game) reset(); };
    reset();
  }
  function endGame() {
    if (game) clearInterval(game.timer);
    game = null;
  }

  function onChunk({ detail: { t, data } }) {
    if (t < engine.muteUntil) { listener = null; return; } // our own sound is playing
    listener ??= new StrumListener(engine.ctx.sampleRate, OnsetDetector, (ch) => onStrum?.(ch));
    listener.push(data, t, settings.thresholdDb);
  }
  function onState() {
    hush();
    listener = null;
    if (engine.state !== 'starting') body.reset();
  }
  const onHide = () => { if (document.hidden) hush(); };
  document.addEventListener('visibilitychange', onHide);
  engine.addEventListener('chunk', onChunk);
  engine.addEventListener('state', onState);
  show();
  return () => {
    gone = true;
    hush();
    document.removeEventListener('visibilitychange', onHide);
    endGame();
    engine.removeEventListener('chunk', onChunk);
    engine.removeEventListener('state', onState);
  };
}
