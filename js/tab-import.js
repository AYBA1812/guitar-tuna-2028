// Reads ordinary text tab (six lines of dashes and numbers). No browser APIs.
import { CHORDS } from './chords.js';
import { noteName } from './theory.js';

const MAX_BARS = 64;
const label = /^\s*(?:[A-Ga-g][#b♯♭]?)?\s*(?=[|\-:\d])/;
const allowed = /^[-\d|hHpPsSbBrRtTxXvV/\\~^()<>*=.: ]+$/;
const body = (line) => line.replace(label, '');
const isTab = (line) => (line.match(/-/g)?.length ?? 0) >= 3 && allowed.test(body(line));

// timing 'spacing' takes the rhythm from the distances in the text; 'even' makes every note an eighth.
// Throws an Error with a message for the user.
export function importTab(text, strings, timing = 'spacing') {
  const groups = [];
  let run = [];
  for (const line of [...text.replace(/[–—−]/g, '-').split(/\r?\n/), '']) {
    if (isTab(line)) run.push(body(line).trimEnd());
    else if (run.length) { groups.push(run); run = []; }
  }
  if (!groups.length) throw new Error('No tab found. Paste six lines of dashes and numbers.');
  const systems = [];
  for (const g of groups) {
    if (g.length % 6) throw new Error(`Each part needs 6 lines, one per string. I found ${g.length} together.`);
    for (let i = 0; i < g.length; i += 6) systems.push(g.slice(i, i + 6));
  }

  let muted = 0;
  const bars = [];
  for (const system of systems) {
    const width = Math.max(...system.map((l) => l.length));
    const rows = system.map((l) => l.padEnd(width, '-'));
    let from = 0;
    for (let c = 0; c <= width; c++) {
      if (c < width && rows.filter((r) => r[c] === '|').length < 4) continue;
      const part = rows.map((r) => r.slice(from, c).replace(/\|/g, '-'));
      if (c - from >= 3 || part.some((r) => /\d/.test(r))) bars.push({ width: c - from, columns: readBar(part) });
      from = c + 1;
    }
  }
  function readBar(part) {
    const columns = new Map();
    part.forEach((row, k) => {
      let last = null;
      for (let i = 0; i < row.length; i++) {
        if (/[xX]/.test(row[i])) { muted++; last = null; continue; }
        if (!/\d/.test(row[i])) continue;
        let digits = row[i];
        if (/\d/.test(row[i + 1] ?? '') && Number(digits + row[i + 1]) <= 24 && digits !== '0') digits += row[i + 1];
        const at = i, fret = Number(digits), mark = (row.slice(0, i).match(/[a-zA-Z/\\^]?[(<]?$/)?.[0] ?? '').replace(/[(<]/, '').toLowerCase();
        i += digits.length - 1;
        if (last && (mark === 'b' || mark === '^')) { last.tech = 'b'; last.rise = Math.max(1, Math.min(4, fret - last.fret)); continue; }
        if (mark === 'r') continue; // letting a bend back down
        const after = row.slice(i + 1).match(/^[)>]?([bB^~vV])(?!\d|\()/)?.[1];
        last = { string: k + 1, fret, tech: /[hpst/\\]/.test(mark) ? (/[s/\\]/.test(mark) ? 's' : 'h') : '', rise: 0 };
        if (!last.tech && after) { if (/[bB^]/.test(after)) { last.tech = 'b'; last.rise = 2; } else last.tech = 'v'; }
        if (!columns.has(at)) columns.set(at, []);
        columns.get(at).push(last);
      }
    });
    // Two-digit frets push their neighbours one place along: join columns that belong together.
    const out = [];
    for (const [at, notes] of [...columns].sort((a, b) => a[0] - b[0])) {
      const prev = out.at(-1);
      if (prev && at - prev.at === 1 && !notes.some((n) => prev.notes.some((m) => m.string === n.string))) prev.notes.push(...notes);
      else out.push({ at, notes });
    }
    return out;
  }
  if (bars.length > MAX_BARS) throw new Error(`This tab has ${bars.length} bars. Please import up to ${MAX_BARS} at a time.`);
  if (!bars.some((b) => b.columns.length)) throw new Error('This tab has no fret numbers.');

  const timed = [];
  let beats = bars.length * 4;
  if (timing === 'even') {
    bars.flatMap((b) => b.columns).forEach((c, i) => timed.push({ beat: i * 0.5, notes: c.notes }));
    beats = Math.ceil(timed.length / 8) * 4;
  } else {
    const lead = Math.min(2, ...bars.filter((b) => b.columns.length).map((b) => b.columns[0].at));
    bars.forEach((bar, k) => {
      const places = bar.columns.map((c) => ((c.at - lead) / Math.max(1, bar.width - lead)) * 4);
      let at = null;
      for (const grid of [0.5, 0.25]) {
        const snapped = places.map((p) => Math.min(4 - grid, Math.round(p / grid) * grid));
        if (new Set(snapped).size === snapped.length) { at = snapped; break; }
      }
      at ??= places.map((_, i) => (i * 4) / places.length);
      bar.columns.forEach((c, i) => timed.push({ beat: k * 4 + at[i], notes: c.notes }));
    });
  }

  const shapes = new Map(), events = [];
  timed.forEach(({ beat, notes }, i) => {
    const dur = (timed[i + 1]?.beat ?? beats) - beat, prev = events.at(-1);
    const placed = notes.map((n) => ({ string: n.string, fret: n.fret, midi: strings[6 - n.string] + n.fret })).sort((a, b) => b.string - a.string);
    if (placed.length > 1) {
      const frets = Array(6).fill(null);
      placed.forEach((n) => { frets[6 - n.string] = n.fret; });
      const key = frets.map((f) => f ?? 'x').join(' ');
      if (!shapes.has(key)) shapes.set(key, nameShape(frets, placed, key));
      const shape = shapes.get(key);
      events.push({ beat, dur, chord: shape.label, shape, notes: placed, tech: '', mute: false });
      return;
    }
    let { tech, rise } = notes[0];
    const [note] = placed;
    if (tech === 'h' || tech === 's') {
      // Only a change of fret on the string that was just played can sound without a pick
      if (!prev || prev.chord || prev.notes[0].string !== note.string || prev.notes[0].fret === note.fret) tech = '';
      else if (tech === 'h' && note.fret < prev.notes[0].fret) tech = 'p';
    }
    events.push({ beat, dur, tech, mute: false, rise, notes: placed, midi: note.midi + rise });
  });
  return { events, beats, bars: beats / 4, muted };
}

function nameShape(frets, notes, key) {
  for (const [id, c] of Object.entries(CHORDS)) if (c.frets.every((f, i) => f === frets[i])) return { ...c, label: id };
  const root = notes[0].midi, power = notes.every((n) => [0, 7].includes((n.midi - root) % 12)) && notes.some((n) => (n.midi - root) % 12 === 7);
  return { name: `Shape ${key}`, label: power ? `${noteName(root)}5` : 'Chord', frets, fingers: null, barre: null };
}
