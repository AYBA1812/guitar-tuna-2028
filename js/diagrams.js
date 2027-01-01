// Finger-placement chart and guitar tab for single notes.
import { svg } from './dom.js';

// Close-up of five frets with one finger on it. names: string 6 first. hand mirrors the neck.
export function fingerChart({ string, fret }, names, hand) {
  const FW = 62, ROW = 30, LEFT = 50, TOP = 20, COLS = 5;
  const from = fret <= 4 ? 1 : Math.min(fret - 2, 24 - COLS + 1);
  const w = LEFT + COLS * FW + 12, h = TOP + ROW * 5 + 46;
  const X = (v) => (hand === 'left' ? w - v : v);
  const y = (s) => TOP + (s - 1) * ROW;
  const root = svg('svg', { viewBox: `0 0 ${w} ${h}`, class: 'fretboard chart', role: 'img', 'aria-label': fret ? `String ${string}, fret ${fret}` : `String ${string}, open` });
  for (let i = 0; i <= COLS; i++) {
    const v = X(LEFT + i * FW);
    root.append(svg('line', { x1: v, x2: v, y1: TOP, y2: y(6), class: i === 0 && from === 1 ? 'nut' : 'fret' }));
  }
  for (let i = 0; i < COLS; i++) {
    const f = from + i, cx = X(LEFT + (i + 0.5) * FW);
    const dots = [12, 24].includes(f) ? [2.5, 4.5] : [3, 5, 7, 9, 15, 17, 19, 21].includes(f) ? [3.5] : [];
    for (const s of dots) root.append(svg('circle', { cx, cy: y(s), r: 6, class: 'inlay' }));
    root.append(svg('text', { x: cx, y: h - 4, class: f === fret ? 'fret-no here' : 'fret-no' }, String(f)));
  }
  for (let s = 1; s <= 6; s++) {
    const on = s === string ? ' here' : '';
    root.append(svg('line', { x1: X(LEFT), x2: X(LEFT + COLS * FW), y1: y(s), y2: y(s), class: 'string' + on, 'stroke-width': 1 + s * 0.45 + (on ? 1.5 : 0) }));
    root.append(svg('text', { x: X(11), y: y(s) + 7, class: 'string-name' + on }, names[6 - s]));
  }
  // The finger sits just behind the fret wire, not in the middle of the space.
  if (fret) root.append(svg('circle', { cx: X(LEFT + (fret - from + 0.68) * FW), cy: y(string), r: 15, class: 'dot' }));
  else root.append(svg('circle', { cx: X(LEFT - 14), cy: y(string), r: 8, class: 'open-dot' }));
  return root;
}

export function fingerHint({ string, fret }) {
  if (!fret) return `No finger needed. Pick string ${string} open.`;
  return `Press just behind fret ${fret} with your ${fret >= 20 ? 'ring' : 'index'} finger.`;
}

// Tab, oldest note on the left. notes: [{string, fret, label}]; slots fixes the width.
export function tab(notes, names, slots) {
  const ROW = 20, LEFT = 34, STEP = 42, TOP = 34;
  const w = LEFT + slots * STEP + 8, h = TOP + ROW * 5 + 14;
  const y = (s) => TOP + (s - 1) * ROW;
  const root = svg('svg', { viewBox: `0 0 ${w} ${h}`, class: 'tab', role: 'img', 'aria-label': notes.length ? `Tab: ${notes.map((n) => `string ${n.string} fret ${n.fret}`).join(', ')}` : 'Empty tab' });
  for (let s = 1; s <= 6; s++) {
    root.append(svg('text', { x: 12, y: y(s) + 6, class: 'tab-name' }, names[6 - s]),
      svg('line', { x1: LEFT - 6, x2: w - 2, y1: y(s), y2: y(s) }));
  }
  root.append(svg('line', { x1: LEFT - 6, x2: LEFT - 6, y1: y(1), y2: y(6) }));
  notes.forEach((n, i) => {
    const cx = LEFT + (i + 0.5) * STEP, last = i === notes.length - 1 ? ' last' : '';
    const wide = n.fret > 9 ? 30 : 18;
    root.append(svg('rect', { x: cx - wide / 2, y: y(n.string) - 10, width: wide, height: 20, class: 'tab-gap' }),
      svg('text', { x: cx, y: y(n.string) + 7, class: 'tab-fret' + last }, String(n.fret)),
      svg('text', { x: cx, y: 16, class: 'tab-note' + last }, n.label));
  });
  return root;
}

// Standard chord box: nut at the top, string 6 on the left (on the right for left-handed players).
export function chordBox(chord, id, hand) {
  const COL = 38, ROW = 44, LEFT = 40, TOP = 62, ROWS = 4;
  const used = chord.frets.filter((f) => f > 0);
  const from = Math.max(...used) > ROWS ? Math.min(...used) : 1;
  const w = LEFT * 2 + COL * 5, h = TOP + ROW * ROWS + 12;
  const X = (i) => LEFT + (hand === 'left' ? 5 - i : i) * COL; // i: 0 is string 6
  const y = (fret) => TOP + (fret - from + 0.56) * ROW;
  const words = chord.frets.map((f, i) => `string ${6 - i} ${f === null ? 'muted' : f ? `fret ${f} finger ${chord.fingers[i]}` : 'open'}`).join(', ');
  const root = svg('svg', { viewBox: `0 0 ${w} ${h}`, class: 'chord-box', role: 'img', 'aria-label': `${chord.name}: ${words}` });
  root.append(svg('text', { x: w / 2, y: 28, class: 'chord-name' }, id));
  for (let r = 0; r <= ROWS; r++) root.append(svg('line', { x1: LEFT, x2: w - LEFT, y1: TOP + r * ROW, y2: TOP + r * ROW, class: r === 0 && from === 1 ? 'nut' : 'fret' }));
  for (let i = 0; i < 6; i++) root.append(svg('line', { x1: X(i), x2: X(i), y1: TOP, y2: TOP + ROWS * ROW, class: 'string', 'stroke-width': 4 - i * 0.45 }));
  if (from > 1) root.append(svg('text', { x: hand === 'left' ? w - 14 : 14, y: y(from) + 7, class: 'fret-no' }, String(from)));
  if (chord.barre) root.append(svg('line', { x1: X(6 - chord.barre.from), x2: X(6 - chord.barre.to), y1: y(chord.barre.fret), y2: y(chord.barre.fret), class: 'barre' }));
  chord.frets.forEach((f, i) => {
    if (!f) root.append(svg('text', { x: X(i), y: TOP - 9, class: f === null ? 'mute' : 'open' }, f === null ? '✕' : '○'));
    else {
      root.append(svg('circle', { cx: X(i), cy: y(f), r: 16, class: 'dot' }));
      root.append(svg('text', { x: X(i), y: y(f) + 7, class: 'dot-label' }, String(chord.fingers[i])));
    }
  });
  return root;
}
