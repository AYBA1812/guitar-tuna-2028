# Guitar Coach

An offline web app that teaches electric guitar and listens through the microphone. Plain HTML, CSS and JavaScript: no build step, no dependencies, no server, no tracking. Audio is processed on the device and never recorded or uploaded.

**Phase 1:** tuner with a live pitch graph and headstock, note detection, microphone setup, backup.

**Phase 2:** metronome, chord check and one-minute chord changes.

**Phase 3:** 13 lessons with diagrams and exercises, and play-along with scoring, speed, loop and wait-for-me.

**Phase 4:** backing band (blues, rock, metal, funk), ear and fretboard games, original songs, import of text tabs, a daily 30-minute plan that follows your weak spots, and progress.

Exercises are written in a small text notation, explained at the top of `js/lessons.js`.

## Publish
Repository Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

## Release
Change the version in both `js/version.js` and `CACHE` in `sw.js`, and add any new file to `FILES` in `sw.js`.

## Test
`npm test` (Node 22 or later, nothing to install). To run it locally: `python3 -m http.server`, then open `http://localhost:8000`.
