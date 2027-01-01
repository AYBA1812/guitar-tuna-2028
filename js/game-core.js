// Ear and fretboard games: the questions. No browser APIs. rand() returns 0 to 1.
import { noteName } from './theory.js';

export const ROUNDS = 10;
export const GAMES = {
  interval: { title: 'How far apart?', about: 'Hear two notes and name the distance', guitar: false, sound: true },
  quality: { title: 'Major or minor?', about: 'Hear a chord and name its type', guitar: false, sound: true },
  name: { title: 'Name the note', about: 'See a dot on the neck and name it', guitar: false, sound: false },
  find: { title: 'Find the note', about: 'Play the note you are asked for', guitar: true, sound: false },
  echo: { title: 'Play it back', about: 'Hear a note and find it on your guitar', guitar: true, sound: true },
};
const INTERVALS = ['', 'Half step', 'Whole step', 'Minor third', 'Major third', 'Fourth', 'Tritone', 'Fifth', 'Minor sixth', 'Major sixth', 'Minor seventh', 'Major seventh', 'Octave'];
const QUALITIES = { Major: [0, 4, 7, 12], Minor: [0, 3, 7, 12], Seventh: [0, 4, 7, 10], 'Power chord': [0, 7, 12] };
// Notes of A minor pentatonic on the three thin strings: [string, fret]
export const ECHO_DOTS = [[3, 5], [3, 7], [2, 5], [2, 8], [1, 5], [1, 8]];

const pick = (list, rand) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const fourWith = (answer, all, rand) => shuffle([answer, ...shuffle(all.filter((x) => x !== answer), rand).slice(0, 3)], rand);

// level: 'easy' or 'hard'. last: the question before, so that none comes twice in a row.
export function question(game, level, strings, flats, rand, last = null) {
  for (;;) {
    const q = build(game, level === 'hard', strings, flats, rand);
    if (!last || q.key !== last.key) return q;
  }
}
function build(game, hard, strings, flats, rand) {
  if (game === 'interval') {
    const size = pick(hard ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [2, 4, 7, 12], rand), low = 48 + Math.floor(rand() * 13);
    const answer = INTERVALS[size];
    return { key: `${size}/${low}`, play: [low, low + size], answer, options: hard ? fourWith(answer, INTERVALS.slice(1), rand) : [2, 4, 7, 12].map((i) => INTERVALS[i]) };
  }
  if (game === 'quality') {
    const options = hard ? Object.keys(QUALITIES) : ['Major', 'Minor'], answer = pick(options, rand), root = 45 + Math.floor(rand() * 12);
    return { key: `${answer}/${root}`, together: true, play: QUALITIES[answer].map((i) => root + i), answer, options };
  }
  if (game === 'echo' && !hard) {
    const [string, fret] = pick(ECHO_DOTS, rand), midi = strings[6 - string] + fret;
    return { key: String(midi), play: [midi], midi, string, fret, answer: noteName(midi, flats) };
  }
  for (;;) {
    const string = 1 + Math.floor(rand() * 6), fret = Math.floor(rand() * (hard ? 13 : 6)), midi = strings[6 - string] + fret, answer = noteName(midi, flats);
    if (!hard && answer.length > 1) continue; // natural notes only
    const names = Array.from({ length: 12 }, (_, i) => noteName(i, flats)).filter((n) => hard || n.length === 1);
    return { key: String(midi), midi, string, fret, play: [midi], answer, options: fourWith(answer, names, rand) };
  }
}
