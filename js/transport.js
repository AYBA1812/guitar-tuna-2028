// Starts and stops mic-free sound that runs on the audio clock (metronome, backing tracks).
import { engine } from './audio.js';

export class Transport {
  // begin(ctx): sound is ready. schedule(ctx): hand over the next sounds. show(ctx): draw. ended(text): stopped.
  constructor(parts) {
    Object.assign(this, parts, { ctx: null, on: false, run: 0 });
    this.onHide = () => { if (document.hidden && this.on) this.stop(); };
    document.addEventListener('visibilitychange', this.onHide);
  }
  // Call from a tap.
  async start() {
    const mine = ++this.run;
    this.on = true;
    for (const pause of [0, 500]) {
      if (pause) await new Promise((r) => setTimeout(r, pause));
      if (mine !== this.run) return;
      try {
        const ctx = this.ctx = engine.openSpeaker(); // opened inside the tap
        await ctx.ready;
        if (mine !== this.run) return;
        ctx.onstatechange = () => { if (mine === this.run && ctx.state !== 'running') this.stop('iOS paused the sound. Tap Start again.'); };
        this.begin(ctx);
        this.timer = setInterval(() => this.schedule(ctx), 25);
        this.schedule(ctx);
        const draw = () => { this.show(ctx); this.raf = requestAnimationFrame(draw); };
        this.raf = requestAnimationFrame(draw);
        navigator.wakeLock?.request('screen').then((l) => { if (mine === this.run) this.lock = l; else l.release(); }).catch(() => {});
        return;
      } catch {
        if (mine !== this.run) return;
        clearInterval(this.timer);
        engine.closeSpeaker(this.ctx);
        this.ctx = null;
      }
    }
    this.stop('iOS would not start the sound. Close the app fully and reopen it. If it still fails, restart your iPhone.');
  }
  stop(text = '') {
    this.run++;
    this.on = false;
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
    if (this.ctx) { this.ctx.onstatechange = null; engine.closeSpeaker(this.ctx); }
    this.lock?.release().catch(() => {});
    this.ctx = this.lock = null;
    this.ended(text);
  }
  destroy() {
    document.removeEventListener('visibilitychange', this.onHide);
    this.stop();
  }
}
