// Our own six-in-line headstock with a button beside each peg.
// Drawn left-handed (pegs on the right, low E rightmost); right-handed is the mirror image.
import { svg, el } from './dom.js';

const W = 300, ROW = 100, H = 640, NUT = 600; // the button grid in style.css uses the same 6 x 100 + 40
const BODY = 'M206 600C207 584 230 582 230 556L193 44C190 14 158 4 128 12C88 22 70 48 76 92C82 138 54 176 47 252C39 340 30 424 40 504C46 552 64 566 64 600Z';

export function headstock(onpick) {
  const art = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'headstock-art', 'aria-hidden': 'true' });
  const g = svg('g');
  art.append(g);
  g.append(svg('path', { d: BODY, class: 'wood' }), svg('path', { d: `M64 ${NUT}H206V${H}H64Z`, class: 'neck' }));

  // index 0 is string 6, whose peg is the lowest one, closest to the nut
  const parts = [0, 1, 2, 3, 4, 5].map((i) => {
    const y = (5 - i) * ROW + ROW / 2;
    const edge = 193 + ((y - 44) / 512) * 37; // the sloping peg side of the body
    const post = edge - 32;
    const nutX = 190 - i * 22;
    const part = svg('g', { class: 'part' },
      svg('line', { x1: edge + 46, x2: W, y1: y, y2: y, class: 'lead' }),
      svg('line', { x1: post, x2: edge + 14, y1: y, y2: y, class: 'shaft' }),
      svg('rect', { x: edge + 12, y: y - 24, width: 36, height: 48, rx: 15, class: 'peg' }),
      svg('path', { d: `M${nutX} ${H}V${NUT}L${post} ${y}`, class: 'wire', 'stroke-width': 7 - i * 0.8 }),
      svg('circle', { cx: post, cy: y, r: 13, class: 'post' }));
    return part;
  });
  g.append(...parts, svg('rect', { x: 60, y: NUT - 7, width: 150, height: 13, rx: 4, class: 'nut-bar' }));

  const buttons = parts.map((_, i) => el('button', { type: 'button', onclick: () => onpick(i) }, el('span')));
  const node = el('div', { class: 'headstock' }, art, el('div', { class: 'pegs', role: 'group', 'aria-label': 'Strings' }, [...buttons].reverse()));
  return {
    node,
    // labels: note names, string 6 first. selected: index. done: Set of indexes.
    draw({ labels, selected, done, hand }) {
      node.dataset.hand = hand;
      g.setAttribute('transform', hand === 'left' ? '' : `translate(${W} 0) scale(-1 1)`);
      parts.forEach((p, i) => {
        p.classList.toggle('on', i === selected);
        const b = buttons[i];
        b.classList.toggle('on', i === selected);
        b.classList.toggle('done', done.has(i));
        b.setAttribute('aria-pressed', String(i === selected));
        b.setAttribute('aria-label', `String ${6 - i}, ${labels[i]}${done.has(i) ? ', in tune' : ''}`);
        b.firstChild.replaceChildren(el('b', {}, labels[i]), el('small', {}, String(6 - i)), ...(done.has(i) ? [el('i', {}, '✓')] : []));
      });
      g.append(parts[selected]); // the lit string is drawn on top
    },
  };
}
