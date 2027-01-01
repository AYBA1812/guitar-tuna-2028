// "Hear it" sounds: one at a time, with or without the microphone on.
import { engine } from './audio.js';

export class Speaker {
  sound = null;
  hush() {
    if (!this.sound) return;
    const { src, ctx, own, button, text, onend } = this.sound;
    this.sound = null;
    if (src) { src.onended = null; try { src.stop(); } catch { /* already finished */ } }
    button.textContent = text;
    if (own) engine.closeSpeaker(ctx);
    else if (engine.ctx === ctx) engine.muteUntil = ctx.currentTime + 0.4; // let the speaker fall silent
    onend?.();
  }
  // Call from a tap. make(sampleRate) returns the samples. Tapping the same button again stops.
  async toggle(button, make, { onstart, onend, stopText = '■' } = {}) {
    const again = this.sound?.button === button;
    this.hush();
    if (again || engine.state === 'starting') return;
    const own = !engine.listening;
    const me = { own, ctx: own ? engine.openSpeaker() : engine.ctx, button, text: button.textContent, onend };
    this.sound = me;
    button.textContent = stopText;
    try {
      if (own) await me.ctx.ready;
      if (this.sound !== me) return;
      const samples = make(me.ctx.sampleRate);
      const buffer = me.ctx.createBuffer(1, samples.length, me.ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      me.src = new AudioBufferSourceNode(me.ctx, { buffer });
      me.src.connect(me.ctx.destination);
      me.src.onended = () => this.hush();
      const when = me.ctx.currentTime + 0.05;
      if (!own) engine.muteUntil = when + buffer.duration + 0.5; // do not grade our own sound
      me.src.start(when);
      onstart?.(me.ctx, when);
    } catch {
      if (this.sound === me) { this.hush(); button.textContent = 'Tap again'; setTimeout(() => { button.textContent = me.text; }, 1500); }
    }
  }
}
