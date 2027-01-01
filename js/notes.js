import { engine } from './audio.js';
import { settings, addLog } from './store.js';
import { TUNINGS, noteName, octaveOf, fullName, positionsFor } from './theory.js';
import { NoteTracker } from './pitch.js';
import { fretboard } from './fretboard.js';
import { fingerChart, fingerHint, tab } from './diagrams.js';
import { el } from './dom.js';

export function mount(root) {
  const tuning = TUNINGS[settings.tuning];
  const names = tuning.strings.map((m) => noteName(m, tuning.flats));
  const tracker = new NoteTracker();
  const history = [];
  let shown = null, lastHeard = 0, test = null;

  const note = el('div', { class: 'big-note' }, '–');
  const detail = el('div', { class: 'cents' });
  const readout = el('section', { class: 'readout', 'data-tune': 'idle' }, note, detail);
  const past = el('div', { class: 'history' }, tab([], names, 8));
  const place = el('p', { class: 'place', role: 'status' }, 'Play a note to see where it is');
  const boards = [fretboard(0, 12, names, settings.hand), fretboard(13, 24, names, settings.hand)];
  const explore = el('div', { class: 'explore' }, place,
    el('div', { class: 'boards', 'data-hand': settings.hand }, boards.map((b) => b.node)), past,
    el('p', { class: 'hint' }, 'One note at a time. The microphone hears the pitch, not your finger, so every place that note exists lights up. The tab shows the easiest one.'),
    el('button', { type: 'button', class: 'wide', onclick: startTest }, 'Test detection on my guitar'));
  const testBox = el('section', { class: 'test', hidden: true });
  root.append(el('div', { class: 'notes' }, readout, explore, testBox));

  function startTest() {
    const open = tuning.strings;
    const step = (i, fret) => ({ string: 6 - i, fret, midi: open[i] + fret, heard: [] });
    test = { at: 0, steps: [...open.map((_, i) => step(i, 0)), step(0, 12), step(5, 12), step(5, settings.frets)] };
    explore.hidden = true;
    testBox.hidden = false;
    readout.hidden = true;
    tracker.reset();
    drawTest();
  }
  function drawTest(feedback = '') {
    const s = test.steps[test.at];
    if (!s) return finishTest();
    testBox.replaceChildren(
      el('p', { class: 'step-no' }, `Note ${test.at + 1} of ${test.steps.length}`),
      el('h2', {}, `String ${s.string}, ${s.fret ? `fret ${s.fret}` : 'open'}`),
      el('p', { class: 'target' }, fingerHint(s)),
      el('div', { class: 'diagrams' }, fingerChart(s, names, settings.hand),
        tab([{ ...s, label: fullName(s.midi, tuning.flats) }], names, 4)),
      el('p', { class: 'feedback', role: 'status' }, engine.listening ? feedback || 'Pick it and let it ring' : 'Turn the microphone on first'),
      el('div', { class: 'row' },
        el('button', { type: 'button', onclick: () => { s.result = 'skipped'; test.at++; drawTest(); } }, 'Skip'),
        el('button', { type: 'button', onclick: closeTest }, 'Stop test')));
  }
  function finishTest() {
    const steps = test.steps;
    const first = steps.filter((s) => s.result === 'ok' && !s.heard.length).length;
    const label = (s) => s.result === 'skipped' ? 'Skipped'
      : s.heard.length ? `Found, after hearing ${s.heard.map((m) => fullName(m, tuning.flats)).join(', ')}`
      : `✓ ${s.cents > 0 ? '+' : ''}${s.cents} cents`;
    addLog('detection-test', { tuning: settings.tuning, steps: steps.map(({ string, fret, midi, heard, result, cents }) => ({ string, fret, midi, heard, result, cents })) });
    test = null;
    testBox.replaceChildren(
      el('h2', {}, `${first} of ${steps.length} right first time`),
      el('ul', { class: 'results' }, steps.map((s) => el('li', {}, el('b', {}, `String ${s.string} · ${s.fret ? `fret ${s.fret}` : 'open'}`), el('span', {}, label(s))))),
      el('p', { class: 'hint' }, 'These results are saved and added to the report in Setup.'),
      el('button', { type: 'button', class: 'wide', onclick: closeTest }, 'Done'));
  }
  function closeTest() {
    test = null;
    testBox.hidden = true;
    readout.hidden = false;
    explore.hidden = false;
  }

  function onNote(current) {
    const places = positionsFor(current.midi, settings.tuning, settings.frets);
    if (places.length) {
      const easiest = places.reduce((a, b) => (b.fret < a.fret ? b : a));
      history.push({ ...easiest, label: fullName(current.midi, tuning.flats) });
      if (history.length > 8) history.shift();
      past.replaceChildren(tab(history, names, 8));
      place.textContent = `String ${easiest.string}, ${easiest.fret ? `fret ${easiest.fret}` : 'open'}`;
    }
    const s = test?.steps[test.at];
    if (!s) return;
    if (current.midi === s.midi) {
      s.result = 'ok';
      s.cents = Math.round(current.cents);
      test.at++;
      // The same string may still be ringing, so the next step needs a new pick.
      drawTest(`✓ Got ${fullName(current.midi, tuning.flats)}. Next one`);
    } else if (test.at === 0 || current.midi !== test.steps[test.at - 1].midi) {
      if (s.heard.length < 5) s.heard.push(current.midi);
      const octave = (current.midi - s.midi) % 12 === 0;
      drawTest(`Heard ${fullName(current.midi, tuning.flats)}${octave ? ', right note in the wrong octave' : ''}. Try again`);
    }
  }

  function onFrame({ detail: f }) {
    if (f.onset) tracker.attack();
    const { current, started } = tracker.push(f.pitch);
    if (current) {
      lastHeard = f.t;
      readout.classList.remove('old');
      readout.dataset.tune = 'note';
      if (current.midi !== shown) {
        shown = current.midi;
        note.replaceChildren(noteName(shown, tuning.flats), el('sub', {}, String(octaveOf(shown))));
        const places = positionsFor(shown, settings.tuning, settings.frets);
        boards.forEach((b) => b.show(places, noteName(shown, tuning.flats)));
      }
      const c = Math.round(current.cents);
      detail.textContent = `${current.freq.toFixed(1)} Hz · ${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c)} cents`;
      if (started) onNote(current);
    } else if (f.t - lastHeard > 0.5) readout.classList.add('old');
  }
  function onState() {
    tracker.reset();
    lastHeard = 0;
    if (test) drawTest();
  }

  engine.addEventListener('frame', onFrame);
  engine.addEventListener('state', onState);
  return () => {
    engine.removeEventListener('frame', onFrame);
    engine.removeEventListener('state', onState);
  };
}
