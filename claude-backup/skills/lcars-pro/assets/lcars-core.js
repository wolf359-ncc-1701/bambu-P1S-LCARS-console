/* lcars-core.js: the application layer shared by every LCARS dialect.
   Load after lcars-kit.js. It provides the parts that make a page feel like a live
   ship's console rather than a poster:
   - a persistent shell plus swappable modules with a lifecycle
   - choreography: state-change transitions, cancellable timer chains, staged reveals
   - ambient micro-motion families, paused when the page is hidden
   - a panoramic stage of side pages
   - an autopilot that runs the console unattended and hands back on any input
   - a ship-systems model that drives the MSD colouring
   See references/framework.md for the design rules behind each part. */
(function (global) {
  'use strict';
  const L = global.LCARS;
  const { R, el, g } = L;
  const REDUCED = L.REDUCED;
  const rand = (a, b) => a + Math.random() * (b - a);

  /* ---------- global motion contract ---------- */
  /* One rule animates everything: change state and the transition does the rest. */
  const css = `
  /* Movement and fades are smooth; colour changes are instant, as on a real LCARS panel. A colour
     fade on hundreds of blocks keeps the whole stage repainting for no visible gain. */
  .lcars-stage * { transition: transform .6s ease, opacity .6s ease; }
  .lcars-stage [data-init], .lcars-stage [data-init] * { transition: none !important; }
  .lcars-stage .lc-world { transition: transform .9s cubic-bezier(.5,0,.3,1); }
  /* Labels and readouts never take a click from a button they happen to overlap; text inside a button still does. */
  .lcars-stage text { pointer-events: none; }
  .lcars-stage .btn text, .lcars-stage [role=button] text { pointer-events: auto; }
  .lc-paused .lcars-stage *, .lc-paused.lcars-stage * { animation-play-state: paused !important; }
  .lcars-stage.lc-gray { filter: grayscale(1) contrast(1.05); transition: filter 1.2s ease; }
  .lc-step { animation: lcStep var(--d, 20s) linear infinite alternate; animation-delay: var(--dl, 0s); }
  @keyframes lcStep { 0%,17% { opacity: 1 } 17.01%,41% { opacity: .4 } 41.01%,53% { opacity: 0 } 53.01%,79% { opacity: 1 } 79.01%,100% { opacity: .4 } }
  .lc-blinkLoop { animation: lcBlinkLoop var(--d, 2s) steps(1) infinite; animation-delay: var(--dl, 0s); animation-direction: var(--dir, normal); }
  @keyframes lcBlinkLoop { 0%,60% { opacity: 1 } 61%,100% { opacity: .25 } }
  .lc-b1 { animation: lcB1 .4s ease 1; } @keyframes lcB1 { 50% { opacity: .4 } }
  .lc-b2 { animation: lcB2 .7s linear 1; } @keyframes lcB2 { 0%{opacity:1}14%{opacity:.2}28%{opacity:1}42%{opacity:.35}57%{opacity:1}71%{opacity:.5}85%{opacity:1} }
  .lc-b3 { animation: lcB3 .7s steps(1) 1; } @keyframes lcB3 { 0%{opacity:1}7%{opacity:0}14%{opacity:1}21%{opacity:.2}28%{opacity:1}35%{opacity:0}42%{opacity:.7}50%{opacity:1}57%{opacity:.1}64%{opacity:1}71%{opacity:.4}78%{opacity:1}85%{opacity:0}92%{opacity:1} }
  /* Ambient loops step instead of gliding: between steps nothing changes, so nothing repaints. */
  .lc-dashbar { animation: lcDash var(--d, 9s) steps(7) infinite alternate; transform-box: fill-box; transform-origin: left; animation-delay: var(--dl, 0s); }
  @keyframes lcDash { 0% { transform: scaleX(.15) } 100% { transform: scaleX(1) } }
  .lc-scan { animation: lcScan var(--d, 11s) steps(48) infinite alternate; animation-delay: var(--dl, 0s); }
  @keyframes lcScan { from { transform: translateX(0) } to { transform: translateX(var(--dx, 200px)) } }
  @media (prefers-reduced-motion: reduce) { .lcars-stage *, .lcars-stage *::before { animation: none !important; transition: none !important; } }`;
  function injectCss() { if (document.getElementById('lc-core-css')) return; const s = document.createElement('style'); s.id = 'lc-core-css'; s.textContent = css; document.head.appendChild(s); }

  /* ---------- clocks that stop when hidden and die with their owner ---------- */
  let gen = 0;   // reduced motion: how deeply the callback now running was chained from other after() calls
  function scope() {
    const timers = new Set(), ivs = new Set(), cleanups = new Set();
    const api = {
      /* Registers something to undo when the scope is cleared (animations from LCARS.motion use this). */
      onClear(fn) { cleanups.add(fn); return fn; },
      /* With reduced motion every delay collapses to 0 so reveals land in their final state at once. A callback that
         schedules itself again (an idle loop) would then spin at full speed, so chains deeper than 6 are dropped. */
      after(ms, fn) {
        if (!REDUCED) { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; }
        const g = gen + 1; if (g > 6) return null;
        const t = setTimeout(() => { timers.delete(t); const prev = gen; gen = g; try { fn(); } finally { gen = prev; } }, 0); timers.add(t); return t;
      },
      every(ms, fn) { if (REDUCED) return null; const t = setInterval(() => { if (!document.hidden) fn(); }, ms); ivs.add(t); return t; },
      /* Timer chain: [[delay, fn], ...]. Delays accumulate, so a rhythm reads like a score. */
      chain(steps, speed = 1) { let t = 0; for (const [d, fn] of steps) { t += d * speed; api.after(t, fn); } return t; },
      clear() { timers.forEach(clearTimeout); ivs.forEach(clearInterval); timers.clear(); ivs.clear(); cleanups.forEach((f) => { try { f(); } catch (e) { /* already gone */ } }); cleanups.clear(); },
    };
    return api;
  }

  /* ---------- ambient families ---------- */
  const ambient = {
    /* Stepped status lights: long cycles with hard holds at 1, .4 and 0, never in sync. */
    lights(nodes, [a, b] = [13, 42]) { nodes.forEach((n) => { const d = rand(a, b) * 1000; L.amb.add(n, [1, .4, 0, 1, .4], [.17, .24, .12, .26, .21].map((f) => f * d)); }); },
    /* Blinks: on for 60% of the period, dim for 40%. */
    blink(nodes, [a, b] = [1.2, 3]) { nodes.forEach((n) => { const d = rand(a, b) * 1000; L.amb.add(n, [1, .25], [.6 * d, .4 * d]); }); },
    /* Dash bars: grow and shrink in seven steps. */
    dashbar(nodes, [a, b] = [5, 30]) { nodes.forEach((n) => { const d = (rand(a, b) * 1000) / 7, st = [.15, .29, .43, .57, .71, .86, 1, .86, .71, .57, .43, .29]; n.style.transformBox = 'fill-box'; n.style.transformOrigin = 'left'; L.amb.add(n, st.map((v) => `scaleX(${v})`), st.map(() => d), 'transform'); }); },
    /* Scan lines: travel dx and back, linear, on the compositor (a stepped scan reads as a stutter at these periods). */
    scan(nodes, dx, [a, b] = [7, 19]) { nodes.forEach((n) => { const d = rand(a, b) * 1000; if (REDUCED || !n.animate) return; n.style.transformBox = 'fill-box'; n.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], { duration: d, iterations: Infinity, direction: 'alternate', easing: 'linear', delay: -rand(0, d) }); }); },
  };
  /* One-shot flicker: kind 1 dip, 2 jitter, 3 digital glitch. */
  function flick(n, kind = 2) { const c = `lc-b${kind}`; n.classList.remove(c); void n.getBoundingClientRect(); n.classList.add(c); setTimeout(() => n.classList.remove(c), 760); }

  /* Text matrix: rows reveal top-down, then single rows refresh on irregular clocks. */
  function matrix(parent, o) {
    const G = g(parent, { class: 'lc-matrix' }), rows = [];
    const levels = [0.4, 0.65, 1, 1];
    for (let r = 0; r < o.rows; r++) {
      const row = [];
      for (let c = 0; c < o.cols.length; c++) {
        const t = L.text(G, o.x + o.cols[c], o.y + r * (o.pitch || 15), o.gen(c, r), { fill: o.color ? o.color(c, r) : 'var(--g5)', size: o.size || 13, weight: 500, anchor: o.anchor || 'start' });
        t.setAttribute('opacity', R.pick(levels)); row.push(t);
      }
      rows.push(row);
    }
    G.reveal = (sc) => { rows.forEach((row) => row.forEach((t) => (t.style.visibility = 'hidden'))); rows.forEach((row, i) => sc.after(160 * i, () => row.forEach((t) => (t.style.visibility = '')))); };
    G.run = (sc) => { const tick = () => { const row = R.pick(rows); row.forEach((t, c) => { if (c || !o.keepFirst) t.textContent = o.gen(c, rows.indexOf(row)); t.setAttribute('opacity', R.pick(levels)); }); sc.after(rand(200, 8000), tick); }; sc.after(rand(0, 6000), tick); };
    return G;
  }

  /* Staged reveal: elements start offset and invisible with transitions off, then release,
     so the global .6s ease carries them home. */
  function prepare(nodes, o = {}) {
    nodes.forEach((n, i) => {
      if (!n) return;
      n.setAttribute('data-init', '');
      const dx = o.dx ?? 0, dy = o.dy ?? 0;
      n.style.opacity = '0';
      if (dx || dy) n.style.transform = `translate(${typeof dx === 'function' ? dx(i) : dx}px, ${typeof dy === 'function' ? dy(i) : dy}px)`;
    });
  }
  function release(n) { if (!n) return; n.removeAttribute('data-init'); void n.getBoundingClientRect(); n.style.opacity = ''; n.style.transform = ''; }

  /* ---------- ship systems model ---------- */
  /* Nodes depend on other nodes. A node is only as healthy as its feeds allow, which is what
     makes an MSD read as engineering: one fault visibly cascades downstream. */
  const STATES = ['off', 'standby', 'nominal', 'caution', 'alert'];
  function systems(defs) {
    const nodes = new Map(), subs = new Set();
    defs.forEach((d) => nodes.set(d.id, { deps: [], state: 'off', level: 0, ...d, own: d.state || 'nominal' }));
    /* A dependency that is off, or on standby only because of its own dependencies, puts this one on
       standby; one in alert, or in caution because of its dependencies, puts it in caution. States a
       node holds by design (a weapon on standby, a system in caution) do not spread. The cycle guard
       is per path, so a dependency shared by two branches is evaluated on each. */
    const effective = (n, path = new Set()) => {
      if (path.has(n.id)) return n.own;
      if (n.own === 'off' || n.own === 'standby') return n.own;
      const next = new Set(path).add(n.id);
      let worst = n.own;
      for (const id of n.deps) {
        const dep = nodes.get(id); if (!dep) continue; const s = effective(dep, next);
        if (s === 'off' || (s === 'standby' && dep.own !== 'standby')) return 'standby';
        if ((s === 'alert' || (s === 'caution' && dep.own !== 'caution')) && worst === 'nominal') worst = 'caution';
      }
      return worst;
    };
    const api = {
      nodes, get: (id) => nodes.get(id),
      set(id, own, level) { const n = nodes.get(id); if (!n) return; n.own = own; n.touched = own !== 'off'; if (level != null) n.level = level; api.refresh(); },
      level(id, v) { const n = nodes.get(id); if (n) { n.level = v; subs.forEach((f) => f(n, n.state)); } },
      refresh() { nodes.forEach((n) => { const s = effective(n); if (s !== n.state) { n.state = s; subs.forEach((f) => f(n, s)); } }); },
      on(f) { subs.add(f); return () => subs.delete(f); },
      /* Topological order from the sources outward: the power-up sequence. */
      order() { const out = [], seen = new Set(); const visit = (n) => { if (seen.has(n.id)) return; seen.add(n.id); n.deps.forEach((d) => nodes.get(d) && visit(nodes.get(d))); out.push(n); }; nodes.forEach(visit); return out; },
      all(own) { nodes.forEach((n) => (n.own = own)); api.refresh(); },
      downstream(id) { const out = new Set([id]); let grew = true; while (grew) { grew = false; nodes.forEach((n) => { if (!out.has(n.id) && n.deps.some((d) => out.has(d))) { out.add(n.id); grew = true; } }); } return [...out]; },
    };
    return api;
  }
  /* Bind drawing groups to systems: CSS attribute selectors do the colouring. */
  function bindMsd(sys, map) {
    const paint = (n, s) => (map[n.id] || []).forEach((elm) => elm.setAttribute('data-sys', s));
    sys.nodes.forEach((n) => paint(n, n.state));
    sys.on(paint);
    /* Power-up: everything dark, then each system lights in dependency order. */
    return {
      powerUp(sc, step = 420) { L.sfx && sc.after(400, () => L.sfx.play('powerUp')); /* Power-up brings each system to what it was last set to (its normal state if nothing set it), and leaves alone a system that something sets while the sequence runs, so an alert or a fault survives the replay. */ const keep = new Map(); sys.nodes.forEach((n) => keep.set(n.id, n.touched && n.own !== 'off' ? n.own : n.normal || 'nominal')); sys.all('off'); const order = sys.order(); order.forEach((n, i) => sc.after(500 + i * step * rand(.7, 1.3), () => { if (n.own === 'off') sys.set(n.id, keep.get(n.id)); }));
        return 500 + order.length * step; },
    };
  }

  /* ---------- the application ---------- */
  function app(o) {
    injectCss(); if (o.governor === true || /[?&]gov=1/.test(location.search)) governor();
    const svg = o.svg, pages = o.pages || ['main'], mainIdx = pages.indexOf('main'), W = svg.w;
    svg.classList.add('lcars-stage');
    const root = document.documentElement;
    const world = o.world || g(svg, { class: 'lc-world' });
    const sc = scope();
    const mods = new Map(o.modules.map((m) => [m.id, m]));
    const state = { module: null, page: mainIdx, alert: false, gray: false, entering: false };   // entering: the opening beat before enter() runs
    let modScope = null;
    const listeners = new Set();
    const emit = (e, v) => listeners.forEach((f) => f(e, v));

    document.addEventListener('visibilitychange', () => root.classList.toggle('lc-paused', document.hidden));

    /* Side pages are half-width by default: panning shows a side page next to half of the main page. */
    const shift = o.pageShift || W;
    function page(i) { state.page = Math.max(0, Math.min(pages.length - 1, i)); world.style.transform = `translateX(${(mainIdx - state.page) * shift}px)`; emit('page', pages[state.page]); }
    function go(id, opts = {}) {
      const m = mods.get(id); if (!m || (state.module === id && !opts.force)) return;
      const prev = state.module && mods.get(state.module);
      if (modScope) modScope.clear();
      /* Cut: the old module leaves in one frame, there is no exit animation. */
      if (prev) { prev.layer.style.display = 'none'; prev.exit && prev.exit(ctxFor(prev)); }
      state.module = id; root.setAttribute('data-module', id);
      modScope = scope();
      if (!m.layer) { m.layer = g(o.content || world, { class: 'lc-mod', 'data-mod': id }); m.build(m.layer, ctxFor(m)); }
      m.layer.style.display = '';
      /* The opening beat: after the cut the stage stays empty for a moment while the title says LOADING MODULE, then the
         module's own intro starts. A module can set its own `beat` (ms); the first module after boot has none. */
      const beat = opts.boot || L.REDUCED ? 0 : (m.beat ?? o.beat ?? 0);
      m.layer.style.visibility = beat ? 'hidden' : '';
      state.entering = !!beat;
      o.shell && o.shell.module && o.shell.module(m, state, { beat, sc: modScope });
      emit('module', id);
      /* The nav tab of the incoming module blinks until its intro has finished. enter() may return
         the intro length in ms; otherwise a default is used. */
      emit('pending', id);
      const run = () => {
        m.layer.style.visibility = ''; state.entering = false;
        const ctx = ctxFor(m);
        const introMs = m.enter ? m.enter(ctx, { boot: !!opts.boot }) : 0;
        /* The incoming module learns the live alert state (alert() only reaches the module on screen):
           told to raise it if an alert is on, told to drop it only if it was left in alert. */
        if (m.alert && (state.alert || m.alerted)) { m.alert(state.alert, ctx); m.alerted = state.alert; }
        /* The tab blinks for the loading beat only; without a beat (boot) it blinks until the opening has finished. */
        if (beat) emit('ready', id); else modScope.after(typeof introMs === 'number' && introMs > 0 ? introMs : 1600, () => emit('ready', id));
      };
      if (beat) modScope.after(beat, run); else run();
      return m;
    }
    function ctxFor(m) { return { app: api, sc: modScope || sc, module: m, layer: m.layer, state, alert: state.alert }; }
    function alert(on) { state.alert = on; root.toggleAttribute('data-alert', on); o.shell && o.shell.alert && o.shell.alert(on); const m = state.module && mods.get(state.module); if (m && m.alert) { m.alert(on, ctxFor(m)); m.alerted = on; } emit('alert', on); }
    function gray(on) { state.gray = on; svg.classList.toggle('lc-gray', on); emit('gray', on); }

    /* Boot: shell chrome first, then the module's own intro, then the ambient layer. */
    function boot(startId) {
      /* A shell may hold the boot until its loader is dismissed: boot(sc, go) returns 'manual' and calls go(). */
      const start = () => go(startId || o.modules[0].id, { boot: true });
      const t0 = o.shell && o.shell.boot ? o.shell.boot(sc, start) : 0;
      if (t0 !== 'manual') sc.after(t0, start);
    }

    const api = { svg, world, sc, state, mods, go, page, alert, gray, boot, on: (f) => { listeners.add(f); return () => listeners.delete(f); }, emit, modules: o.modules, pageMain: mainIdx, pageCount: pages.length, sidePages: pages.map((_, i) => i).filter((i) => i !== mainIdx) };
    api.auto = autopilot(api, o.auto || {});
    page(mainIdx);
    return api;
  }

  /* ---------- autopilot ---------- */
  /* An idle console runs itself: one fixed tick, long module dwells, small stochastic
     sub-actions with random offsets, and rare events. Any input hands control back. */
  const LEVELS = { high: { tick: 8000, dwell: 73 }, normal: { tick: 20050, dwell: 181 }, low: { tick: 47150, dwell: 293 } };
  function autopilot(app, cfg) {
    const q = new URLSearchParams(location.search);
    const c = {
      enabled: cfg.enabled !== false, idle: +(q.get('idle') || cfg.idle || 120), level: q.get('level') || cfg.level || 'normal',
      alerts: cfg.alerts !== false, grayEvents: cfg.gray !== false, shift: cfg.shift !== false,
      exclude: (q.get('exclude') || '').split(',').filter(Boolean).concat(cfg.exclude || []),
    };
    const baseIdle = c.idle;
    if (q.has('automode')) { c.enabled = true; c.idle = 0; const v = q.get('automode'); if (LEVELS[v]) c.level = v; }
    let mode = 'off', idleT = null, tickT = null, ticks = 0, sc = scope(), since = 0, nextAlert = 0, alertEnd = 0, nextGray = 0, grayEnd = 0, shiftedAt = -1;
    const listeners = new Set();
    const set = (m) => { mode = m; document.documentElement.setAttribute('data-auto-mode', m); listeners.forEach((f) => f(m)); };
    const now = () => performance.now() / 1000;
    function arm() { clearTimeout(idleT); if (!c.enabled) { set('off'); return; } set('idle'); idleT = setTimeout(start, c.idle * 1000); }
    function start() {
      c.idle = baseIdle; /* only the first activation from ?automode skips the wait */
      const base = LEVELS[c.level] || LEVELS.normal, L0 = { tick: cfg.tick || base.tick, dwell: cfg.dwell || base.dwell }; set('active'); ticks = 0; since = now(); shiftedAt = -1;
      nextAlert = now() + rand(240, 780); nextGray = now() + rand(480, 900);
      clearInterval(tickT); tickT = setInterval(() => { if (!document.hidden) tick(L0); }, L0.tick);
    }
    function tick(L0) {
      ticks++; const t = now(), P = L0.tick / 1000;
      if (c.alerts && !app.state.alert && t > nextAlert) { app.alert(true); alertEnd = t + rand(8, 31); }
      else if (app.state.alert && t > alertEnd) { app.alert(false); nextAlert = t + rand(240, 780); }
      if (c.grayEvents && !app.state.gray && t > nextGray) { app.gray(true); grayEnd = t + rand(120, 180); }
      else if (app.state.gray && t > grayEnd) { app.gray(false); nextGray = t + rand(480, 900); }
      if (c.shift && app.pageCount > 1) {
        if (shiftedAt >= 0 && ticks - shiftedAt >= 2 && Math.random() < .75) { app.page(app.pageMain ?? 1); shiftedAt = -1; return; }
        if (shiftedAt < 0 && ticks > 18 && Math.random() < .2 && app.pageCount > 1) { app.page(R.pick(app.sidePages)); shiftedAt = ticks; return; }
      }
      if (ticks >= 3 && t - since > L0.dwell && Math.random() < .8) {
        const pool = app.modules.filter((m) => m.id !== app.state.module && !c.exclude.includes(m.id) && m.auto !== false);
        /* Announce first: the target tab blinks for a moment before the switch, like an operator
           reaching for it. */
        if (pool.length) { const next = R.pick(pool).id; app.emit('pending', next); sc.after(rand(1200, 2200), () => app.go(next)); since = t; return; }
      }
      const m = app.mods.get(app.state.module);
      if (m && m.tasks) m.tasks.forEach((task) => { if (Math.random() < task.p) sc.after(rand(500, Math.max(600, (P - 3) * 1000)), () => { if (app.state.module === m.id && !app.state.entering) task.run(app); }); });   // a task only acts on a module that is on screen and has finished its opening beat
    }
    function stop() {
      if (mode !== 'active') return;
      clearInterval(tickT); sc.clear();
      app.emit('ready', null); /* a switch it had announced is cancelled: stop the tab blinking */
      if (app.state.alert) app.alert(false); if (app.state.gray) app.gray(false);
      if (app.pageMain != null) app.page(app.pageMain);
      L.audio.chirp([880, 520], .08, .05);
      document.dispatchEvent(new Event('lc-handback'));
    }
    const onInput = (e) => { if (e.type === 'keydown' && ['Control', 'Meta', 'Shift', 'Alt', 'Tab'].includes(e.key)) return; stop(); arm(); };
    ['keydown', 'pointerdown', 'wheel', 'touchmove'].forEach((t) => addEventListener(t, onInput, { passive: true, capture: true }));
    const api = { get mode() { return mode; }, config: c, on: (f) => { listeners.add(f); f(mode); return () => listeners.delete(f); }, toggle() { c.enabled = !c.enabled; if (mode === 'active') stop(); clearInterval(tickT); arm(); }, skip() { clearTimeout(idleT); start(); }, arm };
    setTimeout(arm, 0);
    return api;
  }

  /* ---------- composited layers ---------- */
  /* Everything inside one SVG is re-recorded whenever anything in it changes. A layer is a
     full-stage SVG of its own, held in a foreignObject whose div the browser composites
     separately: what changes inside it no longer repaints the shell, and the shell's own
     animation no longer repaints it. Coordinates are the stage's, ids are shared document-wide,
     and empty areas pass pointer events through to whatever lies beneath. */
  function layer(parent, o = {}) {
    const W = o.w || 1920, H = o.h || 1080;
    const fo = el('foreignObject', { x: 0, y: 0, width: W, height: H, class: 'lc-layer', style: 'pointer-events:none' }, parent);
    const div = document.createElement('div');
    div.style.cssText = `width:${W}px;height:${H}px;will-change:transform;pointer-events:none;overflow:visible`;
    fo.appendChild(div);
    const s = document.createElementNS(L.NS, 'svg');
    s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('width', W); s.setAttribute('height', H);
    s.setAttribute('class', 'lcars-stage lc-layer-svg');
    s.style.cssText = 'display:block;overflow:visible;pointer-events:none';
    div.appendChild(s);
    const root = g(s, { style: 'pointer-events:visiblePainted' });
    root.layerSvg = s; root.foreignObject = fo;
    return root;
  }

  /* ---------- frame governor ---------- */
  /* Any change inside an SVG makes the browser re-record the whole SVG, and with hundreds of
     ambient loops on independent phases something changes on nearly every frame, so a large
     console repaints at full frame rate for no visible gain. The governor pauses decorative CSS
     animations and advances them together on one clock, so the stage repaints a dozen or a few
     dozen times a second instead of every frame. Animations whose names are in SMOOTH (red alert
     wave, anything a user is watching move) keep running natively, as do transitions. The clock
     rate adapts: 30 Hz when frames are fast, down to 10 Hz when the machine struggles. */
  const SMOOTH = new Set(['aBar', 'aCore', 'aRung', 'aRungCore', 'aEmblem', 'navPending', 'lcB1', 'lcB2', 'lcB3']);
  const gov = { hz: 24, running: false, governed: new Set(), last: 0, smooth: SMOOTH };
  function governor() {
    if (gov.running || REDUCED) return; gov.running = true;
    let frames = 0, t0 = performance.now();
    const fpsTick = (t) => { frames++; if (t - t0 >= 1000) { const fps = (frames * 1000) / (t - t0); frames = 0; t0 = t; gov.fps = fps; gov.hz = fps < 40 ? 10 : fps < 52 ? 16 : fps < 58 ? 24 : 30; } requestAnimationFrame(fpsTick); };
    requestAnimationFrame(fpsTick);
    const step = () => {
      const now = performance.now(), dt = gov.last ? now - gov.last : 0; gov.last = now;
      if (!document.hidden) {
        for (const a of document.getAnimations()) {
          if (!(a instanceof CSSAnimation) || SMOOTH.has(a.animationName)) continue;
          if (!gov.governed.has(a)) { gov.governed.add(a); a.pause(); continue; }
          if (a.playState === 'finished') { gov.governed.delete(a); continue; }
          a.currentTime = (a.currentTime || 0) + dt * (a.playbackRate || 1);
        }
        if (gov.governed.size > 4000) gov.governed.forEach((a) => { if (a.playState === 'idle') gov.governed.delete(a); });
      }
      setTimeout(step, 1000 / gov.hz);
    };
    step();
  }

  /* ---------- events the user cannot trigger: info windows and spotlights ---------- */
  /* An info window unfolds frame-first (bars, then elbow, then body lines one by one), holds,
     then folds back. It is drawn into parent at x,y with the given size, and returns a promise
     that resolves when it has closed. body is a list of lines; draw(g, w, h) may add a diagram. */
  function watchCancel(app, onCancel) {
    if (!app) return () => {};
    const offMod = app.on((e) => { if (e === 'module') onCancel(); });
    const onHb = () => onCancel();
    document.addEventListener('lc-handback', onHb);
    return () => { offMod(); document.removeEventListener('lc-handback', onHb); };
  }
  function popup(parent, o) {
    const { x, y, w, h } = o, sc = o.sc || scope();
    const G = g(parent, { class: 'lc-popup' });
    const col = o.color || 'var(--c3)', dim = o.dim || 'var(--c1)';
    const back = el('rect', { x, y, width: w, height: h, fill: '#000', opacity: .92 }, G);
    const top = el('path', { d: L.elbow({ x, y, w, h: 54, bar: 16, stem: 22, R: 26, r: 12, corner: 'tl' }), fill: col }, G);
    const side = el('rect', { x, y: y + 58, width: 22, height: h - 82, fill: dim }, G);
    const bot = el('path', { d: L.elbow({ x, y: y + h - 26, w, h: 26, bar: 8, stem: 22, R: 14, r: 7, corner: 'bl' }), fill: col }, G);
    const title = L.text(G, x + w - 10, y + 13, o.title || '', { anchor: 'end', fill: '#000', size: 15, weight: 600 });
    const sub = L.text(G, x + w - 10, y + 44, o.sub || '', { anchor: 'end', fill: col, size: 22, weight: 300 });
    /* A body line is a string, or an array of cells laid out at o.cols offsets (SVG collapses spaces,
       so columns must be real positions). Cell colours follow o.cellColor(text, col) when given. */
    const cols = o.cols || [0, 230, 330];
    const body = g(G), lines = (o.body || []).map((t, i) => {
      const yy = y + 84 + i * (o.lh || 21), base = i === 0 ? 'var(--g6)' : 'var(--g5)';
      if (!Array.isArray(t)) return L.text(body, x + 40, yy, t, { fill: base, size: o.fs || 16, weight: 400 });
      const row = g(body); t.forEach((cell, k) => L.text(row, x + 40 + cols[k], yy, cell, { fill: (o.cellColor && o.cellColor(cell, k)) || base, size: o.fs || 16, weight: k ? 500 : 400 })); return row;
    });
    const art = g(G); if (o.draw) o.draw(art, x, y, w, h);
    [back, top, side, bot, title, sub, art, ...lines].forEach((n) => { n.style.opacity = 0; });
    top.style.transformOrigin = `${x}px ${y}px`; top.style.transform = 'scaleX(.05)';
    bot.style.transformOrigin = `${x}px ${y + h}px`; bot.style.transform = 'scaleX(.05)';
    side.style.transformOrigin = `${x}px ${y + 58}px`; side.style.transform = 'scaleY(.05)';
    const show = (n) => { n.style.opacity = ''; n.style.transform = ''; };
    return new Promise((done) => {
      let settled = false;
      const unwatch = watchCancel(o.app, () => { if (settled) return; settled = true; unwatch(); if (!o.sc) sc.clear(); G.remove(); done({ cancelled: true }); });
      const steps = [[40, () => { back.style.opacity = .92; show(top); show(bot); }], [260, () => show(side)], [180, () => { show(title); flick(title, 3); }], [160, () => show(sub)], [220, () => show(art)],
        ...lines.map((t) => [110, () => { show(t); flick(t, 1); }])];
      const t = sc.chain(steps);
      sc.after(t + (o.hold || 9000), () => {
        if (settled) return;
        sc.chain([[0, () => [art, ...lines].forEach((n) => (n.style.opacity = 0))], [250, () => { side.style.transform = 'scaleY(.05)'; side.style.opacity = 0; title.style.opacity = 0; sub.style.opacity = 0; }],
          [260, () => { top.style.transform = 'scaleX(.05)'; bot.style.transform = 'scaleX(.05)'; top.style.opacity = 0; bot.style.opacity = 0; back.style.opacity = 0; }], [650, () => { if (settled) return; settled = true; unwatch(); G.remove(); done(); }]]);
      });
    });
  }
  /* Spotlight: one panel grows toward the centre of attention while its surroundings dim,
     holds, and returns. node is an SVG group; others are dimmed for the duration. */
  function spotlight(node, o = {}) {
    const sc = o.sc || scope(), k = o.scale || 1.35, hold = o.hold || 7000;
    const bb = node.getBBox(), ox = o.ox ?? bb.x + bb.width / 2, oy = o.oy ?? bb.y + bb.height / 2;
    const dx = (o.toX ?? ox) - ox, dy = (o.toY ?? oy) - oy;
    node.style.transformOrigin = `${ox}px ${oy}px`; node.style.transition = 'transform 1.1s cubic-bezier(.5,0,.2,1.08), opacity .6s ease';
    (o.dim || []).forEach((n) => (n.style.opacity = .25));
    /* An optional clip keeps the grown panel inside its own area instead of over the shell. */
    const holder = node.parentNode;
    let clipDefs = null;
    if (o.clip) { const id = 'lcSpotClip' + Math.random().toString(36).slice(2, 7); clipDefs = el('defs', null, holder); const cp = el('clipPath', { id }, clipDefs); el('rect', { x: o.clip[0], y: o.clip[1], width: o.clip[2], height: o.clip[3] }, cp); holder.setAttribute('clip-path', `url(#${id})`); }
    holder.appendChild(node);
    const cleanup = () => { node.style.transform = ''; node.style.transformOrigin = ''; node.style.transition = ''; (o.dim || []).forEach((n) => (n.style.opacity = '')); if (clipDefs) { holder.removeAttribute('clip-path'); clipDefs.remove(); clipDefs = null; } };
    return new Promise((done) => {
      let settled = false;
      const unwatch = watchCancel(o.app, () => { if (settled) return; settled = true; unwatch(); if (!o.sc) sc.clear(); cleanup(); done({ cancelled: true }); });
      sc.after(30, () => { if (!settled) node.style.transform = `translate(${dx}px,${dy}px) scale(${k})`; });
      sc.after(1100 + hold, () => { if (!settled) { node.style.transform = ''; (o.dim || []).forEach((n) => (n.style.opacity = '')); } });
      sc.after(2300 + hold, () => { if (settled) return; settled = true; unwatch(); cleanup(); done(); });
    });
  }

  /* ---------- glow ---------- */
  /* Bloom without an SVG filter: two transparent overlays blur what is beneath them on the GPU
     (backdrop-filter) and screen-blend it back. The crisp page stays underneath, so small text
     keeps its edges, and every page and every text gets the same light. A frame-rate governor
     drops the wide layer, then the tight one, when the machine struggles, and restores them. */
  const glowState = { on: false, layers: [], level: 2, raf: 0 };
  function glow(on) {
    glowState.on = on;
    if (!glowState.layers.length) {
      [['lc-glow-tight', 'blur(3.2px) brightness(1.25) saturate(1.25)', .42], ['lc-glow-wide', 'blur(13px) brightness(1.3) saturate(1.35)', .3]].forEach(([id, f, o]) => {
        const d = document.createElement('div'); d.id = id;
        d.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:50;mix-blend-mode:screen;opacity:${o};-webkit-backdrop-filter:${f};backdrop-filter:${f};transition:opacity .6s ease;display:none`;
        d.dataset.o = o; document.body.appendChild(d); glowState.layers.push(d);
      });
    }
    applyGlow();
    cancelAnimationFrame(glowState.raf);
    if (on && !REDUCED) {
      let n = 0, t0 = performance.now(), low = 0, high = 0;
      const tick = (t) => {
        glowState.raf = requestAnimationFrame(tick); n++;
        if (t - t0 < 1000) return;
        const fps = (n * 1000) / (t - t0); n = 0; t0 = t;
        if (fps < 42) { high = 0; if (++low >= 2 && glowState.level > 0) { glowState.level--; low = 0; applyGlow(); } }
        else if (fps > 56) { low = 0; if (++high >= 4 && glowState.level < 2) { glowState.level++; high = 0; applyGlow(); } }
      };
      glowState.raf = requestAnimationFrame(tick);
    }
  }
  function applyGlow() { glowState.layers.forEach((d, i) => { d.style.display = glowState.on && glowState.level > i ? '' : 'none'; }); }

  Object.assign(L, { core: { layer, gov, governor, popup, spotlight, glow, glowState, scope, ambient, flick, matrix, prepare, release, systems, bindMsd, app, STATES } });
})(window);
