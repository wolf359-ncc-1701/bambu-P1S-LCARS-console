// lint.mjs - static checks for an LCARS project folder.
//
//   node lint.mjs <projectDir> [--allow Meridian,Hesper,Corvane] [--json]
//
// Rules (error = exit code 1):
//   demo-name        error  leftover demo names (Meridian, Hesper, Corvane) unless allowed
//   bare-timer       error  setInterval in a module file (use ctx.sc.every); warn for setTimeout (use ctx.sc.after;
//                           fine inside one-shot autopilot tasks)
//   missing-asset    error  a local <script src>, <link href> or <img src> that does not exist
//   reduced-motion   warn   no prefers-reduced-motion handling anywhere
//   svg-button       warn   role="button" without tabindex in an HTML tag
//   hard-coded-ship  warn   NCC-#### registry outside the CONFIG object
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, dirname, resolve, extname } from 'node:path';

const argv = process.argv.slice(2);
let dir = '.', allow = [], asJson = false;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--allow') allow = argv[++i].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  else if (argv[i] === '--json') asJson = true;
  else dir = argv[i];
}
let root = resolve(dir);
const SKIP = new Set(['node_modules', 'fonts', 'sounds', 'work', 'shots', '.git', 'docs']);
const files = [];
if (statSync(root).isFile()) { files.push(root); root = dirname(root); }  // a single file may be linted too
else (function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) { if (!SKIP.has(n)) walk(p); }
    else if (['.html', '.js', '.mjs', '.css'].includes(extname(n)) && !n.startsWith('_')) files.push(p);
  }
})(root);

const findings = [];
const rel = (f) => relative(root, f).replaceAll('\\', '/');
const add = (severity, rule, f, line, msg) => findings.push({ severity, rule, file: f === null ? '(project)' : rel(f), line, msg });
const lineOf = (text, idx) => text.slice(0, idx).split('\n').length;
let sawReducedMotion = false;

for (const f of files) {
  const text = readFileSync(f, 'utf8');
  if (/prefers-reduced-motion/.test(text)) sawReducedMotion = true;
  const isModule = /[\\/][\w-]*modules?[\\/]/.test(f);

  let cfgFrom = -1, cfgTo = -1;
  const cm = /const\s+CONFIG\s*=\s*\{/.exec(text);
  if (cm) {
    cfgFrom = cm.index;
    for (let i = cm.index + cm[0].length - 1, depth = 0; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}' && --depth === 0) { cfgTo = i; break; }
    }
  }

  let off = 0;
  text.split('\n').forEach((ln, i) => {
    const t = ln.trim();
    const comment = t.startsWith('//') || t.startsWith('*') || t.startsWith('/*');
    for (const m of ln.matchAll(/\b(Meridian|MERIDIAN|Hesper|HESPER|Corvane|CORVANE)\b/g)) {
      if (!allow.includes(m[0].toLowerCase())) add('error', 'demo-name', f, i + 1, `leftover demo name "${m[0]}"`);
    }
    if (isModule && !comment) {
      if (/(^|[^.\w])setInterval\s*\(/.test(ln)) add('error', 'bare-timer', f, i + 1, 'setInterval in a module; use ctx.sc.every so it is cancelled when the module is left');
      else if (/(^|[^.\w])setTimeout\s*\(/.test(ln)) add('warn', 'bare-timer', f, i + 1, 'setTimeout in a module; prefer ctx.sc.after (fine inside one-shot autopilot tasks)');
    }
    for (const m of ln.matchAll(/NCC-\d{4,5}/g)) {
      const at = off + m.index;
      if (!(cfgFrom >= 0 && at >= cfgFrom && at <= cfgTo)) add('warn', 'hard-coded-ship', f, i + 1, `registry ${m[0]} outside CONFIG`);
    }
    off += ln.length + 1;
  });

  if (extname(f) === '.html') {
    for (const m of text.matchAll(/<[^>]*role=["']button["'][^>]*>/g)) {
      if (!/tabindex/i.test(m[0])) add('warn', 'svg-button', f, lineOf(text, m.index), 'role="button" without tabindex');
    }
    for (const m of text.matchAll(/<(?:script|img)\b[^>]*\bsrc=["']([^"']+)["']|<link\b[^>]*\bhref=["']([^"']+)["']/g)) {
      const ref = (m[1] || m[2] || '').split(/[?#]/)[0];
      if (!ref || /^(https?:|data:|\/\/|#)/.test(ref)) continue;
      if (!existsSync(resolve(dirname(f), decodeURIComponent(ref)))) add('error', 'missing-asset', f, lineOf(text, m.index), `missing local file: ${ref}`);
    }
  }
}
if (!sawReducedMotion && files.length) add('warn', 'reduced-motion', null, 0, 'no prefers-reduced-motion handling found');

const errors = findings.filter((x) => x.severity === 'error').length;
const warnings = findings.length - errors;
if (asJson) console.log(JSON.stringify(findings, null, 1));
else for (const x of findings) console.log(`${x.severity.padEnd(5)} ${x.rule.padEnd(15)} ${x.file}:${x.line}  ${x.msg}`);
console.log(JSON.stringify({ errors, warnings, files: files.length }));
process.exit(errors ? 1 : 0);
