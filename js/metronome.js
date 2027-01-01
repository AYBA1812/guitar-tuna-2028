import { Transport } from './transport.js';
import { settings, setSetting } from './store.js';
import { ClickPlan, TapTempo } from './metronome-core.js';
import { el, choice } from './dom.js';

const AHEAD = 0.15; // seconds of clicks handed to the audio clock in advance
const SOUND = { bar: [1760, 0.9], beat: [1175, 0.6], sub: [880, 0.25] };
const clamp = (v) => Math.max(30, Math.min(240, Math.round(v)));

export function mount(root) {
  let plan = null, queue = [], sources = [];
  const taps = new TapTempo();

  const number = el('output', { class: 'bpm' });
  const slider = el('input', { type: 'range', min: 30, max: 240, step: 1, 'aria-label': 'Tempo', oninput: () => setBpm(Number(slider.value), false), onchange: () => setBpm(Number(slider.value)) });
  const dots = el('div', { class: 'beats', 'aria-hidden': 'true' });
  const message = el('p', { class: 'feedback', role: 'status' });
  const go = el('button', { type: 'button', class: 'go', onclick: () => (transport.on ? transport.stop() : start()) }, 'Start');
  const step = (d) => el('button', { type: 'button', 'aria-label': `${Math.abs(d)} BPM ${d < 0 ? 'slower' : 'faster'}`, onclick: () => setBpm(settings.bpm + d) }, `${d < 0 ? '−' : '+'}${Math.abs(d)}`);
  const meter = choice('Beats per bar', [[2, '2/4'], [3, '3/4'], [4, '4/4'], [6, '6/8']], settings.beats, (v) => { setSetting('beats', v); drawDots(); again(); });
  const division = choice('Clicks per beat', [[1, '♩ 1'], [2, '♫ 2'], [3, '3'], [4, '4']], settings.division, (v) => { setSetting('division', v); again(); });
  root.append(el('div', { class: 'metro' },
    el('section', { class: 'metro-main' },
      el('div', { class: 'bpm-box' }, number, el('span', {}, 'BPM')), dots, message),
    el('section', { class: 'metro-controls' },
      el('div', { class: 'row' }, step(-5), step(-1), step(1), step(5)), slider,
      el('div', { class: 'labelled' }, el('span', {}, 'Bar'), meter.node),
      el('div', { class: 'labelled' }, el('span', {}, 'Clicks'), division.node),
      el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => { const b = taps.tap(performance.now() / 1000); if (b) setBpm(b); } }, 'Tap tempo'), go))));

  function setBpm(v, save = true) {
    const bpm = clamp(v);
    if (save) setSetting('bpm', bpm);
    else settings.bpm = bpm;
    number.textContent = bpm;
    slider.value = bpm;
    if (plan) plan.bpm = bpm;
  }
  function drawDots(lit = -1) {
    if (dots.children.length !== settings.beats) dots.replaceChildren(...Array.from({ length: settings.beats }, () => el('i')));
    [...dots.children].forEach((d, i) => d.classList.toggle('lit', i === lit));
  }
  function again() { // bar or clicks changed while playing
    if (!plan) return;
    sources.forEach((s) => { try { s.stop(); } catch { /* not started yet */ } });
    sources = [];
    queue = [];
    Object.assign(plan, { beats: settings.beats, division: settings.division });
    plan.start(transport.ctx.currentTime + 0.06);
  }

  const transport = new Transport({
    begin(ctx) { plan = new ClickPlan(settings); plan.start(ctx.currentTime + 0.1); },
    schedule, show,
    ended(text) {
      plan = null;
      queue = [];
      sources = [];
      drawDots();
      go.textContent = 'Start';
      message.textContent = text;
    },
  });
  function start() {
    message.textContent = '';
    go.textContent = 'Stop';
    transport.start();
  }
  function schedule(ctx) {
    const now = ctx.currentTime;
    if (plan.next < now) plan.start(now + 0.06); // the phone was busy: begin a clean bar
    sources = sources.filter((s) => s.until > now);
    for (const c of plan.take(now + AHEAD)) {
      const [freq, level] = SOUND[c.level];
      const osc = new OscillatorNode(ctx, { frequency: freq, type: 'triangle' });
      const gain = new GainNode(ctx, { gain: 0 });
      gain.gain.setValueAtTime(level, c.t);
      gain.gain.exponentialRampToValueAtTime(0.001, c.t + 0.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(c.t);
      osc.stop(c.t + 0.06);
      osc.until = c.t + 0.06;
      sources.push(osc);
      if (!c.sub) queue.push(c);
    }
  }
  function show(ctx) {
    const heard = ctx.currentTime - (ctx.outputLatency || 0);
    let beat = null;
    while (queue.length && queue[0].t <= heard) beat = queue.shift().beat;
    if (beat !== null) drawDots(beat);
  }

  setBpm(settings.bpm, false);
  drawDots();
  return () => transport.destroy();
}
