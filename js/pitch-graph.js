// The live pitch graph: a round marker with a trail that scrolls down the screen.
import { levelOf } from './tuner-logic.js';

const TRAIL = 4; // seconds from marker to the bottom edge
const SPAN = 50; // cents from the centre to each side
const GLIDE = 0.05; // seconds; smooths the steps between pitch readings
const FONT = 'system-ui, -apple-system, sans-serif';

export class PitchGraph {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    this.colors = { ok: v('--ok'), near: v('--accent'), off: v('--alert'), idle: v('--line'), bg: v('--bg'), text: v('--text'), soft: v('--soft'), grid: v('--raised'), ink: '#1a1409' };
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.trail = []; // {t, x, level}; x null marks a gap
    this.x = this.target = 0;
    this.alpha = 0;
    this.sounding = this.running = this.done = false;
    this.level = 'idle';
    this.note = '';
    this.sizer = new ResizeObserver(() => this.resize());
    this.sizer.observe(canvas);
  }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 3);
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw(performance.now() / 1000);
  }
  // A new pitch reading.
  reading(note, cents, level, done) {
    this.target = Math.max(-SPAN, Math.min(SPAN, cents));
    if (!this.sounding || note !== this.note) { this.x = this.target; this.gap(); }
    Object.assign(this, { note, cents, level, done, sounding: true });
  }
  // No sound: fade the marker and name the string to play.
  rest(note) {
    if (this.sounding) this.gap();
    if (note !== this.note) this.x = this.target = 0;
    Object.assign(this, { note, level: 'idle', done: false, sounding: false });
    if (!this.running) this.draw(performance.now() / 1000);
  }
  gap() { this.trail.push({ t: performance.now() / 1000, x: null }); }
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now() / 1000;
    const tick = (ms) => {
      if (!this.running) return;
      const now = ms / 1000;
      const dt = Math.min(0.1, Math.max(0, now - this.last));
      this.last = now;
      this.x += (this.target - this.x) * (1 - Math.exp(-dt / GLIDE));
      this.alpha += ((this.sounding ? 1 : 0.35) - this.alpha) * (1 - Math.exp(-dt / 0.12));
      if (this.sounding) this.trail.push({ t: now, x: this.x, level: levelOf(this.x) });
      let old = 0;
      while (old < this.trail.length && now - this.trail[old].t > TRAIL) old++;
      if (old) this.trail.splice(0, old);
      this.draw(now);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.trail = [];
    this.alpha = 0;
    this.draw(performance.now() / 1000);
  }
  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.sizer.disconnect();
  }

  draw(now) {
    const { g, w, h, colors: c } = this;
    if (!w || !h) return;
    const r = Math.max(26, Math.min(50, Math.min(w, h) * 0.13));
    const top = 30; // strip for the flat and sharp signs
    const y = top + r + 4;
    const half = w / 2 - r - 8;
    const px = (cents) => w / 2 + (cents / SPAN) * half;
    const speed = (h - y) / TRAIL;
    g.clearRect(0, 0, w, h);

    // Grid
    g.lineWidth = 1;
    g.strokeStyle = c.grid;
    g.beginPath();
    for (let k = -50; k <= 50; k += 10) if (k) { g.moveTo(px(k), top); g.lineTo(px(k), h); }
    const step = speed / 2;
    const scroll = this.running && !this.still ? (now * speed) % step : 0;
    for (let gy = y + scroll - step * Math.ceil((y - top) / step); gy < h; gy += step) if (gy > top) { g.moveTo(0, gy); g.lineTo(w, gy); }
    g.stroke();

    // In-tune lane and centre line
    g.globalAlpha = 0.14;
    g.fillStyle = c.ok;
    g.fillRect(px(-5), top, px(5) - px(-5), h - top);
    g.globalAlpha = 1;
    g.strokeStyle = c.soft;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(w / 2, top); g.lineTo(w / 2, h); g.stroke();

    g.textBaseline = 'middle';
    g.fillStyle = c.soft;
    g.font = `700 26px ${FONT}`;
    g.textAlign = 'left'; g.fillText('♭', 14, 17);
    g.textAlign = 'right'; g.fillText('♯', w - 14, 17);

    // Trail: one path per run of the same colour
    g.lineWidth = 7;
    g.lineCap = g.lineJoin = 'round';
    let run = null;
    for (let i = 0; i < this.trail.length; i++) {
      const p = this.trail[i];
      if (p.x === null) { if (run) g.stroke(); run = null; continue; }
      const sx = px(p.x), sy = y + (now - p.t) * speed;
      if (run !== p.level) {
        const prev = this.trail[i - 1];
        if (run) g.stroke();
        g.strokeStyle = c[p.level];
        g.beginPath();
        if (run) g.moveTo(px(prev.x), y + (now - prev.t) * speed);
        else g.moveTo(sx, sy);
        run = p.level;
      }
      g.lineTo(sx, sy);
    }
    if (run) g.stroke();
    const fade = g.createLinearGradient(0, h - (h - y) * 0.5, 0, h);
    fade.addColorStop(0, `${c.bg}00`);
    fade.addColorStop(1, c.bg);
    g.fillStyle = fade;
    g.fillRect(0, y, w, h - y);

    // Marker
    if (!this.note) return;
    const mx = px(this.x);
    g.globalAlpha = this.alpha;
    g.fillStyle = c.bg;
    g.beginPath(); g.arc(mx, y, r + 5, 0, 7); g.fill();
    g.fillStyle = c[this.level];
    g.beginPath(); g.arc(mx, y, r, 0, 7); g.fill();
    g.fillStyle = this.level === 'idle' ? c.text : c.ink;
    g.textAlign = 'center';
    g.font = `800 ${Math.round(r * (this.note.length > 1 ? 0.95 : 1.2))}px ${FONT}`;
    g.fillText(this.note, mx, y + r * 0.06);
    if (this.sounding) {
      const text = `${this.cents > 0 ? '+' : this.cents < 0 ? '−' : ''}${Math.abs(this.cents)}`;
      const size = Math.round(Math.max(26, r * 0.8));
      g.font = `750 ${size}px ${FONT}`;
      const tw = g.measureText(text).width + 18, ty = y + r + 8 + size / 2;
      const tx = Math.max(tw / 2 + 2, Math.min(w - tw / 2 - 2, mx));
      g.fillStyle = c.bg;
      g.beginPath(); g.roundRect(tx - tw / 2, ty - size / 2 - 3, tw, size + 6, 10); g.fill();
      g.fillStyle = c[this.level];
      g.fillText(text, tx, ty + 1);
      if (this.done) {
        const bx = mx + r * 0.8, by = y - r * 0.72, b = r * 0.42;
        g.fillStyle = c.text;
        g.beginPath(); g.arc(bx, by, b, 0, 7); g.fill();
        g.strokeStyle = c.ink;
        g.lineWidth = b * 0.28;
        g.beginPath(); g.moveTo(bx - b * 0.45, by); g.lineTo(bx - b * 0.1, by + b * 0.36); g.lineTo(bx + b * 0.48, by - b * 0.36); g.stroke();
      }
    }
    g.globalAlpha = 1;
  }
}
