import { svg } from './dom.js';

const FRET_W = 52, ROW = 30, TOP = 20, LEFT = 46;

// Draws frets from..to. Call show() with positions to light them up.
export function fretboard(from, to, tuningNames) {
  const cols = to - from + 1;
  const w = LEFT + cols * FRET_W + 8, h = TOP + ROW * 5 + 46;
  const y = (string) => TOP + (string - 1) * ROW; // string 1 (thinnest) on top, as in tab
  const x = (fret) => LEFT + (fret - from) * FRET_W; // left edge of the fret's space
  const root = svg('svg', { viewBox: `0 0 ${w} ${h}`, class: 'fretboard', role: 'img', 'aria-label': `Frets ${from} to ${to}` });
  for (let f = from; f <= to + 1; f++) {
    if (f === 0) continue;
    root.append(svg('line', { x1: x(f), x2: x(f), y1: TOP, y2: y(6), class: f === 1 ? 'nut' : 'fret' }));
  }
  for (let f = Math.max(from, 1); f <= to; f++) {
    const cx = x(f) + FRET_W / 2;
    if ([3, 5, 7, 9, 15, 17, 19, 21].includes(f)) root.append(svg('circle', { cx, cy: y(3.5), r: 6, class: 'inlay' }));
    if (f === 12 || f === 24) root.append(svg('circle', { cx, cy: y(2.5), r: 6, class: 'inlay' }), svg('circle', { cx, cy: y(4.5), r: 6, class: 'inlay' }));
    if ([3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(f)) root.append(svg('text', { x: cx, y: h - 4, class: 'fret-no' }, String(f)));
  }
  for (let s = 1; s <= 6; s++) {
    root.append(svg('line', { x1: LEFT, x2: x(to + 1), y1: y(s), y2: y(s), class: 'string', 'stroke-width': 1 + s * 0.45 }));
    root.append(svg('text', { x: 16, y: y(s) + 7, class: 'string-name' }, tuningNames[6 - s]));
  }
  const dots = svg('g');
  root.append(dots);
  return {
    node: root,
    show(positions, label) {
      dots.replaceChildren(...positions.filter((p) => p.fret >= from && p.fret <= to).flatMap((p) => [
        svg('circle', { cx: x(p.fret) + FRET_W / 2, cy: y(p.string), r: 17, class: 'dot' }),
        svg('text', { x: x(p.fret) + FRET_W / 2, y: y(p.string) + 6, class: 'dot-label' }, label),
      ]));
    },
  };
}
