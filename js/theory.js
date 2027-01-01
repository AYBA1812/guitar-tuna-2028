// Notes, tunings and fretboard positions.

const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

// strings are listed from string 6 (thickest) to string 1 (thinnest), as MIDI numbers
export const TUNINGS = {
  standard: { label: 'Standard', strings: [40, 45, 50, 55, 59, 64], flats: false },
  dropD: { label: 'Drop D', strings: [38, 45, 50, 55, 59, 64], flats: false },
  halfDown: { label: '½ step down', strings: [39, 44, 49, 54, 58, 63], flats: true },
};

export const midiToFreq = (m) => 440 * 2 ** ((m - 69) / 12);
export const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);

export function noteName(midi, flats = false) {
  return (flats ? FLATS : SHARPS)[((midi % 12) + 12) % 12];
}
export const octaveOf = (midi) => Math.floor(midi / 12) - 1;
export const fullName = (midi, flats) => noteName(midi, flats) + octaveOf(midi);

// Every place a note can be played. string: 6 (thickest) to 1 (thinnest).
export function positionsFor(midi, tuningId, maxFret) {
  return TUNINGS[tuningId].strings
    .map((open, i) => ({ string: 6 - i, fret: midi - open }))
    .filter((p) => p.fret >= 0 && p.fret <= maxFret);
}
