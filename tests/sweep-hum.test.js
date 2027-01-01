import { sweep } from './sweep.js';
// Heavy hum really does bend single readings of low notes, so only the note name must be right here.
sweep('noise + mains hum', { noise: 0.02, hum: 0.006 }, { maxCents: 30, minRate: 0.98 });
