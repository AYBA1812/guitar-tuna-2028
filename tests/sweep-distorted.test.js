import { sweep } from './sweep.js';
sweep('distorted', { drive: 15, noise: 0.01 }, { maxCents: 8, minRate: 0.98 });
