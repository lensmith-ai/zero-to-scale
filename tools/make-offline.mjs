// Writes data/full.js from data/full.json: the same data as a script, for people who open index.html with a double-click.
// Run after every change of the data: node tools/make-offline.mjs     With --check it writes nothing and exits 1 when the two differ.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (name) => fileURLToPath(new URL(`../data/${name}`, import.meta.url));
const wanted = `// made by tools/make-offline.mjs from full.json; do not edit\nwindow.ZERO_TO_SCALE_DATA = ${readFileSync(at('full.json'), 'utf8').trim().replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')};\n`;
if (process.argv.includes('--check')) {
  let same = false;
  try { same = readFileSync(at('full.js'), 'utf8') === wanted; } catch { /* missing: not the same */ }
  console.log(same ? 'OK: data/full.js holds the data of data/full.json' : 'FAIL: data/full.js is missing or old. Run: node tools/make-offline.mjs');
  process.exit(same ? 0 : 1);
}
writeFileSync(at('full.js'), wanted);
console.log('wrote data/full.js');
