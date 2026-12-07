// sheet.mjs - side-by-side comparison images for review.
//
//   node sheet.mjs --a <dirA> --b <dirB> --out <dir> [--names main,alert,...] [--seed 1] [--labels REF,OURS]
//
// For every state name found as <name>.png in both folders it writes <out>/<name>.pair.jpg (1920x540: left and
// right at 960x540 each). The sides are swapped at random (seeded) so a reviewer model cannot tell which is which;
// <out>/key.json maps name -> "AB" (A left) or "BA" (B left). <out>/sheet.jpg is an unblinded overview for humans.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try { chromium = createRequire(join(process.cwd(), 'x.js'))('playwright-core').chromium; } catch { ({ chromium } = await import('playwright-core')); }

const argv = process.argv.slice(2), opt = { seed: 1, labels: 'A,B' };
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i];
if (!opt.a || !opt.b || !opt.out) { console.error('usage: node sheet.mjs --a <dir> --b <dir> --out <dir> [--names x,y] [--seed N] [--labels A,B]'); process.exit(2); }
const A = resolve(opt.a), B = resolve(opt.b), OUT = resolve(opt.out);
mkdirSync(OUT, { recursive: true });
const find = (dir, n) => ['png', 'jpg', 'jpeg'].map((e) => join(dir, `${n}.${e}`)).find(existsSync);
const names = (opt.names ? opt.names.split(',') : readdirSync(A).filter((f) => /\.(png|jpe?g)$/.test(f)).map((f) => f.replace(/\.\w+$/, ''))).filter((n) => find(A, n) && find(B, n));
if (!names.length) { console.error('no common <name>.png in both folders'); process.exit(2); }
const [la, lb] = String(opt.labels).split(',');

function rng(seed) { let a = Number(seed) >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r = rng(opt.seed);
const url = (p) => pathToFileURL(p).href;

let browser;
for (const channel of ['msedge', 'chrome', undefined]) { try { browser = await chromium.launch({ channel, headless: true }); break; } catch { /* next */ } }
if (!browser) { console.error('No browser found'); process.exit(2); }
const page = await browser.newPage({ viewport: { width: 1920, height: 540 } });
const html = join(OUT, '_sheet.html');
const key = {};
const wait = () => page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });

for (const n of names) {
  const swap = (r() < 0.5) !== (opt.flip === '1'); // --flip 1 gives the exact complement of the same --seed
  key[n] = swap ? 'BA' : 'AB';
  const [l, rt] = swap ? [find(B, n), find(A, n)] : [find(A, n), find(B, n)];
  writeFileSync(html, `<body style="margin:0;background:#000;display:flex;width:1920px;height:540px"><img src="${url(l)}" style="width:960px;height:540px;object-fit:contain"><img src="${url(rt)}" style="width:960px;height:540px;object-fit:contain"></body>`);
  await page.setViewportSize({ width: 1920, height: 540 });
  await page.goto(url(html));
  await wait();
  await page.screenshot({ path: join(OUT, n + '.pair.jpg'), type: 'jpeg', quality: 85 });
}
writeFileSync(join(OUT, 'key.json'), JSON.stringify(key, null, 1));

const rows = names.map((n) => `<div style="display:flex;align-items:center;gap:6px;margin:0 0 6px"><b style="width:90px;color:#9cf;font:14px monospace">${n}</b><div style="color:#888;font:12px monospace;width:50px">${la}</div><img src="${url(find(A, n))}" style="width:640px;height:360px;object-fit:contain"><div style="color:#888;font:12px monospace;width:50px;text-align:right">${lb}</div><img src="${url(find(B, n))}" style="width:640px;height:360px;object-fit:contain"></div>`).join('');
writeFileSync(html, `<body style="margin:0;padding:8px;background:#111;width:1500px">${rows}</body>`);
await page.setViewportSize({ width: 1516, height: 400 });
await page.goto(url(html));
await wait();
await page.screenshot({ path: join(OUT, 'sheet.jpg'), type: 'jpeg', quality: 80, fullPage: true });
await browser.close();
rmSync(html, { force: true });
console.log(JSON.stringify({ pairs: names.length, out: OUT, key }));
