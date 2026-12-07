/* Viewscreen floating panels: 300 x 140 instruments with colour schemes and graph types.
   A module owns three of them. Entering a module slides its panels in with uneven delays;
   leaving cuts them in one frame. */
(function () {
  'use strict';
  const { R, el, g, elbow, rrect, audio, REDUCED } = LCARS;
  const VS = (window.VS = window.VS || {});
  const S = VS.S;
  const $ = (id) => document.getElementById(id);
  const tx = (p, x, y, s, o = {}) => LCARS.text(p, x, y, s, o);

  const SCHEMES = [
    ['#1c435c', '#448099', '#6699cc', '#ad5114', '#ff6600', '#d68854', '#ee5500', '#ff9933', '#ffb700'],
    ['#bb5522', '#ee8844', '#ffaa66', '#0a6a93', '#1aadde', '#3fc0e6', '#37a6d1', '#67caf0', '#ffb700'],
    ['#353f45', '#5f737c', '#8c99a6', '#ad1f14', '#bd1b0f', '#f5493d', '#8c99a6', '#f5493d', '#dfe1e8'],
    ['#265461', '#5b95a5', '#1ad4de', '#2a7193', '#37a6d1', '#67caf0', '#1ad4de', '#5b95a5', '#ffb700'],
    ['#b18342', '#ffcc91', '#ea8808', '#7c5a2c', '#ea8808', '#ffcc91', '#ea8808', '#ffcc91', '#ffffff'],
    ['#485a65', '#92a4af', '#608190', '#34454f', '#608190', '#92a4af', '#92a4af', '#608190', '#ff9933'],
    ['#464870', '#5b64a5', '#5f6ac2', '#6e3a55', '#a5536f', '#d68854', '#5f6ac2', '#a5a9e8', '#ff9933'],
    ['#881100', '#bb5544', '#e22301', '#551000', '#bb5544', '#ff6a4d', '#e22301', '#ff8a70', '#ffffff'],
  ];
  const ALERT_SCHEME = 7;
  const VARS = ['--A1', '--A2', '--A3', '--B1', '--B2', '--B3', '--G0', '--G1', '--G2'];
  function applyScheme(wrap, idx) { SCHEMES[idx].forEach((c, i) => wrap.style.setProperty(VARS[i], c)); wrap.dataset.scheme = idx; }

  const GRAPHS = ['bars', 'trace', 'grid', 'cascade', 'image'];
  const SHAPE_ON = rrect(0, 0, 300, 140, 25, 13, 13, 25), SHAPE_OFF = rrect(70, 56, 160, 28, 14, 8, 8, 14);
  let clipN = 0;
  const all = [];

  function build(cfg) {
    const wrap = document.createElement('div'); wrap.className = 'lp'; wrap.style.display = 'none';
    $('panels').appendChild(wrap);
    applyScheme(wrap, cfg.scheme ?? 0);
    const svg = el('svg', { viewBox: '0 0 300 140', role: 'img', 'aria-label': cfg.title }, wrap);
    const panel = { cfg, wrap, svg, base: cfg.scheme ?? 0, history: [], hist2: [] };
    /* the backdrop morphs from a slim slot to the full shape (CSS d: path()) */
    panel.bg = el('path', { class: 'bgp', d: SHAPE_ON, fill: '#000', opacity: .62 }, svg);
    panel.bg.style.setProperty('d', `path('${SHAPE_OFF}')`);
    const left = g(svg, { class: 'fp fl' }), right = g(svg, { class: 'fp fr' }), mid = g(svg, { class: 'fp' });
    el('path', { class: 'piece', d: elbow({ x: 0, y: 0, w: 92, h: 25, bar: 8, stem: 35, R: 25, r: 12, corner: 'tl' }), fill: 'var(--A2)' }, left);
    el('path', { class: 'piece', d: R.chance(.5) ? 'M95 0H219V8H100L95 3Z' : 'M95 0H150V5H155V0H219V8H95Z', fill: 'var(--A1)' }, mid);
    el('path', { class: 'piece', d: elbow({ x: 222, y: 0, w: 78, h: 25, bar: 8, stem: 7, R: 13, r: 6, corner: 'tr' }), fill: 'var(--A2)' }, right);
    const labels = cfg.labels || ['Func/01', '02-Rcb', 'Cmd.03'];
    [[27, 25, 'var(--A1)'], [54, 29, 'var(--B2)'], [85, 23, 'var(--A1)']].forEach(([y, h, f], i) => {
      const b = g(left, { class: 'sbtn', 'data-act': i, role: 'button', tabindex: 0, 'aria-label': `${cfg.title}: ${['cycle colour', 'change graph', 'close'][i]}` });
      el('rect', { class: 'piece', x: 0, y, width: 35, height: h, fill: f }, b);
      tx(b, 32, y + h - 5, labels[i], { anchor: 'end', fill: '#000', size: 7.2, weight: 500 });
    });
    el('path', { class: 'piece', d: elbow({ x: 0, y: 110, w: 64, h: 30, bar: 15, stem: 35, R: 25, r: 12, corner: 'bl' }), fill: 'var(--A2)' }, left);
    const stack = R.pick([[27, 31, 35, 39], [27, 39, 43, 47], [27, 31, 51, 55]]);
    el('rect', { class: 'piece', x: 293, y: 27, width: 7, height: stack[1] - 27 - 2, fill: 'var(--A1)' }, right);
    el('rect', { class: 'piece', x: 293, y: stack[1], width: 7, height: stack[2] - stack[1] - 2, fill: 'var(--B2)' }, right);
    el('rect', { class: 'piece', x: 293, y: stack[2], width: 7, height: stack[3] - stack[2] - 2, fill: 'var(--A3)' }, right);
    el('rect', { class: 'piece', x: 293, y: stack[3], width: 7, height: 123 - stack[3], fill: 'var(--A1)' }, right);
    el('path', { class: 'piece', d: rrect(66, 125, 234, 15, 0, 0, 13, 0), fill: 'var(--A1)' }, right);
    /* the title is knocked out of the strip with a black cut, as on a real panel */
    const cut = el('rect', { x: 78, y: 125, width: 110, height: 15, fill: '#000' }, right);
    [68, 72].forEach((x) => el('rect', { x, y: 125, width: 2.4, height: 15, fill: 'var(--A3)' }, right));
    const title = tx(right, 82, 137.5, cfg.title, { fill: 'var(--A3)', size: 13.5, weight: 400 });
    el('rect', { x: 250, y: 127, width: 42, height: 11, fill: '#000' }, right);
    tx(right, 290, 135, `LCARS ${R.int(100, 999)}.${R.int(100, 999)}`, { anchor: 'end', fill: 'var(--A2)', size: 5.6, weight: 400 });
    panel.fitTitle = () => { try { cut.setAttribute('width', Math.min(164, title.getComputedTextLength() + 8)); } catch (e) { /* not laid out yet */ } };

    const id = 'clip' + clipN++;
    const cp = el('clipPath', { id }, svg); el('path', { d: rrect(41, 13, 248, 108, 11, 3, 3, 11) }, cp);
    const inner = g(svg, { class: 'fp' });
    el('path', { d: rrect(41, 13, 248, 108, 11, 3, 3, 11), fill: '#010508', opacity: .85 }, inner);
    panel.view = g(inner, { 'clip-path': `url(#${id})`, class: 'gr' });
    svg.appendChild(left); svg.appendChild(mid); svg.appendChild(right);

    svg.addEventListener('click', (e) => { const b = e.target.closest('.sbtn'); if (b) act(panel, +b.dataset.act, b); });
    svg.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const b = e.target.closest('.sbtn'); if (b) { e.preventDefault(); act(panel, +b.dataset.act, b); } });
    let drag = null;
    wrap.addEventListener('pointerdown', (e) => { if (e.target.closest('.sbtn')) return; drag = { dx: e.clientX - wrap.offsetLeft, dy: e.clientY - wrap.offsetTop }; wrap.setPointerCapture(e.pointerId); wrap.classList.add('drag'); });
    wrap.addEventListener('pointermove', (e) => { if (!drag) return; wrap.style.left = Math.max(0, Math.min(innerWidth - wrap.offsetWidth, e.clientX - drag.dx)) + 'px'; wrap.style.top = Math.max(0, Math.min(innerHeight - wrap.offsetHeight, e.clientY - drag.dy)) + 'px'; });
    wrap.addEventListener('pointerup', () => { if (drag) panel.moved = true; drag = null; wrap.classList.remove('drag'); });
    setGraph(panel, cfg.type);
    all.push(panel);
    place(panel);
    return panel;
  }

  /* Positions are written for 1920 x 1080. Safe area: clear of the rulers, scanner and control panel. */
  function place(p) {
    const W2 = innerWidth, H2 = innerHeight, cfg = p.cfg;
    const k = (cfg.scale || 1) * Math.max(.55, Math.min(1, W2 / 1500, H2 / 800));
    const w = 300 * k, h = 140 * k;
    p.wrap.style.width = w + 'px'; p.wrap.style.height = h + 'px';
    let x = p.moved ? p.wrap.offsetLeft : cfg.x < 0 ? W2 - (-cfg.x * k) / (cfg.scale || 1) : cfg.x;
    let y = p.moved ? p.wrap.offsetTop : (cfg.y / 1080) * H2;
    x = Math.max(12, Math.min(W2 - w - 12, x));
    y = Math.max(92, Math.min(H2 - h - 24, y));
    const cp = $('cp').getBoundingClientRect();
    if (x + w > cp.left - 6 && y + h > cp.top - 6) y = Math.max(92, cp.top - h - 8);
    p.wrap.style.left = x + 'px'; p.wrap.style.top = y + 'px';
  }

  /* ---- lifecycle ---- */
  function setIn(p, on) {
    p.wrap.classList.toggle('in', on);
    p.bg.style.setProperty('d', `path('${on ? SHAPE_ON : SHAPE_OFF}')`);
    if (on) p.fitTitle();
  }
  function cutAll(list) { list.forEach((p) => { p.wrap.style.display = 'none'; clearTimeout(p.closeT); p.wrap.classList.remove('in', 'closing'); p.bg.style.setProperty('d', `path('${SHAPE_OFF}')`); }); }
  function showCut(p) { p.wrap.classList.remove('closing'); setIn(p, false); p.wrap.style.display = ''; void p.wrap.offsetWidth; }
  /* Close: scale Y to zero in .6s with a slight overshoot, then come back in. */
  function close(p) {
    p.wrap.classList.add('closing'); p.wrap.classList.remove('in');
    clearTimeout(p.closeT); p.closeT = setTimeout(() => { if (p.wrap.style.display === 'none') return; p.wrap.classList.remove('closing'); setIn(p, true); }, REDUCED ? 0 : 1100);
  }

  function act(p, a, n) {
    LCARS.flick(n); audio.play('press', [1180, 1560]);
    if (a === 0) { p.base = (+p.wrap.dataset.scheme + 1) % (SCHEMES.length - 1); if (!S.alertOn) applyScheme(p.wrap, p.base); VS.log && VS.log(`Scheme ${p.base}`); }
    if (a === 1) { cycle(p); }
    if (a === 2) { close(p); VS.log && VS.log(`Panel ${p.cfg.title} reset`); }
  }
  function cycle(p) { const nx = GRAPHS[(GRAPHS.indexOf(p.type) + 1) % GRAPHS.length]; setGraph(p, nx); VS.log && VS.log(`Graph ${nx}`); }
  function recolour(p, idx) { p.base = idx ?? R.int(0, SCHEMES.length - 2); if (!S.alertOn) applyScheme(p.wrap, p.base); }

  /* ---- graph types: each draws into the 248 x 108 viewport at (41,13) ---- */
  function setGraph(p, type) {
    p.type = type; p.view.replaceChildren(); p.tick = null;
    ({ bars: bars, trace: trace, grid: grid, cascade: cascade, image: image })[type](p);
    if (p.tick) p.tick();
  }
  function axes(v, xLabels) {
    for (let i = 0; i < 6; i++) {
      const y = 21 + i * 17;
      el('rect', { x: 62, y, width: 218, height: .5, fill: 'var(--G1)', opacity: .26 }, v);
      tx(v, 60, y + 2, `//.${R.int(100, 999)}`.slice(0, 5), { anchor: 'end', fill: 'var(--G1)', size: 6, opacity: .55 });
    }
    for (let i = 0; i < 9; i++) el('rect', { x: 62 + i * 27.2, y: 21, width: .5, height: 85, fill: 'var(--G1)', opacity: .14 }, v);
    (xLabels || []).forEach((s, i) => tx(v, 72 + i * 30, 115, s, { fill: 'var(--G1)', size: 6.5, opacity: .55 }));
    el('rect', { x: 62, y: 106, width: 218, height: .8, fill: 'var(--G1)', opacity: .7 }, v);
  }
  /* A panel with a live source plots it as a scrolling history; without one it is texture. */
  function sample(p, N) {
    if (p.cfg.live) { p.history.push(p.cfg.live()); while (p.history.length > N) p.history.shift(); while (p.history.length < N) p.history.unshift(p.history[0] ?? 0); return p.history; }
    return null;
  }
  function bars(p) {
    const v = p.view; axes(v, p.cfg.axis || ['-2', '-1', '+1', '+2', '+5', '', '', '+16']);
    const area = el('path', { fill: 'var(--G0)', opacity: .22 }, v);
    const N = 22, W0 = 218 / N, rects = [];
    for (let i = 0; i < N; i++) rects.push(el('rect', { x: 64 + i * W0, y: 106, width: W0 - 2.4, height: 0, fill: 'var(--G0)', opacity: .85 }, v));
    p.tick = () => {
      const live = sample(p, N), pts = ['M64 106'];
      rects.forEach((b, i) => {
        const h = live ? Math.max(1.5, live[i] * 85) : (R.chance(.65) ? R.range(1, 16) : R.range(14, 72)) * (1 + S.warp * .03);
        b.setAttribute('y', 106 - h); b.setAttribute('height', h);
        b.setAttribute('fill', i === N - 1 && live ? 'var(--G2)' : i % 7 === 3 ? 'var(--G2)' : 'var(--G0)');
        pts.push(`L${64 + i * W0} ${106 - h * .6}`);
      });
      area.setAttribute('d', pts.join('') + `L${64 + N * W0} 106Z`);
    };
  }
  function trace(p) {
    const v = p.view; axes(v, ['t-6', 't-4', 't-2', 'now']);
    const N = 36, lines = [el('path', { fill: 'none', stroke: 'var(--G0)', 'stroke-width': 1.6 }, v), el('path', { fill: 'none', stroke: 'var(--G2)', 'stroke-width': 1, opacity: .8, 'stroke-dasharray': '4 2' }, v)];
    const dot = el('circle', { r: 2.6, fill: 'var(--G2)' }, v);
    p.tick = () => {
      const a = sample(p, N), X = (i) => 64 + (i / (N - 1)) * 216;
      if (!a) { p.hist2.push(R.range(.15, .8)); while (p.hist2.length > N) p.hist2.shift(); while (p.hist2.length < N) p.hist2.unshift(.4); }
      const d1 = a || p.hist2, d2 = d1.map((val, i) => clamp01(val * .6 + .2 + Math.sin(i * .7 + performance.now() / 900) * .12));
      lines[0].setAttribute('d', d1.map((val, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${(106 - val * 80).toFixed(1)}`).join(''));
      lines[1].setAttribute('d', d2.map((val, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${(106 - val * 80).toFixed(1)}`).join(''));
      dot.setAttribute('cx', X(N - 1)); dot.setAttribute('cy', 106 - d1[N - 1] * 80);
    };
  }
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  function grid(p) {
    const v = p.view, cols = 14, rows = 7, cw = 234 / cols, ch = 90 / rows, cells = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) cells.push(el('rect', { x: 48 + c * cw, y: 20 + r * ch, width: cw - 2, height: ch - 2, fill: R.chance(.14) ? 'var(--G1)' : 'var(--G0)', opacity: R.pick([.23, .34, .41, .48, .55]) }, v));
    tx(v, 280, 116, `+${R.int(10, 99)} / ${R.int(100, 999)}`, { anchor: 'end', fill: 'var(--G1)', size: 6.5, opacity: .7 });
    p.tick = () => {
      const hot = p.cfg.live ? Math.round(p.cfg.live() * 28) : 0;
      for (let i = 0; i < 18; i++) { const c = R.pick(cells); c.setAttribute('opacity', R.pick([.08, .23, .34, .41, .48, .55, .9])); c.setAttribute('fill', R.chance(.12) ? 'var(--G2)' : R.chance(.25) ? 'var(--G1)' : 'var(--G0)'); }
      for (let i = 0; i < hot; i++) { const c = R.pick(cells); c.setAttribute('opacity', .9); c.setAttribute('fill', 'var(--G2)'); }
    };
  }
  const PHRASES = ['Warp Factor', 'Field Strength', 'Subspace Echo', 'Lateral Drift', 'Deflector Gain', 'Sensor Sweep', 'Plasma Flux', 'Thermal Bloom'];
  function cascadeRow(p) {
    if (p.cfg.row) return p.cfg.row();
    const C = VS.CONST;
    return `${R.pick(C)} ${R.int(10, 99)} • ${R.chance(.3) ? R.pick(PHRASES) : `${R.pick(C)} ${R.int(10, 99)} ${R.int(10, 99)}`} • ${R.int(10, 99)} ${R.pick(C)} • ${R.int(1000, 9999)}`;
  }
  const LEVELS = [.3, .45, .6, .7, .75, .8, .85, 1, 1];
  function cascade(p) {
    const v = p.view, rows = [];
    for (let i = 0; i < 11; i++) rows.push(tx(v, 48, 24 + i * 9.6, cascadeRow(p), { fill: 'var(--G1)', size: 8, weight: 400, opacity: R.pick(LEVELS) }));
    p.tick = () => {
      for (let i = 0; i < rows.length - 1; i++) { rows[i].textContent = rows[i + 1].textContent; rows[i].setAttribute('opacity', rows[i + 1].getAttribute('opacity')); }
      const last = rows[rows.length - 1]; last.textContent = cascadeRow(p); last.setAttribute('opacity', R.pick(LEVELS));
    };
  }
  /* Decoration image: a procedural gas ridge, generated here rather than loaded. */
  function ridge(seed) {
    const w = 440, h = 240, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), r = LCARS.rng(seed);
    const T = new Float32Array(65536); for (let i = 0; i < 65536; i++) T[i] = r();
    const lat = (i, j) => T[((i & 255) << 8) | (j & 255)], sm = (t) => t * t * (3 - 2 * t);
    const noise = (u, v) => { const i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j); const a0 = lat(i, j) + (lat(i + 1, j) - lat(i, j)) * fu, a1 = lat(i, j + 1) + (lat(i + 1, j + 1) - lat(i, j + 1)) * fu; return a0 + (a1 - a0) * fv; };
    const fbm = (u, v, o) => { let t = 0, a = .5, tot = 0; for (let k = 0; k < o; k++) { t += noise(u, v) * a; tot += a; u = u * 2.03 + 7.1; v = v * 2.03 + 3.3; a *= .5; } return t / tot; };
    const cl = (v) => Math.max(0, Math.min(1, v));
    const ramp = (stops, t) => { t = cl(t) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(t)), k = t - i; return [0, 1, 2].map((n) => stops[i][n] + (stops[i + 1][n] - stops[i][n]) * k); };
    const SKY = [[5, 14, 48], [16, 44, 120], [52, 104, 190], [132, 176, 226]], ROCK = [[250, 208, 158], [214, 132, 78], [150, 76, 42], [78, 38, 26], [24, 12, 12]];
    const img = x.createImageData(w, h), d = img.data;
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const u = px / w, v = py / h, cloud = fbm(u * 4.2 + 3, v * 7 + 9, 5);
      const sky = ramp(SKY, Math.pow(cloud, 1.5) * 1.5 + (v - .35) * .28);
      const line = .46 + (fbm(u * 2.6, 1.7, 5) - .5) * .62 + (u - .5) * .1;
      const edge = v - line - (fbm(u * 13, v * 13, 4) - .5) * .13, n = fbm(u * 7 + 2, v * 11, 6);
      const relief = (fbm(u * 7 + 1.985, v * 11 - .03, 5) - fbm(u * 7 + 2.015, v * 11 + .03, 5)) * 5;
      const rock = ramp(ROCK, edge * 2.1 + (n - .5) * .85 - relief * .18), lit = cl(.8 + relief * .7), mask = cl((edge + .012) / .022), rim = Math.exp(-Math.abs(edge) * 26) * .42, i = (py * w + px) * 4;
      for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, sky[k] * (1 - mask) + rock[k] * lit * mask + rim * [255, 190, 150][k] * (1 - mask * .6));
      d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c.toDataURL('image/jpeg', .9);
  }
  function image(p) {
    const v = p.view;
    el('image', { href: p.cfg.image ? p.cfg.image() : ridge(R.int(1, 99999)), x: 100, y: 19, width: 182, height: 98, preserveAspectRatio: 'xMidYMid slice' }, v);
    for (let i = 0; i < 3; i++) {
      const x0 = R.range(104, 276), y0 = R.range(22, 112);
      const d = R.chance(.5) ? `M${x0} ${y0}L${R.range(104, 278)} ${y0}` : `M${x0} 19V117`;
      const o = el('path', { d, fill: 'none', stroke: R.pick(['var(--G1)', 'var(--G2)', 'var(--A3)']), 'stroke-width': R.pick([.5, .5, 1, 1, 2]), 'stroke-dasharray': R.pick(['15 4 5 1', '6 3', '2 3', '30 6']), opacity: R.range(.15, .4).toFixed(2), class: 'ov' }, v);
      o.style.animationDelay = `-${R.range(0, 8).toFixed(2)}s`;
    }
    p.caption = tx(v, 280, 113, p.cfg.caption || 'Survey', { anchor: 'end', fill: '#ffcf9e', size: 9, weight: 400, opacity: .9 });
    const rows = [];
    for (let i = 0; i < 6; i++) {
      const y = 21 + i * 16;
      el('path', { d: `M56 ${y}A5.5 5.5 0 0 0 56 ${y + 11}Z`, fill: 'none', stroke: 'var(--G1)', 'stroke-width': 1 }, v);
      if (i % 3 !== 2) el('rect', { x: 58, y, width: 5, height: 11, fill: 'none', stroke: 'var(--G1)', 'stroke-width': 1 }, v);
      rows.push(tx(v, 86, y + 9.5, `${R.int(10, 99)}/${R.int(1, 9)}`, { anchor: 'end', fill: 'var(--A3)', size: 11, weight: 400 }));
      el('path', { d: `M90 ${y}A5.5 5.5 0 0 1 90 ${y + 11}Z`, fill: 'none', stroke: 'var(--G1)', 'stroke-width': 1 }, v);
    }
    p.tick = () => { R.pick(rows).textContent = `${R.int(10, 99)}/${R.int(1, 9)}`; };
  }

  VS.panels = { all, build, place, setIn, cutAll, showCut, close, cycle, recolour, applyScheme, setGraph, SCHEMES, ALERT_SCHEME, GRAPHS };
})();
