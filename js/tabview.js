// Draws guitar tab on a canvas: a moving strip for play-along, or a still preview.
const COLOR = { line: '#8d816e', soft: '#c3b8a7', text: '#f6f0e6', accent: '#ffb13d', bg: '#211e19', good: '#5fe08a', near: '#ffb13d', miss: '#ff6b5c' };
const RISE = ['', '½', '1', '1½', '2'];

// What to write for a note in tab.
export const fretText = (e) => (e.tech === 'b' ? `${e.notes[0].fret}↑${RISE[e.rise]}` : e.tech === 'v' ? `${e.notes[0].fret}~` : String(e.notes[0].fret));

// items: events with `at` (beat on the strip) and optional `state`; bars: [{at, label}];
// now: beat under the playhead; span: beats across the width; head: playhead position, 0 to 1, or null.
export function drawTab(canvas, { items, bars, now, names, span, head, current = null }) {
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const c = canvas.getContext('2d');
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.clearRect(0, 0, w, h);
  const row = h / 8.5, top = row * 1.55, left = Math.max(22, row * 0.9);
  const y = (s) => top + (s - 1) * row;
  const beatW = (w - left) / span;
  const x = (beat) => left + (head ?? 0) * (w - left) + (beat - now) * beatW + (head === null ? beatW * 0.35 : 0);
  const font = (px, weight = 700) => { c.font = `${weight} ${Math.round(px)}px system-ui, -apple-system, sans-serif`; };
  c.textAlign = 'center';
  c.textBaseline = 'middle';

  c.strokeStyle = COLOR.line;
  c.lineWidth = 1.5;
  for (let s = 1; s <= 6; s++) { c.beginPath(); c.moveTo(left, y(s)); c.lineTo(w, y(s)); c.stroke(); }
  c.save();
  c.beginPath(); c.rect(left, 0, w - left, h); c.clip();
  for (const b of bars) {
    const bx = x(b.at) - beatW * 0.3;
    if (bx < left - 40 || bx > w + 40) continue;
    c.beginPath(); c.moveTo(bx, y(1)); c.lineTo(bx, y(6)); c.stroke();
    if (b.label) { font(row * 0.5); c.fillStyle = COLOR.soft; c.textAlign = 'left'; c.fillText(b.label, bx + 3, h - row * 0.4); c.textAlign = 'center'; }
  }
  if (head !== null) {
    c.fillStyle = 'rgba(255,177,61,.28)';
    c.fillRect(x(now) - 2.5, top - row * 0.6, 5, row * 6.2);
  }
  const size = Math.min(row * 0.95, 30, beatW * 0.9);
  const put = (text, px, py, color) => {
    font(size, 800);
    const tw = c.measureText(text).width + 6;
    c.fillStyle = COLOR.bg;
    c.fillRect(px - tw / 2, py - row * 0.45, tw, row * 0.9);
    c.fillStyle = color;
    c.fillText(text, px, py + 1);
  };
  let before = null;
  for (const e of items) {
    const px = x(e.at);
    if (px > -60 && px < w + 60) {
      const color = e === current ? COLOR.accent : e.state ? COLOR[e.state] : COLOR.text;
      if (e.chord) {
        for (const n of e.notes) put(String(n.fret), px, y(n.string), color);
        font(row * 0.75, 800); c.fillStyle = color; c.fillText(e.chord, px, row * 0.5);
      } else {
        put(fretText(e), px, y(e.notes[0].string), color);
        font(row * 0.55); c.fillStyle = COLOR.soft;
        if ('hps'.includes(e.tech || '-') && before) {
          // A curve from the note that was picked to the one that was not
          const bx = x(before.at), py = y(e.notes[0].string) - row * 0.5;
          c.strokeStyle = COLOR.soft; c.lineWidth = 2;
          c.beginPath();
          c.moveTo(bx, py); c.quadraticCurveTo((bx + px) / 2, py - row * 0.7, px, py); c.stroke();
          c.strokeStyle = COLOR.line; c.lineWidth = 1.5;
          c.fillText(e.tech, (bx + px) / 2, py - row * 0.68);
        }
        if (e.mute) c.fillText('PM', px, row * 0.55);
        if (e.pick) { font(row * 0.7, 800); c.fillText(e.pick, px, row * 0.55); }
      }
      if (e.state) { font(row * 0.6, 800); c.fillStyle = COLOR[e.state]; c.fillText({ good: '✓', near: e.mark || '~', miss: '✕' }[e.state], px, y(6) + row * 0.85); }
    }
    before = e;
  }
  c.restore();
  font(row * 0.62);
  c.fillStyle = COLOR.soft;
  for (let s = 1; s <= 6; s++) c.fillText(names[6 - s], left / 2, y(s));
}

// A still picture of the first bars of an exercise.
export function preview(el, music, names, label) {
  const canvas = el('canvas', { class: 'tab-still', role: 'img', 'aria-label': label });
  const beats = Math.min(8, music.beats);
  const draw = () => drawTab(canvas, {
    items: music.events.filter((e) => e.beat < beats).map((e) => ({ ...e, at: e.beat })),
    bars: Array.from({ length: beats / 4 + 1 }, (_, i) => ({ at: i * 4, label: i * 4 < beats ? `bar ${i + 1}` : '' })), now: 0, names, span: beats, head: null,
  });
  new ResizeObserver(draw).observe(canvas);
  return canvas;
}
