// Play-along: scrolling tab that listens, with speed, loop and wait-for-me.
import { engine } from './audio.js';
import { settings, setSetting, addLog, getLog } from './store.js';
import { OnsetDetector } from './pitch.js';
import { CHORDS, StrumListener, checkChord } from './chords.js';
import { parseTab, selectBars } from './lessons.js';
import { renderMusic } from './music-render.js';
import { Scorer, Waiter, strumVerdict, PickFinder, CLICK_HZ } from './scoring.js';
import { Speaker } from './speaker.js';
import { drawTab } from './tabview.js';
import { chordBox } from './diagrams.js';
import { fretboard } from './fretboard.js';
import { fullName, noteName } from './theory.js';
import { el, choice } from './dom.js';

const AHEAD = 0.2; // seconds of clicks handed to the audio clock in advance
const GUESS = 0.05; // delay assumed until it is measured in Setup

// back: { href, title }. exercise: notation in `tab`, or ready-made `music`.
export function mount(root, back, exercise, { strings, flats }) {
  const names = strings.map((m) => noteName(m, flats));
  const music = exercise.music ?? parseTab(exercise, strings);
  if (exercise.picks) music.events.forEach((e) => { e.pick = (e.beat / exercise.unit) % 2 ? 'V' : '⊓'; });
  const speaker = new Speaker();
  let bars = [1, music.bars], loop = false, run = null, raf = 0, demo = null, gone = false, shown = null, still = null, stillAt = 0;

  // ----- Page
  const tempo = el('output');
  const strip = el('canvas', { class: 'strip', role: 'img', 'aria-label': `Tab of ${exercise.title}` });
  const shape = el('div', { class: 'shape' });
  const status = el('p', { class: 'verdict', role: 'status' });
  const result = el('div', { class: 'play-result', hidden: true });
  const speedText = el('output');
  const go = el('button', { type: 'button', class: 'go', onclick: () => (run ? stopRun() : begin()) }, 'Start');
  const listen = el('button', { type: 'button', onclick: hearDemo }, '▶ Listen');
  const skip = el('button', { type: 'button', hidden: true, onclick: () => { run.waiter.next(); run.skipped++; moved(); } }, 'Skip note');
  const mode = choice('Mode', [['play', 'Play along'], ['wait', 'Wait for me']], settings.playMode, (m) => { setSetting('playMode', m); ready(); });
  const speed = (d) => el('button', { type: 'button', 'aria-label': d < 0 ? 'Slower' : 'Faster', onclick: () => { setSpeed(settings.speed + d); ready(); } }, d < 0 ? '−' : '+');
  const barMenu = (i, label) => el('select', { 'aria-label': label, onchange: (e) => {
    bars[i] = Number(e.target.value);
    if (bars[0] > bars[1]) bars[1 - i] = bars[i];
    ready();
  } }, Array.from({ length: music.bars }, (_, k) => el('option', { value: k + 1 }, `${i ? 'to' : 'Bar'} ${k + 1}`)));
  const menus = [barMenu(0, 'First bar'), barMenu(1, 'Last bar')];
  const loopButton = el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => setLoop(!loop) }, '↻ Loop');
  const controls = el('div', { class: 'play-set' }, mode.node,
    el('div', { class: 'labelled' }, el('span', {}, 'Speed'), speed(-10), speedText, speed(10)),
    el('div', { class: 'labelled' }, ...menus, loopButton));
  const page = el('div', { class: 'play' },
    el('div', { class: 'play-top' }, el('a', { class: 'back', href: back.href, 'aria-label': `Back to ${back.title}` }, '‹ Back'), el('h2', {}, exercise.title), tempo),
    strip, shape, status, result, controls, el('div', { class: 'row play-go' }, listen, skip, go));
  root.append(page);

  const frets = music.events.filter((e) => !e.chord).map((e) => e.notes[0].fret);
  const lowest = Math.min(...frets), from = lowest <= 3 ? 0 : lowest - 1;
  const neck = frets.length ? fretboard(from, Math.max(from + 4, Math.max(...frets) + 1), names, settings.hand) : null;
  const shapeOf = (e) => e.shape ?? CHORDS[e.chord], boxes = new Map();
  for (const e of music.events) if (e.chord && !boxes.has(shapeOf(e))) boxes.set(shapeOf(e), chordBox(shapeOf(e), e.chord, settings.hand));
  function showShape(e) {
    if (!e || e === shown) return;
    shown = e;
    const node = e.chord ? boxes.get(shapeOf(e)) : neck.node;
    if (!e.chord) neck.show([e.notes[0]], String(e.notes[0].fret));
    if (shape.firstChild !== node) shape.replaceChildren(node);
  }

  const bpm = () => Math.round((exercise.bpm * settings.speed) / 100);
  const selected = () => selectBars(music, ...bars);
  const isFull = () => bars[0] === 1 && bars[1] === music.bars;
  function setSpeed(v) { setSetting('speed', Math.max(40, Math.min(120, Math.round(v / 10) * 10))); }
  function setLoop(v) { loop = v; loopButton.setAttribute('aria-pressed', String(v)); }

  // ----- Before playing
  function ready() {
    speaker.hush();
    page.classList.remove('scored');
    stillAt = 0;
    result.hidden = true;
    status.hidden = false;
    status.dataset.v = '';
    status.textContent = engine.message || (settings.playMode === 'wait' ? 'The tab waits until you play each note' : 'Listen first, then press Start');
    tempo.textContent = `${bpm()} BPM`;
    speedText.textContent = `${settings.speed}% · ${bpm()} BPM`;
    menus.forEach((m, i) => { m.value = bars[i]; });
    still = place(selected(), 0);
    showShape(still[0]);
    paint();
  }
  const place = (sel, offset) => sel.events.map((e) => ({ ...e, at: e.beat + offset }));
  const barLines = (sel, offset) => Array.from({ length: sel.bars + 1 }, (_, i) => ({ at: offset + i * 4, label: i < sel.bars ? `bar ${sel.firstBar + i}` : '' }));

  // ----- Hear the exercise
  function hearDemo() {
    const sel = selected(), spb = 60 / bpm();
    speaker.toggle(listen, (sr) => renderMusic(sel, spb, sr), {
      stopText: '■ Stop',
      onstart: (ctx, t0) => { page.classList.remove('scored'); result.hidden = true; status.hidden = false; status.textContent = 'This is how it sounds'; still = place(sel, 0); demo = { ctx, t0, spb, sel }; paint(); },
      onend: () => { demo = null; if (!gone && !run) ready(); },
    });
  }

  // ----- Playing
  async function begin() {
    speaker.hush();
    page.classList.remove('scored');
    result.hidden = true;
    status.hidden = false;
    status.dataset.v = '';
    if (!engine.listening) {
      status.textContent = 'Starting the microphone…';
      go.disabled = listen.disabled = true;
      if (engine.state === 'off') await engine.start(); // called inside the tap, as iOS requires
      if (gone) return;
      go.disabled = listen.disabled = false;
      if (!engine.listening) { status.textContent = engine.message || 'The microphone did not start. Tap Start again.'; return; }
    }
    const { ctx } = engine, sr = ctx.sampleRate, sel = selected(), wait = settings.playMode === 'wait';
    run = { ctx, sel, wait, spb: 60 / bpm(), speed: settings.speed, bars: [...bars], full: isFull(), finder: new PickFinder(sr), passes: [], count: 0, scores: [], skipped: 0, from: performance.now() };
    run.strums = new StrumListener(sr, OnsetDetector, strummed);
    page.classList.add('running');
    go.textContent = 'Stop';
    listen.hidden = true;
    skip.hidden = !wait;
    if (wait) {
      run.items = place(sel, 0);
      run.waiter = new Waiter(run.items);
      run.at = 0;
      moved();
    } else {
      run.clicks = [clickSound(sr, 0.9, 0.02), clickSound(sr, 0.5, 0.012)];
      run.t0 = ctx.currentTime + 0.3;
      run.beat = 0;
      addPass(run.t0 + 4 * run.spb);
      run.timer = setInterval(schedule, 25);
      schedule();
    }
    paint();
  }
  function addPass(start) {
    const offset = run.passes.length ? run.passes.at(-1).offset + run.sel.beats : 0;
    const items = place(run.sel, offset).map((e) => ({ ...e, t: start + e.beat * run.spb, len: e.dur * run.spb }));
    const calibrated = settings.latencyMs !== null;
    const scorer = new Scorer(items, { latency: calibrated ? settings.latencyMs / 1000 : GUESS, calibrated });
    run.passes.push({ start, offset, items, scorer, end: start + run.sel.beats * run.spb, done: false });
    if (run.passes.length > 3) run.passes.shift();
  }
  function schedule() {
    const now = run.ctx.currentTime, last = run.passes.at(-1);
    if (loop && now > last.end - 1.5) addPass(last.end);
    for (;;) {
      const t = run.t0 + run.beat * run.spb;
      if (t > now + AHEAD || t >= run.passes.at(-1).end - 0.001) break;
      if (t > now) {
        const src = new AudioBufferSourceNode(run.ctx, { buffer: run.clicks[run.beat % 4 ? 1 : 0] });
        src.connect(run.ctx.destination);
        src.start(t);
      }
      run.beat++;
    }
  }
  const active = () => run.passes.filter((p) => !p.done);

  function strummed(ch, t) {
    if (!run) return;
    if (run.wait) {
      const e = run.items[run.waiter.i];
      if (!e?.chord) return;
      const r = checkChord(ch, shapeOf(e), strings, flats), { missing } = r;
      if (run.waiter.strum(strumVerdict(r))) moved();
      else status.textContent = missing.length ? `Not quite ${e.chord}. Missing ${missing.map((m) => m.name).join(', ')}?` : `Not quite ${e.chord}, try again`;
      return;
    }
    for (const p of active()) {
      const chord = p.scorer.chordAt(t);
      if (chord) p.scorer.strum(strumVerdict(checkChord(ch, chord, strings, flats)), t);
    }
  }
  function onChunk({ detail: { t, data } }) {
    if (!run || t < engine.muteUntil) return;
    const picks = run.finder.process(data, t, settings.thresholdDb);
    if (run.wait) {
      const chord = run.items[run.waiter.i]?.chord;
      if (!chord) picks.forEach(() => run.waiter.onset());
      run.strums.push(data, t, settings.thresholdDb, chord ? picks : []);
      return;
    }
    for (const p of active()) picks.forEach((o) => p.scorer.onset(o));
    // Only picks that belong to a chord start a chord check, so a single note cannot block it.
    run.strums.push(data, t, settings.thresholdDb, picks.filter((o) => active().some((p) => p.scorer.chordAt(o))));
  }
  function onFrame({ detail: { t, pitch } }) {
    if (!run) return;
    if (run.wait) { if (run.waiter.frame(pitch)) moved(); return; }
    for (const p of active()) {
      p.scorer.frame(t, pitch);
      for (const i of p.scorer.update(t)) mark(p.items[i], p.scorer.results[i], p.scorer);
      if (p.scorer.results.length === p.items.length) finishPass(p);
      if (!run) return;
    }
  }
  function mark(e, r, { calibrated }) {
    const off = calibrated && r.err !== null && Math.abs(r.err) > 0.06;
    e.state = !r.pitch ? 'miss' : !r.tech || r.close || off ? 'near' : 'good';
    e.mark = off ? (r.err < 0 ? 'early' : 'late') : '~';
  }
  function finishPass(p) {
    p.done = true;
    const s = p.scorer.summary();
    run.scores.push(s.score);
    addLog('play', { id: exercise.id, mode: 'play', full: run.full, bars: run.bars, speed: run.speed, bpm: Math.round(60 / run.spb), score: s.score, notes: s.notes, timing: s.timing, offsetMs: s.offsetMs });
    run.last = { summary: s, items: p.items, results: p.scorer.results };
    if (loop) { status.dataset.v = s.score >= 85 ? 'good' : 'close'; status.textContent = `Round ${run.scores.length}: ${s.score}%`; } else endRun();
  }

  // Wait for me: the tab has moved on to the next note.
  function moved() {
    const { waiter, items } = run;
    items.slice(0, waiter.i).forEach((e) => { e.state ??= 'good'; });
    if (waiter.done) {
      if (loop) { items.forEach((e) => { e.state = undefined; }); run.waiter = new Waiter(items); run.at = -1; return moved(); }
      const seconds = Math.round((performance.now() - run.from) / 1000), { skipped } = run;
      addLog('play', { id: exercise.id, mode: 'wait', full: run.full, bars: run.bars, seconds, skipped });
      closeRun();
      status.dataset.v = 'good';
      status.textContent = `Done in ${seconds} seconds${skipped ? `, ${skipped} skipped` : ''}`;
      return;
    }
    const e = items[waiter.i];
    showShape(e);
    status.dataset.v = '';
    status.textContent = describe(e);
  }

  function stopRun() {
    const { last, wait } = run;
    if (last && !wait) return endRun();
    closeRun();
    ready();
    status.textContent = 'Stopped';
  }
  function closeRun() {
    clearInterval(run.timer);
    run = null;
    page.classList.remove('running');
    go.textContent = 'Start';
    listen.hidden = false;
    skip.hidden = true;
  }
  function endRun() {
    const { last, scores } = run;
    closeRun();
    status.hidden = true;
    const { score, notes, timing } = last.summary;
    const weak = weakest(last);
    result.replaceChildren(
      el('div', { class: 'score' }, el('output', { class: 'count' }, `${score}%`), el('span', {}, `Notes ${notes}%`), el('span', {}, `Timing ${timing}%`)),
      el('ul', {}, advice(last, scores).map((t) => el('li', {}, t))),
      el('div', { class: 'row' },
        weak ? el('button', { type: 'button', onclick: () => { bars = [weak, weak]; setLoop(true); ready(); } }, `Loop bar ${weak}`) : null,
        score >= 85 && settings.speed < 120 ? el('button', { type: 'button', onclick: () => { setSpeed(settings.speed + 10); ready(); } }, 'Go faster')
          : score < 60 && settings.speed > 40 ? el('button', { type: 'button', onclick: () => { setSpeed(settings.speed - 10); ready(); } }, 'Go slower') : null,
        el('button', { type: 'button', onclick: ready }, 'OK')));
    result.hidden = false;
    page.classList.add('scored');
    // Show the marks where they matter most
    still = last.items.map((e) => ({ ...e, at: e.beat }));
    stillAt = weak ? (weak - bars[0]) * 4 : 0;
    paint();
  }
  function weakest({ items, results }) {
    const sums = new Map();
    items.forEach((e, i) => { const b = bars[0] + Math.floor(e.beat / 4), s = sums.get(b) ?? [0, 0]; sums.set(b, [s[0] + (results[i].pitch ? 0.5 + 0.5 * results[i].points : 0), s[1] + 1]); });
    if (sums.size < 2) return null;
    const [bar, value] = [...sums].map(([b, [s, n]]) => [b, s / n]).sort((a, b) => a[1] - b[1])[0];
    return value < 0.8 ? bar : null;
  }
  function advice({ summary: s, items, results }, scores) {
    const out = [];
    if (scores.length > 1) out.push(`${scores.length} rounds: ${scores.slice(-6).join('%, ')}%`);
    if (results.every((r) => r.silent)) return [...out, 'I heard nothing. Play louder, or check the level in Setup.'];
    const bends = items.map((e, i) => [e, results[i]]).filter(([e, r]) => e.tech === 'b' && r.pitch && !r.tech);
    if (bends.length) out.push(`Bend further: you reached ${Math.round(100 * bends.reduce((a, [e, r]) => a + r.reached / e.rise, 0) / bends.length)}% of the way.`);
    if (items.some((e, i) => e.tech === 'v' && results[i].pitch && !results[i].tech)) out.push('Make the vibrato wider on the long notes.');
    if (s.relative) out.push('Timing shows how steady you were. Measure the delay in Setup to also see early or late.');
    else if (Math.abs(s.offsetMs) >= 30) out.push(s.offsetMs < 0 ? `You play a little early (${-s.offsetMs} ms).` : `You play a little late (${s.offsetMs} ms).`);
    const miss = results.findIndex((r) => !r.pitch && r.heard !== undefined);
    if (miss >= 0) out.push(`Bar ${bars[0] + Math.floor(items[miss].beat / 4)}: I heard ${fullName(results[miss].heard, flats)} instead of ${fullName(items[miss].midi, flats)}.`);
    if (!out.length) out.push(s.score >= 85 ? 'Well played!' : 'Keep going, slowly and cleanly.');
    return out.slice(0, 3);
  }
  function describe(e) {
    if (e.chord) return `Strum ${e.chord}`;
    const { string, fret } = e.notes[0], where = `string ${string}, ${fret ? `fret ${fret}` : 'open'}`;
    return { h: `Hammer on: ${where}`, p: `Pull off: ${where}`, s: `Slide to ${where}`, b: `Bend ${where}, ${['', 'a half step', 'a whole step', 'one and a half steps', 'two steps'][e.rise]}`, v: `Vibrato: ${where}`, '': `${e.mute ? 'Muted' : 'Pick'}: ${where}` }[e.tech];
  }

  // ----- Drawing
  function paint() {
    cancelAnimationFrame(raf);
    const span = Math.max(4.4, Math.min(9, strip.clientWidth / 82)), base = { names, span, head: 0.3 };
    if (run && !run.wait) {
      const first = run.passes[0], beat = first.offset + (run.ctx.currentTime - (run.ctx.outputLatency || 0) - first.start) / run.spb;
      const items = run.passes.flatMap((p) => p.items);
      drawTab(strip, { ...base, items, bars: run.passes.flatMap((p) => barLines(run.sel, p.offset)), now: beat });
      showShape(items.find((e) => e.at + 0.5 * e.dur > beat));
      if (beat < 0 && !run.scores.length) status.textContent = beat < -4 ? 'Ready' : `${Math.ceil(-beat)}`;
      else if (!run.going) { run.going = true; status.textContent = 'Play!'; }
    } else if (run) {
      const e = run.items[run.waiter.i];
      run.at += (e.at - run.at) * 0.2;
      drawTab(strip, { ...base, items: run.items, bars: barLines(run.sel, 0), now: run.at, current: e });
    } else {
      const beat = demo ? (demo.ctx.currentTime - (demo.ctx.outputLatency || 0) - demo.t0) / demo.spb : stillAt;
      const e = demo ? still.findLast((x) => x.at <= beat + 0.05) : null;
      if (e) showShape(e);
      drawTab(strip, { ...base, items: still, bars: barLines(demo?.sel ?? selected(), 0), now: beat, current: e });
      if (!demo) return;
    }
    raf = requestAnimationFrame(paint);
  }

  // ----- Life cycle
  function onState() {
    speaker.hush();
    if (run && !engine.listening) {
      closeRun();
      ready();
      status.textContent = engine.message || 'The microphone stopped. Tap Start again.';
    }
  }
  const onHide = () => { if (document.hidden) speaker.hush(); };
  const resize = new ResizeObserver(() => { if (!run && !demo) paint(); });
  resize.observe(strip);
  engine.addEventListener('chunk', onChunk);
  engine.addEventListener('frame', onFrame);
  engine.addEventListener('state', onState);
  document.addEventListener('visibilitychange', onHide);
  ready();
  getLog().then((log) => { // remember nothing but the last speed used for this exercise
    const last = log.findLast((e) => e.type === 'play' && e.data?.id === exercise.id && Number.isInteger(e.data.speed));
    if (last && !gone && !run && !demo) { setSpeed(last.data.speed); ready(); }
  }).catch(() => {});
  return () => {
    gone = true;
    if (run) closeRun();
    speaker.hush();
    cancelAnimationFrame(raf);
    resize.disconnect();
    engine.removeEventListener('chunk', onChunk);
    engine.removeEventListener('frame', onFrame);
    engine.removeEventListener('state', onState);
    document.removeEventListener('visibilitychange', onHide);
  };
}

// A short soft tick, high enough not to be taken for a guitar.
function clickSound(sr, level, seconds) {
  const n = Math.round(seconds * sr), buffer = new AudioBuffer({ length: n, sampleRate: sr }), d = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = level * Math.sin((2 * Math.PI * CLICK_HZ * i) / sr) * Math.sin((Math.PI * i) / n) ** 2;
  return buffer;
}
