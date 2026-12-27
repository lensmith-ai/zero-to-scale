// Run: node tools/check-broken.mjs
// Checks that bad files end in words, not in a stack trace or an endless "Opening the story…".
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed += 1; };

// 1. theme.js (the first script) replaces the waiting line when a later script fails
const listeners = [];
const line = { textContent: 'Opening the story…', role: 'status', setAttribute(k, v) { this[k] = v; } };
const html = { style: {}, setAttribute() { }, removeAttribute() { } };
const document = { documentElement: html, addEventListener() { }, dispatchEvent() { }, querySelector: (s) => (s === '#app .deep-wait' ? line : null) };
const window = { addEventListener: (type, fn) => listeners.push([type, fn]), localStorage: { getItem: () => null }, matchMedia: null };
vm.runInNewContext(readFileSync(join(root, 'theme.js'), 'utf8'), { window, document, location: { search: '?step=1' }, URLSearchParams, URL, Event: class { } });
listeners.filter(([type]) => type === 'error').forEach(([, fn]) => fn({ target: { tagName: 'SCRIPT' } }));
check('a script that does not load ends in "could not open"', /could not open/.test(line.textContent) && line.role === 'alert');

// 2. the data check refuses a data file that holds only null
const tmp = mkdtempSync(join(tmpdir(), 'zts-broken-'));
try {
  mkdirSync(join(tmp, 'tools'));
  mkdirSync(join(tmp, 'data'));
  copyFileSync(join(root, 'tools', 'check-data.mjs'), join(tmp, 'tools', 'check-data.mjs'));
  writeFileSync(join(tmp, 'data', 'full.json'), 'null');
  const run = spawnSync(process.execPath, [join(tmp, 'tools', 'check-data.mjs')], { encoding: 'utf8' });
  check('null data is refused without a stack trace', run.status === 1 && /^FAIL: /m.test(run.stderr) && !/\n\s+at /.test(run.stderr));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
