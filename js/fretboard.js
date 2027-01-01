import { svg } from './dom.js';

const FRET_W = 52, ROW = 30, TOP = 20, LEFT = 46;

// Draws frets from..to; a left-handed neck is mirrored, with the nut on the right. Call show() with positions to light them up.
export function fretboard(from, to, tuningNames, hand) {
  const cols = to - from + 1;
  const w = LEFT + cols * FRET_W + 8, h = TOP + ROW * 5 + 46;
  const y = (string) => TOP + (string - 1) * ROW; // string 1 (thinnest) on top, as in tab
  const mirror = (v) => (hand === 'left' ? w - v : v);
  const x = (fret) => mirror(LEFT + (fret - from) * FRET_W); // nut-side edge of the fret's space
  const mid = (fret) => mirror(LEFT + (fret - from + 0.5) * FRET_W);
  const root = svg('svg', { viewBox: `0 0 ${w} ${h}`, class: 'fretboard', role: 'img', 'aria-label': `Frets ${from} to ${to}` });
  for (let f = from; f <= to + 1; f++) {
    if (f === 0) continue;
    root.append(svg('line', { x1: x(f), x2: x(f), y1: TOP, y2: y(6), class: f === 1 ? 'nut' : 'fret' }));
  }
  for (let f = Math.max(from, 1); f <= to; f++) {
    const cx = mid(f);
    if ([3, 5, 7, 9, 15, 17, 19, 21].includes(f)) root.append(svg('circle', { cx, cy: y(3.5), r: 6, class: 'inlay' }));
    if (f === 12 || f === 24) root.append(svg('circle', { cx, cy: y(2.5), r: 6, class: 'inlay' }), svg('circle', { cx, cy: y(4.5), r: 6, class: 'inlay' }));
    if ([3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(f)) root.append(svg('text', { x: cx, y: h - 4, class: 'fret-no' }, String(f)));
  }
  for (let s = 1; s <= 6; s++) {
    root.append(svg('line', { x1: mirror(LEFT), x2: x(to + 1), y1: y(s), y2: y(s), class: 'string', 'stroke-width': 1 + s * 0.45 }));
    root.append(svg('text', { x: mirror(16), y: y(s) + 7, class: 'string-name' }, tuningNames[6 - s]));
  }
  const dots = svg('g');
  root.append(dots);
  return {
    node: root,
    show(positions, label) {
      dots.replaceChildren(...positions.filter((p) => p.fret >= from && p.fret <= to).flatMap((p) => [
        svg('circle', { cx: mid(p.fret), cy: y(p.string), r: 15, class: p.root ? 'dot root' : 'dot' }),
        svg('text', { x: mid(p.fret), y: y(p.string) + 6, class: 'dot-label' }, p.label ?? label),
      ]));
    },
    // A curved arrow along one string, for hammer-ons, pull-offs and slides.
    arrow({ string, from: a, to: b, text }) {
      const x1 = mid(a), x2 = mid(b), top = y(string) - 20, d = Math.sign(x2 - x1);
      root.append(svg('path', { class: 'move', d: `M${x1} ${top} Q${(x1 + x2) / 2} ${top - 34} ${x2} ${top} m${-d * 13} -4 l${d * 13} 4 l${-d * 2} -13` }),
        svg('text', { class: 'move-label', x: (x1 + x2) / 2, y: top - 24 }, text));
    },
    // An arrow across the strings, for bends and vibrato.
    bend({ string, fret, text }) {
      const cx = mid(fret), up = y(string) - 18, end = y(1) - 6, double = text === 'shake';
      const from = double ? y(string) + 46 : up;
      root.append(svg('path', { class: 'move', d: double ? `M${cx - 30} ${up + 6} L${cx - 30} ${from - 20} m-7 -9 l7 9 l7 -9 M${cx - 37} ${up + 15} l7 -9 l7 9` : `M${cx} ${up} L${cx} ${end} m-8 11 l8 -11 l8 11` }),
        svg('text', { class: 'move-label', x: cx + (double ? -66 : 36), y: y(string) - 20 }, text));
    },
  };
}
