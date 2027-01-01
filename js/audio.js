// Microphone engine. All processing happens here on the device; audio is never kept or sent.
import { detectPitch, OnsetDetector, rms, dbOf } from './pitch.js';
import { settings } from './store.js';

const RING = 8192;
const WINDOW = 3072;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (promise, ms) => Promise.race([promise, wait(ms)]);

class Engine extends EventTarget {
  // Events: 'state', 'chunk' {t, data}, 'frame' {t, db, peak, pitch, onset}
  state = 'off'; // off | starting | on
  message = ''; // why the microphone stopped, in plain words
  ctx = null;
  stream = null;
  ring = new Float32Array(RING);
  muteUntil = 0;
  session = 0;
  startLog = []; // how the last start went, for the problem report
  closing = null; // settles when the previous audio session has closed

  get listening() { return this.state === 'on'; }

  setState(state, message = '') {
    this.state = state;
    this.message = message;
    this.dispatchEvent(new Event('state'));
  }

  // Must be called from a tap.
  async start() {
    if (this.state !== 'off') return;
    const session = ++this.session;
    const stale = () => session !== this.session;
    this.setState('starting');
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) throw new DOMException('', 'NotSupportedError');
      // iOS needs the previous session fully closed before it can open a new one. Only wait
      // if it is still closing: the first try should run inside the tap itself.
      if (this.closing) await within(this.closing, 1000);
      if (stale()) return;
      const { stream, ctx } = await this.openDevice(stale);
      if (stale()) return;
      await ctx.audioWorklet.addModule(new URL('./capture-worklet.js', import.meta.url));
      if (stale()) return;

      const src = ctx.createMediaStreamSource(stream);
      const rumble = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 55, Q: 0.707 });
      const capture = new AudioWorkletNode(ctx, 'capture', { numberOfInputs: 1, numberOfOutputs: 1 });
      const silent = new GainNode(ctx, { gain: 0 });
      // The silent path to the speaker keeps Safari pulling audio through the worklet.
      src.connect(rumble).connect(capture).connect(silent).connect(ctx.destination);
      this.ring.fill(0);
      this.onsets = new OnsetDetector(ctx.sampleRate);
      this.pendingOnset = false;
      this.muteUntil = 0;
      capture.port.onmessage = (e) => !stale() && this.receive(e.data);

      const track = stream.getAudioTracks()[0];
      track.onended = () => !stale() && this.stop('The microphone was disconnected. Tap to start again.');
      track.onmute = () => setTimeout(() => {
        if (!stale() && track.muted) this.stop('Another app or a call took the microphone. Tap to start again.');
      }, 1000);
      ctx.onstatechange = () => {
        if (!stale() && ctx.state !== 'running') this.stop('iOS paused the audio. Tap to start again.');
      };
      this.keepAwake(session);
      this.setState('on');
    } catch (err) {
      if (!stale()) this.stop(explain(err));
    }
  }

  // Opens the microphone and audio output. iOS sometimes refuses with "Failed to start the
  // audio device" while its audio system settles, so start again from scratch, a little
  // differently each time, before giving up.
  async openDevice(stale) {
    const attempts = [
      { mode: 'play-and-record', outputFirst: true }, // no waiting before this, so it counts as part of the tap
      { mode: 'auto', pause: 400 },
      { mode: 'play-and-record', pause: 900 },
    ];
    this.startLog = [];
    let error;
    for (const { mode, outputFirst, pause } of attempts) {
      if (pause) await wait(pause);
      if (stale()) return {};
      const label = `${mode}${outputFirst ? ', output first' : ''}`;
      try {
        if (navigator.audioSession) navigator.audioSession.type = mode;
        if (outputFirst) await this.openOutput(stale);
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
        });
        if (stale()) { stream.getTracks().forEach((t) => t.stop()); return {}; }
        this.stream = stream;
        if (!outputFirst) await this.openOutput(stale);
        else if (this.ctx.state !== 'running') await this.resumeOutput(stale); // the microphone can interrupt it
        if (stale()) return {};
        this.startLog.push(`${label}: ok`);
        this.saveLog();
        return { stream, ctx: this.ctx };
      } catch (err) {
        if (stale()) return {};
        error = err;
        this.startLog.push(`${label}: ${this.stream ? 'mic ok, ' : 'no mic yet, '}${err.name} ${err.message}`.trim());
        this.release();
        await within(this.closing, 1000);
        if (['NotAllowedError', 'NotFoundError', 'NotSupportedError'].includes(err.name)) break;
      }
    }
    if (error.name === 'InvalidStateError' && !stale()) await this.probeOutput();
    this.saveLog();
    throw error;
  }
  // For the report: can iOS start any sound at all, with no microphone involved?
  async probeOutput() {
    if (navigator.audioSession) navigator.audioSession.type = 'auto';
    const ctx = new AudioContext();
    const result = await within(ctx.resume().then(() => 'ok', (e) => e.name), 1500);
    this.startLog.push(`sound only: ${result ?? 'no answer'}`);
    await within(ctx.close().catch(() => {}), 500);
  }
  saveLog() {
    try { localStorage.setItem('guitar-coach-start', `${new Date().toISOString()} ${this.startLog.join(' | ')}`); } catch { /* only used for the report */ }
  }
  async openOutput(stale) {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    await this.resumeOutput(stale);
  }
  async resumeOutput(stale) {
    const ctx = this.ctx;
    await within(ctx.resume(), 1500);
    if (!stale() && ctx.state !== 'running') throw new DOMException('', 'NeedsTap');
  }

  // Sound without the microphone, for the metronome. Call from a tap; wait for ctx.ready.
  openSpeaker() {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // heard even in silent mode
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    ctx.ready = within(ctx.resume(), 1500).then(() => { if (ctx.state !== 'running') throw new DOMException('', 'NeedsTap'); });
    return ctx;
  }
  closeSpeaker(ctx) {
    if (ctx) this.trackClose(ctx);
  }
  trackClose(ctx) {
    const closing = ctx.close().catch(() => {}).then(() => { if (this.closing === closing) this.closing = null; });
    this.closing = closing;
  }

  release() {
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.ctx) {
      this.ctx.onstatechange = null;
      this.trackClose(this.ctx);
    }
    this.stream = this.ctx = null;
  }
  stop(message = '') {
    this.session++;
    this.release();
    this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
    this.setState('off', message);
  }

  async keepAwake(session) {
    try {
      const lock = await navigator.wakeLock?.request('screen');
      if (session === this.session) this.wakeLock = lock;
      else lock?.release();
    } catch { /* low power mode can refuse this; the app still works */ }
  }

  receive({ frame, data }) {
    const sr = this.ctx.sampleRate;
    const t = frame / sr;
    this.ring.copyWithin(0, data.length);
    this.ring.set(data, RING - data.length);
    this.dispatchEvent(new CustomEvent('chunk', { detail: { t, data } }));
    if (this.onsets.process(data, t, settings.thresholdDb).length) this.pendingOnset = true;
    this.latest = t + data.length / sr;
    // If the phone falls behind, skip to the newest audio instead of building up a delay.
    if (!this.queued) {
      this.queued = true;
      setTimeout(() => {
        this.queued = false;
        if (this.listening) this.analyse();
      }, 0);
    }
  }

  analyse() {
    const buf = this.ring.subarray(RING - WINDOW);
    const db = dbOf(rms(buf, WINDOW - 2048));
    let peak = 0;
    for (const v of buf) peak = Math.max(peak, Math.abs(v));
    const own = this.latest < this.muteUntil; // the app's own sound is playing
    const loud = db > settings.thresholdDb && !own;
    const pitch = loud ? detectPitch(buf, this.ctx.sampleRate) : null;
    const onset = this.pendingOnset && !own;
    this.pendingOnset = false;
    this.dispatchEvent(new CustomEvent('frame', { detail: { t: this.latest, db, peak, pitch, onset, loud } }));
  }

  // Plays samples through the speaker at an audio-clock time.
  play(samples, when = this.ctx.currentTime + 0.05, gain = 0.9) {
    const buffer = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    const src = new AudioBufferSourceNode(this.ctx, { buffer });
    src.connect(new GainNode(this.ctx, { gain })).connect(this.ctx.destination);
    src.start(when);
    return src;
  }

  // Plucked-string sound (Karplus-Strong), made in code.
  playTone(freq, seconds = 2.5) {
    const sr = this.ctx.sampleRate;
    const period = sr / freq;
    const whole = Math.floor(period - 0.5);
    const frac = period - 0.5 - whole;
    const a = (1 - frac) / (1 + frac); // all-pass filter for the fractional part, keeps it in tune
    const line = Float32Array.from({ length: whole }, () => Math.random() * 2 - 1);
    const out = new Float32Array(Math.round(sr * seconds));
    let prev = 0, apIn = 0, apOut = 0;
    for (let i = 0; i < out.length; i++) {
      const k = i % whole;
      const x = line[k];
      const low = 0.5 * (x + prev) * 0.998;
      prev = x;
      apOut = a * low + apIn - a * apOut;
      apIn = low;
      line[k] = apOut;
      out[i] = x * 0.5 * Math.min(1, (out.length - i) / (0.1 * sr));
    }
    const src = this.play(out);
    this.muteUntil = this.ctx.currentTime + seconds + 0.5;
    return src;
  }

  // What iOS actually gave us, which can differ from what we asked for.
  info() {
    if (!this.stream) return null;
    const s = this.stream.getAudioTracks()[0].getSettings();
    return {
      input: this.stream.getAudioTracks()[0].label || 'unnamed',
      sampleRate: this.ctx.sampleRate,
      echoCancellation: s.echoCancellation ?? 'not reported',
      noiseSuppression: s.noiseSuppression ?? 'not reported',
      autoGainControl: s.autoGainControl ?? 'not reported',
    };
  }
}

function explain(err) {
  switch (err.name) {
    case 'NotAllowedError':
      return 'Microphone access is blocked. Close the app and reopen it, then tap Allow. If you are not asked, open iPhone Settings and search for Microphone to allow it for Safari.';
    case 'NotFoundError': return 'No microphone was found.';
    case 'NotReadableError': return 'Another app or a call is using the microphone. Close it and try again.';
    case 'NotSupportedError': return 'This browser cannot use the microphone here. Open the app at its https address, on iOS 16.4 or later.';
    case 'InvalidStateError': return 'iOS would not start its audio. Close the app fully and reopen it. If it still fails, restart your iPhone.';
    case 'NeedsTap': return 'iOS needs one more tap to turn the sound on.';
    default: return `The microphone could not start (${err.name}: ${err.message}).`;
  }
}

export const engine = new Engine();
