import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { VERSION } from '../js/version.js';
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
test('offline cache has the current version and every app file', () => {
  assert.ok(sw.includes(`PREFIX + '${VERSION}'`));
  for (const dir of ['js', 'css', 'icons']) for (const f of readdirSync(new URL(`../${dir}`, import.meta.url))) assert.ok(sw.includes(`'${dir}/${f}'`), `${dir}/${f} is missing from sw.js`);
});
