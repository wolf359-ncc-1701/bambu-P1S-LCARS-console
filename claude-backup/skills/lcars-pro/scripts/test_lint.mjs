// Tests for lint.mjs and sheet.mjs. Run: node skill/scripts/test_lint.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const lint = (dir, ...a) => spawnSync(process.execPath, [join(here, 'lint.mjs'), dir, '--json', ...a], { encoding: 'utf8' });
const parse = (r) => JSON.parse(r.stdout.slice(0, r.stdout.lastIndexOf('\n[') > 0 ? undefined : undefined).split('\n{"errors"')[0]);
const root = mkdtempSync(join(tmpdir(), 'lint 测试 '));
mkdirSync(join(root, 'console-modules'));
writeFileSync(join(root, 'index.html'), '<script src="console-modules/x.js"></script><script src="console-modules/gone.js"></script><svg><g role="button"></g></svg><script>const CONFIG = { ship: "NCC-80419" }; const z = "NCC-12345";</script>');
writeFileSync(join(root, 'console-modules', 'x.js'), '// setInterval( in a comment is fine\nconst a = "Meridian";\nsetInterval(() => {}, 100);\nsetTimeout(() => {}, 5);\nctx.sc.every(10, () => {});\n');

// 1. a bad project reports every rule it should
let r = lint(root);
assert.equal(r.status, 1);
const f = parse(r);
const has = (rule, sev, file) => f.some((x) => x.rule === rule && x.severity === sev && (!file || x.file === file));
assert.ok(has('demo-name', 'error', 'console-modules/x.js'), 'demo-name');
assert.ok(has('bare-timer', 'error', 'console-modules/x.js'), 'setInterval error');
assert.ok(has('bare-timer', 'warn', 'console-modules/x.js'), 'setTimeout warn');
assert.ok(has('missing-asset', 'error', 'index.html'), 'missing-asset');
assert.ok(has('svg-button', 'warn'), 'svg-button');
assert.ok(has('reduced-motion', 'warn'), 'reduced-motion');
assert.equal(f.filter((x) => x.rule === 'hard-coded-ship').length, 1, 'only the NCC outside CONFIG is flagged');
assert.equal(f.filter((x) => x.rule === 'bare-timer' && x.line === 1).length, 0, 'comments are ignored');

// 2. --allow silences the demo-name rule
r = lint(root, '--allow', 'Meridian');
assert.ok(!parse(r).some((x) => x.rule === 'demo-name'));

// 3. a clean project passes
const clean = mkdtempSync(join(tmpdir(), 'lint clean '));
writeFileSync(join(clean, 'index.html'), '<style>@media (prefers-reduced-motion: reduce){*{animation:none}}</style><div role="button" tabindex="0"></div>');
r = lint(clean);
assert.equal(r.status, 0, r.stdout);

// 4. sheet.mjs writes pair images and a key (the same folder as A and B)
const shots = mkdtempSync(join(tmpdir(), 'sheet 图 '));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
for (const n of ['main', 'alert']) writeFileSync(join(shots, n + '.png'), png);
const out = join(shots, 'out');
const s = spawnSync(process.execPath, [join(here, 'sheet.mjs'), '--a', shots, '--b', shots, '--out', out, '--names', 'main,alert', '--seed', '3'], { encoding: 'utf8' });
assert.equal(s.status, 0, s.stderr + s.stdout);
assert.ok(existsSync(join(out, 'main.pair.jpg')) && existsSync(join(out, 'sheet.jpg')));
const key = JSON.parse(readFileSync(join(out, 'key.json'), 'utf8'));
assert.deepEqual(Object.keys(key).sort(), ['alert', 'main']);
assert.ok(Object.values(key).every((v) => v === 'AB' || v === 'BA'));
console.log('lint + sheet tests passed');
