// Tests for scaffold.mjs. Run from the project root: node skill/scripts/test_scaffold.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const run = (script, ...a) => spawnSync(process.execPath, [join(here, script), ...a], { encoding: 'utf8' });
const steps = '[{"wait":1500},{"key":"Enter","wait":4500,"shot":"main"}]';

const base = mkdtempSync(join(tmpdir(), 'scaf 目录 '));
const out = join(base, 'site');
let r = run('scaffold.mjs', out, '--ship', 'Halcyon', '--registry', 'NCC-81207', '--name', 'HALCYON.DS');
assert.equal(r.status, 0, r.stderr);
for (const f of ['index.html', 'console-modules/home.js', 'console-modules/events.js', 'lcars-core.js', 'lcars-ships.js', 'fonts/fonts.css']) assert.ok(existsSync(join(out, f)), 'missing ' + f);
assert.ok(!existsSync(join(out, 'sounds')), 'sounds must not be copied without --sounds');
const html = readFileSync(join(out, 'index.html'), 'utf8');
assert.ok(html.includes("name: 'Halcyon'") && html.includes("registry: 'NCC-81207'") && html.includes("system: 'HALCYON.DS'"), 'CONFIG rewritten');
assert.ok(!html.includes('lcars-sounds.js') && !/LCARS\.sfx\.attach/.test(html), 'sound layer removed');
assert.ok(html.includes('console-modules/blueprint.js'), 'library modules the starter does not load are added by default');
assert.ok(html.indexOf('console-modules/blueprint.js') < html.indexOf('console-modules/pages.js'), 'and placed before the side pages');

r = run('lint.mjs', out);
assert.equal(r.status, 0, 'lint: ' + r.stdout);
r = run('shoot.mjs', join(out, 'index.html'), join(base, 'shots'), '--steps', steps);
assert.equal(r.status, 0, 'shoot: ' + r.stdout + r.stderr);
assert.ok(existsSync(join(base, 'shots', 'main.png')));

// a subset of modules still boots
const sub = join(base, 'sub');
r = run('scaffold.mjs', sub, '--ship', 'Kestrel', '--modules', 'home,propulsion');
assert.equal(r.status, 0, r.stderr);
assert.ok(!existsSync(join(sub, 'console-modules', 'map.js')) && existsSync(join(sub, 'console-modules', 'pages.js')));
r = run('shoot.mjs', join(sub, 'index.html'), join(base, 'shots-sub'), '--steps', steps);
assert.equal(r.status, 0, 'subset shoot: ' + r.stdout + r.stderr);

// refuses a non-empty folder, rejects unknown modules
assert.equal(run('scaffold.mjs', out, '--ship', 'X').status, 2);
assert.equal(run('scaffold.mjs', join(base, 'bad'), '--ship', 'X', '--modules', 'nope').status, 2);
console.log('scaffold tests passed');
