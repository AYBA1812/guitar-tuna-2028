import { engine } from './audio.js';
import { settings, setSetting, addLog, getLog, exportBackup, parseBackup, restoreBackup, storageError } from './store.js';
import { OnsetDetector } from './pitch.js';
import { makeChirp, findTemplate, agree, delaysFromBeats } from './latency.js';
import { fullName } from './theory.js';
import { el, choice } from './dom.js';
import { VERSION } from './version.js';

const METER_MIN = -80;
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const pct = (db) => Math.max(0, Math.min(100, ((db - METER_MIN) / -METER_MIN) * 100));

export function mount(root) {
  let gone = false, busy = false, clippedAt = -10, loudest = METER_MIN;
  const quietLevels = [];
  let measuring = false;
  const note = (text) => el('p', { class: 'feedback', role: 'status' }, text);

  // 1. Microphone level
  const bar = el('div', { class: 'bar' });
  const mark = el('div', { class: 'mark' });
  const verdict = note('Turn the microphone on, then play.');

  // 2. Noise threshold
  const slider = el('input', {
    type: 'range', min: -80, max: -15, step: 1, 'aria-label': 'Noise threshold',
    oninput: () => { settings.thresholdDb = Number(slider.value); drawThreshold(); },
    onchange: () => setSetting('thresholdDb', Number(slider.value)),
  });
  const sliderText = el('output');
  const noiseText = note('Turn your amp on, mute the strings with your hand, then measure.');
  const noiseBtn = el('button', { type: 'button', class: 'wide', onclick: () => run(measureNoise, noiseText) }, 'Measure silence (3 s)');
  function drawThreshold() {
    slider.value = settings.thresholdDb;
    sliderText.textContent = `${settings.thresholdDb} dB`;
    mark.style.left = `${pct(settings.thresholdDb)}%`;
  }
  async function measureNoise() {
    noiseText.textContent = 'Listening to silence…';
    await wait(0.4);
    quietLevels.length = 0;
    measuring = true;
    await wait(3);
    measuring = false;
    if (gone) return;
    if (!engine.listening || quietLevels.length < 20) { noiseText.textContent = 'The microphone stopped. Try again.'; return; }
    const sorted = [...quietLevels].sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.95)];
    const level = Math.max(-75, Math.min(-25, Math.round(floor + 8)));
    await setSetting('thresholdDb', level);
    drawThreshold();
    noiseText.textContent = floor > -35
      ? `Your room or amp is noisy (${Math.round(floor)} dB). Turn down gain or move the phone, then measure again.`
      : `Done. Silence is ${Math.round(floor)} dB, so sounds under ${level} dB are ignored.`;
  }

  // 3. Latency
  const latText = note('');
  const latValue = el('output');
  const nudge = (d) => { setSetting('latencyMs', Math.max(0, Math.min(600, (settings.latencyMs ?? 0) + d))); drawLatency(); };
  const autoBtn = el('button', { type: 'button', class: 'wide', onclick: () => run(speakerTest, latText) }, 'Phone speaker: automatic');
  const pickBtn = el('button', { type: 'button', class: 'wide', onclick: () => run(pickTest, latText) }, 'Headphones: pick along');
  function drawLatency() {
    latValue.textContent = settings.latencyMs === null ? 'Not set' : `${settings.latencyMs} ms`;
  }
  // Collects microphone audio in memory for the length of one test, then drops it.
  function recorder() {
    const parts = [];
    const on = (e) => parts.push(e.detail);
    engine.addEventListener('chunk', on);
    return () => {
      engine.removeEventListener('chunk', on);
      const size = parts.reduce((n, p) => n + p.data.length, 0);
      const data = new Float32Array(size);
      let at = 0;
      for (const p of parts) { data.set(p.data, at); at += p.data.length; }
      return { t0: parts[0]?.t ?? 0, data, parts };
    };
  }
  async function speakerTest() {
    latText.textContent = 'Playing 6 chirps. Stay quiet…';
    const sr = engine.ctx.sampleRate;
    const chirp = makeChirp(sr);
    const stop = recorder();
    await wait(0.3);
    if (gone || !engine.listening) return stop();
    const first = engine.ctx.currentTime + 0.2;
    const times = [0, 1, 2, 3, 4, 5].map((k) => first + k * 0.8);
    times.forEach((t) => engine.play(chirp, t));
    engine.muteUntil = first + 5.5;
    await wait(5.6);
    const rec = stop();
    if (gone) return;
    if (!engine.listening) { latText.textContent = 'The microphone stopped. Try again.'; return; }
    latText.textContent = 'Calculating…';
    const delays = [];
    for (const t of times) {
      await wait(0); // let the screen breathe
      const from = Math.round((t - rec.t0) * sr);
      if (from < 0 || from + 0.6 * sr > rec.data.length) continue;
      const m = findTemplate(rec.data, chirp, from, from + Math.round(0.6 * sr));
      if (m.score > 0.35) delays.push(m.index / sr - (t - rec.t0));
    }
    const r = agree(delays, 4, 10);
    if (!r) {
      latText.textContent = `I heard ${delays.length} of 6 chirps clearly. Turn the phone volume up, disconnect headphones, and try again.`;
      return;
    }
    await save(r, 'speaker');
  }
  async function pickTest() {
    const sr = engine.ctx.sampleRate;
    const click = new Float32Array(Math.round(sr * 0.04)).map((_, i) => Math.sin((2 * Math.PI * 1500 * i) / sr) * Math.exp(-i / (sr * 0.008)));
    const gap = 0.75;
    const first = engine.ctx.currentTime + 0.5;
    for (let k = 0; k < 12; k++) engine.play(click, first + k * gap, k < 4 ? 0.4 : 0.9);
    const beats = Array.from({ length: 8 }, (_, k) => first + (k + 4) * gap);
    engine.muteUntil = first + 12 * gap + 0.6;
    latText.textContent = '4 soft clicks first. Then pick one muted string on each of the 8 loud clicks.';
    const stop = recorder();
    await wait(0.5 + 12 * gap + 0.6);
    const rec = stop();
    if (gone) return;
    if (!engine.listening) { latText.textContent = 'The microphone stopped. Try again.'; return; }
    const det = new OnsetDetector(sr);
    const onsets = rec.parts.flatMap((p) => det.process(p.data, p.t, settings.thresholdDb));
    const r = agree(delaysFromBeats(onsets, beats), 5, 45);
    if (!r || r.ms < 0) { latText.textContent = 'Your picks were not steady enough to measure. Use headphones, pick hard, and try again.'; return; }
    await save(r, 'pick');
  }
  async function save(r, method) {
    const ms = Math.min(600, r.ms);
    await setSetting('latencyMs', ms);
    await addLog('latency', { method, ms, spreadMs: r.spreadMs });
    drawLatency();
    latText.textContent = `Saved: ${ms} ms, give or take ${Math.max(1, r.spreadMs)} ms.${method === 'pick' ? ' People usually pick slightly early, so run it twice.' : ''}`;
  }

  const buttons = [noiseBtn, autoBtn, pickBtn];
  async function run(task, out) {
    if (busy) return;
    if (!engine.listening) { out.textContent = 'Turn the microphone on first, with the button at the top.'; return; }
    busy = true;
    buttons.forEach((b) => (b.disabled = true));
    try { await task(); } catch (e) { out.textContent = `That did not work (${e.message}). Try again.`; }
    busy = measuring = false;
    buttons.forEach((b) => (b.disabled = false));
  }

  // 4. Guitar, 5. Backup, 6. Report
  const frets = choice('Number of frets', [[21, '21'], [22, '22'], [24, '24']], settings.frets, (v) => setSetting('frets', v));
  const hand = choice('Playing hand', [['left', 'Left-handed'], ['right', 'Right-handed']], settings.hand, (v) => setSetting('hand', v));
  const backupText = note(storageError);
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: importFile });
  async function shareOrSave() {
    try {
      const f = new File([await exportBackup()], `guitar-coach-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
      if (navigator.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f] });
        backupText.textContent = 'Backup exported.';
      } else {
        const url = URL.createObjectURL(f);
        el('a', { href: url, download: f.name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        backupText.textContent = 'Backup downloaded.';
      }
    } catch (e) {
      backupText.textContent = e.name === 'AbortError' ? 'Export cancelled.' : `Export failed (${e.message}).`;
    }
  }
  async function importFile() {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try {
      const b = parseBackup(await f.text());
      if (!confirm(`Replace everything on this phone with the backup from ${new Date(b.exported).toLocaleDateString()}?`)) return;
      await restoreBackup(b);
      frets.set(settings.frets);
      hand.set(settings.hand);
      drawThreshold();
      drawLatency();
      backupText.textContent = `Backup restored, with ${b.log.length} saved results.`;
    } catch (e) { backupText.textContent = e.message; }
  }

  const reportText = note('');
  const report = el('textarea', { readonly: true, rows: 9, hidden: true, 'aria-label': 'Report' });
  async function makeReport() {
    const log = await getLog().catch(() => []);
    const last = log.findLast((e) => e.type === 'detection-test');
    const lines = [
      `Guitar Coach ${VERSION}`,
      `System: ${navigator.userAgent}`,
      `Installed: ${matchMedia('(display-mode: standalone)').matches || navigator.standalone === true}`,
      `Offline ready: ${!!navigator.serviceWorker?.controller}`,
      `Settings: ${JSON.stringify(settings)}`,
      `Microphone: ${JSON.stringify(engine.info() ?? 'off')}`,
      `Last start: ${localStorage.getItem('guitar-coach-start') ?? 'none'}`,
      `Loudest since opening Setup: ${Math.round(loudest)} dB`,
    ];
    if (last) lines.push(`Detection test (${last.data.tuning}): ` + last.data.steps.map((s) =>
      `S${s.string}F${s.fret} ${s.result === 'ok' ? `ok ${s.cents}c` : s.result}${s.heard.length ? ` heard ${s.heard.map((m) => fullName(m)).join('/')}` : ''}`).join('; '));
    report.value = lines.join('\n');
    report.hidden = false;
    return report.value;
  }
  async function copyReport() {
    // Safari only allows copying if the clipboard call happens during the tap itself.
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': makeReport().then((t) => new Blob([t], { type: 'text/plain' })) })]);
      reportText.textContent = 'Copied. You can paste it anywhere.';
    } catch {
      await makeReport();
      reportText.textContent = 'Select the text below and copy it.';
    }
  }

  const section = (title, ...kids) => el('section', { class: 'card' }, el('h2', {}, title), kids);
  root.append(el('div', { class: 'setup' },
    section('Microphone level',
      el('p', {}, 'Put the phone 30 to 60 cm from your amp. Play your loudest, then your softest.'),
      el('div', { class: 'meter', 'aria-hidden': 'true' }, bar, mark), verdict),
    section('Noise threshold',
      noiseText, noiseBtn,
      el('div', { class: 'slider' }, slider, sliderText),
      el('p', { class: 'hint' }, 'If soft notes are missed, move it left. If notes appear when you are not playing, move it right.')),
    section('Latency',
      el('p', {}, 'The delay between the app playing a beat and hearing you. Play-along scoring will need it. Measure again if you change headphones or speakers.'),
      el('div', { class: 'stepper' },
        el('button', { type: 'button', 'aria-label': '5 milliseconds less', onclick: () => nudge(-5) }, '−5'), latValue,
        el('button', { type: 'button', 'aria-label': '5 milliseconds more', onclick: () => nudge(5) }, '+5')),
      autoBtn, pickBtn, latText),
    section('My guitar', el('p', {}, 'Number of frets'), frets.node, hand.node),
    section('Backup',
      el('p', {}, 'Your settings and results stay on this phone. Export a copy now and then.'),
      el('div', { class: 'row' },
        el('button', { type: 'button', onclick: shareOrSave }, 'Export'),
        el('button', { type: 'button', onclick: () => file.click() }, 'Import')), file, backupText),
    section('What the app can and cannot hear',
      el('ul', {},
        el('li', {}, 'Single notes work best. Two notes ringing together confuse it, so mute the strings you are not playing.'),
        el('li', {}, 'Distortion is fine for single notes, but chords through distortion blur together. Use a clean sound for tuning.'),
        el('li', {}, 'Delay, reverb, chorus and octave pedals cause wrong readings. Turn them off.'),
        el('li', {}, 'Loud amp hum can push low notes a few cents out.'),
        el('li', {}, 'It cannot tell which string you used for a note.'))),
    section('Report a problem',
      el('p', {}, 'Creates a text report with your settings and last detection test. It contains no audio, and nothing is sent.'),
      el('button', { type: 'button', class: 'wide', onclick: copyReport }, 'Copy report'), reportText, report,
      el('p', { class: 'hint' }, `Version ${VERSION}`))));

  function onFrame({ detail: f }) {
    bar.style.transform = `scaleX(${pct(f.db) / 100})`;
    if (measuring) quietLevels.push(f.db);
    if (busy) return;
    loudest = Math.max(loudest, f.db);
    if (f.peak > 0.98) clippedAt = f.t;
    const clipping = f.t - clippedAt < 1.5;
    bar.dataset.level = clipping ? 'hot' : f.loud ? 'good' : 'low';
    verdict.textContent = clipping ? 'Too loud. Move the phone away or turn the amp down.'
      : !f.loud ? 'Quiet. Play something.'
      : f.db < settings.thresholdDb + 6 ? 'A bit soft. Move the phone closer.' : 'Good level.';
  }
  function onState() {
    if (!engine.listening) { bar.style.transform = ''; verdict.textContent = 'Turn the microphone on, then play.'; }
  }
  drawThreshold();
  drawLatency();
  engine.addEventListener('frame', onFrame);
  engine.addEventListener('state', onState);
  return () => {
    gone = true;
    engine.removeEventListener('frame', onFrame);
    engine.removeEventListener('state', onState);
    // Leaving mid-test would keep the chirps playing.
    if (busy) engine.stop();
  };
}
