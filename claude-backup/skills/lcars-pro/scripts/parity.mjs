// parity.mjs - scripted measurements of one console page for the parity scorecard (axes 3, 7, 11, 12).
//
//   node parity.mjs <html-or-url> <outDir> [--quick]
//
// Writes <outDir>/parity.json and aspect-<WxH>.png:
//   modules        count in window.CONSOLE_MODULES and navigation buttons shown
//   keys           pass/fail per shortcut (d, D, r, z, arrows, m, digits) read back from app state
//   offline        external (http/https) requests made by the page; must be none
//   reducedMotion  running animations with prefers-reduced-motion: reduce; must be near zero
//   aspect         stage coverage of the viewport at 16:9, 21:9, 32:9-ish, 4:3 and portrait
//   autopilot      with ?automode=high: mode reached, events seen, page and console errors in the run
// Console pages only: it reads window.CONSOLE.app, which the console starter exposes.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try { chromium = createRequire(join(process.cwd(), 'x.js'))('playwright-core').chromium; } catch { ({ chromium } = await import('playwright-core')); }

const argv = process.argv.slice(2), pos = argv.filter((a) => !a.startsWith('--')), quick = argv.includes('--quick');
const [target, outDir] = pos;
if (!target || !outDir) { console.error('usage: node parity.mjs <html|url> <outDir> [--quick]'); process.exit(2); }
mkdirSync(outDir, { recursive: true });
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target.split('?')[0])).href;

let browser;
for (const channel of ['msedge', 'chrome', undefined]) { try { browser = await chromium.launch({ channel, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); break; } catch { /* next */ } }
if (!browser) { console.error('No browser found'); process.exit(2); }

const out = { url, keys: [], aspect: [] };
const AUDIO = /\.(mp3|ogg|wav)(\?|$)/i;

async function open(viewport, query = '', extra = {}, enter = true) {
  const ctx = await browser.newContext({ viewport, ...extra });
  const page = await ctx.newPage();
  const errors = [], external = new Set();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !AUDIO.test(m.location()?.url || '') && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(url)) external.add(r.url()); });
  await page.goto(url + query, { waitUntil: 'load' });
  if (!enter) return { ctx, page, errors, external };   // no input at all: the autopilot would hand control back
  await page.waitForTimeout(1200);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(5500);
  return { ctx, page, errors, external };
}
const ev = (page, js) => page.evaluate(js).catch((e) => 'EVAL-ERROR: ' + e.message.split('\n')[0]);

/* 1. modules, keys, offline */
{
  const { ctx, page, errors, external } = await open({ width: 1920, height: 1080 });
  out.modules = { registered: await ev(page, 'window.CONSOLE_MODULES.length'), navButtons: await ev(page, 'document.querySelectorAll(\'[data-id^="mod:"]\').length') };
  const mod = () => ev(page, 'window.CONSOLE.app.state.module');
  const press = async (k, wait = 1500) => { await page.keyboard.press(k); await page.waitForTimeout(wait); };
  const rec = (key, pass, detail) => out.keys.push({ key, pass: !!pass, detail });
  const first = await ev(page, 'window.CONSOLE_MODULES[0].id');
  const m0 = await mod();
  await press('d', 4500); const m1 = await mod(); rec('d', m1 !== m0, `module ${m0} -> ${m1}`);
  await press('D', 4500); rec('Shift+D', (await mod()) === first, `home is ${first}, now ${await mod()}`);
  await press('r'); rec('r on', (await ev(page, 'window.CONSOLE.app.state.alert')) === true, 'alert state true');
  await press('r'); rec('r off', (await ev(page, 'window.CONSOLE.app.state.alert')) === false, 'alert state false');
  const p0 = await ev(page, 'window.CONSOLE.app.state.page');
  await press('ArrowRight', 2000); const p1 = await ev(page, 'window.CONSOLE.app.state.page'); rec('ArrowRight', p1 === p0 + 1, `page ${p0} -> ${p1}`);
  await press('ArrowLeft', 2000); rec('ArrowLeft', (await ev(page, 'window.CONSOLE.app.state.page')) === p0, 'back to the main page');
  await press('ArrowUp', 2000); rec('ArrowUp (zoom out)', /scale\(\.5\)|scale\(0\.5\)/.test(await ev(page, 'window.CONSOLE.app.world.style.transform')), 'world scaled to .5');
  await press('ArrowDown', 2000); rec('ArrowDown', !/scale\(/.test(await ev(page, 'window.CONSOLE.app.world.style.transform')), 'back to normal');
  await press('z', 2000); rec('z', /scale\(\.5\)|scale\(0\.5\)/.test(await ev(page, 'window.CONSOLE.app.world.style.transform')), 'z toggles zoom'); await press('z', 1500);
  const a0 = await ev(page, 'LCARS.audio.on'); await press('m', 600); rec('m', (await ev(page, 'LCARS.audio.on')) !== a0, `audio ${a0} -> ${await ev(page, 'LCARS.audio.on')}`); await press('m', 300);
  const ids = await ev(page, 'window.CONSOLE_MODULES.map(m=>m.id)');
  await press('2', 4500); rec('2', Array.isArray(ids) && (await mod()) === ids[1], `second module is ${ids[1]}`);
  out.offline = { externalRequests: [...external], pageErrors: errors.length };
  await ctx.close();
}

/* 2. reduced motion */
{
  const { ctx, page } = await open({ width: 1920, height: 1080 }, '', { reducedMotion: 'reduce' });
  out.reducedMotion = { runningAnimations: await ev(page, "document.getAnimations().filter(a=>a.playState==='running').length") };
  await ctx.close();
}

/* 3. aspect ratios: how much of the viewport the stage covers */
for (const [w, h] of (quick ? [[1920, 1080], [2560, 1080]] : [[1920, 1080], [2560, 1080], [3440, 1440], [1366, 1024], [1080, 1920]])) {
  const { ctx, page, errors } = await open({ width: w, height: h });
  const r = await ev(page, '(()=>{const s=window.CONSOLE.svg,m=s.getScreenCTM(),v=s.viewBox.baseVal;return {w:v.width*m.a,h:v.height*m.d}})()');   // the drawn view (stage plus wings) in screen pixels
  const coverage = typeof r === 'object' ? Math.round(((r.w * r.h) / (w * h)) * 100) : null;
  await page.screenshot({ path: join(outDir, `aspect-${w}x${h}.png`) });
  out.aspect.push({ size: `${w}x${h}`, coveragePct: coverage, errors: errors.length });
  await ctx.close();
}

/* 4. autopilot smoke: ?automode=high must reach the active state and run without errors */
{
  const { ctx, page, errors } = await open({ width: 1920, height: 1080 }, '?automode=high', {}, false);
  await ev(page, "window.__ev = {}; window.CONSOLE.app.on((e) => (window.__ev[e] = (window.__ev[e] || 0) + 1));");
  await page.waitForTimeout(quick ? 25000 : 60000);
  out.autopilot = { mode: await ev(page, 'window.CONSOLE.app.auto.mode'), eventCounts: await ev(page, 'window.__ev'), moduleNow: await ev(page, 'window.CONSOLE.app.state.module'), errors: errors.slice(0, 5) };
  await ctx.close();
}

await browser.close();
writeFileSync(join(outDir, 'parity.json'), JSON.stringify(out, null, 1));
const failed = out.keys.filter((k) => !k.pass);
console.log(JSON.stringify({ modules: out.modules, keysPassed: `${out.keys.length - failed.length}/${out.keys.length}`, failedKeys: failed.map((k) => k.key), external: out.offline.externalRequests.length, reduced: out.reducedMotion, aspect: out.aspect, autopilot: out.autopilot }));
process.exit(failed.length || out.offline.externalRequests.length || out.autopilot.errors.length ? 1 : 0);
