// Works out when each click falls. No browser APIs.
export class ClickPlan {
  // beats per bar, clicks per beat
  constructor({ bpm, beats, division }) { Object.assign(this, { bpm, beats, division }); }
  start(t) { this.next = t; this.beat = 0; this.sub = 0; }
  // All clicks before `until`, in order. A tempo change takes effect from the next click.
  take(until) {
    const out = [];
    while (this.next < until) {
      const level = this.sub ? 'sub' : this.beat === 0 ? 'bar' : this.beats === 6 && this.beat === 3 ? 'bar' : 'beat';
      out.push({ t: this.next, beat: this.beat, sub: this.sub, level });
      this.next += 60 / this.bpm / this.division;
      if (++this.sub >= this.division) {
        this.sub = 0;
        if (++this.beat >= this.beats) this.beat = 0;
      }
    }
    return out;
  }
}

// Tempo from taps, in seconds. Starts again after a long pause.
export class TapTempo {
  constructor() { this.taps = []; }
  tap(t) {
    if (this.taps.length && t - this.taps.at(-1) > 2.2) this.taps = [];
    this.taps.push(t);
    if (this.taps.length > 6) this.taps.shift();
    if (this.taps.length < 3) return null;
    return Math.round((60 * (this.taps.length - 1)) / (this.taps.at(-1) - this.taps[0]));
  }
}
