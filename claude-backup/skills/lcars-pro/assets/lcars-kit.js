/* lcars-kit.js: small, dependency-free helpers shared by every LCARS dialect.
   Everything draws into one fixed-coordinate SVG that scales to fit, because
   these interfaces are composed like posters, not reflowed like documents. */
(function (global) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const REDUCED = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- randomness: seeded so a layout can be reproduced ---------- */
  function rng(seed) {
    let s = seed >>> 0 || 1;
    const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    r.range = (a, b) => a + r() * (b - a);
    r.chance = (p) => r() < p;
    return r;
  }
  const R = rng((Date.now() ^ 0x5f3759df) >>> 0);

  /* ---------- svg basics ---------- */
  function el(tag, attrs, parent, text) {
    const n = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) { if (attrs[k] != null) n.setAttribute(k, attrs[k]); }
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  /* A stage is a fixed-size svg, letterboxed on black. */
  function stage(w, h, parent) {
    const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, width: '100%', height: '100%', preserveAspectRatio: 'xMidYMid meet', class: 'lcars-stage' }, parent || document.body);
    svg.w = w; svg.h = h; watchFit(svg);
    return svg;
  }
  const g = (parent, attrs) => el('g', attrs, parent);

  /* ---------- geometry ---------- */
  /* An elbow: a bar and a stem meeting at one big outer curve and one smaller
     inner curve. corner names the outer corner. The two radii are deliberately
     not concentric (outer = 2 x inner reads as machined, concentric as cartoon). */
  function elbow({ x, y, w, h, bar, stem, R: ro = 60, r: ri = 30, corner = 'tl' }) {
    const fx = corner[1] === 'r', fy = corner[0] === 'b';
    const X = (v) => (fx ? 2 * x + w - v : v), Y = (v) => (fy ? 2 * y + h - v : v);
    const sOut = fx !== fy ? 0 : 1, sIn = fx !== fy ? 1 : 0;
    return `M${X(x + ro)} ${Y(y)}H${X(x + w)}V${Y(y + bar)}H${X(x + stem + ri)}A${ri} ${ri} 0 0 ${sIn} ${X(x + stem)} ${Y(y + bar + ri)}V${Y(y + h)}H${X(x)}V${Y(y + ro)}A${ro} ${ro} 0 0 ${sOut} ${X(x + ro)} ${Y(y)}Z`;
  }
  /* Rectangle with independently rounded corners (tl, tr, br, bl). */
  function rrect(x, y, w, h, tl = 0, tr = 0, br = 0, bl = 0) {
    return `M${x + tl} ${y}H${x + w - tr}${tr ? `A${tr} ${tr} 0 0 1 ${x + w} ${y + tr}` : ''}V${y + h - br}${br ? `A${br} ${br} 0 0 1 ${x + w - br} ${y + h}` : ''}H${x + bl}${bl ? `A${bl} ${bl} 0 0 1 ${x} ${y + h - bl}` : ''}V${y + tl}${tl ? `A${tl} ${tl} 0 0 1 ${x + tl} ${y}` : ''}Z`;
  }
  const polar = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  /* Annular sector, angles in radians. */
  function sector(cx, cy, r0, r1, a0, a1) {
    const [x0, y0] = polar(cx, cy, r1, a0), [x1, y1] = polar(cx, cy, r1, a1), [x2, y2] = polar(cx, cy, r0, a1), [x3, y3] = polar(cx, cy, r0, a0);
    const big = a1 - a0 > Math.PI ? 1 : 0;
    return `M${x0} ${y0}A${r1} ${r1} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
  }

  /* ---------- filler data ---------- */
  /* Decorative numbers look real only when formats vary. Never use these for
     values the reader will take as real. */
  const FMT = {
    pair: () => `${R.int(10, 99)}-${R.int(100, 999)}`,
    int: () => String(R.int(10, 99999)),
    ratio: () => `${R.int(100, 999)} / ${R.int(10, 99)}`,
    dec: () => `${R.int(10, 99)}.${R.int(100, 999)}`,
    code: () => `${String.fromCharCode(65 + R.int(0, 25))}${String.fromCharCode(65 + R.int(0, 25))}-${R.int(1000, 9999)}`,
    bullet: () => `${R.int(100, 999)} • ${R.int(10000, 99999)}`,
    tag: () => `:: ${String.fromCharCode(65 + R.int(0, 25))}${R.int(0, 9)}`,
    word: () => R.pick(['DELTA', 'SIGMA', 'RELAY', 'SHUNT', 'NODE', 'CYCLE', 'PHASE', 'TRACE', 'BLOCK', 'PORT']),
  };
  const filler = (k) => (k ? FMT[k]() : FMT[R.pick(['pair', 'pair', 'pair', 'int', 'code', 'dec'])]());

  /* ---------- text and blocks ---------- */
  function text(parent, x, y, str, o = {}) {
    return el('text', { x, y, class: o.class || 't', 'text-anchor': o.anchor || 'start', fill: o.fill, 'font-size': o.size, 'font-weight': o.weight, 'letter-spacing': o.ls, opacity: o.opacity, style: o.style }, parent, str);
  }
  /* The base unit of a console: flat rect, dark right-aligned label. cap: 'start' | 'end' | 'both' rounds the named end(s) into a
     half pill (radius capR, default half the height) and leaves the other end square, which is the LCARS bar button; a run of them
     shares one straight edge and reads as a single rail. Capped blocks are drawn as a path, but G.rect still takes fill and stroke
     like the rect. */
  function block(parent, x, y, w, h, o = {}) {
    const G = g(parent, { class: 'blk' + (o.btn ? ' btn' : ''), 'data-id': o.id });
    if (o.btn) { G.setAttribute('role', 'button'); G.setAttribute('tabindex', '0'); G.setAttribute('aria-label', o.label || o.id || 'button'); }
    const cr = o.capR ?? h / 2, ca = o.cap === 'start' || o.cap === 'both' ? cr : 0, cb = o.cap === 'end' || o.cap === 'both' ? cr : 0;
    const rect = o.cap
      ? el('path', { d: rrect(x, y, w, h, ca, cb, cb, ca), fill: o.fill || 'var(--g3)' }, G)
      : el('rect', { x, y, width: w, height: h, fill: o.fill || 'var(--g3)', rx: o.rx || 0 }, G);
    G.rect = rect;
    if (o.dot) el('rect', { x: x + 4, y: y + 5, width: 5, height: 5, fill: o.dot === true ? '#000' : o.dot }, G);
    if (o.label != null) {
      const a = o.align || 'end';
      const tx = a === 'end' ? x + w - (o.inset ?? 9) : a === 'middle' ? x + w / 2 : x + (o.inset ?? 9);
      G.label = text(G, tx, y + h / 2 + (o.size || 18) * 0.36, o.label, { anchor: a, fill: o.color || '#000', size: o.size || 18, weight: o.weight || 600, ls: o.ls || '.02em' });
      /* Room for the label: block width minus insets, minus the command dot when present. */
      G.label.fitWidth = w - (o.inset ?? 9) - (o.dot ? 13 : 5);
      fitLater(G.label);
    }
    return G;
  }
  /* Labels must never run into the command dot or out of their block. Once fonts are ready,
     any label wider than its room is condensed (glyphs narrowed, never clipped). Labels that
     change later call LCARS.fit(label) again. */
  const pending = new Set();
  function fit(t) {
    if (!t || !t.fitWidth || !t.isConnected) return;
    t.removeAttribute('textLength'); t.removeAttribute('lengthAdjust');
    let wd = 0; try { wd = t.getComputedTextLength(); } catch (e) { return; }
    if (wd > t.fitWidth) { t.setAttribute('textLength', t.fitWidth.toFixed(1)); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
  }
  function fitLater(t) {
    pending.add(t);
    if (pending.size === 1) (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(() => { pending.forEach(fit); pending.clear(); }));
  }
  /* Re-fit when a label's text changes. */
  const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver((list) => list.forEach((m) => { const t = m.target.nodeType === 3 ? m.target.parentNode : m.target; if (t && t.fitWidth) fit(t); })) : null;
  const watchFit = (root) => mo && mo.observe(root, { characterData: true, childList: true, subtree: true });

  /* A framed panel in the LCARS manner, instead of a 1 px rectangle: a heavy header bar whose far end is a pill, the title
     knocked out of it, joined by an elbow to a stem down one side; thin rules close the other two sides; notches are cut
     into the bar and the stem. corner 'tl' puts the elbow and stem on the left, 'tr' on the right. tone is 'gray' (default),
     'cyan', 'hot' (one concentrated accent) or 'dim'. Returns { g, x, y, w, h }: the interior rectangle, where content goes. */
  function panel(parent, x, y, w, h, o = {}) {
    const corner = o.corner === 'tr' ? 'tr' : 'tl', bar = o.bar || 22, stem = o.stem || 10, R = o.R || 22, r = o.r || 10, cap = bar / 2;
    const tone = { gray: 'var(--g3)', cyan: 'var(--c2)', hot: 'var(--o3)', dim: 'var(--g2)' }[o.tone || 'gray'] || 'var(--g3)';
    const G = g(parent, { class: 'lc-panel' });
    const iw = w - stem - 3, ih = h - bar - 3, ix = corner === 'tl' ? x + stem + 3 : x, iy = y + bar + 3;
    el('rect', { x: ix, y: iy, width: iw, height: ih, rx: 7, fill: o.fill || '#04080e', 'fill-opacity': o.fill ? 1 : .7 }, G);   // soft corners and a translucent well: the panel must not read as a box
    /* The frame is drawn once for the elbow on the left and mirrored for the right. */
    const F = g(G, corner === 'tr' ? { transform: `translate(${2 * x + w} 0) scale(-1 1)` } : {});
    el('path', { d: `M${x + R} ${y}H${x + w - cap}A${cap} ${cap} 0 0 1 ${x + w - cap} ${y + bar}H${x + stem + r}A${r} ${r} 0 0 0 ${x + stem} ${y + bar + r}V${y + h}H${x}V${y + R}A${R} ${R} 0 0 1 ${x + R} ${y}Z`, fill: tone }, F);
    el('path', { d: `M${x + w - 1} ${y + bar + cap + 4}V${y + h - 1}H${x + stem + r + 6}`, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 1.6, opacity: .75 }, F);
    el('rect', { x: x + w * (corner === 'tr' ? .24 : .72), y: y - 1, width: 4, height: bar + 2, fill: '#000' }, F);   // the notch sits at the far end from the title in both orientations
    el('rect', { x: x - 1, y: y + h * .6, width: stem + 2, height: 4, fill: '#000' }, F);
    el('rect', { x: x + stem + r + 6, y: y + h - 3, width: 5, height: 4, fill: tone }, F);
    const tl = corner === 'tl', ink = o.tone === 'dim' ? 'var(--g5)' : '#000';   /* dark text on the light bars, light text on the dim bar */
    if (o.title) text(G, tl ? x + R + 6 : x + cap + 10, y + bar * .72, o.title, { size: bar * .62, weight: 600, fill: ink, ls: '.04em' });
    if (o.tag) text(G, tl ? x + w - cap - 8 : x + w - R - 6, y + bar * .72, o.tag, { anchor: 'end', size: bar * .5, weight: 500, fill: ink, opacity: .75, ls: '.06em' });
    return { g: G, x: ix, y: iy, w: iw, h: ih };
  }

  /* Half-capsule or full capsule label. */
  function pill(parent, x, y, w, h, o = {}) {
    const G = g(parent, { class: 'blk' + (o.btn ? ' btn' : ''), 'data-id': o.id });
    if (o.btn) { G.setAttribute('role', 'button'); G.setAttribute('tabindex', '0'); G.setAttribute('aria-label', o.label || o.id || 'button'); }
    el('rect', { x, y, width: w, height: h, rx: h / 2, fill: o.fill || 'var(--g2)', stroke: o.stroke, 'stroke-width': o.sw }, G);
    if (o.label) G.label = text(G, o.align === 'start' ? x + h / 2 : o.align === 'end' ? x + w - h / 2 : x + w / 2, y + h / 2 + (o.size || 14) * 0.36, o.label, { anchor: o.align || 'middle', fill: o.color || '#000', size: o.size || 14, weight: 600, ls: '.02em' });
    return G;
  }

  /* ---------- living details ---------- */
  /* Ambient clock. Hundreds of decorative loops on independent CSS timelines mean something
     changes on almost every frame, so the browser repaints the stage every frame. Instead, every
     ambient element is a small state machine on ONE 100 ms clock: each tick changes only the
     elements that are due, so ambient motion costs at most ten repaints a second and nothing in
     between. Entries: { node, states: [values], durs: [ms], prop: 'opacity' | 'transform' }. */
  const amb = { list: [], timer: 0, tick: 100 };
  amb.add = (node, states, durs, prop = 'opacity') => {
    if (REDUCED || !node) return;
    /* Ambient changes are instant: a fade would turn each step into 0.6 s of per-frame work. */
    node.style.transition = 'none';
    const e = { node, states, durs, prop, i: Math.floor(R() * states.length) };
    e.next = performance.now() + R() * durs[e.i];
    /* One entry per node and property: a later call (core.ambient.lights over LCARS.lights' default) replaces the earlier one. */
    amb.remove(node, prop);
    amb.list.push(e);
    if (!amb.timer) amb.timer = setInterval(() => {
      if (document.hidden) return;
      const now = performance.now();
      for (let j = amb.list.length - 1; j >= 0; j--) {
        const x = amb.list[j];
        if (!x.node.isConnected) { amb.list.splice(j, 1); continue; }
        if (now < x.next) continue;
        x.i = (x.i + 1) % x.states.length; x.next = now + x.durs[x.i];
        if (x.prop === 'opacity') x.node.style.opacity = x.states[x.i]; else x.node.style.transform = x.states[x.i];
      }
    }, amb.tick);
  };
  amb.remove = (node, prop = 'opacity') => { for (let j = amb.list.length - 1; j >= 0; j--) if (amb.list[j].node === node && amb.list[j].prop === prop) amb.list.splice(j, 1); };
  /* A light with the classic four-state cycle over d ms: on, dim, nearly off, on. */
  amb.light = (node, d) => amb.add(node, [1, .35, .08, 1], [.34, .24, .18, .24].map((f) => f * d));

  /* Rows of tiny lights in irregular clusters. */
  function lights(parent, x, y, count, o = {}) {
    const G = g(parent, { class: 'lights' });
    const pitch = o.pitch || 13, rr = o.r || 4;
    let cx = x;
    for (let i = 0; i < count; i++) {
      const c = el('circle', { cx, cy: y, r: rr, fill: o.fill || 'var(--g6)' }, G);
      amb.light(c, R.range(1200, o.slow ? 9000 : 3000));
      cx += pitch + (R.chance(0.22) ? pitch * R.range(0.4, 1.3) : 0);
    }
    return G;
  }
  /* Vertical ruler: tick scale, rail, thumb, side status segments. */
  function gaugeV(parent, x, y, h, o = {}) {
    const G = g(parent, { class: 'gaugeV' }); const n = 11;
    const step = (h - 8) / (n - 1), rulerX = x + 42, H = h;
    el('path', { d: `M${x + 30} ${y - 22}H${rulerX}V${y + H + 22}H${x + 30}`, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 3 }, G);
    for (let i = 0; i < n; i++) {
      const ty = y + 4 + step * i;
      el('rect', { x: rulerX + 2, y: ty - 0.5, width: 10, height: 1.2, fill: 'var(--g4)' }, G);
      if (i < n - 1) for (let j = 1; j < 5; j++) el('rect', { x: rulerX + 2, y: ty + (step * j) / 5, width: 5, height: 0.8, fill: 'var(--g3)' }, G);
      text(G, rulerX + 16, ty + 5, String((n - 1 - i) * 10).padStart(2, '0'), { fill: 'var(--g4)', size: 14, weight: 400 });
    }
    let v = o.value ?? R.range(0.3, 0.8); const railX = x + 20, railTop = y, railH = H;
    el('rect', { x: railX, y: railTop, width: 8, height: railH, fill: 'var(--c1)', opacity: 0.6 }, G);
    const fill = el('rect', { x: railX, y: railTop, width: 8, height: railH, fill: 'var(--c3)' }, G);
    const thumb = el('ellipse', { cx: railX + 4, cy: y, rx: 18, ry: 6.5, fill: 'var(--g5)', stroke: '#000', 'stroke-width': 1 }, G);
    /* Status segments beside the rail: red, salmon and cyan slivers. */
    let sy = y + 6;
    while (sy < y + H - 30) { const sh = R.int(14, 44); el('rect', { x: railX + 11, y: sy, width: 3.5, height: sh, fill: R.pick(['var(--o1)', 'var(--o3)', 'var(--c3)', 'var(--g3)']), opacity: 0.85 }, G); sy += sh + R.int(4, 26); }
    el('rect', { x: x, y: y - 20, width: 12, height: 12, fill: R.pick(['var(--o2)', 'var(--c3)']) }, G);
    el('rect', { x: x, y: y + H + 4, width: 12, height: 12, fill: R.pick(['var(--c2)', 'var(--g2)']) }, G);
    const top = text(G, x + 84, y - 8, FMT.int().slice(0, 4), { anchor: 'end', fill: 'var(--g5)', size: 19, weight: 400 });
    const bot = text(G, x + 84, y + H + 25, FMT.int().slice(0, 4), { anchor: 'end', fill: 'var(--g5)', size: 19, weight: 400 });
    G.set = (nv, instant) => {
      v = Math.max(0, Math.min(1, nv));
      const py = y + (1 - v) * H;
      ease([thumb, fill], instant);
      thumb.style.cy = `${py}px`; fill.style.y = `${py}px`; fill.style.height = `${v * H}px`;
    };
    G.set(v, true); G.top = top; G.bot = bot;
    return G;
  }
  /* Horizontal instrument: name tab, three ruled sections, sliding thumb. */
  function gaugeH(parent, x, y, w, o = {}) {
    const G = g(parent, { class: 'gaugeH' }); const h = 26, tab = 76;
    el('rect', { x, y, width: tab, height: h, fill: 'var(--g2)' }, G);
    text(G, x + tab - 6, y + h / 2 + 5, o.label || FMT.word(), { anchor: 'end', fill: 'var(--g4)', size: 14, weight: 600 });
    const secs = [0.33, 0.35, 0.32]; let sx = x + tab + 2; const tw = w - tab - 2;
    for (const f of secs) {
      const sw = tw * f - 3;
      el('rect', { x: sx, y, width: sw, height: 4, fill: 'var(--g2)' }, G);
      for (let i = 0; i <= 40; i++) { const tx = sx + (sw * i) / 40; el('rect', { x: tx, y: y + 4, width: 0.8, height: i % 10 === 0 ? 9 : i % 5 === 0 ? 7 : 4, fill: 'var(--g3)' }, G); }
      sx += sw + 3;
    }
    const col = o.fill || 'var(--c3)'; const barY = y + 13;
    el('rect', { x: x + tab + 2, y: barY, width: tw - 3, height: 4, fill: '#000' }, G);
    const bar = el('rect', { x: x + tab + 2, y: barY, width: 10, height: 4, fill: col }, G);
    const th = el('ellipse', { cx: x, cy: barY + 2, rx: 3.5, ry: 8, fill: 'var(--g5)' }, G);
    G.set = (v, instant) => { const bw = (tw - 6) * v; ease([bar, th], instant); bar.style.width = `${bw}px`; th.style.cx = `${x + tab + 2 + bw}px`; };
    G.set(o.value ?? R.range(0.1, 0.8), true);
    return G;
  }
  /* Instrument bar: label tab with a bracket track and a floating range. */
  function trackBar(parent, x, y, w, o = {}) {
    const G = g(parent, { class: 'track' }); const col = o.col || 'var(--g3)'; const tab = 76, h = 26;
    el('rect', { x, y, width: tab, height: h, fill: col }, G);
    text(G, x + 8, y + h / 2 + 5, o.label || `UNIT ${R.int(10, 99)}`, { fill: '#000', size: 14, weight: 600 });
    const secs = [0.27, 0.11, 0.42]; let sx = x + tab;
    for (const f of secs) { const sw = (w - tab) * f; el('rect', { x: sx, y, width: sw - 4, height: 5, fill: col }, G); el('rect', { x: sx + sw - 13, y: y + 1, width: 3, height: 3, fill: '#000' }, G); el('rect', { x: sx + sw - 8, y: y + 1, width: 3, height: 3, fill: '#000' }, G); sx += sw; }
    const trackY = y + 13, trackW = (w - tab) * 0.8;
    el('rect', { x: x + tab + trackW * 0.2, y: trackY, width: trackW * 0.8, height: 13, fill: 'var(--g1)' }, G);
    const a = el('rect', { x: x + tab + trackW * 0.4, y: trackY, width: trackW * 0.34, height: 13, fill: 'var(--c1)' }, G);
    const b = el('rect', { x: x + tab + trackW * 0.46, y: trackY, width: trackW * 0.2, height: 13, fill: 'var(--c2)' }, G);
    G.drift = () => { const s = R.range(0.22, 0.6), wid = R.range(0.12, 0.3); ease([a, b]); a.style.x = `${x + tab + trackW * s}px`; a.style.width = `${trackW * (wid + 0.1)}px`; b.style.x = `${x + tab + trackW * (s + 0.04)}px`; b.style.width = `${trackW * wid}px`; };
    return G;
  }
  /* Instruments never jump: geometry moves on an ease-in-out with a little overshoot, and each
     move gets a slightly different duration so neighbouring needles don't travel in lockstep. */
  const EASES = ['cubic-bezier(.65,0,.25,1)', 'cubic-bezier(.5,0,.2,1.12)', 'cubic-bezier(.7,0,.3,1)'];
  function ease(nodes, instant) {
    const d = instant ? 0 : R.range(0.7, 1.4).toFixed(2), e = R.pick(EASES);
    nodes.forEach((n) => { n.style.transition = instant ? 'none' : ['cx', 'cy', 'x', 'y', 'width', 'height'].map((p) => `${p} ${d}s ${e}`).join(','); });
  }
  /* Elbowed leader from a block to a target, with square corner. */
  const leader = (parent, pts, o = {}) => el('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: o.stroke || 'var(--c1)', 'stroke-width': o.sw || 3, class: o.class }, parent);

  /* ---------- behaviour ---------- */
  const timers = [];
  const every = (ms, fn) => { if (REDUCED) return; const t = setInterval(fn, ms); timers.push(t); return t; };
  /* Boot: reveal children one group at a time on a stepped clock, never a fade. */
  function boot(groups, o = {}) {
    const gap = REDUCED ? 0 : (o.gap ?? 55);
    groups.forEach((n, i) => { n.style.visibility = 'hidden'; setTimeout(() => { n.style.visibility = ''; }, (o.delay || 0) + i * gap); });
    return (o.delay || 0) + groups.length * gap;
  }
  /* Keep keyboard parity for every svg button. */
  function wireButtons(root, handler) {
    root.addEventListener('click', (e) => { const b = e.target.closest('.btn'); if (b) { flick(b); handler(b.getAttribute('data-id'), b); } });
    root.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const b = e.target.closest('.btn'); if (b) { e.preventDefault(); flick(b); handler(b.getAttribute('data-id'), b); } });
  }
  function flick(n) { n.classList.remove('flick'); void n.getBoundingClientRect(); n.classList.add('flick'); }

  /* Synthesised console chirps: original tones, no sampled audio. Off until the user opts in. */
  const audio = { ctx: null, on: false };
  audio.toggle = () => { audio.on = !audio.on; if (audio.on && !audio.ctx) audio.ctx = new (global.AudioContext || global.webkitAudioContext)(); return audio.on; };
  /* Optional sound pack: audio.load({ press: 'sounds/press.mp3', alert: 'sounds/alert.mp3' }).
     Files stay on the user's machine and are never bundled; a missing or failed
     file simply falls back to the synthesised tone. */
  const samples = {};
  audio.load = (map) => { for (const k in map) { const a = new Audio(map[k]); a.preload = 'auto'; a.onerror = () => { delete samples[k]; }; samples[k] = a; } };
  audio.play = (name, seq, len, vol) => {
    if (!audio.on) return;
    const s = samples[name];
    if (s) { const c = s.cloneNode(); c.volume = 0.6; c.play().catch(() => (audio.synth || audio.chirp)(seq, len, vol)); } else (audio.synth || audio.chirp)(seq, len, vol);
  };
  audio.chirp = (seq = [1180, 1560], len = 0.055, vol = 0.05) => {
    if (!audio.on || !audio.ctx) return; const c = audio.ctx; let t = c.currentTime;
    for (const f of seq) { const o = c.createOscillator(), a = c.createGain(); o.type = 'sine'; o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(a).connect(c.destination); o.start(t); o.stop(t + len + 0.01); t += len * 0.9; }
  };

  global.LCARS = { amb, ease, fit, NS, REDUCED, rng, R, el, g, stage, elbow, rrect, polar, sector, FMT, filler, text, block, panel, pill, lights, gaugeV, gaugeH, trackBar, leader, every, boot, wireButtons, flick, audio };
})(window);
