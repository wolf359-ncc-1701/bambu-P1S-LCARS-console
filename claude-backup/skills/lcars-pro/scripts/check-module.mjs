// check-module.mjs - conformance check for ONE console module file, run inside the real console shell.
//
//   node check-module.mjs <module.js> [--html skill/assets/console.html] [--out dir] [--wait 9000]
//
// The module is inserted into a temporary copy of the page (before pages.js) and opened with ?module=<id>.
// Assertions, each printed as PASS/FAIL with a detail line that a model can act on:
//   registered, active, shape (build/enter/alert/tasks, label length), drawn (content area is not empty),
//   alive (something changes within 2.5 s but not everything), budget (<= 200 running animations),
//   tasks (every autopilot task runs without throwing), alert (red alert on and off), leave (switching away),
//   errors (no page or console errors). Exit code 1 if any assertion fails. Screenshots: settled, alert, calm.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

let chromium;
try { chromium = createRequire(join(process.cwd(), 'x.js'))('playwright-core').chromium; } catch { ({ chromium } = await import('playwright-core')); }

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2), opt = { html: join(here, '..', 'assets', 'console.html'), out: 'work/check', wait: '9000' }, pos = [];
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i]; else pos.push(argv[i]); }
if (!pos[0]) { console.error('usage: node check-module.mjs <module.js> [--html console.html] [--out dir] [--wait ms]'); process.exit(2); }
const file = resolve(pos[0]);
let id;   // found at run time: the id the file adds to window.CONSOLE_MODULES
mkdirSync(opt.out, { recursive: true });

let browser;
for (const channel of ['msedge', 'chrome', undefined]) { try { browser = await chromium.launch({ channel, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); break; } catch { /* next */ } }
if (!browser) { console.error('No browser found'); process.exit(2); }
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
// A temporary copy of the page next to the original: any <script> of the same file name is removed (so the module
// registers exactly once) and the module under test is inserted before pages.js, where the real modules live.
const htmlPath = resolve(opt.html);
const base = file.split(/[\\/]/).pop();
let html = readFileSync(htmlPath, 'utf8').replace(new RegExp(`<script src="[^"]*${base.replace(/\./g, '\\.')}"></script>\\s*\\n?`, 'g'), '');
// Inline scripts around the module record which ids it adds and point ?module= at the first one before the app boots.
const tag = `<script>window.__before=(window.CONSOLE_MODULES||[]).map(function(m){return m.id})</script>\n<script src="${pathToFileURL(file).href}"></script>\n<script>(function(){var a=(window.CONSOLE_MODULES||[]).map(function(m){return m.id}).filter(function(i){return window.__before.indexOf(i)<0});window.__added=a;if(a[0]){var q=new URLSearchParams(location.search);q.set('module',a[0]);history.replaceState(null,'','?'+q.toString())}})()</script>\n`;
html = /<script src="[^"]*pages\.js"><\/script>/.test(html) ? html.replace(/(<script src="[^"]*pages\.js"><\/script>)/, tag + '$1') : html.replace(/(<script src="[^"]*-modules\/[^"]*"><\/script>\s*\n)(?![\s\S]*<script src="[^"]*-modules\/)/, '$1' + tag);
const tmpHtml = join(dirname(htmlPath), `_check-${base.replace(/\W/g, '_')}.html`);
writeFileSync(tmpHtml, html);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/\.(mp3|ogg|wav)/i.test(m.location()?.url || '') && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });

const results = [];
const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail });
const REGION = { x: 231, y: 130, w: 1569, h: 770 };

async function stats(a, b, R0 = REGION) {
  const pg = await ctx.newPage();
  try {
    return await pg.evaluate(async ([A, B, R]) => {
      const load = (s) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + s; });
      const [x, y] = await Promise.all([load(A), load(B)]);
      const c = document.createElement('canvas'); c.width = R.w; c.height = R.h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(x, -R.x, -R.y); const d1 = g.getImageData(0, 0, R.w, R.h).data;
      g.drawImage(y, -R.x, -R.y); const d2 = g.getImageData(0, 0, R.w, R.h).data;
      let lit = 0, ch = 0; const n = d1.length / 4;
      for (let i = 0; i < d1.length; i += 4) {
        if (Math.max(d1[i], d1[i + 1], d1[i + 2]) > 40) lit++;
        if (Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]) > 48) ch++;
      }
      return { lit: (lit / n) * 100, changed: (ch / n) * 100 };
    }, [a.toString('base64'), b.toString('base64'), R0]);
  } finally { await pg.close(); }
}
const ev = async (js) => { try { return await page.evaluate(js); } catch (e) { return 'EVAL-ERROR: ' + e.message.split('\n')[0]; } };

await page.goto(pathToFileURL(tmpHtml).href, { waitUntil: 'load' });
id = await ev('window.__added && window.__added[0]');
if (!id) {
  console.log('FAIL registered: this file added no module to window.CONSOLE_MODULES. It must call (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push({ id: ..., ... }) when it loads' + (errors.length ? '; page errors: ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close(); rmSync(tmpHtml, { force: true });
  process.exit(1);
}
await page.waitForTimeout(1500);
await page.keyboard.press('Enter');
await page.waitForTimeout(Number(opt.wait));
let settled = await page.screenshot({ path: join(opt.out, 'settled.png') });
/* A long opening (software rendering here is slow) may still be building at --wait: give it up to 15 s more before judging 'drawn'. */
for (let k = 0; k < 6 && (await stats(settled, settled)).lit < 6; k++) { await page.waitForTimeout(2500); settled = await page.screenshot({ path: join(opt.out, 'settled.png') }); }

check('registered', await ev(`!!(window.CONSOLE_MODULES||[]).find(m=>m.id==='${id}')`), `module id '${id}' in window.CONSOLE_MODULES`);
check('active', (await ev('window.CONSOLE.app.state.module')) === id, `app.state.module is ${JSON.stringify(await ev('window.CONSOLE.app.state.module'))}, expected '${id}'`);
const shape = await ev(`(()=>{const m=window.CONSOLE_MODULES.find(x=>x.id==='${id}');return m?{build:typeof m.build,enter:typeof m.enter,alert:typeof m.alert,label:m.label,title:m.title,tasks:Array.isArray(m.tasks)?m.tasks.length:-1,badP:(m.tasks||[]).filter(t=>!(t.p>0&&t.p<=1)||typeof t.run!=='function').length}:null})()`);
check('shape', shape && shape.build === 'function' && shape.enter === 'function' && shape.alert === 'function' && shape.label && shape.label.length <= 12 && shape.title && shape.tasks >= 2 && shape.badP === 0,
  `needs build(), enter(), alert(on), label <= 12 chars, a title, and >= 2 tasks each {p in (0,1], run()}; got ${JSON.stringify(shape)}`);

await page.waitForTimeout(500);
const again = await page.screenshot();
await page.waitForTimeout(2500);
const later = await page.screenshot();
const st = await stats(settled, later);
check('drawn', st.lit >= 6, `${st.lit.toFixed(1)}% of the content area (x231-1800, y130-900) is lit; need >= 6%, so the module must fill its room`);
check('alive', st.changed >= 0.3 && st.changed <= 60, `${st.changed.toFixed(2)}% of content pixels changed in 3 s; need between 0.3% (not dead) and 60% (not chaotic)`);
const anims = await ev(`document.getAnimations().filter(a=>a.playState==='running').length`);
check('budget', typeof anims === 'number' && anims <= 200, `${anims} running animations; keep it <= 200 (use the shared LCARS.amb clock and ctx.sc timers for small flips)`);

const taskRes = await ev(`(()=>{const m=window.CONSOLE_MODULES.find(x=>x.id==='${id}');return (m.tasks||[]).map((t,i)=>{try{t.run(window.CONSOLE.app);return 'ok'}catch(e){return 'tasks['+i+'] threw '+e.message}})})()`);
check('tasks', Array.isArray(taskRes) && taskRes.every((r) => r === 'ok'), Array.isArray(taskRes) ? taskRes.filter((r) => r !== 'ok').join('; ') || 'all tasks ran' : String(taskRes));
await page.waitForTimeout(800);

await page.keyboard.press('r');
await page.waitForTimeout(2500);
await page.screenshot({ path: join(opt.out, 'alert.png') });
await page.keyboard.press('r');
await page.waitForTimeout(2000);
await page.screenshot({ path: join(opt.out, 'calm.png') });
check('alert', errors.length === 0, 'red alert on and off must not throw: ' + errors.slice(0, 3).join(' | '));

await ev(`window.CONSOLE.app.go('home')`);
await page.waitForTimeout(3000);
check('leave', (await ev('window.CONSOLE.app.state.module')) === 'home', 'switching back to home must work and leave no errors');
// The shell owns the title elbow (x231-413, y60-160) and the build label (x231-413, y864-888): where the module was open
// they must look exactly as they do on the home screen.
const homeShot = await page.screenshot();
const shellTop = await stats(settled, homeShot, { x: 231, y: 60, w: 182, h: 100 });
const shellBottom = await stats(settled, homeShot, { x: 231, y: 864, w: 182, h: 24 });
writeFileSync(join(opt.out, 'home.png'), homeShot);
const headerFrame = (await ev(`window.CONSOLE_MODULES.find(m=>m.id==='${id}').frame`)) === 'header';   // the shell itself swaps the title elbow for a warm header
check('reserved', (headerFrame || shellTop.changed <= 1) && shellBottom.changed <= 1,
  `the module draws over shell-owned areas (title elbow x231-413,y60-160 changed ${shellTop.changed.toFixed(1)}%${headerFrame ? ', ignored for frame header' : ''}; build label x231-413,y864-888 changed ${shellBottom.changed.toFixed(1)}%); in the left column keep content between y168 and y858`);
check('errors', errors.length === 0, errors.length ? errors.slice(0, 5).join(' | ') : 'no page or console errors');
await browser.close();

/* Motion phase (GPU, real time). A page that only reveals panels and then freezes fails here: the intro must keep evolving,
   the idle must visibly move, and the screen must update smoothly. Thresholds sit just above the weaker half of a mature
   reference display. Skipped with a warning when headless GPU rendering is unavailable; --motion 0 turns it off. */
if (opt.motion !== '0') {
  let gb;
  try {
    gb = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-zero-copy'] }).catch(() => chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }));
    const gctx = await gb.newContext({ viewport: { width: 1280, height: 720 } }), gp = await gctx.newPage();
    const gerr = [];
    gp.on('pageerror', (e) => gerr.push(e.message));
    await gp.goto(pathToFileURL(tmpHtml).href, { waitUntil: 'load' });
    await gp.waitForTimeout(1500); await gp.keyboard.press('Enter'); await gp.waitForTimeout(15000); await gp.keyboard.press('Escape');
    const renderer = await gp.evaluate(() => { const c = document.createElement('canvas').getContext('webgl'); const e = c && c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; }).catch(() => '');
    if (/swiftshader|^$/i.test(renderer)) { console.log('SKIP motion: no GPU rendering in headless mode on this machine'); }
    else {
      const cdp = await gctx.newCDPSession(gp), frames = [];
      cdp.on('Page.screencastFrame', (ev) => { frames.push({ t: ev.metadata.timestamp, data: ev.data }); cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {}); });
      /* The page booted into the module under test, so first leave it for another module: the opening measured below must be a
         real switch (beat, then enter), not the idle of a module that is already on screen. */
      const other = await gp.evaluate(`(window.CONSOLE_MODULES.find(m=>m.id!=='${id}')||{}).id`);
      if (other) { await gp.evaluate(`window.CONSOLE.app.go('${other}')`); await gp.waitForTimeout(5000); await gp.keyboard.press('Escape'); await gp.waitForTimeout(800); }
      frames.length = 0;
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 50, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
      await gp.waitForTimeout(500);
      const t0 = Date.now() / 1000;
      await gp.evaluate(`window.CONSOLE.app.go('${id}')`);
      await gp.waitForTimeout(11700);                       // the shell's opening beat (1.5 s) plus the 10 s window
      await gp.keyboard.press('Escape'); await gp.waitForTimeout(3000);
      const tI = Date.now() / 1000;
      await gp.waitForTimeout(2700);
      await cdp.send('Page.stopScreencast').catch(() => {});
      frames.sort((a, b) => a.t - b.t);
      const at = (T) => { let k = 0; while (k + 1 < frames.length && frames[k + 1].t <= T) k++; return frames[k].data; };
      const dp = await gctx.newPage();
      const diff = (a, b) => dp.evaluate(async ([A, B]) => { const ld = (s) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = 'data:image/jpeg;base64,' + s; }); const [x, y] = await Promise.all([ld(A), ld(B)]); const c = document.createElement('canvas'); c.width = x.width; c.height = x.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(x, 0, 0); const d1 = g.getImageData(0, 0, c.width, c.height).data; g.drawImage(y, 0, 0); const d2 = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d1.length; i += 4) if (Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]) > 36) n++; return (n / (d1.length / 4)) * 100; }, [a, b]);
      const win = async (start, total, step) => { const p = []; let prev = null; for (let ms = step; ms <= total; ms += step) { const f = at(start + ms / 1000); if (prev) p.push(await diff(prev, f)); prev = f; } return p; };
      const beatS = (await gp.evaluate('(window.CONSOLE_MODULES.find(m=>m.id==="'+id+'")||{}).beat')) ?? 1.5, ip = await win(t0 + (beatS > 20 ? beatS / 1000 : 1.5), 10000, 400), dpct = await win(tI, 2400, 100);
      const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
      let settle = null; for (let i = 0; i < ip.length; i++) if (ip.slice(i, i + 3).every((v) => v < 1) && ip.slice(i).every((v) => v < 1)) { settle = (i + 2) * 400; break; }
      const inWin = frames.filter((f) => f.t >= tI && f.t <= tI + 2.4), hz = inWin.length / 2.4;
      check('motion-intro', mean(ip) >= 1.5 && (settle === null || settle >= 5000), `intro changes ${mean(ip).toFixed(2)}% of the picture per 400 ms and ${settle === null ? 'is still evolving at 10 s' : 'stops evolving at ' + settle + ' ms'}; need >= 1.5% and an intro that keeps developing for at least 5 s: structure drawn in, then a ghost, then ignition, with the hero object making the biggest move (use LCARS.motion), not panels that fade in and freeze`);
      check('motion-idle', mean(dpct) >= 0.4, `idle changes ${mean(dpct).toFixed(2)}% of the picture per 100 ms; need >= 0.4%: the hero must keep moving at a readable scale (rotation, sweep, scan, flow), not only tiny lights`);
      check('motion-smooth', hz >= 30, `the screen updates ${hz.toFixed(0)} times per second while idle; need >= 30. Continuous motion must be compositor-driven (LCARS.motion / CSS / Web Animations on transform and opacity), not per-frame JavaScript attribute updates`);
      await dp.close();
      writeFileSync(join(opt.out, 'motion.json'), JSON.stringify({ intro: { mean: +mean(ip).toFixed(3), settle, pct: ip }, idle: { mean: +mean(dpct).toFixed(3), hz: +hz.toFixed(1) }, renderer }, null, 1));
    }
    if (gerr.length) check('motion-errors', false, 'page errors during the motion run: ' + gerr.slice(0, 3).join(' | '));
  } catch (e) { console.log('SKIP motion: ' + String(e.message).split('\n')[0]); }
  finally { if (gb) await gb.close().catch(() => {}); }
}
rmSync(tmpHtml, { force: true });

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}: ${r.detail}`);
writeFileSync(join(opt.out, 'check.json'), JSON.stringify({ id, results, errors }, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${failed ? 'FAILED' : 'OK'}: ${results.length - failed}/${results.length} checks passed for module '${id}'`);
process.exit(failed ? 1 : 0);
