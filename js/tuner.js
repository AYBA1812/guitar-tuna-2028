import { engine } from './audio.js';
import { settings, setSetting } from './store.js';
import { TUNINGS, midiToFreq, noteName } from './theory.js';
import { TunerLogic, levelOf } from './tuner-logic.js';
import { PitchGraph } from './pitch-graph.js';
import { headstock } from './headstock.js';
import { el, svg } from './dom.js';

const REST_AFTER = 0.5; // seconds without a reading before the marker fades
let wanted = false; // the player switched the microphone on and has not switched it off

export function mount(root) {
  const logic = new TunerLogic();
  const done = new Set();
  let mounted = true;
  let locked = null; // string index, or null for Auto
  let heard = null; // string sounding now
  let lastRead = -Infinity;
  let tone = null; // reference tone now playing
  const strings = () => TUNINGS[settings.tuning].strings;
  const label = (i) => noteName(strings()[i], TUNINGS[settings.tuning].flats);
  const nextString = () => { for (let i = 0; i < 6; i++) if (!done.has(i)) return i; return null; };
  const selected = () => locked ?? heard ?? nextString() ?? 0;

  const micIcon = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    svg('rect', { x: 9, y: 3, width: 6, height: 11, rx: 3 }), svg('path', { d: 'M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3' }));
  const mic = el('button', { type: 'button', class: 'mic-small', onclick: toggleMic }, micIcon);
  const menu = el('select', { 'aria-label': 'Tuning', onchange: () => { setSetting('tuning', menu.value); done.clear(); stopTone(); select(locked); } },
    Object.entries(TUNINGS).map(([id, t]) => el('option', { value: id, selected: id === settings.tuning }, t.label)));
  const auto = el('button', { type: 'button', role: 'switch', class: 'switch', onclick: () => select(locked === null ? selected() : null) }, 'Auto', el('i'));
  const advice = el('p', { class: 'tune-text', role: 'status' });
  const canvas = el('canvas', { role: 'img', 'aria-label': 'Live pitch graph. Left is flat, right is sharp.' });
  const startText = el('p');
  const startBox = el('div', { class: 'start-box' }, el('button', { type: 'button', onclick: toggleMic }, 'Tap to start listening'), startText);
  const stock = headstock((i) => select(i));
  const hear = el('button', { type: 'button', class: 'hear', onclick: playTone }, 'Hear it');
  stock.node.append(hear);
  root.append(el('div', { class: 'tuner' },
    el('div', { class: 'tuner-bar' }, mic, menu, auto),
    el('section', { class: 'graph' }, advice, el('div', { class: 'graph-box' }, canvas, startBox)),
    stock.node));
  const graph = new PitchGraph(canvas);

  function say(text, level = 'idle') {
    advice.dataset.level = level;
    if (advice.textContent !== text) advice.textContent = text;
  }
  function drawStock() {
    stock.draw({ labels: strings().map((_, i) => label(i)), selected: selected(), done, hand: settings.hand });
    auto.setAttribute('aria-checked', String(locked === null));
  }
  function rest() {
    heard = null;
    const finished = locked === null && nextString() === null;
    say(!engine.listening ? 'Microphone off' : tone ? `Playing ${label(selected())}` : finished ? '✓ All strings in tune' : `Play string ${6 - selected()}`);
    graph.rest(engine.listening ? label(selected()) : '');
    drawStock();
  }
  function select(i) {
    stopTone();
    locked = i;
    logic.reset();
    rest();
  }

  function stopTone() {
    if (!tone) return;
    tone.onended = null;
    try { tone.stop(); } catch { /* already finished */ }
    tone = null;
    if (engine.ctx) engine.muteUntil = engine.ctx.currentTime + 0.4; // let the speaker fall silent
  }
  async function playTone() {
    const i = selected();
    if (!engine.listening) { wanted = true; await engine.start(); }
    if (!engine.listening || !root.contains(canvas)) return;
    stopTone();
    logic.reset();
    tone = engine.playTone(midiToFreq(strings()[i])); // the engine skips pitch detection meanwhile
    tone.onended = () => { tone = null; rest(); };
    rest();
  }
  function toggleMic() {
    wanted = engine.state === 'off';
    if (wanted) engine.start();
    else engine.stop();
  }

  function onFrame({ detail: f }) {
    if (tone) return;
    const r = logic.push(f, strings(), locked);
    if (!r) {
      if (graph.sounding && f.t - lastRead > REST_AFTER) rest();
      return;
    }
    lastRead = f.t;
    const level = levelOf(r.cents);
    const before = selected(), had = done.has(r.string);
    heard = r.string;
    if (r.done) done.add(r.string);
    else if (level === 'off') done.delete(r.string);
    graph.reading(label(r.string), r.cents, level, r.done);
    const far = Math.abs(r.cents) > 450 ? `. Is this string ${6 - r.string}?` : null;
    say(level === 'ok' ? `${r.done ? '✓ ' : ''}In tune`
      : r.cents < 0 ? `Too low${far ?? ', tighten'}` : `Too high${far ?? ', loosen'}`, level);
    if (before !== selected() || had !== done.has(r.string)) drawStock();
  }
  function onState() {
    const on = engine.listening;
    tone = null;
    logic.reset();
    lastRead = -Infinity;
    mic.dataset.state = engine.state;
    mic.setAttribute('aria-label', on ? 'Listening, tap to stop' : 'Start listening');
    startBox.hidden = engine.state !== 'off';
    startText.textContent = engine.message;
    if (on) graph.start();
    else graph.stop();
    rest();
    if (engine.state === 'starting') say('Starting…');
  }
  // Coming back to the app: pick up where we left off. If iOS refuses, the start button is showing.
  function onVisible() {
    if (document.hidden) { if (engine.state !== 'off') engine.stop(); }
    // iOS needs a moment to hand the audio back after a switch between apps.
    else if (wanted) setTimeout(() => { if (mounted && wanted && !document.hidden) engine.start(); }, 400);
  }

  engine.addEventListener('frame', onFrame);
  engine.addEventListener('state', onState);
  document.addEventListener('visibilitychange', onVisible);
  if (engine.listening) wanted = true;
  onState();
  if (wanted && engine.state === 'off') engine.start();
  return () => {
    mounted = false;
    engine.removeEventListener('frame', onFrame);
    engine.removeEventListener('state', onState);
    document.removeEventListener('visibilitychange', onVisible);
    graph.destroy();
    if (engine.state !== 'off') engine.stop();
  };
}
