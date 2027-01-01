// Daily plan and progress, worked out from the practice log. No browser APIs.
import { LESSONS, EXERCISES } from './lessons.js';
import { SONGS } from './songs.js';
import { GAMES } from './game-core.js';
import { STYLES } from './backing-core.js';

// The order in which a beginner meets new exercises.
const PATH = ['open-1', 'power-1', 'alt-1', 'penta-1', 'open-2', 'hammer-1', 'palm-1', 'pull-1', 'major-1', 'slide-1', 'penta-2', 'palm-2', 'vibrato-1', 'bend-1', 'solo-1', 'barre-1', 'bend-2', 'solo-2', 'barre-2'];
const WARMUPS = ['alt-1', 'penta-1', 'major-1', 'hammer-1', 'penta-2'];
const PAIRS = [['Em', 'Am'], ['Em', 'G'], ['G', 'D'], ['C', 'Am'], ['C', 'G'], ['A', 'D'], ['E', 'A'], ['D', 'Dm'], ['G', 'C'], ['C', 'F'], ['A', 'Bm']];
const GOAL = 30; // changes in a minute before a pair counts as learned
const GOOD = 85;

// Local calendar day of a date, as 2027-01-31.
export const dayOf = (date) => { const d = new Date(date); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (day, n) => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d + n, 12)); };
const dayNumber = (day) => Math.round(Date.parse(`${day}T12:00:00Z`) / 864e5);
const num = Number.isFinite;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const plays = (log) => log.filter((e) => e.type === 'play' && e.data?.mode === 'play' && typeof e.data.id === 'string' && num(e.data.score) && num(e.data.speed));
const mastered = (d) => d.full && d.score >= GOOD && d.speed >= 100;
const pairOf = (a, b) => [a, b].sort().join('-');

// Seven steps or fewer, always 30 minutes. Only looks at earlier days, so the plan stays put during the day.
export function makePlan(log, today) {
  const old = log.filter((e) => dayOf(e.date) < today), now = log.filter((e) => dayOf(e.date) === today), n = dayNumber(today);
  const tried = new Map();
  for (const { data, date } of plays(old)) if (Object.hasOwn(EXERCISES, data.id)) {
    const t = tried.get(data.id) ?? { scores: [], done: false };
    t.scores.push(data.score); t.done ||= mastered(data); t.last = date;
    tried.set(data.id, t);
  }
  const recent = (id) => Math.round(mean(tried.get(id).scores.slice(-3)));
  const open = [...tried.keys()].filter((id) => !tried.get(id).done).sort((a, b) => recent(a) - recent(b));
  const known = [...tried.keys()].filter((id) => tried.get(id).done).sort((a, b) => (tried.get(a).last < tried.get(b).last ? -1 : 1));
  const fresh = PATH.filter((id) => !tried.has(id));
  const used = new Set();
  const take = (...lists) => { const id = lists.flat().find((x) => !used.has(x)); if (id) used.add(id); return id; };
  const exercise = (kind, id, minutes, why) => ({ id: kind, kind: 'play', target: id, minutes, title: EXERCISES[id].title, why, href: `#learn/${EXERCISES[id].lesson}/${id}` });

  const weak = take(open, known, fresh), fromWeak = tried.has(weak);
  const weakWhy = !fromWeak ? 'Your first exercise' : tried.get(weak).done ? 'Keep it fresh' : `Your weak spot: ${recent(weak)}% lately`;
  const next = open.length > 3 ? take(open, fresh, known) : take(fresh, open, known);
  const warm = take(WARMUPS.map((_, i) => WARMUPS[(i + n) % WARMUPS.length]).filter((id) => tried.has(id)), WARMUPS, PATH);

  const best = {};
  for (const e of old) if (e.type === 'chord-changes' && num(e.data?.count)) best[e.data.pair] = Math.max(best[e.data.pair] ?? 0, e.data.count);
  const learning = PAIRS.filter((p) => best[pairOf(...p)] < GOAL).sort((a, b) => best[pairOf(...a)] - best[pairOf(...b)]);
  const newPair = PAIRS.find((p) => !(pairOf(...p) in best));
  const pair = (learning.length < 2 && newPair && (learning.length === 0 || n % 2)) ? newPair : learning[0] ?? PAIRS[n % PAIRS.length];
  const pairBest = best[pairOf(...pair)];

  let last;
  if (n % 3 === 0) {
    const song = SONGS[Math.floor(n / 3) % SONGS.length];
    last = { id: 'fun', kind: 'play', target: song.id, title: song.title, why: `Song: ${song.style}`, href: `#learn/songs/${song.id}` };
  } else if (n % 3 === 1) {
    const ids = Object.keys(GAMES), rate = (id) => { const g = old.filter((e) => e.type === 'game' && e.data?.game === id && num(e.data.right) && e.data.total > 0).slice(-3); return g.length ? mean(g.map((e) => e.data.right / e.data.total)) : 0.5; };
    const id = [...ids.slice(n % 5), ...ids.slice(0, n % 5)].sort((a, b) => rate(a) - rate(b))[0];
    last = { id: 'fun', kind: 'game', target: id, title: GAMES[id].title, why: 'Train your ear and your eye', href: `#learn/games/${id}` };
  } else {
    const id = Object.keys(STYLES)[Math.floor(n / 3) % 4];
    last = { id: 'fun', kind: 'backing', target: id, title: `${STYLES[id].name} backing track`, why: 'Play freely with the pentatonic scale', href: '#metronome/backing' };
  }
  const items = [
    { id: 'tune', kind: 'tune', title: 'Tune your guitar', why: 'All six strings', minutes: 2, href: '#tuner' },
    exercise('warm', warm, 5, 'Warm-up: slow and relaxed'),
    { id: 'chords', kind: 'chords', target: pairOf(...pair), pair, title: `${pair[0]} and ${pair[1]} changes`, why: pairBest === undefined ? 'A new pair of chords' : `Your best is ${pairBest} a minute`, minutes: 5, href: '#chords/change' },
    exercise('weak', weak, 8, weakWhy),
    exercise('next', next, 6, tried.has(next) ? `Lately ${recent(next)}%` : 'New for you'),
    { ...last, minutes: 4 },
  ];
  const did = (i) => now.some(({ type, data }) => (type === 'plan' && data?.id === i.id)
    || (i.kind === 'play' && type === 'play' && data?.id === i.target) || (i.kind === 'chords' && type === 'chord-changes' && data?.pair === i.target)
    || (i.kind === 'game' && type === 'game' && data?.game === i.target) || (i.kind === 'backing' && type === 'backing'));
  return items.map((i) => ({ ...i, done: did(i) }));
}

const PRACTICE = new Set(['play', 'chord-changes', 'game', 'backing', 'plan', 'detection-test']);
export function progress(log, today) {
  const practice = log.filter((e) => PRACTICE.has(e.type));
  const days = new Set(practice.map((e) => dayOf(e.date)));
  // Today still counts as open: the streak only breaks after a whole day without practice.
  let streak = 0;
  for (let d = days.has(today) ? today : addDays(today, -1); days.has(d); d = addDays(d, -1)) streak++;
  let longest = 0;
  for (const d of days) if (!days.has(addDays(d, -1))) { let k = 0; for (let x = d; days.has(x); x = addDays(x, 1)) k++; longest = Math.max(longest, k); }
  const all = plays(log);
  const history = Array.from({ length: 14 }, (_, i) => {
    const day = addDays(today, i - 13), scores = all.filter((e) => dayOf(e.date) === day).map((e) => e.data.score);
    return { day, rounds: scores.length, score: scores.length ? Math.round(mean(scores)) : null, practised: days.has(day) };
  });
  const names = Object.fromEntries([...LESSONS.flatMap((l) => l.exercises), ...SONGS].map((e) => [e.id, e]));
  const speeds = [];
  for (const id of new Set(all.map((e) => e.data.id))) {
    const mine = all.filter((e) => e.data.id === id && e.data.full), clean = mine.filter((e) => e.data.score >= GOOD);
    if (!mine.length) continue;
    const top = clean.length ? Math.max(...clean.map((e) => e.data.speed)) : null;
    speeds.push({ id, title: names[id]?.title ?? null, bpm: names[id]?.bpm ?? null, speed: top, score: Math.max(...mine.map((e) => e.data.score)) });
  }
  speeds.sort((a, b) => (b.speed ?? 0) - (a.speed ?? 0) || b.score - a.score);
  const pairs = {};
  for (const e of log) if (e.type === 'chord-changes' && num(e.data?.count)) pairs[e.data.pair] = Math.max(pairs[e.data.pair] ?? 0, e.data.count);
  const games = {};
  for (const e of log) if (e.type === 'game' && Object.hasOwn(GAMES, e.data?.game) && num(e.data.right) && e.data.total > 0) { const g = (games[e.data.game] ??= { right: 0, total: 0 }); g.right += e.data.right; g.total += e.data.total; }
  return { streak, longest, days: days.size, rounds: all.length, history, speeds, pairs: Object.entries(pairs).sort((a, b) => b[1] - a[1]), games };
}
