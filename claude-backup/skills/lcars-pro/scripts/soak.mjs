// soak.mjs - run the console's autopilot unattended and report what it did.
//
//   node soak.mjs <html|url> [seconds=240] [--level high|normal|low]
//
// Opens the page with ?automode=<level> and sends no input at all (any input hands control back). Reports the
// modules visited in order, event counts, page and console errors, and the running animations and DOM size at the
// end. Exit code 1 on any error. Console pages only: it reads window.CONSOLE.app.
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try { chromium = createRequire(join(process.cwd(), 'x.js'))('playwright-core').chromium; } catch { ({ chromium } = await import('playwright-core')); }

const argv = process.argv.slice(2), pos = [];
let level = 'high';
for (let i = 0; i < argv.length; i++) { if (argv[i] === '--level') level = argv[++i]; else pos.push(argv[i]); }
const [target, secs = '240'] = pos;
if (!target) { console.error('usage: node soak.mjs <html|url> [seconds] [--level high|normal|low]'); process.exit(2); }
const url = (/^(https?|file):/.test(target) ? target : pathToFileURL(resolve(target.split('?')[0])).href) + `?automode=${level}`;

let browser;
for (const channel of ['msedge', 'chrome', undefined]) { try { browser = await chromium.launch({ channel, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); break; } catch { /* next */ } }
if (!browser) { console.error('No browser found'); process.exit(2); }
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/\.(mp3|ogg|wav)/i.test(m.location()?.url || '') && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
await page.goto(url, { waitUntil: 'load' });
await page.evaluate(() => {
  const t0 = performance.now(), app = window.CONSOLE.app;
  window.__soak = { events: {}, modules: [{ id: app.state.module, t: 0 }], alerts: 0, maxNodes: 0 };
  app.on((e, v) => { const s = window.__soak; s.events[e] = (s.events[e] || 0) + 1; if (e === 'module') s.modules.push({ id: v, t: Math.round((performance.now() - t0) / 1000) }); if (e === 'alert' && v) s.alerts++; });
  setInterval(() => { window.__soak.maxNodes = Math.max(window.__soak.maxNodes, document.getElementsByTagName('*').length); }, 2000);
});
await page.waitForTimeout(Number(secs) * 1000);
const r = await page.evaluate(() => ({ ...window.__soak, mode: window.CONSOLE.app.auto.mode, now: window.CONSOLE.app.state.module, running: document.getAnimations().filter((a) => a.playState === 'running').length, nodes: document.getElementsByTagName('*').length }));
await browser.close();
const out = { seconds: Number(secs), level, ...r, errors: errors.slice(0, 8) };
console.log(JSON.stringify(out));
process.exit(errors.length ? 1 : 0);
