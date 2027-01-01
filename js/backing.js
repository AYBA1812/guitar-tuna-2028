// Backing band: drums, bass and chords to solo over.
import { settings, setSetting, addLog } from './store.js';
import { TUNINGS, noteName } from './theory.js';
import { STYLES, BackingPlan, drum, guitar, chordLabel } from './backing-core.js';
import { Transport } from './transport.js';
import { fretboard } from './fretboard.js';
import { el, choice } from './dom.js';

const AHEAD = 0.2;
const LEVEL = { kick: 0.75, snare: 0.6, hat: 0.5, bass: 0.55, chord: 0.3 };
const chosen = {}; // key and tempo for each style, remembered while the app is open

export function mount(root) {
  const tuning = TUNINGS[settings.tuning], { flats } = tuning;
  const name = (n) => noteName(n, flats);
  let plan = null, queue = [], sources = [], sounds = new Map(), bar = -1, from = 0, out = null;
  const style = () => STYLES[settings.backing];
  const now = () => (chosen[settings.backing] ??= { key: style().key, bpm: style().bpm });

  const form = el('div', { class: 'form' });
  const scale = el('div', { class: 'scale' });
  const message = el('p', { class: 'hint', role: 'status' });
  const tempo = el('output');
  const go = el('button', { type: 'button', class: 'go', onclick: () => (transport.on ? transport.stop() : start()) }, 'Start');
  const styles = choice('Style', Object.entries(STYLES).map(([id, s]) => [id, s.name]), settings.backing, (id) => { if (transport.on) transport.stop(); setSetting('backing', id); draw(); });
  const keys = el('select', { 'aria-label': 'Key', onchange: () => { now().key = Number(keys.value); if (plan) plan.key = now().key; draw(); } }, Array.from({ length: 12 }, (_, i) => el('option', { value: i }, `Key ${name(i)}`)));
  const step = (d) => el('button', { type: 'button', 'aria-label': d < 0 ? 'Slower' : 'Faster', onclick: () => { now().bpm = Math.max(40, Math.min(200, now().bpm + d)); if (plan) plan.bpm = now().bpm; draw(); } }, d < 0 ? '−' : '+');
  const drums = { kick: 'drums', snare: 'drums', hat: 'drums' }, off = new Set();
  const mutes = [['drums', 'Drums'], ['bass', 'Bass'], ['chord', 'Chords']].map(([id, text]) => {
    const b = el('button', { type: 'button', 'aria-pressed': 'true', onclick: () => { if (off.has(id)) off.delete(id); else off.add(id); b.setAttribute('aria-pressed', String(!off.has(id))); } }, text);
    return b;
  });
  root.append(el('div', { class: 'band' }, styles.node, form, scale, message,
    el('div', { class: 'row' }, step(-5), tempo, step(5), keys), el('div', { class: 'row' }, mutes, go)));

  const pentatonic = () => {
    // The box shape from the lessons, moved to this key and to the tuning in use
    const standard = TUNINGS.standard.strings, { key } = now();
    let base = (((key - 4) % 12) + 12) % 12;
    const box = [[6, 0, 3], [5, 0, 2], [4, 0, 2], [3, 0, 2], [2, 0, 3], [1, 0, 3]];
    if (Math.min(...tuning.strings.map((s, i) => base + standard[i] - s)) < 0) base += 12;
    return box.flatMap(([string, a, b]) => [a, b].map((f) => {
      const shift = standard[6 - string] - tuning.strings[6 - string], midi = standard[6 - string] + base + f;
      return { string, fret: base + f + shift, root: midi % 12 === key % 12, label: name(midi) };
    }));
  };
  function draw() {
    tempo.textContent = `${now().bpm} BPM`;
    keys.value = now().key;
    form.dataset.bars = style().form.length;
    form.replaceChildren(...style().form.map((c) => el('span', {}, chordLabel(c, now().key, name))));
    light(bar);
    const dots = pentatonic(), frets = dots.map((d) => d.fret), low = Math.max(0, Math.min(...frets) - 1);
    const neck = fretboard(low, Math.max(...frets) + 1, tuning.strings.map(name), settings.hand);
    neck.show(dots);
    scale.replaceChildren(neck.node);
    if (!transport.on) message.textContent = `${name(now().key)} minor pentatonic. White is home.`;
  }
  const light = (i) => [...form.children].forEach((x, k) => x.classList.toggle('now', k === i));

  const transport = new Transport({
    begin(ctx) {
      sounds = new Map();
      out = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 4 });
      out.connect(ctx.destination);
      plan = new BackingPlan(settings.backing, now().key, now().bpm);
      plan.start(ctx.currentTime + 0.15);
      from = performance.now();
    },
    schedule(ctx) {
      const t = ctx.currentTime;
      if (plan.next < t) plan.next = t + 0.05; // the phone was busy: carry on from here
      sources = sources.filter((s) => s.until > t);
      for (const e of plan.take(t + AHEAD)) {
        if (e.part === 'bar' || e.part === 'count') queue.push(e);
        if (e.part === 'bar' || off.has(drums[e.part] ?? e.part)) continue;
        play(ctx, e);
      }
    },
    show(ctx) {
      const heard = ctx.currentTime - (ctx.outputLatency || 0);
      while (queue.length && queue[0].t <= heard) {
        const e = queue.shift();
        if (e.part === 'count') message.textContent = `${e.count + 1}…`;
        else { if (bar < 0) message.textContent = 'Solo on the dots. All of them fit.'; bar = e.bar; light(bar); }
      }
    },
    ended(text) {
      const seconds = plan ? Math.round((performance.now() - from) / 1000) : 0;
      if (seconds >= 30) addLog('backing', { style: settings.backing, bpm: now().bpm, seconds });
      plan = null; queue = []; sources = []; sounds = new Map(); bar = -1;
      go.textContent = 'Start';
      draw();
      if (text) message.textContent = text;
    },
  });
  function play(ctx, e) {
    const key = e.midis ? `${e.part} ${e.midis}` : e.part;
    if (!sounds.has(key)) {
      const sr = ctx.sampleRate;
      const a = e.part === 'chord' ? guitar(e.midis, 1.6, sr, style().drive) : e.part === 'bass' ? guitar(e.midis, 1.2, sr, 1.5) : drum(e.part === 'count' ? 'hat' : e.part, sr);
      const buffer = ctx.createBuffer(1, a.length, sr);
      buffer.copyToChannel(a, 0);
      sounds.set(key, buffer);
    }
    const src = new AudioBufferSourceNode(ctx, { buffer: sounds.get(key) }), level = (LEVEL[e.part] ?? 0.9) * e.level;
    const gain = new GainNode(ctx, { gain: level });
    src.connect(gain).connect(out);
    src.start(e.t);
    if (e.dur) { // let go of the string at the end of the note
      gain.gain.setValueAtTime(level, e.t + e.dur * 0.9);
      gain.gain.linearRampToValueAtTime(0, e.t + e.dur * 0.9 + 0.04);
      src.stop(e.t + e.dur * 0.9 + 0.05);
    }
    src.until = e.t + src.buffer.duration;
    sources.push(src);
  }
  function start() { go.textContent = 'Stop'; message.textContent = 'Getting the band ready…'; transport.start(); }
  draw();
  return () => transport.destroy();
}
