/* Side pages of the console panorama. Each is a 960 x 1080 group that the shell has already
   placed flush against the main page: left at world x -960 (its right edge touches the main
   page), right at world x 1920 (its left edge touches the main page).
   left : Ventral View / Subspace Sensor Array (ventral cutaway, radar dial, meters, contacts)
   right: Settings (persisted controls as toggle tiles) and the Static Warp Shell panel.
   Everything is drawn once at load. Motion is ambient only: lights, blinks, dash bars,
   matrices and app.sc clocks. Nothing replays when a page is shown. */
(function () {
  'use strict';
  const L = window.LCARS, core = L.core;
  const { R, el, g, block, text, elbow, lights, gaugeH, leader, FMT, polar, sector } = L;
  const rad = (d) => (d * Math.PI) / 180;

  /* Wait for the shell helpers, then draw. */
  function when(fn, n = 0) { const C = window.CONSOLE; if (C && C.sys && C.paint) fn(C); else if (n < 400) setTimeout(() => when(fn, n + 1), 0); }

  /* Frame: an elbow at the outer corner, bars run flush to the seam. The main page's own
     frame sits 25 px in from each seam, so these bars read as one continuous frame. */
  function frame(layer, side) {
    const top = g(layer), bot = g(layer);
    if (side === 'left') {
      el('path', { d: elbow({ x: 25, y: 24, w: 192, h: 136, bar: 34, stem: 86, corner: 'tl' }), fill: 'url(#frameA)' }, top);
      el('rect', { x: 231, y: 24, width: 729, height: 34, fill: 'var(--g2)' }, top);
      el('path', { d: elbow({ x: 25, y: 858, w: 192, h: 197, bar: 25, stem: 86, corner: 'bl' }), fill: 'url(#frameAb)' }, bot);
      el('rect', { x: 231, y: 1030, width: 729, height: 25, fill: 'var(--g2)' }, bot);
    } else {
      el('rect', { x: 0, y: 24, width: 729, height: 34, fill: 'var(--g2)' }, top);
      el('path', { d: elbow({ x: 743, y: 24, w: 192, h: 136, bar: 34, stem: 86, corner: 'tr' }), fill: 'url(#frameA)' }, top);
      el('rect', { x: 0, y: 1030, width: 729, height: 25, fill: 'var(--g2)' }, bot);
      el('path', { d: elbow({ x: 743, y: 858, w: 192, h: 197, bar: 25, stem: 86, corner: 'br' }), fill: 'url(#frameAb)' }, bot);
    }
    return { top, bot };
  }

  const dots = (G, x, y, cols) => cols.forEach((c, i) => el('rect', { x: x + i * 12, y, width: 8, height: 8, fill: c }, G));

  /* X-Y zoom pad: a black square with a centre cross and a dot that wanders on a clock.
     Returns the function that moves the dot. */
  function xyPad(G, x, y, w, h, tag) {
    el('rect', { x, y, width: w, height: h, fill: '#000', stroke: 'var(--g3)', 'stroke-width': 2 }, G);
    for (let i = 1; i < w / 20; i++) for (let j = 1; j < h / 20; j++) el('circle', { cx: x + i * 20, cy: y + j * 20, r: 0.9, fill: 'var(--g3)' }, G);
    el('path', { d: `M${x + w / 2} ${y + 6}V${y + h - 6}M${x + 6} ${y + h / 2}H${x + w - 6}`, stroke: 'var(--c1)', 'stroke-width': 1.2, 'stroke-dasharray': '6 5' }, G);
    if (tag) text(G, x + 8, y + 16, tag, { fill: 'var(--g4)', size: 13, weight: 500 });
    const d = g(G);
    el('circle', { r: 9, fill: 'none', stroke: 'var(--c4)', 'stroke-width': 2 }, d);
    el('circle', { r: 3, fill: 'var(--o3)' }, d);
    const xv = text(G, x + 8, y + h - 8, '', { fill: 'var(--g5)', size: 14 }), yv = text(G, x + w - 8, y + h - 8, '', { anchor: 'end', fill: 'var(--g5)', size: 14 });
    const put = (px, py) => { d.style.transform = `translate(${x + px}px, ${y + py}px)`; xv.textContent = 'X ' + (px / w).toFixed(2); yv.textContent = 'Y ' + (1 - py / h).toFixed(2); };
    put(w / 2, h / 2);
    return () => put(R.range(16, w - 16), R.range(26, h - 16));
  }

  /* Vertical slider meter: name tab, rail with thumb, scale ticks, readout under the rail. */
  function meter(G, x, y, name, h) {
    const tab = block(G, x, y, 66, 22, { fill: 'var(--g4)', label: name, align: 'start', inset: 6, size: 14, color: '#000' });
    const rx = x + 8, ry = y + 32;
    el('rect', { x: rx, y: ry, width: 8, height: h, fill: 'var(--c1)' }, G);
    const fill = el('rect', { x: rx, y: ry, width: 8, height: h, fill: 'var(--c3)' }, G);
    const thumb = el('rect', { x: rx - 5, y: ry, width: 18, height: 6, fill: 'var(--g5)' }, G);
    for (let i = 0; i <= 10; i++) el('rect', { x: rx + 12, y: ry + (h * i) / 10, width: i % 5 ? 4 : 8, height: 1.2, fill: 'var(--g4)' }, G);
    const read = text(G, x + 33, ry + h + 26, '', { anchor: 'middle', fill: 'var(--g5)', size: 16, weight: 400 });
    const set = (v) => {
      const py = ry + (1 - v) * h;
      thumb.setAttribute('y', py - 3); fill.setAttribute('y', py); fill.setAttribute('height', v * h);
      read.textContent = String(Math.round(v * 100)).padStart(2, '0') + ' %';
    };
    set(R.range(0.2, 0.9));
    return { set, tab };
  }

  /* ====================================================================== LEFT */
  function buildLeft(layer, app, C) {
    const { sys, STYLES, paint, SYS_STYLE, HOT } = C;
    const sc = app.sc, lit = [];
    const fr = frame(layer, 'left');
    const tone = (b, s) => { paint(b, s); if (b.val) b.val.setAttribute('fill', s[1]); };

    /* header: dot strip, nav back to the main page, title and caption */
    el('rect', { x: 760, y: 31, width: 175, height: 20, fill: '#000' }, fr.top);
    lit.push(...lights(fr.top, 772, 41, 10, { fill: 'var(--g6)', pitch: 12 }).children);
    dots(fr.top, 365, 37, ['var(--o2)', 'var(--c3)', 'var(--g6)', 'var(--g6)', 'var(--c3)', 'var(--o3)']);
    block(fr.top, 245, 29, 104, 22, { fill: 'var(--g4)', label: 'Main >', size: 13, color: '#000', align: 'middle', btn: true, id: 'pg:nav:main' });
    text(fr.top, 935, 100, 'Ventral View', { anchor: 'end', fill: 'var(--o4)', size: 34, weight: 300, ls: '.01em' });
    text(fr.top, 935, 146, 'Pathfinder Class Starship', { anchor: 'end', fill: 'var(--g5)', size: 16, weight: 400, ls: '.04em' });
    text(fr.bot, 935, 1049, 'Subspace Sensor Array', { anchor: 'end', fill: '#000', size: 17, weight: 600 });
    lit.push(...lights(fr.bot, 250, 1042, 12, { fill: 'var(--g6)', pitch: 12 }).children);

    /* ---- left column: instrument tiles, zoom pad, telemetry table, bars ---- */
    const tiles = ['GRAV-A', 'SUBSP', 'EM FLUX', 'THERM', 'NEUT', 'TACH', 'DELTA', 'SIGMA'].map((name, i) => {
      const x = i % 2 ? 150 : 25, y = 168 + Math.floor(i / 2) * 44;
      const b = block(layer, x, y, 115, 36, { label: name, align: 'start', inset: 14, size: 15, dot: true, color: '#000' });
      b.val = text(b, x + 106, y + 23, FMT.pair(), { anchor: 'end', fill: '#000', size: 16, weight: 500 });
      tone(b, R.pick(STYLES));
      return b;
    });

    block(layer, 25, 350, 240, 22, { fill: 'var(--g4)', label: 'Zoom Pad • XY', align: 'start', inset: 14, dot: true, size: 15, color: '#000' });
    const moveZoom = xyPad(layer, 25, 376, 240, 180, '');

    block(layer, 25, 568, 240, 22, { fill: 'var(--c1)', label: 'Telemetry • Band 7', align: 'start', inset: 14, dot: 'var(--c3)', size: 15, color: 'var(--c4)' });
    const tm = core.matrix(layer, { x: 25, y: 606, rows: 4, cols: [0, 60, 120, 180], pitch: 18, size: 14, gen: () => R.pick([FMT.pair, FMT.int, FMT.dec, FMT.code])(), color: () => R.pick(['var(--g5)', 'var(--g4)', 'var(--c3)']) });

    const orange = block(layer, 25, 676, 240, 24, { fill: 'var(--o2)', label: 'Subspace Gain', align: 'start', inset: 14, dot: true, size: 15, color: '#000' });
    const obar = el('rect', { x: 25, y: 704, width: 240, height: 8, fill: 'var(--o4)' }, layer);
    core.ambient.dashbar([obar], [5, 14]);

    const gauges = [['Delta', 'var(--c3)'], ['Omega', 'var(--o2)'], ['Sigma', 'var(--c3)']].map(([n, c], i) => gaugeH(layer, 25, 728 + i * 24, 240, { label: n, fill: c }));

    /* ---- ventral panel: radar dial behind the vessel, sensors and deflector bound to the MSD ---- */
    const PX = 300, PY = 110, PW = 400, PH = 820, CX = 500, CY = 330, S = 0.4, DR = 186;
    const panel = g(layer);
    el('rect', { x: PX, y: PY, width: PW, height: PH, rx: 30, fill: '#000', stroke: 'var(--g3)', 'stroke-width': 3 }, panel);
    for (let x = PX + 20; x < PX + PW; x += 20) for (let y = PY + 20; y < PY + PH; y += 20) el('circle', { cx: x, cy: y, r: 0.9, fill: 'var(--g3)' }, panel);

    const dial = g(layer);
    el('circle', { cx: CX, cy: CY, r: DR, fill: '#000', stroke: 'var(--g3)', 'stroke-width': 3 }, dial);
    [0.25, 0.5, 0.75].forEach((k) => el('circle', { cx: CX, cy: CY, r: DR * k, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1.4 }, dial));
    for (let i = 0; i < 12; i++) { const [x0, y0] = polar(CX, CY, 14, rad(i * 30)), [x1, y1] = polar(CX, CY, DR, rad(i * 30)); el('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: 'var(--c1)', 'stroke-width': 1 }, dial); }
    for (let i = 0; i < 72; i++) { const m = i % 6 === 0, [x0, y0] = polar(CX, CY, DR - (m ? 12 : 6), rad(i * 5)), [x1, y1] = polar(CX, CY, DR, rad(i * 5)); el('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: 'var(--g5)', 'stroke-width': m ? 1.6 : 0.8, opacity: m ? 1 : 0.6 }, dial); }
    [['000', 0, -1], ['090', 1, 0], ['180', 0, 1], ['270', -1, 0]].forEach(([t, dx, dy]) => text(dial, CX + dx * (DR - 26), CY + dy * (DR - 26) + 5, t, { anchor: 'middle', fill: 'var(--g4)', size: 13 }));

    const sweep = g(dial, { style: 'transform-box:fill-box;transform-origin:50% 50%' });
    el('circle', { cx: CX, cy: CY, r: DR, fill: 'none' }, sweep);
    for (let k = 0; k < 6; k++) el('path', { d: sector(CX, CY, 8, DR - 2, rad(-90 - (k + 1) * 6), rad(-90 - k * 6)), fill: 'var(--c3)', opacity: 0.5 - k * 0.07 }, sweep);
    el('line', { x1: CX, y1: CY, x2: CX, y2: CY - DR, stroke: 'var(--c5)', 'stroke-width': 2 }, sweep);

    const CLS = { FRIEND: 'var(--c4)', UNKN: 'var(--o3)', DEBRIS: 'var(--g5)', NAV: 'var(--c3)' };
    const mk = () => ({ id: `C-${R.int(10, 99)}`, brg: R.int(0, 359), rng: R.range(0.2, 0.95), cls: R.pick(['FRIEND', 'UNKN', 'UNKN', 'DEBRIS', 'NAV']) });
    const contacts = Array.from({ length: 5 }, mk);
    const cdots = contacts.map(() => el('circle', { r: 5 }, dial));
    const place = (i) => { const c = contacts[i], [x, y] = polar(CX, CY, c.rng * DR, rad(c.brg - 90)); cdots[i].setAttribute('cx', x); cdots[i].setAttribute('cy', y); cdots[i].setAttribute('fill', CLS[c.cls]); };
    contacts.forEach((c, i) => place(i));
    core.ambient.blink(cdots, [1.4, 3.2]);

    /* sweep cone and arcs, lit one at a time; bound to the sensors system */
    const arcsBack = g(layer, { style: 'color:var(--c3)' });
    el('path', { d: sector(CX, CY, 4, DR, rad(-90 - 40), rad(-90 + 40)), fill: 'var(--c2)', opacity: 0.12 }, arcsBack);
    const arcs = [64, 96, 128, 160, 182].map((r, i) => {
      const [x0, y0] = polar(CX, CY, r, rad(-90 - 40)), [x1, y1] = polar(CX, CY, r, rad(-90 + 40));
      return el('path', { d: `M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}`, fill: 'none', stroke: 'currentColor', 'stroke-width': 3.4 - i * 0.5, 'stroke-linecap': 'round', opacity: 0.4 }, arcsBack);
    });

    /* the vessel, rotated to vertical */
    const shipOuter = g(layer), shipIn = g(shipOuter, { transform: `translate(${CX} ${CY}) rotate(-90) scale(${S} ${-S})` });
    const ship = LCARS.ships.plan(shipIn, { seed: 61 }), P = ship.parts;
    ship.clearFault();
    const ring = g(shipIn, { 'data-part': 'sensors', style: 'color:var(--c4)' });
    el('circle', { r: 384, fill: 'none', stroke: 'currentColor', 'stroke-width': 18, 'stroke-dasharray': '3 13.4' }, ring);
    el('circle', { r: 366, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, opacity: 0.8 }, ring);
    const dish = g(shipIn, { 'data-part': 'deflector', style: 'color:var(--c5)' });
    el('circle', { cx: -392, cy: 0, r: 46, fill: '#000', stroke: 'currentColor', 'stroke-width': 7 }, dish);
    el('circle', { cx: -392, cy: 0, r: 26, fill: 'none', stroke: 'currentColor', 'stroke-width': 4 }, dish);
    el('circle', { cx: -392, cy: 0, r: 9, fill: 'currentColor' }, dish);
    core.bindMsd(sys, { sensors: [ring, arcsBack], deflector: [dish], warpCore: [P.warpCore], nacelleP: [P.nacelleP], nacelleS: [P.nacelleS], impulse: [P.impulse], phasers: [P.phasers] });
    app.on((e, v) => e === 'alert' && ship.halo.classList.toggle('hidden', !v));

    /* labels with leaders ending on the part they name */
    const lab = g(layer), dim = { stroke: 'var(--c1)', sw: 2 };
    text(lab, PX + 22, PY + 36, 'Warp Field Governors', { fill: 'var(--g4)', size: 15, weight: 500 });
    text(lab, 318, 254, 'Saucer', { fill: 'var(--g5)', size: 16, weight: 500 }); leader(lab, [[384, 250], [488, 250]], dim);
    text(lab, 318, 404, 'Secondary Hull', { fill: 'var(--g5)', size: 16, weight: 500 }); leader(lab, [[428, 400], [490, 400]], dim);
    text(lab, 312, 604, 'Port Nacelle', { fill: 'var(--g5)', size: 14, weight: 500 }); leader(lab, [[384, 600], [428, 600]], dim);
    text(lab, 682, 487, 'Deflector', { anchor: 'end', fill: 'var(--g5)', size: 16, weight: 500 }); leader(lab, [[604, 484], [520, 487]], dim);
    text(lab, 688, 604, 'Stbd Nacelle', { anchor: 'end', fill: 'var(--g5)', size: 14, weight: 500 }); leader(lab, [[612, 600], [580, 600]], dim);
    text(lab, 682, 904, 'Multi-Vector Calibration', { anchor: 'end', fill: 'var(--g4)', size: 17, weight: 300 });

    /* ---- right column: six slider meters, nine mode buttons, contact log ---- */
    const RX = 712;
    const meterNames = ['GRAV', 'SUBSP', 'EM FLX', 'THRM', 'NEUT', 'TACH'];
    const meters = meterNames.map((n, i) => meter(layer, RX + (i % 3) * 74, i < 3 ? 168 : 372, n, 130));

    const MODES = [['passive', 'PASV', 24], ['active', 'ACTV', 40], ['narrow', 'NARW', 12], ['wide', 'WIDE', 60], ['deep', 'DEEP', 16], ['burst', 'BRST', 90], ['track', 'TRCK', 8], ['lock', 'LOCK', 0], ['reset', 'RSET', 24]];
    let mode = 'passive', step = 24;
    const modeBtns = MODES.map(([k, label], i) => Object.assign(block(layer, RX + (i % 3) * 76.5, 580 + Math.floor(i / 3) * 40, 70, 34, { label, size: 15, align: 'middle', btn: true, id: `pg:mode:${k}`, fill: 'var(--g2)', color: 'var(--g5)' }), { key: k, step: MODES[i][2] }));
    const paintModes = () => modeBtns.forEach((b) => paint(b, b.key === mode ? ['var(--c3)', '#000'] : ['var(--g2)', 'var(--g5)']));
    paintModes();

    block(layer, RX, 706, 223, 22, { fill: 'var(--c1)', label: 'Contact Log', align: 'start', inset: 14, dot: 'var(--c3)', size: 15, color: 'var(--c4)' });
    const fmtC = [(c) => c.id, (c) => String(c.brg).padStart(3, '0') + '°', (c) => (c.rng * 12).toFixed(1) + ' AU', (c) => c.cls];
    const cm = core.matrix(layer, { x: RX, y: 746, rows: contacts.length, cols: [0, 56, 112, 168], pitch: 18, size: 13, gen: (c, r) => fmtC[c](contacts[r]), color: (c, r) => (c === 3 ? CLS[contacts[r].cls] : 'var(--g5)') });
    const refreshRow = (r) => { [...cm.children].slice(r * 4, r * 4 + 4).forEach((n, c) => { n.textContent = fmtC[c](contacts[r]); if (c === 3) n.setAttribute('fill', CLS[contacts[r].cls]); }); place(r); };

    /* ---- bottom row: five system tiles bound to the ship model ---- */
    const SYSN = [['warpCore', 'Warp Core'], ['impulse', 'Impulse'], ['sensors', 'Sensors'], ['deflector', 'Deflector'], ['phasers', 'Phasers']];
    const btiles = SYSN.map(([id, label], i) => {
      const x = 131 + i * 162, b = block(layer, x, 946, 154, 72, { label, align: 'start', inset: 14, dot: true, size: 17, color: '#000' });
      b.label.setAttribute('y', 972); b.sys = id;
      b.val = text(b, x + 140, 1006, '', { anchor: 'end', fill: '#000', size: 15, weight: 600 });
      return b;
    });
    const showTile = (b, s) => { tone(b, SYS_STYLE[s]); b.val.textContent = s.toUpperCase(); };
    btiles.forEach((b) => showTile(b, sys.get(b.sys).state));
    sys.on((n, s) => btiles.forEach((b) => b.sys === n.id && showTile(b, s)));

    /* ---- ambient ---- */
    let phase = 0, cell = 0, ang = 0;
    sc.every(430, () => { phase = (phase + 1) % arcs.length; arcs.forEach((a, i) => a.setAttribute('opacity', i === phase ? 1 : 0.35)); });
    sc.every(260, () => { cell = (cell + 1) % ship.cellCount; ship.runCells(cell); });
    sc.every(700, () => { ang += step; sweep.style.transform = `rotate(${ang}deg)`; });
    sc.every(2100, () => { const i = R.int(0, contacts.length - 1), c = contacts[i]; if (R.chance(0.12)) Object.assign(c, mk()); else { c.brg = (c.brg + R.int(-7, 7) + 360) % 360; c.rng = Math.max(0.12, Math.min(0.97, c.rng + R.range(-0.05, 0.05))); } refreshRow(i); });
    sc.every(2700, () => { if (sys.get('sensors').state === 'nominal') meters.forEach((m, i) => sc.after(i * 140, () => m.set(R.range(0.15, 0.95)))); });
    sc.every(1700, () => gauges.forEach((gv) => gv.set(R.range(0.05, 0.95))));
    sc.every(1300, moveZoom);
    sc.every(900, () => { for (let i = 0; i < 3; i++) { const b = R.pick(tiles); tone(b, R.chance(0.1) ? R.pick(HOT) : R.pick(STYLES)); if (R.chance(0.5)) b.label.textContent = FMT.word(); } });
    core.ambient.lights(lit);
    cm.run(sc); tm.run(sc);

    /* mode buttons: each sets the sweep rate; LOCK holds the dial still */
    const press = (e) => {
      const b = e.target.closest('.btn'), id = b && b.getAttribute('data-id');
      if (!id || id.indexOf('pg:') !== 0) return;
      if (id === 'pg:nav:main') { app.page(app.pageMain); return; }
      const m = modeBtns.find((x) => id === `pg:mode:${x.key}`);
      if (!m) return;
      mode = m.key === 'reset' ? 'passive' : m.key; step = (MODES.find((x) => x[0] === mode) || MODES[0])[2];
      paintModes();
    };
    layer.addEventListener('click', press);
    layer.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') press(e); });
  }

  /* ===================================================================== RIGHT */
  const KEY = 'lcars.console.settings.v1';
  const DEFAULTS = { auto: 'on', level: 'normal', idle: '120', alerts: 'on', shift: 'on', gray: 'off', audio: 'off', glow: 'off', margin: '0' };
  const store = {
    load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } },
    save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } },
  };

  function buildRight(layer, app, C) {
    const { STYLES, paint, HOT } = C;
    const sc = app.sc, cfg = app.auto.config, svg = app.svg, q = new URLSearchParams(location.search);
    const defs = el('defs', null, layer);
    const fr = frame(layer, 'right');
    const lit = [];
    const filt = (id, sd) => { const f = el('filter', { id, filterUnits: 'userSpaceOnUse', x: -40, y: -40, width: 1040, height: 1160, 'color-interpolation-filters': 'sRGB' }, defs); el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: sd, result: 'b' }, f); const m = el('feMerge', null, f); el('feMergeNode', { in: 'b' }, m); el('feMergeNode', { in: 'SourceGraphic' }, m); };
    filt('lcShellGlow', 3);
    const stripe = el('pattern', { id: 'lcStripe', width: 10, height: 10, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { x: 0, y: 0, width: 5, height: 10, fill: 'var(--c2)' }, stripe);

    /* header: black strip with lights, dot strip, nav back to the main page, title */
    el('rect', { x: 25, y: 31, width: 175, height: 20, fill: '#000' }, fr.top);
    lit.push(...lights(fr.top, 37, 41, 10, { fill: 'var(--g6)', pitch: 12 }).children);
    dots(fr.top, 480, 37, ['var(--c3)', 'var(--g6)', 'var(--o2)', 'var(--g6)', 'var(--c3)', 'var(--g6)']);
    block(fr.top, 605, 29, 104, 22, { fill: 'var(--g4)', label: 'Main <', size: 13, color: '#000', align: 'middle', btn: true, id: 'pg:nav:main' });
    text(fr.top, 25, 100, 'Settings', { fill: 'var(--o4)', size: 34, weight: 300, ls: '.01em' });
    text(fr.bot, 25, 1049, 'Console Configuration', { fill: '#000', size: 17, weight: 600 });

    /* ---- settings model: the same behaviours as before, persisted in localStorage ---- */
    const S = Object.assign({}, DEFAULTS);
    const onoff = [['on', 'On'], ['off', 'Off']];
    const onOffTxt = (v) => (v ? 'On' : 'Off');
    const tick = { low: '47 s', normal: '20 s', high: '8 s' }, dwell = { low: '293 s', normal: '181 s', high: '73 s' };
    const idleTxt = (v) => (v >= 60 ? v / 60 + ' min' : v + ' s');
    let saved = false;
    const persist = () => {
      Object.assign(S, { auto: cfg.enabled ? 'on' : 'off', level: cfg.level, idle: String(cfg.idle), alerts: cfg.alerts ? 'on' : 'off', shift: cfg.shift ? 'on' : 'off', gray: app.state.gray ? 'on' : 'off' });
      saved = store.save(S);
    };
    const specs = [
      { id: 'auto', tile: 0, title: 'Auto', opts: onoff, get: () => (cfg.enabled ? 'on' : 'off'), val: () => onOffTxt(cfg.enabled), sub: () => (cfg.enabled ? ({ idle: 'Idle', active: 'Active', off: 'Off' }[app.auto.mode] || '') : 'Manual'),
        set: (k) => { if ((k === 'on') !== cfg.enabled) app.auto.toggle(); } },
      { id: 'level', tile: 1, title: 'Level', opts: [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']], get: () => cfg.level, act: () => cfg.level !== 'normal', val: () => cfg.level, sub: () => tick[cfg.level] + ' tick',
        set: (k) => { cfg.level = k; app.auto.arm(); } },
      { id: 'idle', tile: 2, title: 'Idle', opts: [['30', '30 s'], ['120', '2 min'], ['600', '10 min']], get: () => String(cfg.idle), act: () => cfg.idle !== 120, val: () => idleTxt(cfg.idle), sub: () => 'wait',
        set: (k) => { cfg.idle = +k; app.auto.arm(); } },
      { id: 'alerts', tile: 3, title: 'Alerts', opts: onoff, get: () => (cfg.alerts ? 'on' : 'off'), val: () => onOffTxt(cfg.alerts), sub: () => 'red alerts',
        set: (k) => { cfg.alerts = k === 'on'; } },
      { id: 'gray', tile: 4, title: 'Gray', opts: onoff, get: () => (app.state.gray ? 'on' : 'off'), val: () => onOffTxt(app.state.gray), sub: () => 'desaturate',
        set: (k) => app.gray(k === 'on') },
      { id: 'audio', tile: 5, title: 'Audio', opts: onoff, get: () => (L.audio.on ? 'on' : 'off'), val: () => onOffTxt(L.audio.on), sub: () => 'chirps',
        set: (k) => { if ((k === 'on') !== !!L.audio.on) L.audio.toggle(); const t = svg.querySelector('.btn[data-id="audio"] text'); if (t) t.textContent = L.audio.on ? 'Audio•On' : 'Audio•Off'; } },
      { id: 'glow', tile: 6, title: 'Glow', opts: onoff, get: () => S.glow, val: () => onOffTxt(S.glow === 'on'), sub: () => 'bloom',
        set: (k) => { S.glow = k; const m = document.getElementById('page-main'); if (m) m.style.filter = ''; L.core.glow(k === 'on'); } },
      { id: 'margin', tile: 7, title: 'Margin', opts: [['0', 'None'], ['2', '2 %'], ['4', '4 %'], ['6', '6 %']], get: () => S.margin, act: () => S.margin !== '0', val: () => (S.margin === '0' ? 'None' : S.margin + ' %'), sub: () => 'screen inset',
        set: (k) => { S.margin = k; svg.style.transition = 'transform .6s ease'; svg.style.transform = k === '0' ? '' : `scale(${1 - (2 * k) / 100})`; } },
      { id: 'shift', title: 'Shift', opts: onoff, get: () => (cfg.shift ? 'on' : 'off'), set: (k) => { cfg.shift = k === 'on'; } },
    ];
    const byId = Object.fromEntries(specs.map((s) => [s.id, s]));

    /* ---- static warp shell panel ---- */
    const WX = 40, WY = 110, WW = 600, WH = 690, CXs = 340, CYs = 336;
    const wp = g(layer);
    el('rect', { x: WX, y: WY, width: WW, height: WH, rx: 38, fill: '#000', stroke: 'var(--g3)', 'stroke-width': 3 }, wp);
    el('rect', { x: WX + 30, y: WY + 24, width: 6, height: 22, fill: 'var(--g6)' }, wp);
    el('rect', { x: WX + 42, y: WY + 24, width: 34, height: 22, fill: 'var(--g3)' }, wp);
    text(wp, WX + 88, WY + 42, 'Static Warp Shell', { fill: 'var(--g5)', size: 24, weight: 300, ls: '.03em' });
    text(wp, WX + WW - 34, WY + 42, 'Mariposa Algorithm', { anchor: 'end', fill: 'var(--g4)', size: 14 });
    lit.push(...lights(wp, 330, WY + 36, 6, { fill: 'var(--g6)', pitch: 14 }).children);
    el('rect', { x: 60, y: 172, width: 560, height: 328, rx: 10, fill: 'none', stroke: 'var(--g2)', 'stroke-width': 1.5 }, wp);
    const shell = g(wp, { filter: 'url(#lcShellGlow)' });
    const rg = el('radialGradient', { id: 'lcShellRg' }, defs);
    el('stop', { offset: 0, 'stop-color': '#37A6D1', 'stop-opacity': 0.45 }, rg); el('stop', { offset: 1, 'stop-color': '#37A6D1', 'stop-opacity': 0 }, rg);
    el('ellipse', { cx: CXs, cy: CYs, rx: 270, ry: 104, fill: 'url(#lcShellRg)' }, shell);
    for (let k = 1; k <= 7; k++) el('ellipse', { cx: CXs - k * 3, cy: CYs, rx: 40 + k * 33, ry: 10 + k * 13, fill: 'none', stroke: k % 2 ? 'var(--c3)' : 'var(--c2)', 'stroke-width': k === 7 ? 2.4 : 1.2, opacity: 0.9 - k * 0.08 }, shell);
    for (let k = -3; k <= 3; k++) { if (!k) continue; el('path', { d: `M${CXs - 280} ${CYs}C${CXs - 150} ${CYs + k * 34} ${CXs + 80} ${CYs + k * 38} ${CXs + 285} ${CYs}`, fill: 'none', stroke: 'var(--c2)', 'stroke-width': 1, opacity: 0.7 }, shell); }
    el('line', { x1: CXs - 290, y1: CYs, x2: CXs + 290, y2: CYs, stroke: 'var(--c1)', 'stroke-width': 1, 'stroke-dasharray': '8 6' }, shell);
    const sg = g(shell, { transform: `translate(${CXs + 70} ${CYs}) scale(.15)` });
    const sh = LCARS.ships.plan(sg, { seed: 19 });
    sh.clearFault();
    text(wp, 76, 488, 'Warp 4.0', { fill: 'var(--g5)', size: 16, weight: 500 });
    text(wp, 250, 488, 'Bubble 1.2 km', { fill: 'var(--o4)', size: 16, weight: 500 });
    text(wp, 604, 488, 'Sigma 0.84', { anchor: 'end', fill: 'var(--g5)', size: 16, weight: 500 });

    /* sliders and X-Y pad under the plot */
    const pad = xyPad(wp, 60, 520, 200, 160, 'WARP X/Y');
    const sl = ['Warp', 'Bubble', 'Sigma', 'Flux'].map((n, i) => ({
      g: gaugeH(wp, 290, 528 + i * 38, 262, { label: n, fill: i === 1 ? 'var(--o2)' : 'var(--c3)' }),
      v: text(wp, 618, 547 + i * 38, '', { anchor: 'end', fill: 'var(--g5)', size: 16, weight: 500 }),
    }));

    /* 4 x 4 numeric table */
    block(wp, 60, 684, 560, 22, { fill: 'var(--g4)', label: 'Field Matrix • 4 x 4', align: 'start', inset: 14, dot: true, size: 15, color: '#000' });
    const mx = core.matrix(wp, { x: 60, y: 724, rows: 4, cols: [0, 140, 280, 420], pitch: 18, size: 14, gen: () => R.pick([FMT.dec, FMT.pair, FMT.int])(), color: () => R.pick(['var(--g5)', 'var(--g4)', 'var(--c3)']) });
    text(wp, 60, 795, 'Static shell model • no live feed', { fill: 'var(--g4)', size: 13, weight: 500, ls: '.06em' });

    /* ---- right column: autopilot readouts, colour blocks, 2 x 2 buttons, zone gauges ---- */
    const RC = 680, RW = 255;
    block(layer, RC, 168, RW, 26, { fill: 'var(--c1)', label: 'Autopilot Status', align: 'start', inset: 14, dot: 'var(--c3)', size: 16, color: 'var(--c4)' });
    const readout = ['Mode', 'Tick Period', 'Dwell Minimum', 'Idle Wait', 'Storage'].map((t, i) => {
      const y = 202 + i * 32;
      block(layer, RC, y, 170, 26, { fill: 'var(--g2)', label: t, align: 'start', inset: 10, size: 15, color: 'var(--g5)' });
      return block(layer, RC + 174, y, 81, 26, { fill: 'var(--c1)', label: '', size: 16, color: 'var(--c4)' });
    });
    const swatch = [['var(--g4)', '#000'], ['var(--c2)', 'var(--c5)'], ['var(--o3)', '#000'], ['var(--g2)', 'var(--g5)']].map((s, i) => block(layer, RC + i * 65, 366, 60, 26, { fill: s[0], label: FMT.pair(), size: 14, color: s[1] }));

    const SQ = [['pg:shift', 'Shift', 'var(--g2)', 'var(--g5)'], ['pg:restore', 'Restore', 'var(--o3)', '#000'], ['pg:nav:main', 'Centre', 'var(--g2)', 'var(--g5)'], ['pg:save', 'Save', 'var(--c2)', 'var(--c5)']];
    const sq = SQ.map(([id, label, f, c], i) => block(layer, RC + (i % 2) * 130, 404 + Math.floor(i / 2) * 66, 125, 60, { btn: true, id, label, size: 18, align: 'middle', fill: f, color: c }));

    el('rect', { x: RC, y: 546, width: RW, height: 22, fill: 'url(#lcStripe)' }, layer);
    text(layer, RC, 590, 'Restore clears the saved settings', { fill: 'var(--g4)', size: 13, weight: 500, ls: '.06em' });

    block(layer, RC, 608, RW, 22, { fill: 'var(--g4)', label: 'Zone Optimization • J.138', align: 'start', inset: 10, size: 14, color: '#000' });
    const zg = [['Shell', 'var(--c3)'], ['Flux', 'var(--c3)'], ['Gain', 'var(--o2)']].map(([l, c], i) => gaugeH(layer, RC, 640 + i * 28, RW, { label: l, fill: c }));
    const zm = core.matrix(layer, { x: RC, y: 752, rows: 4, cols: [0, 64, 128, 192], pitch: 18, size: 13, gen: () => FMT.pair(), color: () => R.pick(['var(--g5)', 'var(--c3)']) });

    /* ---- bottom row: eight real toggle tiles ---- */
    const tileSpecs = specs.filter((s) => s.tile != null).sort((a, b) => a.tile - b.tile);
    tileSpecs.forEach((sp, i) => {
      const x = 25 + i * 103, y = 840;
      sp.G = block(layer, x, y, 95, 150, { fill: 'var(--g2)', label: sp.title, align: 'start', inset: 12, size: 16, color: 'var(--g5)', btn: true, id: `pg:set:${sp.id}` });
      sp.G.label.setAttribute('y', y + 26);
      sp.tv = text(sp.G, x + 12, y + 96, '', { fill: 'var(--g6)', size: 26, weight: 400 });
      sp.ts = text(sp.G, x + 12, y + 122, '', { fill: 'var(--g4)', size: 13, weight: 500, ls: '.04em' });
      lit.push(...lights(sp.G, x + 12, y + 138, 4, { fill: 'var(--g4)', pitch: 10, r: 2.5 }).children);
    });

    /* ---- refresh: every control shows its live value; active ones are highlighted ---- */
    const refresh = () => {
      tileSpecs.forEach((sp) => {
        const on = sp.act ? sp.act() : sp.get() === 'on';
        sp.G.rect.setAttribute('fill', on ? 'var(--c3)' : 'var(--g2)');
        sp.G.label.setAttribute('fill', on ? '#000' : 'var(--g5)');
        sp.tv.setAttribute('fill', on ? '#000' : 'var(--g6)');
        sp.ts.setAttribute('fill', on ? '#000' : 'var(--g4)');
        const cur = sp.get(), o = sp.opts.find((p) => p[0] === cur);
        sp.tv.textContent = sp.val ? sp.val() : o ? o[1] : String(cur);
        sp.ts.textContent = sp.sub ? sp.sub() : '';
      });
      const mode = cfg.enabled ? ({ idle: 'Idle', active: 'Active' }[app.auto.mode] || 'Off') : 'Off';
      readout[0].label.textContent = mode;
      readout[1].label.textContent = tick[cfg.level] || '-';
      readout[2].label.textContent = dwell[cfg.level] || '-';
      readout[3].label.textContent = idleTxt(cfg.idle);
      readout[4].label.textContent = saved ? 'Saved' : 'Session';
      sq.forEach((b) => {
        if (b.getAttribute('data-id') === 'pg:shift') { b.label.textContent = cfg.shift ? 'Shift On' : 'Shift Off'; b.rect.setAttribute('stroke', cfg.shift ? 'var(--c5)' : 'none'); b.rect.setAttribute('stroke-width', 2); }
      });
    };
    const choose = (id, key) => {
      const sp = byId[id]; if (!sp) return;
      sp.set(key);
      persist(); refresh();
    };
    const cycle = (sp) => { const i = sp.opts.findIndex((o) => o[0] === sp.get()); choose(sp.id, sp.opts[(i + 1) % sp.opts.length][0]); };
    const restore = () => {
      specs.forEach((sp) => sp.set(DEFAULTS[sp.id]));
      Object.assign(S, DEFAULTS);
      try { localStorage.removeItem(KEY); } catch (e) { /* storage blocked */ }
      saved = false; refresh();
    };
    const press = (e) => {
      const b = e.target.closest('.btn'), id = b && b.getAttribute('data-id');
      if (!id || id.indexOf('pg:') !== 0) return;
      const p = id.split(':');
      if (p[1] === 'set' && byId[p[2]]) cycle(byId[p[2]]);
      else if (id === 'pg:shift') choose('shift', cfg.shift ? 'off' : 'on');
      else if (id === 'pg:restore') restore();
      else if (id === 'pg:save') { persist(); refresh(); }
      else if (id === 'pg:nav:main') app.page(app.pageMain);
    };
    layer.addEventListener('click', press);
    layer.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') press(e); });

    /* restore what was saved; URL parameters for autopilot win over stored values */
    const skip = { auto: q.has('automode'), level: q.has('level') || q.has('automode'), idle: q.has('idle') };
    const st0 = store.load(); saved = Object.keys(st0).length > 0;
    specs.forEach((sp) => { if (sp.id === 'audio' || skip[sp.id] || st0[sp.id] == null || st0[sp.id] === sp.get()) return; try { sp.set(String(st0[sp.id])); } catch (e) { /* ignore */ } });
    refresh();
    app.auto.on(refresh);
    app.on((e) => (e === 'gray' || e === 'alert') && refresh());

    /* ---- ambient ---- */
    sc.every(700, refresh);
    sc.every(1900, () => zg.forEach((z) => z.set(R.range(0.1, 0.95))));
    sc.every(1100, () => sl.forEach((s) => { const v = R.range(0.1, 0.95); s.g.set(v); s.v.textContent = (v * 4).toFixed(2); }));
    sc.every(1500, pad);
    let cell = 0;
    sc.every(260, () => { cell = (cell + 1) % sh.cellCount; sh.runCells(cell); });
    sc.every(900, () => { for (let i = 0; i < 3; i++) { const b = R.pick(swatch); paint(b, R.chance(0.1) ? R.pick(HOT) : R.pick(STYLES)); } });
    core.ambient.lights(lit);
    mx.run(sc); zm.run(sc);
  }

  window.CONSOLE_PAGES = {
    left(layer, app) { when((C) => buildLeft(layer, app, C)); },
    right(layer, app) { when((C) => buildRight(layer, app, C)); },
  };
})();
