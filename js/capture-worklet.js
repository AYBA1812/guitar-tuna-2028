// Runs on the audio thread. Sends microphone samples to the page in blocks, each
// stamped with its exact audio-clock position. Nothing is stored.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = 1024;
    this.buf = new Float32Array(this.size);
    this.fill = 0;
  }
  process(inputs) {
    const ch = inputs[0][0];
    const n = ch ? ch.length : 128;
    for (let i = 0; i < n; i++) {
      this.buf[this.fill++] = ch ? ch[i] : 0;
      if (this.fill === this.size) {
        this.port.postMessage({ frame: currentFrame + i + 1 - this.size, data: this.buf }, [this.buf.buffer]);
        this.buf = new Float32Array(this.size);
        this.fill = 0;
      }
    }
    return true;
  }
}
registerProcessor('capture', Capture);
