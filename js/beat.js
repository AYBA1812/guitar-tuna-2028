// The Beat tab: metronome or backing band.
import { engine } from './audio.js';
import { choice, el } from './dom.js';
import * as metronome from './metronome.js';
import * as backing from './backing.js';

const parts = { click: metronome, backing };
let mode = 'click'; // remembered while the app is open

export function mount(root, path) {
  if (engine.state !== 'off') engine.stop(); // the microphone is not needed here
  if (path[0] === 'backing') mode = 'backing';
  const body = el('div', { class: 'beat-body' });
  let unmount = null;
  const show = (m) => { mode = m; unmount?.(); body.replaceChildren(); unmount = parts[m].mount(body); };
  root.append(el('div', { class: 'beat' }, choice('Sound', [['click', 'Metronome'], ['backing', 'Backing band']], mode, show).node, body));
  show(mode);
  return () => unmount();
}
