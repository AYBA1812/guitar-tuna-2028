// Settings and practice log in IndexedDB, plus backup export and import.
import { TUNINGS } from './theory.js';
import { CHORDS } from './chords.js';
import { STYLES } from './backing-core.js';

const DEFAULTS = { tuning: 'standard', thresholdDb: -50, latencyMs: null, frets: 24, hand: 'left', bpm: 80, beats: 4, division: 1, chord: 'Em', changeFrom: 'Em', changeTo: 'Am', speed: 80, playMode: 'play', backing: 'blues', gameLevel: 'easy', songs: [] };
const isChord = (v) => typeof v === 'string' && Object.hasOwn(CHORDS, v);
const isSong = (s) => s && /^my-\d+$/.test(s.id) && typeof s.title === 'string' && s.title.length <= 60 && Number.isInteger(s.bpm) && s.bpm >= 30 && s.bpm <= 240
  && ['spacing', 'even'].includes(s.timing) && typeof s.text === 'string' && s.text.length <= 20000;
const VALID = {
  tuning: (v) => typeof v === 'string' && Object.hasOwn(TUNINGS, v),
  thresholdDb: (v) => Number.isFinite(v) && v >= -80 && v <= -15,
  latencyMs: (v) => v === null || (Number.isFinite(v) && v >= 0 && v <= 600),
  frets: (v) => [21, 22, 24].includes(v),
  hand: (v) => v === 'left' || v === 'right',
  bpm: (v) => Number.isInteger(v) && v >= 30 && v <= 240,
  beats: (v) => [2, 3, 4, 6].includes(v),
  division: (v) => [1, 2, 3, 4].includes(v),
  chord: isChord, changeFrom: isChord, changeTo: isChord,
  speed: (v) => Number.isInteger(v) && v >= 40 && v <= 120,
  backing: (v) => typeof v === 'string' && Object.hasOwn(STYLES, v),
  gameLevel: (v) => v === 'easy' || v === 'hard',
  songs: (v) => Array.isArray(v) && v.length <= 50 && v.every(isSong), // the user's own tabs, as text
  playMode: (v) => v === 'play' || v === 'wait',
};

export const settings = { ...DEFAULTS };
let dbPromise;
export let storageError = '';

const done = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = tx.onabort = () => rej(tx.error);
});
const result = (req) => new Promise((res, rej) => {
  req.onsuccess = () => res(req.result);
  req.onerror = () => rej(req.error);
});

function open() {
  dbPromise ??= new Promise((res, rej) => {
    const req = indexedDB.open('guitar-coach', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('settings');
      req.result.createObjectStore('log', { autoIncrement: true }); // {date, type, data}
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  return dbPromise;
}

function apply(saved) {
  for (const k of Object.keys(DEFAULTS)) settings[k] = k in saved && VALID[k](saved[k]) ? saved[k] : DEFAULTS[k];
}

export async function load() {
  try {
    const store = (await open()).transaction('settings').objectStore('settings');
    const [keys, values] = await Promise.all([result(store.getAllKeys()), result(store.getAll())]);
    apply(Object.fromEntries(keys.map((k, i) => [k, values[i]])));
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) {
    storageError = `Progress cannot be saved on this device (${e.name}).`;
  }
}

export async function setSetting(key, value) {
  if (!VALID[key](value)) return;
  settings[key] = value;
  try {
    const tx = (await open()).transaction('settings', 'readwrite');
    tx.objectStore('settings').put(value, key);
    await done(tx);
  } catch (e) {
    storageError = `The last change could not be saved (${e.name}).`;
  }
}

export async function addLog(type, data) {
  try {
    const tx = (await open()).transaction('log', 'readwrite');
    tx.objectStore('log').add({ date: new Date().toISOString(), type, data });
    await done(tx);
  } catch (e) {
    storageError = `The last result could not be saved (${e.name}).`;
  }
}

export async function getLog() {
  return result((await open()).transaction('log').objectStore('log').getAll());
}

export async function exportBackup() {
  return JSON.stringify({ app: 'guitar-coach', version: 1, exported: new Date().toISOString(), settings, log: await getLog() }, null, 1);
}

// Checks a backup fully before anything is replaced.
export function parseBackup(text) {
  let b;
  try { b = JSON.parse(text); } catch { throw new Error('This file is not a backup.'); }
  if (b?.app !== 'guitar-coach' || typeof b.settings !== 'object' || !b.settings || !Array.isArray(b.log)) throw new Error('This file is not a Guitar Coach backup.');
  if (b.version !== 1) throw new Error('This backup comes from a newer version of the app.');
  if (!b.log.every((e) => e && typeof e.date === 'string' && typeof e.type === 'string')) throw new Error('This backup is damaged.');
  return b;
}

export async function restoreBackup(b) {
  const tx = (await open()).transaction(['settings', 'log'], 'readwrite');
  const s = tx.objectStore('settings'), l = tx.objectStore('log');
  s.clear();
  l.clear();
  for (const k of Object.keys(DEFAULTS)) if (k in b.settings && VALID[k](b.settings[k])) s.put(b.settings[k], k);
  for (const e of b.log) l.add(e);
  await done(tx);
  apply(b.settings);
}
