import { sweep } from './sweep.js';
sweep('phone mic (weak bass)', { micLowCut: 180, noise: 0.004 }, { maxCents: 5, minRate: 0.99 });
