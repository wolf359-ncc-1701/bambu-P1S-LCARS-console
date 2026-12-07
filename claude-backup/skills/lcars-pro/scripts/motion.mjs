// motion.mjs - record a page in real time (CDP screencast, GPU rendering) and measure how it moves.
//
//   node motion.mjs <html|url> <outDir> [--viewport 1280x720] [--pre <json|@file>]
//                   ( [--trigger <json|@file>] [--intro 9000,300] [--idle-after 6000] [--idle 3000,100]
//                   | --segments <json|@file> )  [--region x,y,w,h] [--quality 55] [--cols 6] [--swiftshader 1]
//
// --pre steps run first (load, pass the loader, wait for the home screen). Steps: wait, key ('Shift+D' works), click:[x,y],
// text:'exact text' or text:'/regex/', eval:'js'.
// A recording is made per segment: screencast on, trigger steps run (t=0 is just before them), an intro window sampled every
// <step> ms, <idle-after> ms later an idle window sampled every <step> ms, screencast off, then the segment's `after` steps
// (for example back to the home screen). With --segments the page is loaded once and every segment is recorded in turn:
//   [{ "id": "dna", "trigger": [{"text":"MOD: DNA"}], "intro": "14000,400", "idleAfter": 6000, "idle": "2400,100",
//      "after": [{"key":"Shift+D","wait":4000}] }, ...]
// Output in <outDir>/<id>/ (or <outDir>/ for a single run): intro/ and idle/ sampled frames, sheet-intro.jpg, sheet-idle.jpg
// (filmstrips) and motion.json: per window the percentage of pixels changed between consecutive samples (mean, median, p90,
// max, share of still samples), the screen update rate in Hz (distinct frames the browser produced per second), and for the
// intro the settle time (when the picture stops changing by more than 1% per sample). A smooth animation updates at 30-60 Hz.
// GPU rendering is used; software rendering is 10-20x slower and distorts timing (--swiftshader 1 forces it).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try { chromium = createRequire(join(process.cwd(), 'x.js'))('playwright-core').chromium; } catch { ({ chromium } = await import('playwright-core')); }

const argv = process.argv.slice(2), pos = [], opt = { viewport: '1280x720', intro: '9000,300', 'idle-after': '6000', idle: '3000,100', quality: '55', cols: '6' };
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i]; else pos.push(argv[i]); }
const [target, outDir] = pos;
if (!target || !outDir) { console.error('usage: node motion.mjs <html|url> <outDir> [--pre json] [--trigger json] [--intro ms,step] [--idle-after ms] [--idle ms,step] | --segments json'); process.exit(2); }
const json = (v) => (v ? (typeof v === 'string' ? JSON.parse(v.startsWith('@') ? readFileSync(v.slice(1), 'utf8') : v) : v) : []);
const [vw, vh] = opt.viewport.split('x').map(Number);
const region = opt.region ? opt.region.split(',').map(Number) : null;
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target.split('?')[0])).href + (target.includes('?') ? '?' + target.split('?')[1] : '');
const segments = opt.segments ? json(opt.segments) : [{ id: '', trigger: json(opt.trigger), intro: opt.intro, idleAfter: Number(opt['idle-after']), idle: opt.idle, after: [] }];

const gpu = opt.swiftshader === undefined;
const args = gpu ? ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-zero-copy', '--autoplay-policy=no-user-gesture-required'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'];
let browser;
for (const channel of ['msedge', 'chrome', undefined]) { try { browser = await chromium.launch({ channel, headless: true, args }); break; } catch { /* next */ } }
if (!browser) { console.error('No browser found'); process.exit(2); }
const ctx = await browser.newContext({ viewport: { width: vw, height: vh } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

async function run(steps) {
  for (const s of steps) {
    if (s.key) await page.keyboard.press(s.key);
    if (s.click) await page.mouse.click(...s.click);
    if (s.text) {
      const m = /^\/(.*)\/$/.exec(s.text);
      await page.getByText(m ? new RegExp(m[1]) : s.text, m ? {} : { exact: true }).first().click({ timeout: 8000, force: true }).catch(() => errors.push('click text failed: ' + s.text));
    }
    if (s.eval) await page.evaluate(s.eval).catch((e) => errors.push('eval failed: ' + e.message.split('\n')[0]));
    if (s.wait) await page.waitForTimeout(s.wait);
  }
}
async function diffPct(a, b) {
  const pg = await ctx.newPage();
  try {
    return await pg.evaluate(async ([A, B, R]) => {
      const load = (s) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/jpeg;base64,' + s; });
      const [x, y] = await Promise.all([load(A), load(B)]);
      const [rx, ry, rw, rh] = R || [0, 0, x.width, x.height];
      const c = document.createElement('canvas'); c.width = rw; c.height = rh;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(x, -rx, -ry); const d1 = g.getImageData(0, 0, rw, rh).data;
      g.drawImage(y, -rx, -ry); const d2 = g.getImageData(0, 0, rw, rh).data;
      let n = 0;
      for (let i = 0; i < d1.length; i += 4) if (Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]) > 36) n++;
      return (n / (d1.length / 4)) * 100;
    }, [a, b, region]);
  } finally { await pg.close(); }
}
async function sheet(files, out) {
  const p = await ctx.newPage();
  const tiles = files.map((f) => `<div><img src="data:image/jpeg;base64,${readFileSync(f).toString('base64')}"><span>${f.split(/[\\/]/).pop().replace('.jpg', '').replace(/^f\d+_/, '')}</span></div>`).join('');
  await p.setViewportSize({ width: 1800, height: 600 });
  await p.setContent(`<style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(${opt.cols},1fr);gap:3px;font:12px sans-serif;color:#fff}img{width:100%;display:block}div{position:relative}span{position:absolute;left:3px;top:3px;background:#000a;padding:1px 5px}</style>${tiles}`);
  await p.waitForFunction(() => [...document.images].every((i) => i.complete));
  await p.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 70 });
  await p.close();
}

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
await run(json(opt.pre));
const renderer = await page.evaluate(() => { const c = document.createElement('canvas').getContext('webgl'); const e = c && c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; }).catch(() => 'unknown');
if (gpu && /swiftshader/i.test(renderer)) console.warn('warning: no GPU in headless mode; timing numbers are unreliable');
const cdp = await ctx.newCDPSession(page);
const all = {};

for (const seg of segments) {
  const dir = seg.id ? join(outDir, seg.id) : outDir;
  for (const d of ['intro', 'idle']) mkdirSync(join(dir, d), { recursive: true });
  const [introMs, introStep] = String(seg.intro || opt.intro).split(',').map(Number), [idleMs, idleStep] = String(seg.idle || opt.idle).split(',').map(Number), idleAfter = Number(seg.idleAfter ?? opt['idle-after']);
  const frames = [];
  const onFrame = (ev) => { frames.push({ t: ev.metadata.timestamp, data: ev.data }); cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {}); };
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: Number(opt.quality), maxWidth: vw, maxHeight: vh, everyNthFrame: 1 });
  await page.waitForTimeout(500);
  const t0 = Date.now() / 1000;
  await run(json(seg.trigger));
  await page.waitForTimeout(Math.max(0, introMs - (Date.now() / 1000 - t0) * 1000));
  await page.waitForTimeout(idleAfter);
  const tIdle = Date.now() / 1000;
  await page.waitForTimeout(idleMs + 300);
  await cdp.send('Page.stopScreencast').catch(() => {});
  cdp.off('Page.screencastFrame', onFrame);
  frames.sort((a, b) => a.t - b.t);
  if (!frames.length) { all[seg.id || 'run'] = { error: 'no frames' }; continue; }

  const at = (T) => { let k = 0; while (k + 1 < frames.length && frames[k + 1].t <= T) k++; return frames[k]; };
  const windowStats = async (sub, start, total, step) => {
    const files = [], pcts = []; let prev = null;
    for (let ms = step, i = 0; ms <= total; ms += step, i++) {
      const f = at(start + ms / 1000);
      const file = join(dir, sub, `f${String(i).padStart(3, '0')}_${ms}ms.jpg`); writeFileSync(file, Buffer.from(f.data, 'base64')); files.push(file);
      if (prev) pcts.push(Math.round((await diffPct(prev, f.data)) * 1000) / 1000);
      prev = f.data;
    }
    const inWin = frames.filter((f) => f.t >= start && f.t <= start + total / 1000), gaps = inWin.slice(1).map((f, i) => f.t - inWin[i].t).sort((a, b) => a - b);
    const s = [...pcts].sort((a, b) => a - b), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    let settle = null; for (let i = 0; i < pcts.length; i++) if (pcts.slice(i, i + 3).every((p) => p < 1) && pcts.slice(i).filter((p) => p >= 1).length === 0) { settle = (i + 2) * step; break; }
    return { files, stats: { samples: files.length, stepMs: step, pct: pcts, mean: +(pcts.reduce((a, b) => a + b, 0) / Math.max(1, pcts.length)).toFixed(3), median: q(0.5), p90: q(0.9), max: s[s.length - 1], stillShare: +(pcts.filter((p) => p < 0.05).length / Math.max(1, pcts.length)).toFixed(2), settleMs: settle, updateHz: +(inWin.length / (total / 1000)).toFixed(1), medianGapMs: gaps.length ? Math.round(gaps[Math.floor(gaps.length / 2)] * 1000) : null } };
  };
  const intro = await windowStats('intro', t0, introMs, introStep);
  const idle = await windowStats('idle', tIdle, idleMs, idleStep);
  await sheet(intro.files, join(dir, 'sheet-intro.jpg'));
  await sheet(idle.files, join(dir, 'sheet-idle.jpg'));
  const rec = { id: seg.id, intro: intro.stats, idle: idle.stats };
  writeFileSync(join(dir, 'motion.json'), JSON.stringify({ url, viewport: opt.viewport, renderer, region, ...rec }, null, 1));
  all[seg.id || 'run'] = rec;
  const b = (s) => `mean ${s.mean}% p90 ${s.p90}% still ${s.stillShare} ${s.updateHz}Hz` + (s.settleMs != null ? ` settle ${s.settleMs}ms` : '');
  console.log(`[motion] ${seg.id || 'run'}: intro ${b(intro.stats)} | idle ${b(idle.stats)}`);
  await run(json(seg.after));
}
await browser.close();
writeFileSync(join(outDir, 'motion-all.json'), JSON.stringify({ url, renderer, segments: Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.error ? v : { introMean: v.intro.mean, introSettleMs: v.intro.settleMs, introHz: v.intro.updateHz, idleMean: v.idle.mean, idleP90: v.idle.p90, idleStill: v.idle.stillShare, idleHz: v.idle.updateHz }])), errors: errors.slice(0, 12) }, null, 1));
console.log(`[motion] done, ${errors.length} script errors`);
