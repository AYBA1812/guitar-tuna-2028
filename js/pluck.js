// Plucked-string sounds made in code (Karplus-Strong). No browser APIs.
export function pluckString(freq, seconds, sr) {
  const period = sr / freq;
  const whole = Math.floor(period - 0.5);
  const frac = period - 0.5 - whole;
  const a = (1 - frac) / (1 + frac); // all-pass filter for the fractional part, keeps it in tune
  // The pick pulls the string aside at about a fifth of its length. The corners are smoothed
  // so it sounds like a string and not a buzz.
  let line = Float32Array.from({ length: whole }, (_, i) => (i < whole * 0.18 ? 1 : 0));
  const reach = Math.max(1, Math.round(sr / 9000));
  for (let pass = 0; pass < 2; pass++) {
    line = line.map((_, i) => {
      let sum = 0;
      for (let j = -reach; j <= reach; j++) sum += line[(i + j + whole) % whole];
      return sum / (2 * reach + 1);
    });
  }
  const mean = line.reduce((x, y) => x + y, 0) / whole;
  const power = Math.sqrt(line.reduce((x, y) => x + (y - mean) ** 2, 0) / whole);
  line = line.map((v) => ((v - mean) / power) * 0.4);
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
  return out;
}

// Several strings in one sound, from thick to thin. gap: seconds between strings.
export function playedChord(freqs, gap, ring, sr) {
  const out = new Float32Array(Math.round(sr * (gap * (freqs.length - 1) + ring)));
  freqs.forEach((f, k) => {
    const at = Math.round(k * gap * sr);
    pluckString(f, ring, sr).forEach((v, i) => { if (at + i < out.length) out[at + i] += v; });
  });
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  return out.map((v) => (v / peak) * 0.9);
}
