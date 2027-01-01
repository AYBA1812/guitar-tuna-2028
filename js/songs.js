// Original pieces, written for this app. Same notation as js/lessons.js.
const song = (id, title, style, bpm, unit, tab) => ({ id, title, style, bpm, unit, tab });
const A = '5.0 5.0 4.2 4.2 4.4 4.4 4.2 4.2', D = '4.0 4.0 3.2 3.2 3.4 3.4 3.2 3.2', E = '6.0 6.0 5.2 5.2 5.4 5.4 5.2 5.2';

export const SONGS = [
  song('song-lantern', 'Paper Lantern', 'Ballad · open chords', 66, 1, '@G*2 @G*2 | @D*2 @D*2 | @Em*2 @Em*2 | @C*4 | @Am*2 @Am*2 | @C*2 @C*2 | @D*4 | @G*4'),
  song('song-light', 'First Light', 'Melody · C major', 72, 1, '5.3 4.0 4.2*2 | 3.0 4.2 4.0*2 | 4.2 4.3 3.0 3.2 | 3.0*4 | 2.1 2.0 3.2*2 | 3.0 3.2 3.0 4.2 | 4.3 4.2 4.0 4.2 | 5.3*4'),
  song('song-dust', 'Dust Road', 'Blues · 12 bars in A', 84, 0.5, `${A} | ${D} | ${A} | ${A} | ${D} | ${D} | ${A} | ${A} | ${E} | ${D} | ${A} | 5.0 5.0 4.2 4.2 6.0*4`),
  song('song-gate', 'Night Garage', 'Rock · power chords', 96, 0.5, '@E5*3 @E5*3 6.3 6.0 | @G5*3 @G5*3 6.3 6.5 | @A5*3 @A5*3 6.5 6.3 | @G5*4 @E5*4 | 6.0 6.3 6.5 6.0 6.3 6.5 6.3*2 | 6.0 6.3 6.5 6.0 6.5 6.3 6.0*2 | @A5*4 @G5*4 | @E5*8'),
  song('song-anvil', 'Cold Anvil', 'Metal · palm muting', 104, 0.5, '6.0m 6.0m 6.3 6.0m 6.0m 6.5 6.0m 6.3 | 6.0m 6.0m 6.3 6.0m 6.6 6.5 6.3*2 | 6.0m 6.0m 6.3 6.0m 6.0m 6.5 6.0m 6.3 | @G5*4 @E5*4 | 6.0m 6.0m 5.2 6.0m 6.0m 5.3 6.0m 5.2 | 6.0m 6.0m 5.2 6.0m 5.5 5.3 5.2*2 | 6.0m 6.0m 5.2 6.0m 6.0m 5.3 6.0m 5.2 | @A5*4 @E5*4'),
  song('song-change', 'Loose Change', 'Funk · leave space', 88, 0.5, '5.7 - 4.5 5.7 - 4.7 4.5 - | 5.7 - 4.5 5.7 - 5.5 5.7 - | 5.7 - 4.5 5.7 - 4.7 4.5 - | 3.5 4.7 - 4.5 5.7*2 - - | 5.7 - 4.5 5.7 - 4.7 4.5 - | 5.7 - 4.5 5.7 - 5.5 5.7 - | 3.5 3.h7 - 3.5 4.7 - 4.5 - | 5.7 5.5 - 5.5 5.7*4'),
  song('song-tide', 'Slow Tide', 'Solo · bends and vibrato', 60, 0.5, '3.7*2 3.b7+2*4 2.5*2 | 2.8 2.p5 3.7*2 3.v7*4 | 3.5 3.h7 2.5*2 2.8*2 2.5*2 | 3.b7+2*4 3.v7*4 | 2.8 2.p5 3.7 3.p5 4.7*4 | 4.5 4.h7 3.5*2 3.b7+2*4 | 2.5 3.7 3.p5 4.7 3.5*2 4.7*2 | 4.v7*8'),
];
