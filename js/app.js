import { engine } from './audio.js';
import { load } from './store.js';
import * as tuner from './tuner.js';
import * as notes from './notes.js';
import * as chords from './trainer.js';
import * as learn from './learn.js';
import * as metronome from './metronome.js';
import * as setup from './setup.js';

const pages = { tuner, notes, chords, learn, metronome, setup };
const main = document.querySelector('main');
const mic = document.querySelector('#mic');
const micMessage = document.querySelector('#mic-message');
let unmount = null;

function show() {
  const [first, ...path] = location.hash.slice(1).split('/'); // for example #learn/bends/bend-1
  const id = Object.hasOwn(pages, first) ? first : 'tuner';
  unmount?.();
  document.body.dataset.page = id;
  main.replaceChildren();
  unmount = pages[id].mount(main, path);
  main.scrollTop = 0;
  document.querySelectorAll('nav a').forEach((a) => {
    if (a.hash === `#${id}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function drawMic() {
  mic.dataset.state = engine.state;
  mic.textContent = { off: 'Tap to start listening', starting: 'Starting…', on: 'Listening · tap to stop' }[engine.state];
  micMessage.textContent = engine.message;
  micMessage.hidden = !engine.message;
}
mic.addEventListener('click', () => (engine.state === 'off' ? engine.start() : engine.stop()));
engine.addEventListener('state', drawMic);
// iOS cuts the microphone in the background, so stop cleanly and ask for a tap on return.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && engine.listening) engine.stop();
});

await load();
window.addEventListener('hashchange', show);
show();
drawMic();

// Offline support. A new version waits until you tap Update.
if ('serviceWorker' in navigator) {
  const bar = document.querySelector('#update');
  const offer = (worker) => {
    bar.hidden = false;
    bar.onclick = () => worker.postMessage('activate');
  };
  const hadWorker = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => hadWorker && location.reload());
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    if (reg.waiting && hadWorker) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => w.state === 'installed' && navigator.serviceWorker.controller && offer(w));
    });
    document.addEventListener('visibilitychange', () => !document.hidden && reg.update().catch(() => {}));
  } catch (e) { console.warn('Offline mode unavailable', e); }
}
