// scaffold.mjs - create a new LCARS project from the skill's starters.
//
//   node scaffold.mjs <outDir> --ship Halcyon [--name HALCYON.DS] [--registry NCC-81207] [--prefix U.S.S.]
//                     [--class "Pathfinder Class"] [--dialect console|viewscreen|fixture|vanguard]
//                     [--modules home,propulsion,...] [--sounds] [--force]
//
// Copies the dialect starter as index.html with only the chosen modules (side pages, events and shared helpers
// always come along), the kit/core/ships scripts and the fonts; rewrites CONFIG (console) and the demo names;
// removes the sound layer unless --sounds is given and a sound library is found
// (LCARS_SOUNDS_DIR, else ~/.claude/skills/lcars-design/assets/sounds). Sounds are the user's own licensed
// files: they are copied only into the new local project and never ship inside the skill.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ASSETS = resolve(here, '..', 'assets');
const die = (m) => { console.error('scaffold: ' + m); process.exit(2); };

const opt = { dialect: 'console', prefix: 'U.S.S.', class: 'Pathfinder Class', newest: 'Initial Build' };
let out = null;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--sounds' || a === '--force') opt[a.slice(2)] = true;
  else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i];
  else out = a;
}
if (!out || !opt.ship) die('usage: node scaffold.mjs <outDir> --ship <Name> [--name X.DS] [--registry NCC-#####] [--class "X Class"] [--dialect console] [--modules a,b] [--sounds] [--force]');

const { dialect, ship } = opt;
const name = opt.name || `${ship.toUpperCase()}.DS`;
let h = 0; for (const c of ship) h = (h * 31 + c.charCodeAt(0)) >>> 0;
const registry = opt.registry || `NCC-${80000 + (h % 19999)}`;
const clsBase = opt.class.replace(/\s*class\s*$/i, '');
const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

const startHtml = join(ASSETS, dialect + '.html');
if (!existsSync(startHtml)) die(`unknown dialect "${dialect}"`);
out = resolve(out);
if (existsSync(out) && readdirSync(out).length && !opt.force) die('output folder is not empty (use --force)');
mkdirSync(out, { recursive: true });

const modDir = join(ASSETS, dialect + '-modules');
const all = existsSync(modDir) ? readdirSync(modDir).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)) : [];
/* Navigation order of the console library; modules not listed here follow alphabetically. */
const ORDER = ['home', 'propulsion', 'fleet', 'cartography', 'map', 'blueprint', 'station', 'genome', 'observatory', 'engcon', 'classified'];
const ordered = [...ORDER.filter((m) => all.includes(m)), ...all.filter((m) => !ORDER.includes(m))];
const want = opt.modules ? opt.modules.split(',').map((s) => s.trim()).filter(Boolean) : ordered;
const bad = want.filter((m) => !all.includes(m));
if (bad.length) die(`unknown module(s): ${bad.join(', ')}. Available: ${all.join(', ')}`);
const keep = new Set(want);
for (const m of ['pages', 'events', 'common']) if (all.includes(m)) keep.add(m);

const textFiles = [];
mkdirSync(join(out, dialect + '-modules'), { recursive: true });
for (const m of all) if (keep.has(m)) { const dst = join(out, dialect + '-modules', m + '.js'); cpSync(join(modDir, m + '.js'), dst); textFiles.push(dst); }
const withMotion = readFileSync(startHtml, 'utf8').includes('lcars-motion.js');
for (const f of ['lcars-kit.js', 'lcars-core.js', ...(withMotion ? ['lcars-motion.js'] : []), ...(['console', 'vanguard'].includes(dialect) ? ['lcars-ships.js'] : [])]) cpSync(join(ASSETS, f), join(out, f));
cpSync(join(ASSETS, 'fonts'), join(out, 'fonts'), { recursive: true });

let html = readFileSync(startHtml, 'utf8');
for (const m of all) if (!keep.has(m)) html = html.replace(new RegExp(`<script src="${dialect}-modules/${m}\\.js"></script>\\s*\\n?`, 'g'), '');
/* Library modules that the starter page does not load by default are added, in navigation order, before the side pages. */
const ANCHOR = new RegExp(`<script src="${dialect}-modules/(pages|common)\\.js"></script>`);
for (const m of ordered) {
  const tag = `<script src="${dialect}-modules/${m}.js"></script>`;
  if (!keep.has(m) || ['pages', 'events', 'common'].includes(m) || html.includes(tag)) continue;
  if (ANCHOR.test(html)) html = html.replace(ANCHOR, (t) => tag + '\n' + t);
  else console.warn(`warning: no place to load ${m}.js; add its <script> tag by hand`);
}

let sounds = false;
if (opt.sounds) {
  const src = process.env.LCARS_SOUNDS_DIR || join(homedir(), '.claude', 'skills', 'lcars-design', 'assets', 'sounds');
  if (existsSync(src)) { cpSync(src, join(out, 'sounds'), { recursive: true }); cpSync(join(ASSETS, 'lcars-sounds.js'), join(out, 'lcars-sounds.js')); sounds = true; }
  else console.warn(`warning: no sound library at ${src}; the sound layer is left out (synth tones only)`);
}
if (!sounds) html = html.replace(/<script src="lcars-sounds\.js"><\/script>\s*\n?/g, '').replace(/^[ \t]*LCARS\.sfx\.attach\(.*\);[ \t]*\r?\n/m, '');

if (dialect === 'console') {
  const d = new Date();
  const date = `${d.getFullYear()}.${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}.${String(d.getDate()).padStart(2, '0')}`;
  html = html
    .replace(/ship:\s*\{[^}]*\}/, `ship: { prefix: '${q(opt.prefix)}', name: '${q(ship)}', registry: '${q(registry)}', class: '${q(opt.class)}' }`)
    .replace(/system:\s*'[^']*'/, `system: '${q(name)}'`)
    .replace(/version:\s*'[^']*'/, `version: '0.1.0'`)
    .replace(/buildDate:\s*'[^']*'/, `buildDate: '${date}'`)
    .replace(/newest:\s*'[^']*'/, `newest: '${q(opt.newest)}'`);
} else console.warn(`note: CONFIG of the ${dialect} starter is not rewritten automatically; edit it by hand.`);

const demo = [[/\bMeridian\b/g, ship], [/\bMERIDIAN\b/g, ship.toUpperCase()], [/\bHesper\b/g, ship], [/\bHESPER\b/g, ship.toUpperCase()],
  [/\bCorvane\b/g, dialect === 'console' ? clsBase : ship], [/\bCORVANE\b/g, (dialect === 'console' ? clsBase : ship).toUpperCase()]];
const swap = (s) => demo.reduce((t, [re, to]) => t.replace(re, to), s);
html = swap(html);
writeFileSync(join(out, 'index.html'), html);
for (const f of textFiles) writeFileSync(f, swap(readFileSync(f, 'utf8')));

console.log(JSON.stringify({ out, dialect, ship, name, registry, modules: [...keep], sounds }));
