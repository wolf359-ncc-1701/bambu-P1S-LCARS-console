/* Cartography module: Stellar Cartography.
   A framed star chart (grid, procedural stars, sectors, a nebula, range rings, a plotted course)
   with a loading card, a staged build, an auto-nav that pans the view along the course, a
   selected-system readout and a graph driven by the selection and the overlay mode. */
(function () {
  'use strict';
  const { el, g, text, block, rrect, elbow } = LCARS;
  const core = LCARS.core;

  /* ---------- geometry of the module ---------- */
  const W = 2400, H = 1250;                                  /* chart world, in chart units */
  const VX = 250, VY = 172, VW = 1200, VH = 628;             /* viewer */
  const VCX = VX + VW / 2, VCY = VY + VH / 2;
  const SPEED = 28, TSCALE = 90, LY = 0.04;                  /* units/s, sim seconds per travel second, ly per unit */
  const ZMIN = 0.5;
  const pad = (n, l = 2) => String(Math.round(n)).padStart(l, '0');
  const hms = (s) => { s = Math.max(0, Math.round(s)); return `${pad(s / 3600 | 0)}:${pad((s % 3600) / 60 | 0)}:${pad(s % 60)}`; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- original catalogue ---------- */
  const SPEC = { O: '#93E1FF', B: '#67CAF0', A: '#DFE1E8', F: '#FFFFFF', G: '#FAE3C7', K: '#FCC59D', M: '#FF977B' };
  const NAMED = [
    ['Calder\'s Landing', 240, 1030, 'K1 V'], ['Veyra', 600, 800, 'G2 V'], ['Ombra Reach', 980, 930, 'M3 V'],
    ['Kethrim', 1230, 640, 'F5 IV'], ['Tessaly', 1000, 380, 'A2 V'], ['Sorrel\'s Gate', 1560, 520, 'K5 III'],
    ['Quillon', 1830, 860, 'B8 V'], ['Marrowfen', 1960, 330, 'M0 V'], ['Teth-Aru', 2230, 640, 'G8 V'],
    ['Ysolde', 520, 300, 'F2 V'], ['Brannoch', 1450, 1090, 'K0 IV'],
  ];
  const STATUS = [['Charted', 'var(--c4)'], ['Surveyed', 'var(--c3)'], ['Restricted', 'var(--o3)'], ['Charted', 'var(--c4)']];
  const COURSE = [0, 1, 2, 3, 5, 7, 8];                       /* indices into NAMED */
  const MODES = [
    { name: 'Navigation', short: 'Nav', graph: 'Orbital Mass Index', kind: 'bars' },
    { name: 'Stellar Density', short: 'Density', graph: 'Luminosity Cycle', kind: 'line' },
    { name: 'Subspace Flux', short: 'Flux', graph: 'Flux By Band', kind: 'bars' },
  ];
  const LOAD_MSG = ['Opening catalog', 'Indexing sector grid', 'Resolving stellar objects', 'Reading nebula survey', 'Merging course data', 'Plotting chart', 'Chart ready'];

  const S = { ready: false, nav: false, grid: true, warp: true, mode: 0, sel: 1, prog: 30, acked: 0, hold: 0, overview: false, loading: false, raf: 0, last: 0, cam: { x: 640, y: 880, z: 1 }, tgt: { x: 640, y: 880 }, zt: 1, k: 0, hd: null, dirty: true };
  let UI = null;      /* nodes, created in build */
  let PATH = null;    /* sampled course */

  /* ---------- procedural content (deterministic) ---------- */
  /* Draws once into an offscreen canvas and returns an SVG <image> covering the chart world.
     scale is bitmap pixels per chart unit. */
  function bitmap(w, h, scale, draw) {
    const cv = document.createElement('canvas'); cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
    const c = cv.getContext('2d'); c.scale(scale, scale); draw(c);
    return LCARS.el('image', { href: cv.toDataURL('image/png'), x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none' });
  }
  function makeStars() {
    const r = LCARS.rng(0xC47A1);
    const centers = Array.from({ length: 16 }, () => [r.range(80, W - 80), r.range(80, H - 80), r.range(60, 190)]);
    const list = [];
    const gauss = () => (r() + r() + r() + r() - 2) * 1.2;
    const pickClass = () => { const v = r(); return v < .36 ? 'M' : v < .58 ? 'K' : v < .74 ? 'G' : v < .85 ? 'F' : v < .94 ? 'A' : v < .985 ? 'B' : 'O'; };
    for (let i = 0; i < 1500; i++) {
      let x, y;
      if (r() < .42) { const c = r.pick(centers); x = c[0] + gauss() * c[2]; y = c[1] + gauss() * c[2] * .8; } else { x = r.range(0, W); y = r.range(0, H); }
      if (x < 4 || x > W - 4 || y < 4 || y > H - 4) continue;
      const cls = pickClass(), big = cls === 'B' || cls === 'O' ? 1.5 : cls === 'A' || cls === 'F' ? 1.15 : 1;
      list.push({ x, y, cls, r: (0.8 + Math.pow(r(), 2.8) * 2.2) * big, wave: r.int(0, 5) });
    }
    return list;
  }
  function makeSystems() {
    const r = LCARS.rng(0x5EC70);
    return NAMED.map(([name, x, y, cls], i) => {
      const n = r.int(4, 8), orb = Array.from({ length: n }, (_, k) => clamp(.12 + r() * .55 + (k > 4 ? .15 : 0) + (k === 2 ? .2 : 0), .06, 1));
      const lum = Array.from({ length: 24 }, (_, k) => clamp(.5 + .26 * Math.sin(k / 3.4 + i) + .1 * Math.sin(k * 1.7 + i * 2) + (r() - .5) * .12, .08, .98));
      const flux = Array.from({ length: 12 }, () => clamp(.1 + r() * .85, .05, 1));
      const st = STATUS[i % STATUS.length];
      return { name, x, y, cls, n, orb, lum, flux, code: `SC-${4000 + r.int(0, 899)}`, pop: i === 0 ? '4.2 M' : i % 3 === 0 ? '310 K' : i % 4 === 1 ? '12 K' : 'None', status: st[0], stc: st[1], gx: (300 + x / 10) | 0, gy: (90 + y / 10) | 0 };
    });
  }
  function samplePath(pts) {
    const out = [], cum = [0], seg = 40, idx = [];
    const P = (i) => pts[clamp(i, 0, pts.length - 1)];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      for (let k = 0; k < seg; k++) {
        const t = k / seg, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
      }
    }
    out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
    for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y));
    for (let i = 0; i < pts.length; i++) idx.push(cum[i * seg]);
    return { pts: out, cum, wp: idx, L: cum[cum.length - 1] };
  }
  function pointAt(d) {
    d = clamp(d, 0, PATH.L); const c = PATH.cum; let lo = 0, hi = c.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= d) lo = m; else hi = m; }
    const a = PATH.pts[lo], b = PATH.pts[hi], f = (d - c[lo]) / Math.max(1e-6, c[hi] - c[lo]);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }

  const css = `
  @keyframes cartoPing { from { transform: scale(.2); opacity: .9 } to { transform: scale(1); opacity: 0 } }
  .carto-ping { animation: cartoPing 1.6s ease-out 1 forwards; transform-box: fill-box; transform-origin: center; }
  .carto-sel { animation: lcBlinkLoop 1.2s steps(2) infinite; }
  `;

  const mod = {
    id: 'cartography', label: 'Stlr-Crtg', title: 'Stellar Cartography', frame: 'standard',

    build(layer) {
      if (!document.getElementById('lc-carto-css')) { const s = document.createElement('style'); s.id = 'lc-carto-css'; s.textContent = css; document.head.appendChild(s); }
      const SYSTEMS = (this.systems = makeSystems());
      const stars = makeStars();
      PATH = samplePath(COURSE.map((i) => ({ x: SYSTEMS[i].x, y: SYSTEMS[i].y })));
      const U = (UI = { lines: [], waves: [], sysG: [], sysK: [], wpG: [], hudRows: [], bpool: [] });
      const rnd = LCARS.rng(0xAB12);

      /* ===== viewer ===== */
      const clipD = rrect(VX, VY, VW, VH, 0, 0, 38, 0);
      const defs = el('defs', null, layer);
      el('clipPath', { id: 'cartoClip' }, defs).appendChild(el('path', { d: clipD }));
      el('path', { d: clipD, fill: '#000' }, layer);
      const clipG = g(layer, { 'clip-path': 'url(#cartoClip)' });
      const vp = (U.vp = g(clipG)); vp.style.transition = 'none';

      /* ===== world: nebula, overlays ===== */
      U.nebula = g(vp);
      const nd = el('defs', null, U.nebula);
      [['cartoN1', 'var(--o2)'], ['cartoN2', 'var(--c2)'], ['cartoN3', 'var(--o4)']].forEach(([id, col]) => {
        const rg = el('radialGradient', { id }, nd);
        el('stop', { offset: '0', 'stop-color': col, 'stop-opacity': .7 }, rg); el('stop', { offset: '.55', 'stop-color': col, 'stop-opacity': .18 }, rg); el('stop', { offset: '1', 'stop-color': col, 'stop-opacity': 0 }, rg);
      });
      /* Nebula and its dust are drawn once into a bitmap: one image moves with the camera
         instead of hundreds of gradient circles being repainted every frame. */
      U.nebula.appendChild(bitmap(W, H, 0.5, (c) => {
        const col = { n1: [231, 68, 42], n2: [42, 113, 147], n3: [255, 151, 123] };
        const puff = (x, y, r, [R0, G0, B0], o) => { const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${R0},${G0},${B0},${.7 * o})`); gr.addColorStop(.55, `rgba(${R0},${G0},${B0},${.18 * o})`); gr.addColorStop(1, `rgba(${R0},${G0},${B0},0)`); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill(); };
        for (let i = 0; i < 38; i++) { const a = rnd() * 6.283, d = Math.pow(rnd(), .7) * 250; puff(1540 + Math.cos(a) * d * 1.15, 880 + Math.sin(a) * d * .8, 80 + rnd() * 130, i % 5 === 0 ? col.n2 : i % 4 === 0 ? col.n3 : col.n1, .55 + rnd() * .3); }
        for (let i = 0; i < 20; i++) puff(560 + rnd() * 260, 190 + rnd() * 120, 50 + rnd() * 70, col.n2, .35);
        for (let i = 0; i < 190; i++) { const a = rnd() * 6.283, d = Math.pow(rnd(), .6) * 290; c.fillStyle = rnd() < .5 ? `rgba(252,197,157,${.35 + rnd() * .5})` : `rgba(147,225,255,${.35 + rnd() * .5})`; c.beginPath(); c.arc(1540 + Math.cos(a) * d * 1.15, 880 + Math.sin(a) * d * .8, .5 + rnd() * .9, 0, 6.283); c.fill(); }
      }));

      /* density overlay: coarse cells */
      U.dens = g(vp); U.dens.style.opacity = 0;
      const cnt = {}; stars.forEach((s) => { const k = ((s.x / 100) | 0) + ',' + ((s.y / 100) | 0); cnt[k] = (cnt[k] || 0) + 1; });
      Object.keys(cnt).forEach((k) => { const [i, j] = k.split(',').map(Number), v = clamp(cnt[k] / 14, 0, 1); if (v > .12) el('rect', { x: i * 100 + 2, y: j * 100 + 2, width: 96, height: 96, fill: v > .6 ? 'var(--o3)' : 'var(--c3)', opacity: (.08 + v * .38).toFixed(2) }, U.dens); });
      /* flux overlay: contours around a source and swells across the field */
      U.flux = g(vp); U.flux.style.opacity = 0;
      for (let i = 1; i <= 8; i++) el('ellipse', { cx: 1760, cy: 640, rx: i * 62, ry: i * 46, fill: 'none', stroke: i % 3 === 0 ? 'var(--o3)' : 'var(--c3)', 'stroke-width': i % 3 === 0 ? 2 : 1.2, 'stroke-dasharray': i % 2 ? '10 6' : null, opacity: .75 - i * .05 }, U.flux);
      for (let k = 0; k < 7; k++) {
        let d = ''; for (let x = 0; x <= W; x += 60) d += `${x ? 'L' : 'M'}${x} ${180 + k * 160 + Math.sin(x / 210 + k * 1.3) * 46}`;
        el('path', { d, fill: 'none', stroke: 'var(--o4)', 'stroke-width': 1, opacity: .42 }, U.flux);
      }
      text(U.flux, 1788, 632, 'Phi 0.84 • Source', { size: 15, fill: 'var(--o4)' });

      /* ===== grid ===== */
      U.gridG = g(vp);
      const gl = g(U.gridG);
      for (let x = 0; x <= W; x += 100) { const major = x % 400 === 0; const l = el('line', { x1: x, y1: 0, x2: x, y2: H, stroke: major ? 'var(--c2)' : 'var(--c1)', 'stroke-width': major ? 1.6 : 1, opacity: major ? .6 : .9, 'vector-effect': 'non-scaling-stroke' }, gl); l.len = H; U.lines.push(l); }
      for (let y = 0; y <= H; y += 100) { const major = y % 400 === 0; const l = el('line', { x1: 0, y1: y, x2: W, y2: y, stroke: major ? 'var(--c2)' : 'var(--c1)', 'stroke-width': major ? 1.6 : 1, opacity: major ? .6 : .9, 'vector-effect': 'non-scaling-stroke' }, gl); l.len = W; U.lines.push(l); }
      let cr = ''; for (let x = 0; x <= W; x += 100) for (let y = 0; y <= H; y += 100) cr += `M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}`;
      U.cross = el('path', { d: cr, stroke: 'var(--c3)', 'stroke-width': 1, fill: 'none', opacity: .8, 'vector-effect': 'non-scaling-stroke' }, U.gridG);
      /* world coordinate labels: sector codes on majors, small coordinates on 200s */
      U.gridLab = g(vp);
      for (let i = 0; i * 400 <= W; i++) for (let j = 0; j * 400 <= H; j++) text(U.gridLab, i * 400 + 8, j * 400 + 22, `${String.fromCharCode(65 + i)}/${pad(j * 3 + i + 1)}`, { size: 17, fill: 'var(--c3)', opacity: .8, weight: 500 });
      for (let x = 200; x < W; x += 200) for (let y = 200; y < H; y += 200) if ((x + y) % 400 !== 0 || (x / 200 + y / 200) % 3 === 0) text(U.gridLab, x + 5, y - 6, `${300 + x / 10}.${90 + y / 10}`, { size: 11, fill: 'var(--g4)', opacity: .85, weight: 400 });

      /* ===== sector boundaries ===== */
      U.sectors = g(vp);
      const bound = (pts) => el('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: 'var(--o2)', 'stroke-width': 2, 'stroke-dasharray': '16 7 3 7', opacity: .75, 'vector-effect': 'non-scaling-stroke' }, U.sectors);
      bound([[790, 0], [830, 320], [770, 640], [820, 940], [780, H]]); bound([[1650, 0], [1690, 300], [1620, 620], [1680, 930], [1640, H]]);
      bound([[1650, 640], [2000, 610], [W, 650]]); bound([[0, 610], [400, 650], [790, 640]]);
      U.sectLab = g(vp);
      [['Ysolde Sector', 400, 160, '011'], ['Calder Sector', 420, 1150, '047'], ['Kethrim Expanse', 1220, 150, '023'], ['Marrowfen Reach', 2020, 150, '058'], ['Teth-Aru March', 2020, 1150, '062']].forEach(([n, x, y, c]) => {
        text(U.sectLab, x, y, n, { anchor: 'middle', size: 26, fill: 'var(--o4)', weight: 300, ls: '.12em', opacity: .85 });
        text(U.sectLab, x, y + 20, `Sector ${c}`, { anchor: 'middle', size: 13, fill: 'var(--g4)', ls: '.2em' });
      });
      text(U.sectLab, 1540, 705, 'The Ashen Veil', { anchor: 'middle', size: 22, fill: 'var(--o5)', weight: 300, ls: '.12em' });
      text(U.sectLab, 1540, 724, 'Nebula • Dense • Sensor Shadow', { anchor: 'middle', size: 12, fill: 'var(--g5)', ls: '.12em' });

      /* ===== stars ===== */
      for (let w = 0; w < 6; w++) U.waves.push(g(vp));
      const twinkle = [], byWave = [[], [], [], [], [], []];
      stars.forEach((st, i) => { byWave[st.wave].push(st); if (i % 41 === 0) twinkle.push(el('circle', { cx: st.x, cy: st.y, r: st.r, fill: SPEC[st.cls] }, U.waves[st.wave])); });
      byWave.forEach((list, w) => U.waves[w].insertBefore(bitmap(W, H, 1, (c) => {
        list.forEach((st) => {
          const col = SPEC[st.cls];
          if (st.r > 1.7) { c.globalAlpha = .13; c.fillStyle = col; c.beginPath(); c.arc(st.x, st.y, st.r * 3.2, 0, 6.283); c.fill(); }
          c.globalAlpha = 1; c.fillStyle = col; c.beginPath(); c.arc(st.x, st.y, st.r, 0, 6.283); c.fill();
          if (st.r > 2.1) { c.globalAlpha = .5; c.strokeStyle = col; c.lineWidth = .7; c.beginPath(); c.moveTo(st.x - st.r * 3.6, st.y); c.lineTo(st.x + st.r * 3.6, st.y); c.moveTo(st.x, st.y - st.r * 3.6); c.lineTo(st.x, st.y + st.r * 3.6); c.stroke(); }
        });
        if (w === 1 || w === 2) { c.globalAlpha = w === 2 ? .45 : .55; c.fillStyle = w === 2 ? '#93E1FF' : '#9EA5BA'; for (let i = 0; i < 1500; i++) c.fillRect(rnd() * W, rnd() * H, 1.3, 1.3); }
      }), U.waves[w].firstChild));
      core.ambient.blink(twinkle, [2.5, 7]);

      /* ===== course, waypoints ===== */
      U.course = g(vp);
      const dpath = 'M' + PATH.pts.filter((_, i) => i % 2 === 0 || i === PATH.pts.length - 1).map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L');
      el('path', { d: dpath, fill: 'none', stroke: 'var(--c4)', 'stroke-width': 2.2, 'stroke-dasharray': '10 7', opacity: .9, 'vector-effect': 'non-scaling-stroke' }, U.course);
      U.done = el('path', { d: dpath, fill: 'none', stroke: 'var(--o3)', 'stroke-width': 3.6, 'vector-effect': 'non-scaling-stroke', 'stroke-dasharray': `${PATH.L} ${PATH.L * 2}`, 'stroke-dashoffset': PATH.L }, U.course);
      U.done.style.transition = 'none';
      U.wpLayer = g(vp);
      COURSE.forEach((si, k) => {
        const s = SYSTEMS[si], G = g(U.wpLayer, { transform: `translate(${s.x} ${s.y})` });
        const K = g(G); K.style.transition = 'none'; U.sysK.push(K);
        el('path', { d: 'M0 -19L19 0L0 19L-19 0Z', fill: 'none', stroke: 'var(--o3)', 'stroke-width': 2 }, K);
        G.lb = text(K, 22, -20, `W${k}`, { size: 15, fill: 'var(--o4)', weight: 600 }); U.wpG.push(G);
      });

      /* ===== named systems ===== */
      U.sysLayer = g(vp);
      SYSTEMS.forEach((s, i) => {
        const G = g(U.sysLayer, { transform: `translate(${s.x} ${s.y})` }); const K = g(G); K.style.transition = 'none';
        const col = SPEC[s.cls[0]];
        el('circle', { r: 11, fill: col, opacity: .16 }, K); el('circle', { r: 4.2, fill: col }, K);
        el('path', { d: 'M-13 -13h6M-13 -13v6M13 -13h-6M13 -13v6M-13 13h6M-13 13v-6M13 13h-6M13 13v-6', stroke: 'var(--g5)', 'stroke-width': 1.2, fill: 'none', opacity: .7 }, K);
        const L = g(K); el('rect', { x: 18, y: 2, width: s.name.length * 8.6 + 10, height: 17, fill: '#000', opacity: .6 }, L);
        text(L, 21, 16, s.name, { size: 18, fill: 'var(--g6)', weight: 500, ls: '.03em' });
        text(L, 21, 31, `${s.cls} • ${s.code}`, { size: 12, fill: 'var(--g4)' });
        el('rect', { x: -16, y: -16, width: 32, height: 32, fill: '#000', 'fill-opacity': .001 }, K);
        G.setAttribute('class', 'btn'); G.setAttribute('role', 'button'); G.setAttribute('tabindex', '0'); G.setAttribute('aria-label', `Select ${s.name}`); G.setAttribute('data-id', `carto:sys:${i}`);
        U.sysG.push(G); U.sysK.push(K);
      });
      U.reticle = g(vp); U.reticle.style.transform = `translate(${SYSTEMS[S.sel].x}px,${SYSTEMS[S.sel].y}px)`;
      U.reticleK = g(U.reticle); U.reticleK.style.transition = 'none'; U.sysK.push(U.reticleK);
      el('path', { d: 'M-26 -14V-26H-14M26 -14V-26H14M-26 14V26H-14M26 14V26H14', stroke: 'var(--o3)', 'stroke-width': 2.4, fill: 'none' }, U.reticleK);
      el('circle', { r: 34, fill: 'none', stroke: 'var(--o3)', 'stroke-width': 1.2, 'stroke-dasharray': '3 6', class: 'carto-sel' }, U.reticleK);

      /* ===== ship: range rings and marker ===== */
      U.ship = g(vp); U.ship.style.transition = 'none';
      [[90, '1.0'], [200, '2.5'], [340, '5.0']].forEach(([r, lbl], i) => {
        el('circle', { r, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 1.2, 'stroke-dasharray': i === 1 ? '4 6' : '2 5', opacity: .75, 'vector-effect': 'non-scaling-stroke' }, U.ship);
        text(U.ship, r * .707 + 4, -r * .707 - 3, `${lbl} LY`, { size: 13, fill: 'var(--c4)' });
      });
      U.shipK = g(U.ship); U.shipK.style.transition = 'none';
      U.arrow = g(U.shipK); U.arrow.style.transition = 'none';
      el('path', { d: 'M25 0L-16 -14L-7 0L-16 14Z', fill: 'var(--o3)', stroke: '#000', 'stroke-width': 1.4 }, U.arrow);
      el('circle', { r: 26, fill: 'none', stroke: 'var(--o3)', 'stroke-width': 1.4, opacity: .8 }, U.shipK);
      U.shipLab = g(U.shipK);
      el('rect', { x: 32, y: 10, width: 118, height: 19, fill: '#000', opacity: .72 }, U.shipLab);
      text(U.shipLab, 37, 25, (window.CONSOLE && window.CONSOLE.CONFIG && window.CONSOLE.CONFIG.ship.name) || 'Meridian', { size: 17, fill: 'var(--o4)', weight: 600, ls: '.06em' });
      U.pings = g(vp);

      /* ===== viewer frame, edge ticks, HUD (screen space) ===== */
      U.frame = g(layer);
      el('path', { d: clipD, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 2 }, U.frame);
      el('path', { d: `M${VX} ${VY + 34}V${VY}H${VX + 90}M${VX + VW} ${VY + 34}V${VY}H${VX + VW - 90}M${VX} ${VY + VH - 34}V${VY + VH}H${VX + 60}`, stroke: 'var(--o2)', 'stroke-width': 4, fill: 'none' }, U.frame);
      el('rect', { x: VX + 98, y: VY - 2, width: 160, height: 5, fill: 'var(--g3)' }, U.frame);
      U.edge = g(layer, { 'clip-path': 'url(#cartoClip)' });
      U.ticks = el('path', { stroke: 'var(--c3)', 'stroke-width': 1, fill: 'none', opacity: .9 }, U.edge);
      U.topLab = Array.from({ length: 16 }, () => text(U.edge, 0, VY + 22, '', { size: 12, fill: 'var(--c4)', weight: 500, anchor: 'middle' }));
      U.leftLab = Array.from({ length: 9 }, () => text(U.edge, VX + 11, 0, '', { size: 12, fill: 'var(--c4)', weight: 500 }));

      U.hud = g(layer);
      U.hudCtr = text(U.hud, VX + 44, VY + 52, '', { size: 16, fill: 'var(--c4)' });
      U.hudZoom = text(U.hud, VX + 44, VY + 71, '', { size: 16, fill: 'var(--c4)' });
      U.hudSec = text(U.hud, VX + 44, VY + 90, '', { size: 16, fill: 'var(--o4)' });
      U.hudNav = text(U.hud, VCX - 90, VY + 50, 'Auto•Nav Standby', { anchor: 'middle', size: 22, fill: 'var(--g5)', weight: 500, ls: '.08em' });
      U.hudSub = text(U.hud, VCX - 90, VY + 69, '', { anchor: 'middle', size: 13, fill: 'var(--g5)', ls: '.12em' });
      U.hudMode = text(U.hud, VX + 44, VY + VH - 16, '', { size: 14, fill: 'var(--g5)', ls: '.1em' });

      /* course plot table */
      U.table = g(layer); const tx = VX + VW - 262, ty = VY + 14;
      el('rect', { x: tx, y: ty, width: 248, height: 214, fill: '#000', opacity: .8, stroke: 'var(--c1)', 'stroke-width': 1.5 }, U.table);
      block(U.table, tx, ty, 248, 22, { fill: 'var(--c3)', label: 'Course Plot', align: 'start', size: 16, inset: 8 });
      text(U.table, tx + 240, ty + 17, `${COURSE.length - 1} legs`, { anchor: 'end', size: 14, fill: '#000', weight: 600 });
      COURSE.forEach((si, k) => {
        const y = ty + 42 + k * 22;
        const sq = el('rect', { x: tx + 8, y: y - 9, width: 9, height: 9, fill: 'var(--c2)' }, U.table);
        const nm = text(U.table, tx + 24, y, `${k} ${SYSTEMS[si].name}`, { size: 15, fill: 'var(--g6)', weight: 500 });
        const eta = text(U.table, tx + 240, y, '--:--:--', { anchor: 'end', size: 14, fill: 'var(--c4)' });
        U.hudRows.push({ sq, nm, eta });
      });
      el('rect', { x: tx + 8, y: ty + 42 + 7 * 22 - 10, width: 232, height: 1, fill: 'var(--g3)' }, U.table);
      U.tabFoot = text(U.table, tx + 8, ty + 42 + 7 * 22 + 10, '', { size: 14, fill: 'var(--o4)' });
      U.tabFoot2 = text(U.table, tx + 240, ty + 42 + 7 * 22 + 10, '', { size: 14, fill: 'var(--g5)', anchor: 'end' });

      /* warp bar and scale bar */
      U.warpG = g(layer); const wx = VX + 44, wy = VY + VH - 62 - 20;
      el('rect', { x: wx, y: wy, width: 360, height: 30, fill: '#000', opacity: .78, stroke: 'var(--c1)', 'stroke-width': 1.5 }, U.warpG);
      text(U.warpG, wx + 8, wy + 21, 'Warp', { size: 16, fill: 'var(--g5)', weight: 500 });
      U.warpSeg = Array.from({ length: 24 }, (_, i) => el('rect', { x: wx + 54 + i * 10, y: wy + 7, width: 7, height: 16, fill: i > 18 ? 'var(--o3)' : 'var(--c3)', opacity: .15 }, U.warpG));
      U.warpTxt = text(U.warpG, wx + 352, wy + 21, '', { size: 16, fill: 'var(--c5)', weight: 500, anchor: 'end' });
      U.scale = g(layer);
      U.scaleBar = el('rect', { x: 0, y: VY + VH - 50, width: 100, height: 3, fill: 'var(--g5)' }, U.scale); U.scaleBar.style.transition = 'none';
      U.scaleTxt = text(U.scale, VX + VW - 26, VY + VH - 60, '4.0 LY', { anchor: 'end', size: 14, fill: 'var(--g5)' });
      U.scaleEnds = el('path', { stroke: 'var(--g5)', 'stroke-width': 1.5, fill: 'none' }, U.scale); U.scaleEnds.style.transition = 'none';

      /* ===== loading card ===== */
      U.card = g(layer); const cx0 = VCX - 330, cy0 = VY + 150;
      el('path', { d: elbow({ x: cx0, y: cy0, w: 660, h: 100, bar: 12, stem: 34, R: 26, r: 12, corner: 'tl' }), fill: 'var(--g3)' }, U.card);
      el('path', { d: elbow({ x: cx0, y: cy0 + 236, w: 660, h: 40, bar: 12, stem: 34, R: 26, r: 12, corner: 'bl' }), fill: 'var(--g2)' }, U.card);
      block(U.card, cx0 + 440, cy0 + 20, 190, 24, { fill: 'var(--g2)', label: 'Catalog 0417-C', size: 15, color: 'var(--g5)' });
      text(U.card, cx0 + 58, cy0 + 36, 'Loading', { size: 26, fill: 'var(--g5)', weight: 300, ls: '.2em' });
      text(U.card, cx0 + 58, cy0 + 88, 'Stellar Cartography', { size: 50, fill: 'var(--o3)', weight: 300 });
      U.cardNums = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) U.cardNums.push(text(U.card, cx0 + 58 + c * 135, cy0 + 138 + r * 21, '', { size: 16, fill: c % 2 ? 'var(--c4)' : 'var(--g5)', weight: 500 }));
      U.cardMsg = text(U.card, cx0 + 58, cy0 + 232, '', { size: 18, fill: 'var(--c4)', weight: 500 });
      U.cardPct = text(U.card, cx0 + 598, cy0 + 232, '0%', { size: 18, fill: 'var(--g6)', anchor: 'end', weight: 500 });
      el('rect', { x: cx0 + 58, y: cy0 + 198, width: 480, height: 10, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1.5 }, U.card);
      U.cardFill = el('rect', { x: cx0 + 58, y: cy0 + 198, width: 0, height: 10, fill: 'var(--c3)' }, U.card);
      U.cardBars = Array.from({ length: 9 }, (_, i) => el('rect', { x: cx0 + 556 + i * 11, y: cy0 + 192, width: 6, height: 22, fill: i < 3 ? 'var(--o2)' : 'var(--g5)' }, U.card));
      core.ambient.blink(U.cardBars, [.5, 1.4]);

      /* ===== side panels ===== */
      const PX = 1466, PW = 324;
      U.pA = g(layer); U.pB = g(layer);
      block(U.pA, PX, VY, PW, 28, { fill: 'var(--c3)', label: 'System Readout', align: 'start', size: 18, inset: 8 });
      U.selCode = text(U.pA, PX + PW - 8, VY + 20, '', { anchor: 'end', size: 15, fill: '#000', weight: 600 });
      U.selName = text(U.pA, PX + 6, VY + 66, '', { size: 38, fill: 'var(--o4)', weight: 300 });
      U.selCls = text(U.pA, PX + 6, VY + 90, '', { size: 16, fill: 'var(--g5)', ls: '.08em' });
      const keys = ['Coordinates', 'Range', 'ETA @ Auto-Nav', 'Orbital Bodies', 'Population', 'Survey'];
      U.selRows = keys.map((k, i) => {
        const y = VY + 124 + i * 29;
        el('rect', { x: PX + 6, y: y + 8, width: PW - 12, height: 1, fill: 'var(--g2)' }, U.pA);
        text(U.pA, PX + 6, y, k, { size: 16, fill: 'var(--g4)' });
        return text(U.pA, PX + PW - 8, y, '', { anchor: 'end', size: 20, fill: 'var(--c4)', weight: 500 });
      });
      U.selSq = el('rect', { x: PX + 6, y: VY + 288, width: 70, height: 6, fill: 'var(--c3)' }, U.pA);
      U.selLights = LCARS.lights(U.pA, PX + 94, VY + 291, 14, { fill: 'var(--g6)', pitch: 13 });
      core.ambient.lights([...U.selLights.children]);

      const GY = VY + 312;
      U.gHead = block(U.pB, PX, GY, PW, 28, { fill: 'var(--o2)', label: '', align: 'start', size: 18, inset: 8 });
      U.gSub = text(U.pB, PX + PW - 8, GY + 20, '', { anchor: 'end', size: 15, fill: '#000', weight: 600 });
      const px0 = PX + 40, px1 = PX + PW - 10, pTop = GY + 56, pBase = GY + 252, ph = pBase - pTop, pw = px1 - px0;
      U.plot = { px0, px1, pTop, pBase, ph, pw };
      [0, .25, .5, .75, 1].forEach((f) => { const y = pBase - f * ph; el('rect', { x: px0, y, width: pw, height: 1, fill: f ? 'var(--g2)' : 'var(--g4)' }, U.pB); text(U.pB, px0 - 6, y + 4, String(Math.round(f * 100)), { anchor: 'end', size: 12, fill: 'var(--g4)' }); });
      U.pName = text(U.pB, PX + 6, GY + 48, '', { size: 16, fill: 'var(--g5)', ls: '.06em' });
      U.barG = g(U.pB);
      for (let i = 0; i < 12; i++) {
        const r = el('rect', { x: px0, y: pTop, width: 10, height: ph, fill: 'var(--c3)' }, U.barG);
        r.style.transformBox = 'fill-box'; r.style.transformOrigin = '50% 100%'; r.style.transform = 'scaleY(.01)';
        const lb = text(U.pB, px0, pBase + 16, '', { anchor: 'middle', size: 13, fill: 'var(--g5)' });
        U.bpool.push({ r, lb });
      }
      U.lineG = g(U.pB); U.lineG.style.opacity = 0;
      U.area = el('path', { fill: 'var(--c2)', opacity: .35 }, U.lineG);
      U.poly = el('path', { fill: 'none', stroke: 'var(--c5)', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }, U.lineG);
      U.cursor = el('rect', { x: px0, y: pTop, width: 2, height: ph, fill: 'var(--o3)', opacity: .8 }, U.lineG); U.cursor.style.transition = 'none';
      U.cursorTxt = text(U.lineG, px0, pTop - 3, '', { size: 13, fill: 'var(--o4)' }); U.cursorTxt.style.transition = 'none';
      U.axes = [0, 6, 12, 18, 24].map((h) => { const t = text(U.pB, px0 + (pw * h) / 24, pBase + 16, pad(h) + 'h', { anchor: 'middle', size: 13, fill: 'var(--g5)' }); t.style.opacity = 0; return t; });
      U.gPeak = block(U.pB, PX, GY + 278, 156, 26, { fill: 'var(--g3)', label: '', size: 17, color: 'var(--g6)' });
      U.gMean = block(U.pB, PX + 168, GY + 278, 156, 26, { fill: 'var(--c1)', label: '', size: 17, color: 'var(--c4)' });

      /* ===== bottom strip ===== */
      U.bot = g(layer); U.btns = {};
      const BY = 814, BW = 112, BG = 6;
      [['nav', 'Auto•Nav Off', 'var(--g4)'], ['grid', 'Grid•On', 'var(--g4)'], ['over', 'Overlay', 'var(--g4)'], ['warp', 'Warp•On', 'var(--g4)'], ['view', 'Overview', 'var(--g3)'], ['prev', 'Prev Sys', 'var(--c1)'], ['next', 'Next Sys', 'var(--c1)']].forEach(([id, lb, fill], i) => {
        U.btns[id] = block(U.bot, VX + i * (BW + BG), BY, BW, 31, { fill, label: lb, size: 17, btn: true, id: 'carto:' + id, color: fill === 'var(--c1)' ? 'var(--c4)' : '#000', dot: true });
      });
      const bx = VX + 7 * (BW + BG) + 6;
      U.dNext = block(U.bot, bx, BY, 190, 31, { fill: 'var(--g2)', label: '', size: 17, color: 'var(--g6)' });
      U.dEta = block(U.bot, bx + 196, BY, 160, 31, { fill: 'var(--c1)', label: '', size: 17, color: 'var(--c4)' });
      U.dPct = block(U.bot, bx + 362, BY, 112, 31, { fill: 'var(--g3)', label: '', size: 17, color: 'var(--g6)' });
      const lt = LCARS.lights(U.bot, 1384, BY + 40, 4, { fill: 'var(--g6)', pitch: 13 }); core.ambient.lights([...lt.children]);
      el('rect', { x: bx, y: BY + 36, width: 474, height: 4, fill: 'var(--g2)' }, U.bot);
      U.route = el('rect', { x: bx, y: BY + 36, width: 0, height: 4, fill: 'var(--o3)' }, U.bot); U.route.style.transition = 'none';

      /* ===== events: buttons on this layer ===== */
      const act = (id) => {
        if (!id || !id.startsWith('carto:')) return;
        const k = id.slice(6), n = SYSTEMS.length;
        if (k === 'nav') this.setNav(!S.nav); else if (k === 'grid') this.setGrid(!S.grid); else if (k === 'over') this.cycle();
        else if (k === 'warp') this.setWarp(!S.warp); else if (k === 'view') this.setOverview(!S.overview);
        else if (k === 'prev') this.select((S.sel + n - 1) % n, true); else if (k === 'next') this.select((S.sel + 1) % n, true);
        else if (k.startsWith('sys:')) this.select(+k.slice(4), true);
      };
      layer.addEventListener('click', (e) => { const b = e.target.closest('.btn'); if (b && layer.contains(b)) act(b.getAttribute('data-id')); });
      layer.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const b = e.target.closest('.btn'); if (b && layer.contains(b)) { e.preventDefault(); act(b.getAttribute('data-id')); } });

      this.applyMode(true);
    },

    /* ---------- state changes ---------- */
    setNav(on) {
      S.nav = on; const b = UI.btns.nav;
      b.label.textContent = on ? 'Auto•Nav On' : 'Auto•Nav Off'; b.rect.setAttribute('fill', on ? 'var(--c3)' : 'var(--g4)');
      UI.hudNav.textContent = on ? 'Auto•Nav Engaged' : 'Auto•Nav Standby'; UI.hudNav.setAttribute('fill', on ? 'var(--o3)' : 'var(--g5)');
      if (!on) { UI.hudNav.style.opacity = ''; UI.shipLab.style.opacity = ''; }
      else { S.overview = false; UI.btns.view.rect.setAttribute('fill', 'var(--g3)'); S.zt = 1; }
      core.flick(UI.hudNav, 3);
    },
    setGrid(on) {
      S.grid = on; UI.gridG.style.opacity = on ? '' : '0'; UI.gridLab.style.opacity = on ? '' : '0'; UI.edge.style.opacity = on ? '' : '.35';
      const b = UI.btns.grid; b.label.textContent = on ? 'Grid•On' : 'Grid•Off'; b.rect.setAttribute('fill', on ? 'var(--g4)' : 'var(--g2)');
    },
    setWarp(on) {
      S.warp = on; UI.warpG.style.opacity = on ? '' : '0';
      UI.btns.warp.rect.setAttribute('fill', on ? 'var(--g4)' : 'var(--g2)'); UI.btns.warp.label.textContent = on ? 'Warp•On' : 'Warp•Off';
    },
    setOverview(on) {
      S.overview = on; UI.btns.view.rect.setAttribute('fill', on ? 'var(--o3)' : 'var(--g3)');
      if (on) {
        if (S.nav) { S.nav = false; const b = UI.btns.nav; b.label.textContent = 'Auto•Nav Off'; b.rect.setAttribute('fill', 'var(--g4)'); UI.hudNav.textContent = 'Auto•Nav Standby'; UI.hudNav.setAttribute('fill', 'var(--g5)'); UI.hudNav.style.opacity = ''; }
        S.tgt.x = W / 2; S.tgt.y = H / 2; S.zt = ZMIN;
      } else { S.zt = 1; const s = this.systems[S.sel]; S.tgt.x = s.x; S.tgt.y = s.y; }
    },
    cycle() { S.mode = (S.mode + 1) % MODES.length; this.applyMode(); },
    applyMode(first) {
      const m = MODES[S.mode];
      UI.dens.style.opacity = S.mode === 1 ? 1 : 0; UI.flux.style.opacity = S.mode === 2 ? 1 : 0;
      UI.btns.over.label.textContent = 'Overlay•' + m.short;
      UI.btns.over.rect.setAttribute('fill', S.mode ? 'var(--o4)' : 'var(--g4)');
      UI.hudMode.textContent = `Overlay • ${m.name}`;
      UI.gHead.label.textContent = m.graph;
      this.select(S.sel, false, first);
    },
    select(i, user, quiet) {
      const s = this.systems[i], m = MODES[S.mode], u = UI;
      S.sel = i;
      u.reticle.style.transform = `translate(${s.x}px,${s.y}px)`;
      u.selName.textContent = s.name; u.selCls.textContent = `Class ${s.cls} • ${s.code}`; u.selCode.textContent = s.code;
      u.pName.textContent = s.name; u.gSub.textContent = `Sel ${pad(i + 1)}/${pad(this.systems.length)}`;
      u.selRows[0].textContent = `${s.gx}.${s.gy}`; u.selRows[3].textContent = String(s.n); u.selRows[4].textContent = s.pop; u.selRows[5].textContent = s.status;
      u.selRows[5].setAttribute('fill', s.stc); u.selSq.setAttribute('fill', s.stc);
      this.updRange();
      const bars = m.kind === 'bars', data = S.mode === 0 ? s.orb : S.mode === 2 ? s.flux : s.lum, P = u.plot;
      u.barG.style.opacity = bars ? 1 : 0; u.lineG.style.opacity = bars ? 0 : 1; u.axes.forEach((n) => (n.style.opacity = bars ? 0 : 1));
      u.bpool.forEach((b, k) => {
        if (bars && k < data.length) {
          const slot = P.pw / data.length, w = Math.min(slot * .62, 34);
          b.r.setAttribute('width', w); b.r.setAttribute('x', P.px0 + slot * k + (slot - w) / 2);
          b.r.setAttribute('fill', data[k] > .72 ? 'var(--o3)' : 'var(--c3)');
          b.lb.setAttribute('x', P.px0 + slot * k + slot / 2); b.lb.textContent = S.mode === 0 ? ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][k] : 'B' + (k + 1);
          b.r.style.transform = `scaleY(${data[k]})`;
        } else { b.r.style.transform = 'scaleY(.001)'; b.lb.textContent = ''; }
      });
      if (!bars) {
        const pts = data.map((v, k) => [P.px0 + (P.pw * k) / (data.length - 1), P.pBase - v * P.ph]);
        const d = 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L');
        u.poly.setAttribute('d', d); u.area.setAttribute('d', `${d}V${P.pBase}H${P.px0}Z`); u.lineData = data;
      } else u.lineData = null;
      u.gPeak.label.textContent = `Peak ${Math.max(...data).toFixed(2)}`; u.gMean.label.textContent = `Mean ${(data.reduce((a, b) => a + b, 0) / data.length).toFixed(2)}`;
      if (!quiet) { core.flick(u.selName, 3); u.selRows.forEach((t, k) => setTimeout(() => core.flick(t, 1), 60 * k)); core.flick(u.barG, 1); }
      if (user && !S.nav && !S.overview) { S.tgt.x = s.x; S.tgt.y = s.y; }
    },
    updRange() {
      if (!UI || !PATH) return;
      const s = this.systems[S.sel], p = pointAt(S.prog), d = Math.hypot(s.x - p.x, s.y - p.y);
      UI.selRows[1].textContent = `${(d * LY).toFixed(1)} LY`; UI.selRows[2].textContent = d < 8 ? 'On station' : hms((d / SPEED) * TSCALE);
    },
    ack(i) {
      const w = UI.wpG[i]; if (!w) return;
      core.flick(w, 3); const s = this.systems[COURSE[i]];
      const ring = el('circle', { cx: s.x, cy: s.y, r: 70, fill: 'none', stroke: 'var(--o3)', 'stroke-width': 2.4, class: 'carto-ping', 'vector-effect': 'non-scaling-stroke' }, UI.pings);
      setTimeout(() => ring.remove(), 1700);
      const row = UI.hudRows[i]; if (row) { core.flick(row.nm, 3); core.flick(row.sq, 2); }
      UI.hudSub.textContent = `Waypoint ${i} ${s.name} acknowledged`;
      LCARS.audio.chirp([1180, 1560], .05, .04);
      if (S.nav && i < COURSE.length - 1) this.select(COURSE[i + 1], false);
    },

    enter(ctx, { boot }) {
      const { sc } = ctx, U = UI, P = core;
      S.ready = false; S.nav = false; S.hold = 0; S.prog = 30; S.acked = 0; S.overview = false; S.loading = true; S.mode = 0; S.hd = null;
      S.cam = { x: 640, y: 900, z: boot ? 1 : ZMIN }; S.tgt = { x: 640, y: 900 }; S.zt = boot ? 1 : ZMIN; S.dirty = true;   /* after the beat the chart starts pulled back and dollies in while it builds */
      this.setNav(false); this.setGrid(true); this.setWarp(true); this.applyMode(true);
      this.select(1, false, true);
      U.hudSub.textContent = ''; U.hudRows.forEach((r) => r.sq.setAttribute('fill', 'var(--c2)'));
      U.done.setAttribute('stroke-dashoffset', PATH.L);
      this.applyCam(true);

      /* stage everything dark */
      U.card.style.display = ''; U.card.style.opacity = '';
      U.cardFill.style.transition = 'width .35s ease-out'; U.cardFill.setAttribute('width', 0); U.cardPct.textContent = '0%'; U.cardMsg.textContent = LOAD_MSG[0];
      P.prepare([U.nebula, U.sectors, U.sectLab, U.gridLab, U.cross, U.course, U.wpLayer, U.sysLayer, U.reticle, U.ship, U.edge, U.hud, U.table, U.warpG, U.scale, U.frame, ...U.waves]);
      P.prepare(U.lines);
      U.lines.forEach((l) => { l.style.strokeDasharray = l.len; l.style.strokeDashoffset = l.len; });
      P.prepare([U.pA, U.pB], { dx: 50 }); P.prepare([U.bot], { dy: 30 });
      U.bpool.forEach((b) => { b.r.style.transition = 'none'; });

      U.cardNums.forEach((t, k) => { t.textContent = k % 4 === 0 ? LCARS.FMT.dec() : k % 4 === 1 ? LCARS.FMT.ratio() : k % 4 === 2 ? LCARS.FMT.int() : LCARS.FMT.dec(); });
      sc.every(110, () => { if (S.loading) for (let i = 0; i < 3; i++) LCARS.R.pick(U.cardNums).textContent = LCARS.R.chance(.5) ? LCARS.FMT.dec() : LCARS.FMT.int(); });
      /* After the shell's beat the card takes its time and then counts down: READY-3, READY-2, READY-1 (about 4.2 s in all). */
      const ps = [8, 21, 37, 58, 72, 88, 100], gaps = [160, 340, 260, 520, 310, 440, 380], slow = boot ? 1 : 1.1;
      const prog = ps.map((p, i) => [gaps[i] * slow, () => { U.cardFill.setAttribute('width', 480 * p / 100); U.cardPct.textContent = p + '%'; U.cardMsg.textContent = LOAD_MSG[i]; U.cardNums[(i * 5) % 12].textContent = LCARS.FMT.pair(); }]);
      const countdown = boot ? [] : ['READY-3', 'READY-2', 'READY-1'].map((m) => [560, () => { U.cardMsg.textContent = m; core.flick(U.cardMsg, 1); }]);
      const tCard = sc.chain([[boot ? 150 : 40, () => {}], ...prog, ...countdown, [420, () => { S.loading = false; U.card.style.opacity = 0; }]]);

      /* the chart builds after the card: frame, grid, stars in waves, course, labels last */
      const rel = (n) => () => P.release(n);
      const lineIn = (i0, i1, ms) => () => U.lines.slice(i0, i1).forEach((l, k) => { P.release(l); l.style.transition = `stroke-dashoffset ${ms}ms ease-out ${k * 40}ms, opacity .3s`; l.style.strokeDashoffset = 0; });
      const nV = 25, nAll = U.lines.length;
      const chart = [
        [60, () => { P.release(U.frame); S.zt = 1; }], [120, () => { U.card.style.display = 'none'; }],
        [90, lineIn(0, 9, 900)], [200, lineIn(9, 18, 900)], [180, lineIn(18, nV, 800)],
        [260, lineIn(nV, nV + 7, 900)], [160, lineIn(nV + 7, nAll, 900)], [240, rel(U.cross)], [150, rel(U.sectors)],
        [400, () => { P.release(U.nebula); LCARS.motion.ignite(U.nebula, { flare: 2, ms: 1000, sc }); }], [160, rel(U.waves[0])], [220, rel(U.waves[1])], [180, rel(U.waves[2])], [260, rel(U.waves[3])], [200, rel(U.waves[4])], [340, rel(U.waves[5])],
        [300, rel(U.edge)], [140, () => { P.release(U.pA); P.release(U.pB); U.bpool.forEach((b) => (b.r.style.transition = '')); this.select(S.sel, false, true); }],
        [320, rel(U.course)],
        ...U.wpG.map((w, i) => [i ? 130 + (i * 53) % 90 : 200, () => { P.release(U.wpLayer); core.flick(w, 1); }]),
        [260, rel(U.ship)], [260, rel(U.sysLayer)], [200, rel(U.reticle)], [300, rel(U.gridLab)], [180, rel(U.sectLab)],
        [240, () => { P.release(U.hud); P.release(U.table); P.release(U.scale); }], [220, rel(U.warpG)], [260, rel(U.bot)],
        [700, () => { S.ready = true; this.setNav(true); const sh = window.CONSOLE.CONFIG.ship; U.hudSub.textContent = `Tracking ${sh.prefix} ${sh.name}`; }],
      ];
      sc.after(tCard, () => sc.chain(chart));

      /* ambient: labels blink once a second while engaged, readouts tick, data blocks flicker */
      let blink = false;
      sc.every(500, () => {
        blink = !blink;
        if (S.nav) { const o = blink ? '.25' : ''; U.hudNav.style.opacity = o; U.shipLab.style.opacity = o; const w = U.wpG[Math.min(S.acked + 1, COURSE.length - 1)]; w.lb.style.opacity = o; U.wpG.forEach((x) => x !== w && (x.lb.style.opacity = '')); }
      });
      sc.every(250, () => this.tickReadouts());
      sc.every(60, () => {
        if (!U.lineData) return;
        const P2 = U.plot, k = (performance.now() / 55) % P2.pw, x = P2.px0 + k, f = k / P2.pw * (U.lineData.length - 1), a = U.lineData[f | 0], b = U.lineData[Math.min(23, (f | 0) + 1)];
        U.cursor.setAttribute('x', x); U.cursorTxt.setAttribute('x', Math.min(x, P2.px1 - 40)); U.cursorTxt.textContent = (a + (b - a) * (f % 1)).toFixed(2);
      });
      sc.every(2100, () => { if (S.ready && LCARS.R.chance(.5)) core.flick(LCARS.R.pick([U.dNext, U.dEta, U.dPct]), 1); });
      /* Range pings: every 6 s a ring leaves the ship and fades (the same ping the waypoint acknowledgements use). */
      sc.every(6000, () => {
        if (!S.ready) return;
        const pt = pointAt(S.prog), ring = el('circle', { cx: pt.x, cy: pt.y, r: 46, fill: 'none', stroke: 'var(--c4)', 'stroke-width': 1.6, class: 'carto-ping', 'vector-effect': 'non-scaling-stroke' }, U.pings);
        sc.after(1700, () => ring.remove());
      });

      cancelAnimationFrame(S.raf); S.last = performance.now();
      const loop = (t) => { S.raf = requestAnimationFrame(loop); this.frame(t); };
      S.raf = requestAnimationFrame(loop);
    },
    exit() { cancelAnimationFrame(S.raf); S.raf = 0; },
    alert(on) { if (!UI) return; UI.done.setAttribute('stroke', on ? 'var(--o1)' : 'var(--o3)'); UI.hudMode.setAttribute('fill', on ? 'var(--o2)' : 'var(--g5)'); },

    /* ---------- the camera ---------- */
    applyCam(force) {
      const c = S.cam, z = c.z, tx = VCX - z * c.x, ty = VCY - z * c.y;
      UI.vp.setAttribute('transform', `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${z.toFixed(4)})`);
      const k = +(1 / Math.pow(z, .72)).toFixed(3);
      if (force || Math.abs(k - S.k) > .004) { S.k = k; UI.sysK.forEach((n) => n.setAttribute('transform', `scale(${k})`)); UI.shipK.setAttribute('transform', `scale(${k})`); }
      /* edge ticks and labels follow the world */
      let d = '', ti = 0, li = 0;
      const wx0 = Math.floor((VX - tx) / z / 25) * 25, wx1 = (VX + VW - tx) / z;
      for (let wx = wx0; wx <= wx1; wx += 25) {
        if (wx < 0 || wx > W) continue; const x = (tx + z * wx).toFixed(1), big = wx % 100 === 0;
        d += `M${x} ${VY}v${big ? 8 : 4}M${x} ${VY + VH}v${big ? -8 : -4}`;
        if (big && ti < UI.topLab.length) { const t = UI.topLab[ti++]; t.setAttribute('x', x); const v = String(300 + wx / 10); if (t.textContent !== v) t.textContent = v; }
      }
      while (ti < UI.topLab.length) UI.topLab[ti++].textContent = '';
      const wy0 = Math.floor((VY - ty) / z / 25) * 25, wy1 = (VY + VH - ty) / z;
      for (let wy = wy0; wy <= wy1; wy += 25) {
        if (wy < 0 || wy > H) continue; const y = (ty + z * wy).toFixed(1), big = wy % 100 === 0;
        d += `M${VX} ${y}h${big ? 8 : 4}`;
        if (big && li < UI.leftLab.length) { const t = UI.leftLab[li++]; t.setAttribute('y', (+y + 4).toFixed(1)); const v = String(90 + wy / 10); if (t.textContent !== v) t.textContent = v; }
      }
      while (li < UI.leftLab.length) UI.leftLab[li++].textContent = '';
      UI.ticks.setAttribute('d', d);
      const sw = 100 * z, x0 = VX + VW - 26 - sw;
      UI.scaleBar.setAttribute('x', x0); UI.scaleBar.setAttribute('width', sw);
      UI.scaleEnds.setAttribute('d', `M${x0} ${VY + VH - 56}v12M${x0 + sw} ${VY + VH - 56}v12`);
    },
    frame(t) {
      if (!UI || !PATH) return;
      const dt = Math.min(.1, (t - S.last) / 1000); S.last = t;
      if (S.ready && S.nav) {
        if (S.hold) {
          if (t - S.hold > 6500) { S.hold = 0; S.prog = 30; S.acked = 0; UI.hudSub.textContent = 'Route recalculated'; UI.hudRows.forEach((r) => r.sq.setAttribute('fill', 'var(--c2)')); }
        } else {
          S.prog = Math.min(PATH.L, S.prog + SPEED * dt);
          for (let i = S.acked + 1; i < COURSE.length; i++) { if (S.prog >= PATH.wp[i] - 2) { S.acked = i; this.ack(i); } else break; }
          if (S.prog >= PATH.L) S.hold = t;
        }
      }
      const p = pointAt(S.prog), ahead = pointAt(S.prog + 60);
      UI.ship.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
      const h = Math.atan2(ahead.y - p.y, ahead.x - p.x); S.hd = S.hd == null ? h : S.hd + Math.atan2(Math.sin(h - S.hd), Math.cos(h - S.hd)) * Math.min(1, dt * 3);
      UI.arrow.setAttribute('transform', `rotate(${(S.hd * 57.2958).toFixed(1)})`);
      UI.done.setAttribute('stroke-dashoffset', (PATH.L - S.prog).toFixed(1));
      if (S.nav && !S.overview) { const a = pointAt(S.prog + 150); S.tgt.x = a.x; S.tgt.y = a.y; }
      const c = S.cam, k = 1 - Math.exp(-dt * (S.nav ? 1.1 : 1.8)), z = c.z + (S.zt - c.z) * k;
      const lim = (v, half, size) => (size < half * 2 ? size / 2 : clamp(v, half, size - half));
      const nx = c.x + (lim(S.tgt.x, VW / 2 / z, W) - c.x) * k, ny = c.y + (lim(S.tgt.y, VH / 2 / z, H) - c.y) * k;
      const moved = Math.abs(nx - c.x) + Math.abs(ny - c.y) + Math.abs(z - c.z) > 1e-4;
      c.x = nx; c.y = ny; c.z = z;
      if (moved || S.dirty) { this.applyCam(); S.dirty = false; }
    },
    tickReadouts() {
      if (!UI || !PATH) return;
      const U = UI, p = pointAt(S.prog), c = S.cam, col = clamp(Math.floor(p.x / 400), 0, 5), row = clamp(Math.floor(p.y / 400), 0, 3);
      U.hudCtr.textContent = `CTR ${pad(300 + c.x / 10, 3)}.${pad(90 + c.y / 10, 3)}`;
      U.hudZoom.textContent = `ZOOM ${c.z.toFixed(2)} X`;
      U.hudSec.textContent = `SECTOR ${String.fromCharCode(65 + col)}/${pad(row * 3 + col + 1)}`;
      COURSE.forEach((si, k) => {
        const r = U.hudRows[k], isNext = k === S.acked + 1;
        r.eta.textContent = k <= S.acked ? 'ACK' : hms((PATH.wp[k] - S.prog) / SPEED * TSCALE);
        r.sq.setAttribute('fill', k <= S.acked ? 'var(--c5)' : isNext ? 'var(--o3)' : 'var(--c2)');
        r.nm.setAttribute('fill', k <= S.acked ? 'var(--g4)' : isNext ? 'var(--o4)' : 'var(--g6)');
      });
      const done = S.acked >= COURSE.length - 1, nx = Math.min(S.acked + 1, COURSE.length - 1), nm = this.systems[COURSE[nx]].name;
      const eta = Math.max(0, PATH.wp[nx] - S.prog) / SPEED * TSCALE, tot = Math.max(0, PATH.L - S.prog) / SPEED * TSCALE;
      U.tabFoot.textContent = done ? 'Course complete' : `Next W${nx}`; U.tabFoot2.textContent = `Total ${hms(tot)}`;
      U.dNext.label.textContent = done ? 'Arrived' : `W${nx} ${nm}`; U.dEta.label.textContent = `ETA ${hms(eta)}`;
      const pct = S.prog / PATH.L; U.dPct.label.textContent = `Route ${Math.round(pct * 100)}%`; U.route.setAttribute('width', 474 * pct);
      const f = S.nav && !S.hold ? 6.1 + Math.sin(performance.now() / 2600) * .35 + (Math.random() - .5) * .1 : 0, n = Math.round(f / 9.99 * 24);
      U.warpSeg.forEach((r, i) => r.setAttribute('opacity', i < n ? 1 : .15));
      U.warpTxt.textContent = f ? `W ${f.toFixed(2)}` : 'IMPULSE .25 C';
      this.updRange();
    },
  };
  mod.tasks = [
    { p: 1, run() { if (!S.nav && S.ready) mod.setNav(true); } },
    { p: 0.25, run() { mod.cycle(); } },
    { p: 0.15, run() { mod.setGrid(!S.grid); } },
    { p: 0.15, run() { mod.setWarp(!S.warp); } },
    { p: 0.3, run() { if (S.ready) mod.select((S.sel + LCARS.R.int(1, mod.systems.length - 1)) % mod.systems.length, false); } },
    { p: 0.2, run() { if (S.ready && S.nav) S.zt = LCARS.R.pick([.8, 1, 1.15, 1.35]); } },
  ];
  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(mod);
})();
