// Lessons and their exercises. All exercises are original. No browser APIs.
import { CHORDS, chordNotes } from './chords.js';

/* Exercise notation, one token per note, separated by spaces:
   3.7     string 3, fret 7          3.h7  hammer-on to 7     3.p5  pull-off to 5
   3.s7    slide to 7                3.b7+2 bend 7 up 2 semitones   3.v7  vibrato
   6.0m    palm mute                 @Em   strum a chord      -     rest
   *2      lasts 2 units (a unit is `unit` beats)             |     bar line */
const ex = (id, title, bpm, unit, tab, extra = {}) => ({ id, title, bpm, unit, tab, ...extra });
const dot = (string, fret, finger, root = false) => ({ string, fret, finger, root });

export const LESSONS = [
  {
    id: 'open-chords', group: 'Chords', title: 'Open chords', short: 'Em, Am, G, D and C',
    diagram: { chords: ['Em', 'Am', 'G', 'D', 'C'] },
    steps: ['Place your fingers just behind the frets, on their tips.', 'Pick the strings one by one. Fix any string that buzzes.', 'Strum from your elbow with a loose wrist.', 'To change chord, move all your fingers together, not one at a time.'],
    mistakes: ['Flat fingers that touch and mute the next string.', 'Squeezing hard. Move closer to the fret instead.', 'Strumming strings marked ✕.'],
    exercises: [
      ex('open-1', 'Em and Am', 60, 1, '@Em*2 @Em*2 | @Am*2 @Am*2 | @Em*2 @Em*2 | @Am*4'),
      ex('open-2', 'Four-chord loop', 60, 1, '@G*4 | @D*4 | @Em*4 | @C*4'),
    ],
  },
  {
    id: 'power-chords', group: 'Chords', title: 'Power chords', short: 'The sound of rock and metal',
    diagram: { chords: ['E5', 'G5', 'A5'] },
    steps: ['Put your index finger on the lowest note.', 'Put your ring finger two frets higher on the next string, and your little finger under it.', 'Let your index finger lie lightly on the thinner strings to mute them.', 'Slide the same shape along the neck to change chord.'],
    mistakes: ['Letting thin strings ring. Strum only the three strings you need.', 'Lifting your whole hand off. Keep light contact when you move.', 'Too much distortion. Turn the gain down while you learn.'],
    exercises: [ex('power-1', 'Steady power chords', 70, 1, '@E5*2 @E5*2 | @G5*2 @G5*2 | @A5*2 @A5*2 | @E5*4')],
  },
  {
    id: 'barre-chords', group: 'Chords', title: 'Barre chords', short: 'F and Bm, one finger across',
    diagram: { chords: ['F', 'Bm'] },
    steps: ['Lay your index finger flat across the strings, close to the fret.', 'Roll it slightly onto its side, where the bone is harder.', 'Add the other fingers, then pick each string.', 'Pull back gently with your arm instead of squeezing with your thumb.'],
    mistakes: ['Index finger too far from the fret.', 'Pressing for minutes at a time. Rest when your hand aches.', 'Giving up early. Barre chords take most people weeks.'],
    exercises: [
      ex('barre-1', 'F with open chords', 50, 1, '@F*4 | @C*4 | @F*4 | @G*4'),
      ex('barre-2', 'Bm with open chords', 50, 1, '@Bm*4 | @D*4 | @Bm*4 | @A*4'),
    ],
  },
  {
    id: 'palm-muting', group: 'Rhythm', title: 'Palm muting', short: 'Tight, chunky low notes',
    diagram: { palm: true },
    steps: ['Rest the edge of your picking hand on the strings, right where they leave the bridge.', 'Pick the low E string. You should hear a short, dark thump with a clear note.', 'Move your hand slightly towards the neck for more muting, or back for less.', 'Lift your hand for the open chord, then put it straight back.'],
    mistakes: ['Hand too far from the bridge, so the note dies completely.', 'Pressing down, which makes the note go sharp.', 'Tensing your shoulder as you speed up.'],
    exercises: [
      ex('palm-1', 'Muted eighth notes', 70, 0.5, '6.0m 6.0m 6.0m 6.0m 6.0m 6.0m 6.0m 6.0m | 6.3m 6.3m 6.3m 6.3m 6.0m 6.0m 6.0m 6.0m | 6.0m 6.0m 6.0m 6.0m 6.0m 6.0m 6.0m 6.0m | 6.5m 6.5m 6.3m 6.3m 6.0m*4'),
      ex('palm-2', 'Mute and open', 70, 0.5, '6.0m 6.0m @E5*4 6.0m 6.0m | 6.0m 6.0m @G5*4 6.0m 6.0m | 6.0m 6.0m @E5*4 6.0m 6.0m | 6.0m 6.0m @A5*6'),
    ],
  },
  {
    id: 'alternate-picking', group: 'Rhythm', title: 'Alternate picking', short: 'Down, up, down, up',
    diagram: { neck: { from: 4, to: 8, dots: [dot(5, 5, 1), dot(5, 7, 3), dot(4, 5, 1), dot(4, 7, 3)] }, picks: true },
    steps: ['Hold the pick with only a few millimetres showing.', 'Pick down on the beat and up between beats, without exception.', 'Keep the movement small, from the wrist.', 'Keep the same down-up pattern when you change string.'],
    mistakes: ['Two downstrokes in a row when changing string.', 'Big movements. The pick should stay close to the string.', 'Speeding up before it is clean.'],
    exercises: [ex('alt-1', 'Two strings, strict down-up', 60, 0.5, '5.5 5.5 5.7 5.7 4.5 4.5 4.7 4.7 | 4.7 4.7 4.5 4.5 5.7 5.7 5.5 5.5 | 5.5 5.7 4.5 4.7 5.5 5.7 4.5 4.7 | 4.7 4.5 5.7 5.5 5.5*4', { picks: true })],
  },
  {
    id: 'pentatonic', group: 'Scales', title: 'Minor pentatonic scale', short: 'The blues and rock solo scale',
    diagram: { neck: { from: 4, to: 8, dots: [dot(6, 5, 1, true), dot(6, 8, 4), dot(5, 5, 1), dot(5, 7, 3), dot(4, 5, 1), dot(4, 7, 3, true), dot(3, 5, 1), dot(3, 7, 3), dot(2, 5, 1), dot(2, 8, 4), dot(1, 5, 1, true), dot(1, 8, 4)] } },
    steps: ['This is A minor pentatonic. White dots are the home note, A.', 'Index finger plays fret 5, ring finger fret 7, little finger fret 8.', 'Play up and down slowly, saying each string number.', 'Leave your index finger close to fret 5 all the time.'],
    mistakes: ['Using only your index finger.', 'Lifting fingers high off the strings.', 'Notes running into each other. Release one as you play the next.'],
    exercises: [
      ex('penta-1', 'Up the scale', 70, 1, '6.5 6.8 5.5 5.7 | 4.5 4.7 3.5 3.7 | 2.5 2.8 1.5 1.8 | 1.5 2.8 2.5 3.7'),
      ex('penta-2', 'Groups of three', 60, 0.5, '6.5 6.8 5.5*2 6.8 5.5 5.7*2 | 5.5 5.7 4.5*2 5.7 4.5 4.7*2 | 4.5 4.7 3.5*2 4.7 3.5 3.7*2 | 3.7 3.5 4.7*2 4.5 4.7*3'),
    ],
  },
  {
    id: 'major-scale', group: 'Scales', title: 'Major scale', short: 'C major in open position',
    diagram: { neck: { from: 0, to: 4, dots: [dot(5, 3, 3, true), dot(4, 0, 0), dot(4, 2, 2), dot(4, 3, 3), dot(3, 0, 0), dot(3, 2, 2), dot(2, 0, 0), dot(2, 1, 1, true)] } },
    steps: ['Start on C, string 5 fret 3, with your ring finger.', 'One finger per fret: index on 1, middle on 2, ring on 3.', 'Play up to the next C, then back down.', 'Sing do, re, mi as you play to learn the sound.'],
    mistakes: ['Open strings ringing on. Touch them lightly to stop them.', 'Rushing the open strings, which feel easier.'],
    exercises: [ex('major-1', 'Up and down', 70, 1, '5.3 4.0 4.2 4.3 | 3.0 3.2 2.0 2.1 | 2.1 2.0 3.2 3.0 | 4.3 4.2 4.0 5.3')],
  },
  {
    id: 'hammer-ons', group: 'Techniques', title: 'Hammer-ons', short: 'A second note without picking',
    diagram: { neck: { from: 4, to: 8, dots: [dot(3, 5, 1), dot(3, 7, 3)], arrow: { string: 3, from: 5, to: 7, text: 'h' } } },
    steps: ['Pick string 3 at fret 5 with your index finger.', 'Without picking again, drop your ring finger hard onto fret 7.', 'Keep the index finger pressed down.', 'Make both notes equally loud.'],
    mistakes: ['Pressing slowly instead of striking like a small hammer.', 'Landing in the middle of the space. Aim just behind the fret.', 'Picking the second note.'],
    exercises: [ex('hammer-1', 'Pick one, hammer one', 60, 1, '3.5 3.h7 3.5 3.h7 | 2.5 2.h8 2.5 2.h8 | 4.5 4.h7 4.5 4.h7 | 3.5 3.h7*3')],
  },
  {
    id: 'pull-offs', group: 'Techniques', title: 'Pull-offs', short: 'The reverse of a hammer-on',
    diagram: { neck: { from: 4, to: 8, dots: [dot(3, 5, 1), dot(3, 7, 3)], arrow: { string: 3, from: 7, to: 5, text: 'p' } } },
    steps: ['Put your index on fret 5 and ring finger on fret 7 together.', 'Pick once, with fret 7 sounding.', 'Pull your ring finger slightly down and off, so it plucks the string.', 'Fret 5 should now ring by itself.'],
    mistakes: ['Lifting straight up. The string needs a small pluck.', 'Index finger not ready on the lower note.', 'Pulling so hard that the string bends.'],
    exercises: [ex('pull-1', 'Pick one, pull one', 60, 1, '3.7 3.p5 3.7 3.p5 | 2.8 2.p5 2.8 2.p5 | 4.7 4.p5 4.7 4.p5 | 3.7 3.p5*3')],
  },
  {
    id: 'slides', group: 'Techniques', title: 'Slides', short: 'Glide from fret to fret',
    diagram: { neck: { from: 4, to: 8, dots: [dot(3, 5, 1), dot(3, 7, 1)], arrow: { string: 3, from: 5, to: 7, text: 's' } } },
    steps: ['Pick string 3 at fret 5.', 'Keep pressing and move your whole hand up to fret 7.', 'Stop just behind fret 7. Do not pick again.', 'Look at the fret you are going to, not the one you leave.'],
    mistakes: ['Letting go of the pressure, so the note dies.', 'Overshooting the fret.', 'Moving only the finger and not the hand.'],
    exercises: [ex('slide-1', 'Two-fret slides', 60, 1, '4.5 4.s7 4.5 4.s7 | 3.5 3.s7 3.5 3.s7 | 2.6 2.s8 2.6 2.s8 | 3.7 3.s5*3')],
  },
  {
    id: 'bends', group: 'Techniques', title: 'String bends', short: 'Push the string to the next note',
    diagram: { neck: { from: 5, to: 9, dots: [dot(3, 7, 3)], bend: { string: 3, fret: 7, text: 'push' } } },
    steps: ['Play the target note first and remember its sound.', 'Put your ring finger on fret 7, with two fingers behind it to help.', 'Pick, then push the string across the neck by turning your wrist.', 'Stop when it matches the target note.'],
    mistakes: ['Bending with one finger alone.', 'Not bending far enough. The app shows how far you got.', 'Letting other strings ring. Mute them with your index finger.'],
    exercises: [
      ex('bend-1', 'Half-step bends', 60, 1, '3.8*2 3.b7+1*2 | 3.8*2 3.b7+1*2 | 2.9*2 2.b8+1*2 | 3.8*2 3.b7+1*2'),
      ex('bend-2', 'Whole-step bends', 60, 1, '3.9*2 3.b7+2*2 | 3.9*2 3.b7+2*2 | 2.10*2 2.b8+2*2 | 3.9*2 3.b7+2*2'),
    ],
  },
  {
    id: 'vibrato', group: 'Techniques', title: 'Vibrato', short: 'Make long notes sing',
    diagram: { neck: { from: 5, to: 9, dots: [dot(3, 7, 3)], bend: { string: 3, fret: 7, text: 'shake' } } },
    steps: ['Hold a note and let it ring.', 'Bend it slightly and let it return, again and again.', 'Turn your wrist, as if opening a door handle.', 'Keep it slow and even at first.'],
    mistakes: ['Shaking fast and nervously.', 'Not returning to the real note each time.', 'Wiggling only the fingertip.'],
    exercises: [ex('vibrato-1', 'Long notes', 60, 1, '3.v7*4 | 2.v8*4 | 2.v5*4 | 3.v5*4')],
  },
  {
    id: 'soloing', group: 'Solo', title: 'Your first solo', short: 'Short phrases in A minor',
    diagram: { neck: { from: 4, to: 8, dots: [dot(4, 5, 1), dot(4, 7, 3, true), dot(3, 5, 1), dot(3, 7, 3), dot(2, 5, 1), dot(2, 8, 4)] } },
    steps: ['Learn one bar at a time. Use the bar menus to loop it.', 'Leave space. Breathe between phrases, like a singer.', 'Finish on a white dot, the home note A, to sound complete.', 'When you know it, change one note and make it yours.'],
    mistakes: ['Playing without a pause.', 'Running up and down the scale with no phrases.', 'Forgetting vibrato on the long notes.'],
    exercises: [
      ex('solo-1', 'Call and answer', 60, 1, '3.5 3.h7 2.5*2 | 2.8 2.p5 3.7*2 | 3.b7+2*2 2.5 3.7 | 3.5 4.7 4.v7*2'),
      ex('solo-2', 'Slow blues ending', 60, 0.5, '2.5 2.8 2.5*2 3.7 3.5 3.7*2 | 3.5 3.h7 2.5*2 3.b7+2*4 | 2.8 2.p5 3.7*2 3.5 4.7 3.5*2 | 3.7 3.p5 4.7*2 4.v7*4'),
    ],
  },
];
export const EXERCISES = Object.fromEntries(LESSONS.flatMap((l) => l.exercises.map((e) => [e.id, { ...e, lesson: l.id }])));

// Turns the notation into events: { beat, dur, notes: [{string, fret, midi}], midi, tech, mute, chord }.
export function parseTab({ tab, unit }, strings) {
  const events = [];
  let beat = 0;
  for (const token of tab.trim().split(/\s+/)) {
    if (token === '|') {
      if (Math.abs(beat % 4) > 1e-9) throw new Error(`Bar line at beat ${beat}`);
      continue;
    }
    const [body, times] = token.split('*');
    const dur = unit * Number(times ?? 1);
    const note = body.match(/^([1-6])\.([hpsbv]?)(\d+)(?:\+(\d))?(m?)$/);
    if (body.startsWith('@')) {
      const chord = body.slice(1);
      if (!CHORDS[chord]) throw new Error(`Unknown chord ${chord}`);
      events.push({ beat, dur, chord, notes: chordNotes(chord, strings), tech: '', mute: false });
    } else if (note) {
      const string = Number(note[1]), fret = Number(note[3]), rise = Number(note[4] ?? 0);
      const midi = strings[6 - string] + fret;
      events.push({ beat, dur, tech: note[2], mute: !!note[5], rise, notes: [{ string, fret, midi }], midi: midi + rise });
    } else if (body !== '-') throw new Error(`Cannot read ${token}`);
    beat += dur;
  }
  if (beat % 4) throw new Error('The last bar is not full');
  return { events, beats: beat, bars: beat / 4 };
}

// A range of bars (1-based, inclusive), starting again from beat 0.
export function selectBars(music, from, to) {
  const start = (from - 1) * 4, end = to * 4;
  const events = music.events.filter((e) => e.beat >= start && e.beat < end).map((e) => ({ ...e, beat: e.beat - start }));
  return { events, beats: end - start, bars: to - from + 1, firstBar: from };
}
