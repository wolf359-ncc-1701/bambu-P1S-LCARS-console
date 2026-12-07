// shoot.mjs - drive an LCARS page headlessly, save screenshots, and measure it.
//
//   node shoot.mjs <html-path-or-url[?query]> <outDir> [--steps <json|@file>] [--viewport 1920x1080]
//                  [--init-script <js>]...   (repeatable; runs before the page's own scripts, e.g. to register one module)
//
// Steps (array): { wait?: ms, key?: 'Enter', click?: [x,y], text?: 'visible text', shot?: 'name',
//                  motion?: 'name', gap?: ms (default 3000), eval?: 'js expression', as?: 'key' }
//   shot    -> <outDir>/<name>.png
//   motion  -> two screenshots `gap` ms apart; metrics.motion[name] = { changedPct }
//   eval    -> metrics.evals[as || expression] = result
// Output: <outDir>/metrics.json = { url, viewport, errors[], consoleErrors[], missing[], domNodes, svgNodes,
//                                   anims: { total, running }, fps, motion{}, evals{} }.
// Exit code 1 on page errors or console errors. Missing sound files are only reported under `missing`.
// Needs playwright-core: resolved from the current folder first, then next to this script. Uses Edge or Chrome,
// else Playwright's Chromium. Software GL by default (set SHOOT_GPU=1 to let the machine's GPU render).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try { chromium = createRequire(join(process.cwd(), 'x.js'))('playwright-core').chromium; } catch { ({ chromium } = await import('playwright-core')); }

const argv = process.argv.slice(2);
const pos = [], opt = { steps: null, viewport: '1920x1080', init: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--steps') opt.steps = argv[++i];
  else if (a === '--viewport') opt.viewport = argv[++i];
  else if (a === '--init-script') opt.init.push(argv[++i]);
  else pos.push(a);
}
const [target, outDir] = pos;
if (!target || !outDir) { console.error('usage: node shoot.mjs <html|url> <outDir> [--steps json|@file] [--viewport WxH] [--init-script js]'); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const DEFAULT_STEPS = [{ wait: 1500, shot: 'boot' }, { wait: 3500 }, { key: 'Enter', wait: 5000, shot: 'main' }, { wait: 6000, shot: 'later' }, { key: 'r', wait: 2500, shot: 'alert' }, { key: 'r', wait: 1500 }];
let steps = DEFAULT_STEPS;
if (opt.steps) steps = JSON.parse(opt.steps.startsWith('@') ? readFileSync(opt.steps.slice(1), 'utf8') : opt.steps);

const [vw, vh] = opt.viewport.split('x').map(Number);
const [file, query = ''] = target.split('?');
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(file)).href + (query ? '?' + query : '');

const gpuArgs = process.env.SHOOT_GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
let browser;
for (const channel of ['msedge', 'chrome', undefined]) { try { browser = await chromium.launch({ channel, headless: true, proxy, args: gpuArgs }); break; } catch { /* next */ } }
if (!browser) { console.error('No browser found: install Edge or Chrome, or run `npx playwright install chromium`.'); process.exit(2); }

const ctx = await browser.newContext({ viewport: { width: vw, height: vh } });
for (const f of opt.init) await ctx.addInitScript({ path: resolve(f) });
const page = await ctx.newPage();

const metrics = { url, viewport: opt.viewport, errors: [], consoleErrors: [], missing: [], motion: {}, evals: {} };
const AUDIO = /\.(mp3|ogg|wav)(\?|$)/i;
const short = (u) => u.split('/').slice(-2).join('/');
page.on('pageerror', (e) => metrics.errors.push(e.message));
page.on('requestfailed', (r) => { if (AUDIO.test(r.url())) metrics.missing.push(short(r.url())); });
page.on('response', (r) => { if (r.status() >= 400 && AUDIO.test(r.url())) metrics.missing.push(short(r.url())); });
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const audio = AUDIO.test(m.location()?.url || '') && /Failed to load resource|ERR_FILE_NOT_FOUND/.test(m.text());
  if (!audio) metrics.consoleErrors.push(m.text());
});

async function changedPct(a, b) {
  const pg = await ctx.newPage();
  try {
    const pct = await pg.evaluate(async ([A, B]) => {
      const load = (s) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + s; });
      const [x, y] = await Promise.all([load(A), load(B)]);
      const c = document.createElement('canvas'); c.width = x.width; c.height = x.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(x, 0, 0); const d1 = g.getImageData(0, 0, c.width, c.height).data;
      g.drawImage(y, 0, 0); const d2 = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d1.length; i += 4) if (Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]) > 48) n++;
      return (n / (d1.length / 4)) * 100;
    }, [a.toString('base64'), b.toString('base64')]);
    return Math.round(pct * 1000) / 1000;
  } finally { await pg.close(); }
}

try {
  await page.goto(url, { waitUntil: 'load' });
  for (const s of steps) {
    if (s.key) await page.keyboard.press(s.key);
    if (s.click) await page.mouse.click(...s.click);
    if (s.text) await page.getByText(s.text, { exact: true }).first().click({ timeout: 5000 }).catch((e) => metrics.errors.push('click text failed: ' + s.text + ' (' + e.message.split('\n')[0] + ')'));
    if (s.wait) await page.waitForTimeout(s.wait);
    if (s.eval) {
      const k = s.as || s.eval.slice(0, 48);
      try { metrics.evals[k] = await page.evaluate(s.eval); } catch (e) { metrics.evals[k] = 'ERROR: ' + e.message.split('\n')[0]; }
    }
    if (s.shot) { const p = join(outDir, `${s.shot}.png`); await page.screenshot({ path: p }); console.log('saved', p); }
    if (s.motion) {
      // Activity is measured with a MutationObserver so CSS-driven and JS-driven motion count the same.
      await page.evaluate(() => { const m = (window.__act = { n: 0, els: new Set(), t0: performance.now() }); window.__mo = new MutationObserver((l) => { for (const r of l) { m.n++; m.els.add(r.target); } }); window.__mo.observe(document.documentElement, { attributes: true, childList: true, subtree: true, characterData: true }); });
      const a = await page.screenshot();
      await page.waitForTimeout(s.gap || 3000);
      const b = await page.screenshot();
      const act = await page.evaluate(() => { window.__mo.disconnect(); const m = window.__act, sec = (performance.now() - m.t0) / 1000; return { mutationsPerSec: Math.round(m.n / sec), elementsChanged: m.els.size }; });
      metrics.motion[s.motion] = { changedPct: await changedPct(a, b), ...act };
    }
  }
  Object.assign(metrics, await page.evaluate(() => {
    const an = document.getAnimations();
    return { domNodes: document.getElementsByTagName('*').length, svgNodes: document.querySelectorAll('svg *').length, anims: { total: an.length, running: an.filter((x) => x.playState === 'running').length } };
  }));
  metrics.fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = (t) => { n++; if (t - t0 < 2000) requestAnimationFrame(f); else res(Math.round((n / ((t - t0) / 1000)) * 10) / 10); }; requestAnimationFrame(f); }));
} finally {
  await browser.close();
}

metrics.missing = [...new Set(metrics.missing)];
writeFileSync(join(outDir, 'metrics.json'), JSON.stringify(metrics, null, 1));
const bad = metrics.errors.length + metrics.consoleErrors.length;
console.log(JSON.stringify({ errors: metrics.errors.length, consoleErrors: metrics.consoleErrors.length, missing: metrics.missing.length, anims: metrics.anims, domNodes: metrics.domNodes, fps: metrics.fps, motion: metrics.motion }));
if (metrics.missing.length) console.warn(`warning: ${metrics.missing.length} sound files missing (copy sounds/ or drop lcars-sounds.js), e.g. ${metrics.missing.slice(0, 3).join(', ')}`);
if (bad) { console.error('PAGE ERRORS:\n' + [...metrics.errors, ...metrics.consoleErrors].slice(0, 10).join('\n')); process.exit(1); }
