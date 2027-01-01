import { engine } from './audio.js';
import { settings, setSetting } from './store.js';
import { TUNINGS, midiToFreq, freqToMidi, noteName, fullName } from './theory.js';
import { median } from './pitch.js';
import { el, choice } from './dom.js';

const IN_TUNE = 5; // cents
const HOLD = 0.6; // seconds in tune before a string is ticked

export function mount(root) {
  let locked = null; // string index, or null for automatic
  let recent = [], lastString = null, lastHeard = 0, tunedSince = null;
  const ticked = new Set();
  const tuning = () => TUNINGS[settings.tuning];

  const note = el('div', { class: 'big-note' }, '–');
  const cents = el('div', { class: 'cents' });
  const advice = el('div', { class: 'advice', role: 'status' }, 'Play one string');
  const needle = el('div', { class: 'needle' });
  const gauge = el('div', { class: 'gauge', 'aria-hidden': 'true' }, el('div', { class: 'zone' }),
    [-50, -25, 0, 25, 50].map((c) => { const t = el('i'); t.style.left = `${c + 50}%`; return t; }), needle);
  const strings = el('div', { class: 'strings', role: 'group', 'aria-label': 'Choose a string' });
  const auto = el('button', { type: 'button', onclick: () => lock(null) }, 'Auto');
  const tone = el('button', { type: 'button', onclick: playTone }, 'Hear it');
  const panel = el('section', { class: 'readout', 'data-tune': 'idle' }, note, cents, gauge, advice);

  const picker = choice('Tuning', Object.entries(TUNINGS).map(([id, t]) => [id, t.label]), settings.tuning, (id) => {
    setSetting('tuning', id);
    ticked.clear();
    lock(null);
  });
  root.append(el('div', { class: 'tuner' }, picker.node, panel,
    el('div', { class: 'controls' }, strings, el('div', { class: 'row' }, auto, tone))));

  function drawStrings() {
    strings.replaceChildren(...tuning().strings.map((m, i) => el('button', {
      type: 'button', 'aria-pressed': String(locked === i), class: ticked.has(i) ? 'tuned' : null,
      'aria-label': `String ${6 - i}, ${fullName(m, tuning().flats)}${ticked.has(i) ? ', tuned' : ''}`,
      onclick: () => lock(i),
    }, el('b', {}, noteName(m, tuning().flats)), el('small', {}, ticked.has(i) ? '✓' : String(6 - i)))));
    auto.setAttribute('aria-pressed', String(locked === null));
    tone.disabled = locked === null;
  }
  function lock(i) {
    locked = i;
    lastString = null;
    recent = [];
    tunedSince = null;
    idle();
    drawStrings();
  }
  function idle() {
    panel.dataset.tune = 'idle';
    note.textContent = locked === null ? '–' : noteName(tuning().strings[locked], tuning().flats);
    cents.textContent = '';
    needle.style.transform = '';
    advice.textContent = locked === null ? 'Play one string' : `Play string ${6 - locked}`;
  }
  function playTone() {
    if (!engine.listening) { advice.textContent = 'Turn the microphone on first'; return; }
    recent = [];
    engine.playTone(midiToFreq(tuning().strings[locked]));
  }

  function onFrame({ detail: f }) {
    if (!f.pitch || f.pitch.clarity < 0.75) {
      if (f.t - lastHeard > 0.25) { recent = []; tunedSince = null; }
      if (f.t - lastHeard > 3 && panel.dataset.tune !== 'idle') idle();
      else if (f.t - lastHeard > 0.5) panel.classList.add('old');
      return;
    }
    if (f.onset) recent = []; // strings start slightly sharp, so begin again on each pick
    lastHeard = f.t;
    recent.push(f.pitch.freq);
    if (recent.length > 7) recent.shift();
    if (recent.length < 3) return;
    panel.classList.remove('old');

    const exact = freqToMidi(median(recent));
    const open = tuning().strings;
    const i = locked ?? open.reduce((b, m, k) => (Math.abs(exact - m) < Math.abs(exact - open[b]) ? k : b), 0);
    let off = (exact - open[i]) * 100;
    // With a chosen string, the 12th-fret harmonic counts as that string.
    if (locked !== null && Math.abs(off - 1200) < 200) off -= 1200;
    if (i !== lastString) { lastString = i; tunedSince = null; }

    const ok = Math.abs(off) <= IN_TUNE;
    const rounded = Math.round(off);
    panel.dataset.tune = ok ? 'ok' : off < 0 ? 'flat' : 'sharp';
    note.textContent = noteName(open[i], tuning().flats);
    const far = Math.abs(off) > 100;
    cents.textContent = far
      ? `${(Math.abs(off) / 100).toFixed(1)} semitones ${off < 0 ? 'low' : 'high'}`
      : `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)} cents`;
    needle.style.transform = `translateX(${Math.max(-50, Math.min(50, off))}%)`;
    advice.textContent = ok ? '✓ In tune'
      : off < -450 ? `▲ Very low. Is this string ${6 - i}?`
      : off > 450 ? `▼ Very high. Is this string ${6 - i}?`
      : off < 0 ? '▲ Tighten' : '▼ Loosen';

    if (!ok) tunedSince = null;
    else {
      tunedSince ??= f.t;
      if (f.t - tunedSince > HOLD && !ticked.has(i)) { ticked.add(i); drawStrings(); }
    }
    if (Math.abs(off) > 15 && ticked.delete(i)) drawStrings();
  }

  lock(null);
  engine.addEventListener('frame', onFrame);
  return () => engine.removeEventListener('frame', onFrame);
}
