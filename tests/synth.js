// Synthetic plucked string with stretched partials, pick noise, hum and optional distortion.
export function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 31 - 1; }; }
export function pluck(freq, { sr = 48000, dur = 1, amp = 0.2, noise = 0, hum = 0, drive = 0, B = 0.00005, pickPos = 0.18, secondBoost = 1, micLowCut = 0, seed = 1 } = {}) {
  const n = Math.round(sr * dur), out = new Float32Array(n), r = rng(seed);
  for (let h = 1; h <= 30; h++) {
    const f = h * freq * Math.sqrt(1 + B * h * h) / Math.sqrt(1 + B);
    if (f > 7000) break;
    let a = Math.abs(Math.sin(Math.PI * h * pickPos)) / h ** 1.2;
    if (h === 2) a *= secondBoost;
    if (micLowCut) a *= 1 / Math.sqrt(1 + (micLowCut / f) ** 4);
    const ph = r() * 3, dec = 1.2 + h * 0.5;
    for (let i = 0; i < n; i++) out[i] += a * Math.exp(-dec * i / sr) * Math.sin(2 * Math.PI * f * i / sr + ph);
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < n; i++) {
    let v = (out[i] / peak) * Math.min(1, i / (0.002 * sr));
    if (drive) v = Math.tanh(v * drive);
    out[i] = amp * v + noise * r() + hum * (Math.sin(2 * Math.PI * 50 * i / sr) + 0.6 * Math.sin(2 * Math.PI * 100 * i / sr) + 0.4 * Math.sin(2 * Math.PI * 150 * i / sr));
  }
  return out;
}
