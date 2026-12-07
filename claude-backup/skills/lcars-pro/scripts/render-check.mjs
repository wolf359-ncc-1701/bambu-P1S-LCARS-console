// Renders an LCARS page at 1920x1080 and saves screenshots for visual review.
// usage: node render-check.mjs <html-path-or-url> <output-dir> ['[{"wait":3000,"shot":"main"},{"key":"r","wait":2000,"shot":"alert"}]']
// Needs playwright-core, found from the current folder first (`npm i playwright-core` there), then
// next to this script. Uses installed Edge or Chrome, else Playwright's own Chromium.
// The default steps press Enter after the boot shot, which leaves every starter's loader.
// Exits 1 on any page or console error. Missing sound files are reported as a warning only.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try { chromium = createRequire(join(process.cwd(), 'x.js'))('playwright-core').chromium; } catch { ({ chromium } = await import('playwright-core')); }

const [target, outDir, stepsJson] = process.argv.slice(2);
if (!target || !outDir) { console.error('usage: node render-check.mjs <html> <outDir> [stepsJson]'); process.exit(2); }
mkdirSync(outDir, { recursive: true });
const [file, query = ''] = target.split('?');
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(resolve(file)).href + (query ? '?' + query : '');
const steps = JSON.parse(stepsJson || '[{"wait":1500,"shot":"boot"},{"wait":3500},{"key":"Enter","wait":5000,"shot":"main"},{"wait":6000,"shot":"later"},{"key":"r","wait":2500,"shot":"alert"},{"key":"r","wait":1500}]');
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;

let browser;
for (const channel of ['msedge', 'chrome', undefined]) { try { browser = await chromium.launch({ channel, headless: true, proxy, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); break; } catch { /* try next */ } }
if (!browser) { console.error('No browser found: install Edge or Chrome, or run `npx playwright install chromium`.'); process.exit(2); }

const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const missing = new Set();
page.on('requestfailed', (r) => { if (/\.(mp3|ogg|wav)(\?|$)/i.test(r.url())) missing.add(r.url().split('/').slice(-2).join('/')); });
page.on('response', (r) => { if (r.status() >= 400 && /\.(mp3|ogg|wav)(\?|$)/i.test(r.url())) missing.add(r.url().split('/').slice(-2).join('/')); });
page.on('console', (m) => { if (m.type() !== 'error') return; const soundFile = /\.(mp3|ogg|wav)(\?|$)/i.test(m.location()?.url || ''); if (!(soundFile && /Failed to load resource|ERR_FILE_NOT_FOUND/.test(m.text()))) errors.push(m.text()); });
await page.goto(url, { waitUntil: 'load' });
for (const s of steps) {
  if (s.key) await page.keyboard.press(s.key);
  if (s.click) await page.mouse.click(...s.click);
  if (s.wait) await page.waitForTimeout(s.wait);
  if (s.shot) { const p = join(outDir, `${s.shot}.png`); await page.screenshot({ path: p }); console.log('saved', p); }
}
await browser.close();
if (missing.size) console.warn(`warning: ${missing.size} sound files missing (copy the sounds/ folder, or drop lcars-sounds.js and its attach call), e.g. ${[...missing].slice(0, 3).join(', ')}`);
if (errors.length) { console.error('PAGE ERRORS:\n' + errors.slice(0, 10).join('\n')); process.exit(1); }
console.log('no page errors');
