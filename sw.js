// Keeps the whole app on the phone. Change CACHE on every release so phones pick it up.
const PREFIX = 'guitar-coach-';
const CACHE = PREFIX + '4.0';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/audio.js', 'js/backing-core.js', 'js/backing.js', 'js/beat.js', 'js/capture-worklet.js', 'js/chords.js', 'js/diagrams.js', 'js/dom.js', 'js/fretboard.js', 'js/game-core.js', 'js/games.js', 'js/headstock.js', 'js/hub.js', 'js/latency.js', 'js/learn.js', 'js/lessons.js', 'js/metronome-core.js', 'js/metronome.js', 'js/music-render.js', 'js/notes.js', 'js/pitch-graph.js', 'js/pitch.js', 'js/plan.js', 'js/play.js', 'js/pluck.js', 'js/scoring.js', 'js/session.js', 'js/setup.js', 'js/songs.js', 'js/speaker.js', 'js/store.js', 'js/tab-import.js', 'js/tabview.js', 'js/theory.js', 'js/trainer.js', 'js/transport.js', 'js/tuner-logic.js', 'js/tuner.js', 'js/version.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  // Other apps on the same github.io address have their own caches: only remove ours.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => e.data === 'activate' && self.skipWaiting());
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((hit) => hit ?? fetch(e.request)));
});
