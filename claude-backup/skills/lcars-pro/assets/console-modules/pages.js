/* Side pages of the console panorama. Each is a 960 x 1080 group that the shell has already
   placed flush against the main page: left at world x -960 (its right edge touches the main
   page), right at world x 1920 (its left edge touches the main page).
   left : Ventral View / Subspace Sensor Array. One continuous stem with stacked elbows at both ends whose second bars are the
          top and bottom edges of the ventral screen (radar dial, the vessel, contacts as tagged blips), then four tall gauges
          and six sweep-mode pills. Few, large zones; the frame is the heaviest mass and recedes behind the content.
   right: Settings (persisted controls as toggle tiles) and the Static Warp Shell: one recessed screen, three large zones
          (the shell with four wide sliders, autopilot readouts with the 2 x 2 buttons and the X/Y pad, the key strip).
   Everything is drawn once at load. Motion is ambient only: lights, blinks, dash bars,
   matrices and app.sc clocks. Nothing replays when a page is shown. */
(function () {
  'use strict';
  const L = window.LCARS, core = L.core;
  const { R, el, g, block, pill, text, elbow, lights, gaugeH, leader, FMT, polar, sector } = L;
  const rad = (d) => (d * Math.PI) / 180;

  /* Wait for the shell helpers, then draw. */
  function when(fn, n = 0) { const C = window.CONSOLE; if (C && C.sys && C.paint) fn(C); else if (n < 400) setTimeout(() => when(fn, n + 1), 0); }

  /* Frame: heavy elbows at outer corners with 12-unit punched stem notches and unequal
     bar segments separated by 12-unit black gaps running flush to the main-page seam. */
  function frame(layer, side) {
    const top = g(layer), bot = g(layer);
    if (side === 'left') {
      /* One continuous stem: two stacked elbows at each end with flat segments between. The second elbow at the top and the
         one at the bottom run out to the right as the top and bottom edges of the ventral screen, so the screen reads as a
         window cut into the frame. The second pair is the darker gradient so the heavy frame recedes behind the content. */
      el('path', { d: elbow({ x: 25, y: 24, w: 225, h: 136, bar: 34, stem: 86, R: 60, r: 30, corner: 'tl' }), fill: 'url(#frameA)' }, top);
      el('rect', { x: 99, y: 140, width: 12, height: 12, fill: '#000' }, top);
      el('rect', { x: 384, y: 24, width: 148, height: 34, fill: 'var(--g2)' }, top);
      el('rect', { x: 544, y: 24, width: 196, height: 34, fill: 'var(--g1)' }, top);
      el('rect', { x: 752, y: 24, width: 208, height: 34, fill: 'var(--g2)' }, top);
      el('rect', { x: 752, y: 24, width: 14, height: 34, fill: 'var(--o3)' }, top);
      el('path', { d: elbow({ x: 25, y: 172, w: 673, h: 162, bar: 22, stem: 86, R: 50, r: 24, corner: 'tl' }), fill: 'url(#frameB)' }, top);
      el('rect', { x: 99, y: 318, width: 12, height: 10, fill: '#000' }, top);
      const seg = (y, h, fill, tag, ink) => { el('rect', { x: 25, y, width: 86, height: h, fill }, top); text(top, 105, y + h - 8, tag, { anchor: 'end', fill: ink, size: 12, weight: 600 }); };
      seg(346, 168, 'var(--g2)', 'SA-01', 'var(--g5)');
      seg(526, 186, 'var(--c1)', 'VV-02', 'var(--c4)');
      el('path', { d: elbow({ x: 25, y: 724, w: 673, h: 203, bar: 22, stem: 86, R: 50, r: 24, corner: 'bl' }), fill: 'url(#frameBb)' }, bot);
      el('rect', { x: 99, y: 732, width: 12, height: 10, fill: '#000' }, bot);

      el('path', { d: elbow({ x: 25, y: 939, w: 192, h: 116, bar: 25, stem: 86, R: 60, r: 30, corner: 'bl' }), fill: 'url(#frameAb)' }, bot);
      el('rect', { x: 99, y: 947, width: 12, height: 10, fill: '#000' }, bot);
      el('rect', { x: 229, y: 1030, width: 186, height: 25, fill: 'var(--g1)' }, bot);
      el('rect', { x: 427, y: 1030, width: 112, height: 25, fill: 'var(--g3)' }, bot);
      el('rect', { x: 551, y: 1030, width: 138, height: 25, fill: 'var(--g1)' }, bot);
      el('rect', { x: 701, y: 1030, width: 259, height: 25, fill: 'var(--g2)' }, bot);
    } else {
      el('rect', { x: 0, y: 24, width: 204, height: 34, fill: 'var(--g1)' }, top);
      el('rect', { x: 216, y: 24, width: 234, height: 34, fill: 'var(--g2)' }, top);
      el('rect', { x: 600, y: 24, width: 131, height: 34, fill: 'var(--g3)' }, top);
      el('path', { d: elbow({ x: 743, y: 24, w: 192, h: 136, bar: 34, stem: 86, R: 60, r: 30, corner: 'tr' }), fill: 'url(#frameA)' }, top);
      el('rect', { x: 849, y: 140, width: 12, height: 12, fill: '#000' }, top);

      el('rect', { x: 0, y: 1030, width: 290, height: 25, fill: 'var(--g2)' }, bot);
      el('rect', { x: 302, y: 1030, width: 172, height: 25, fill: 'var(--g1)' }, bot);
      el('rect', { x: 486, y: 1030, width: 122, height: 25, fill: 'var(--g3)' }, bot);
      el('rect', { x: 620, y: 1030, width: 111, height: 25, fill: 'var(--g2)' }, bot);
      el('path', { d: elbow({ x: 743, y: 858, w: 192, h: 197, bar: 25, stem: 86, R: 60, r: 30, corner: 'br' }), fill: 'url(#frameAb)' }, bot);
      el('rect', { x: 849, y: 866, width: 12, height: 12, fill: '#000' }, bot);
    }
    return { top, bot };
  }

  const dots = (G, x, y, cols) => cols.forEach((c, i) => el('rect', { x: x + i * 12, y, width: 8, height: 8, fill: c }, G));

  /* Open Okudagram column header: flush pill cap, thin horizontal rule, end notch. */
  const colHead = (G, x, y, w, label, pw = 126, tone = 'var(--g3)', ink = '#000') => {
    pill(G, x, y, pw, 20, { fill: tone, label, size: 12, color: ink });
    el('line', { x1: x + pw + 6, y1: y + 10, x2: x + w, y2: y + 10, stroke: 'var(--g3)', 'stroke-width': 1.4, opacity: 0.78 }, G);
    el('rect', { x: x + w - 4, y: y + 6, width: 4, height: 8, fill: 'var(--c2)' }, G);
  };

  /* Calibrated X-Y reticle pad: recessed slate well, concentric reticle rings, ticks,
     optional compositor-driven sweeping vector, and wandering target cursor. */
  function xyPad(G, x, y, w, h, tag, o = {}) {
    const cx = x + w / 2, cy = y + h / 2, rr = Math.min(w, h) * 0.4;
    el('rect', { x, y, width: w, height: h, rx: 6, fill: 'var(--c0)', 'fill-opacity': 0.36 }, G);
    el('path', { d: `M${x} ${y + 12}V${y + 4}A4 4 0 0 1 ${x + 4} ${y}H${x + 12}M${x + w - 12} ${y}H${x + w - 4}A4 4 0 0 1 ${x + w} ${y + 4}V${y + 12}M${x} ${y + h - 12}V${y + h - 4}A4 4 0 0 0 ${x + 4} ${y + h}H${x + 12}M${x + w - 12} ${y + h}H${x + w - 4}A4 4 0 0 0 ${x + w} ${y + h - 4}V${y + h - 12}`, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 1.2, opacity: 0.72 }, G);
    el('circle', { cx, cy, r: rr, fill: 'var(--c1)', 'fill-opacity': 0.16, stroke: 'var(--c2)', 'stroke-width': 1.1, opacity: 0.85 }, G);
    [0.34, 0.67].forEach((k) => el('circle', { cx, cy, r: rr * k, fill: 'none', stroke: 'var(--c2)', 'stroke-width': 0.85, opacity: 0.6 }, G));
    let td = `M${cx} ${cy - rr - 6}V${cy + rr + 6}M${cx - rr - 6} ${cy}H${cx + rr + 6}`;
    for (let i = 0; i < 24; i++) {
      const maj = i % 6 === 0, [x0, y0] = polar(cx, cy, rr - (maj ? 7 : 3.5), rad(i * 15)), [x1, y1] = polar(cx, cy, rr, rad(i * 15));
      td += `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    for (const s of [-0.67, -0.34, 0.34, 0.67]) {
      td += `M${(cx + rr * s).toFixed(1)} ${(cy - 3).toFixed(1)}V${(cy + 3).toFixed(1)}M${(cx - 3).toFixed(1)} ${(cy + rr * s).toFixed(1)}H${(cx + 3).toFixed(1)}`;
    }
    el('path', { d: td, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 0.85, opacity: 0.6 }, G);
    if (o.spin) {
      const sw = g(G);
      el('circle', { cx, cy, r: rr, fill: 'none', stroke: 'var(--c2)', 'stroke-width': 0.8, opacity: 0.3 }, sw);
      el('path', { d: sector(cx, cy, 4, rr - 1, rad(-122), rad(-90)), fill: 'var(--c3)', opacity: 0.24 }, sw);
      el('line', { x1: cx, y1: cy, x2: cx, y2: cy - rr, stroke: 'var(--c4)', 'stroke-width': 1.3 }, sw);
      if (L.motion && L.motion.spin) L.motion.spin(sw, { axis: 'Z', period: o.period || 9, sc: o.sc });
    }
    if (tag) text(G, x + 10, y + 17, tag, { fill: 'var(--g4)', size: 12, weight: 500, ls: '.04em' });
    const d = g(G);
    el('circle', { r: 7.5, fill: 'none', stroke: 'var(--c4)', 'stroke-width': 1.6 }, d);
    el('circle', { r: 2.5, fill: 'var(--o3)' }, d);
    const xv = text(G, x + 10, y + h - 8, '', { fill: 'var(--g5)', size: 13 }), yv = text(G, x + w - 10, y + h - 8, '', { anchor: 'end', fill: 'var(--g5)', size: 13 });
    const put = (px, py) => { d.style.transform = `translate(${x + px}px, ${y + py}px)`; xv.textContent = 'X ' + (px / w).toFixed(2); yv.textContent = 'Y ' + (1 - py / h).toFixed(2); };
    put(w / 2, h / 2);
    const mr = rr * 0.68;
    return () => { const a = R.range(0, Math.PI * 2), r = R.range(8, mr); put(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); };
  }

  /* Vertical slider meter: coloured header block, raw count above a graduated scale, rail with thumb, status slivers and a large
     readout. Sized for a tall two-by-two bay, so a handful of meters read as instruments rather than as a row of small widgets. */
  function meter(G, x, y, name, h, ch, w = 105, tone = ['var(--g3)', '#000']) {
    el('rect', { x, y, width: w, height: 26, fill: tone[0] }, G);
    text(G, x + 9, y + 18, name, { fill: tone[1], size: 14, weight: 600, ls: '.03em' });
    if (ch) text(G, x + w - 9, y + 18, ch, { anchor: 'end', fill: tone[1], size: 13, weight: 500 });
    const raw = text(G, x + w - 2, y + 54, '', { anchor: 'end', fill: 'var(--g5)', size: 22, weight: 400 });
    const rx = x + 26, ry = y + 68;
    el('rect', { x: rx - 14, y: ry + 6, width: 4, height: h * 0.34, fill: 'var(--o3)', opacity: 0.85 }, G);
    el('rect', { x: rx - 14, y: ry + h * 0.44, width: 4, height: h * 0.2, fill: 'var(--c2)', opacity: 0.8 }, G);
    el('rect', { x: rx - 14, y: ry + h * 0.7, width: 4, height: h * 0.24, fill: 'var(--g2)' }, G);
    el('path', { d: `M${rx + 18} ${ry - 2}H${rx + 23}V${ry + h + 2}H${rx + 18}`, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 1 }, G);
    el('rect', { x: rx, y: ry, width: 10, height: h, fill: 'var(--c1)' }, G);
    const fill = el('rect', { x: rx, y: ry, width: 10, height: h, fill: 'var(--c3)' }, G);
    const thumb = el('rect', { x: rx - 7, y: ry, width: 24, height: 7, fill: 'var(--g5)', stroke: '#000', 'stroke-width': 0.8 }, G);
    for (let i = 0; i <= 20; i++) {
      const maj = i % 5 === 0, ty = ry + (h * i) / 20;
      el('rect', { x: rx + 27, y: ty - 0.4, width: maj ? 9 : 4, height: maj ? 1.3 : 0.8, fill: maj ? 'var(--g4)' : 'var(--g3)' }, G);
      if (maj) text(G, rx + 41, ty + 4, String((20 - i) * 5).padStart(2, '0'), { fill: 'var(--g4)', size: 12, weight: 400 });
    }
    el('rect', { x, y: ry + h + 10, width: w, height: 1.4, fill: 'var(--g2)' }, G);
    const read = text(G, x + w - 2, ry + h + 36, '', { anchor: 'end', fill: 'var(--g5)', size: 21, weight: 400 });
    const set = (v) => {
      const py = ry + (1 - v) * h;
      thumb.setAttribute('y', py - 3.5); fill.setAttribute('y', py); fill.setAttribute('height', v * h);
      read.textContent = String(Math.round(v * 100)).padStart(2, '0') + '%';
      raw.textContent = String(Math.round(400 + v * 9200));
    };
    set(R.range(0.2, 0.9));
    return { set, tab: G };
  }

  /* ====================================================================== LEFT */
  function buildLeft(layer, app, C) {
    const { sys, paint, SYS_STYLE } = C;
    const sc = app.sc, lit = [];
    const fr = frame(layer, 'left');
    const tone = (b, s) => { paint(b, s); if (b.val) b.val.setAttribute('fill', s[1]); };

    /* header: segmented top bar, flush nav button, inset light slots; the class line is the page's large, quiet title */
    block(fr.top, 262, 24, 110, 34, { fill: 'var(--g4)', label: 'Main >', size: 14, color: '#000', align: 'middle', btn: true, id: 'pg:nav:main' });
    dots(fr.top, 404, 37, ['var(--o2)', 'var(--c3)', 'var(--g6)', 'var(--g6)', 'var(--c3)', 'var(--o3)']);
    el('rect', { x: 556, y: 31, width: 172, height: 20, fill: '#000' }, fr.top);
    lit.push(...lights(fr.top, 568, 41, 10, { fill: 'var(--g6)', pitch: 13 }).children);
    text(fr.top, 129, 112, `${C.CONFIG.ship.class} Starship`, { fill: 'var(--g5)', size: 34, weight: 300, ls: '.02em' });
    el('rect', { x: 129, y: 124, width: 569, height: 2.4, fill: 'var(--g2)' }, fr.top);
    el('rect', { x: 129, y: 132, width: 569, height: 1, fill: 'var(--g1)' }, fr.top);
    /* the page title breaks the upper branch of the frame like a notch; the caption sits on the lower branch */
    el('rect', { x: 462, y: 164, width: 180, height: 46, fill: '#000' }, fr.top);
    text(fr.top, 634, 204, 'Ventral View', { anchor: 'end', fill: 'var(--o4)', size: 36, weight: 300, ls: '.01em' });
    el('rect', { x: 241, y: 1035, width: 162, height: 15, fill: '#000' }, fr.bot);
    lit.push(...lights(fr.bot, 253, 1042.5, 9, { fill: 'var(--g6)', pitch: 13, r: 3.5 }).children);
    el('rect', { x: 563, y: 1035, width: 114, height: 15, fill: '#000' }, fr.bot);
    lit.push(...lights(fr.bot, 575, 1042.5, 6, { fill: 'var(--g6)', pitch: 14, r: 3.5 }).children);
    text(fr.bot, 718, 1050, 'Subspace Sensor Array', { fill: 'var(--g5)', size: 20, weight: 500, ls: '.04em' });

    /* the flat stem segments carry a quiet column of live numbers, so the heavy frame is not an empty slab */
    const stemMx = [
      core.matrix(layer, { x: 33, y: 376, rows: 5, cols: [0], pitch: 27, size: 14, gen: () => FMT.pair(), color: () => 'var(--g5)' }),
      core.matrix(layer, { x: 33, y: 556, rows: 6, cols: [0], pitch: 27, size: 14, gen: () => FMT.pair(), color: () => 'var(--c4)' }),
    ];
    text(fr.bot, 690, 898, 'Multi-Vector Calibration', { anchor: 'end', fill: 'var(--g5)', size: 18, weight: 400, ls: '.05em' });

    /* ---- the ventral screen: a window between the two branches (x 111..698, y 194..905), with a faint instrument grid and edge rulers ---- */
    const CX = 410, CY = 400, S = 0.4, DR = 166;
    const scr = g(layer);
    let gd = '', rt = '';
    for (let i = 0; i <= 11; i++) gd += `M${135 + i * 48} 200V900`;
    for (let i = 0; i <= 14; i++) gd += `M120 ${204 + i * 48}H690`;
    el('path', { d: gd, fill: 'none', stroke: 'var(--g1)', 'stroke-width': 1, opacity: 0.8 }, scr);
    el('path', { d: `M${CX} 200V900M120 ${CY}H690`, fill: 'none', stroke: 'var(--g2)', 'stroke-width': 1, opacity: 0.8 }, scr);
    for (let i = 0; i <= 46; i++) { const x = 135 + i * 12, l = i % 5 ? 4 : 8; rt += `M${x} 197v${l}M${x} 902v${-l}`; }
    for (let i = 0; i <= 56; i++) { const y = 218 + i * 12, l = i % 5 ? 4 : 8; rt += `M114 ${y}h${l}M695 ${y}h${-l}`; }
    el('path', { d: rt, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 1, opacity: 0.7 }, scr);

    const dial = g(layer);
    el('circle', { cx: CX, cy: CY, r: DR, fill: '#000', stroke: 'var(--g3)', 'stroke-width': 2.6 }, dial);
    [0.25, 0.5, 0.75].forEach((k) => el('circle', { cx: CX, cy: CY, r: DR * k, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1 }, dial));
    for (let i = 0; i < 12; i++) { const [x0, y0] = polar(CX, CY, 14, rad(i * 30)), [x1, y1] = polar(CX, CY, DR, rad(i * 30)); el('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: 'var(--c1)', 'stroke-width': 0.8 }, dial); }
    for (let i = 0; i < 72; i++) { const m = i % 6 === 0, [x0, y0] = polar(CX, CY, DR - (m ? 10 : 5), rad(i * 5)), [x1, y1] = polar(CX, CY, DR, rad(i * 5)); el('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: 'var(--g5)', 'stroke-width': m ? 1.4 : 0.7, opacity: m ? 0.95 : 0.55 }, dial); }
    [['000', 0, -1], ['090', 1, 0], ['270', -1, 0]].forEach(([t, dx, dy]) => text(dial, CX + dx * (DR + 16), CY + dy * (DR + 16) + 4, t, { anchor: 'middle', fill: 'var(--g4)', size: 12, weight: 500 }));

    const sweep = g(dial, { style: 'transform-box:fill-box;transform-origin:50% 50%' });
    el('circle', { cx: CX, cy: CY, r: DR, fill: 'none' }, sweep);
    for (let k = 0; k < 6; k++) el('path', { d: sector(CX, CY, 8, DR - 2, rad(-90 - (k + 1) * 6), rad(-90 - k * 6)), fill: 'var(--c3)', opacity: 0.45 - k * 0.065 }, sweep);
    el('line', { x1: CX, y1: CY, x2: CX, y2: CY - DR, stroke: 'var(--c5)', 'stroke-width': 1.6 }, sweep);

    /* contacts: coloured blips on the dial, each with its own small tag (the dial is the log) */
    const CLS = { FRIEND: 'var(--c5)', UNKN: 'var(--o4)', DEBRIS: 'var(--g6)', NAV: 'var(--c6)' };
    const mk = () => ({ id: `C-${R.int(10, 99)}`, brg: R.int(0, 359), rng: R.range(0.2, 0.94), cls: R.pick(['FRIEND', 'UNKN', 'UNKN', 'DEBRIS', 'NAV']) });
    const contacts = Array.from({ length: 5 }, mk);
    const cdots = contacts.map(() => el('circle', { r: 4.5 }, dial));
    const ctags = contacts.map(() => text(dial, 0, 0, '', { fill: 'var(--g5)', size: 11, weight: 500, ls: '.04em' }));
    const place = (i) => {
      const c = contacts[i], [x, y] = polar(CX, CY, c.rng * DR, rad(c.brg - 90));
      cdots[i].setAttribute('cx', x); cdots[i].setAttribute('cy', y); cdots[i].setAttribute('fill', CLS[c.cls]);
      ctags[i].setAttribute('x', x + 8); ctags[i].setAttribute('y', y - 6); ctags[i].textContent = c.id; ctags[i].setAttribute('fill', CLS[c.cls]);
    };
    contacts.forEach((c, i) => place(i));
    core.ambient.blink(cdots, [1.4, 3.2]);

    /* sweep cone and arcs, lit one at a time; bound to the sensors system */
    const arcsBack = g(layer, { style: 'color:var(--c3)' });
    el('path', { d: sector(CX, CY, 4, DR, rad(-90 - 40), rad(-90 + 40)), fill: 'var(--c2)', opacity: 0.12 }, arcsBack);
    const arcs = [58, 84, 110, 136, 160].map((r, i) => {
      const [x0, y0] = polar(CX, CY, r, rad(-90 - 40)), [x1, y1] = polar(CX, CY, r, rad(-90 + 40));
      return el('path', { d: `M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}`, fill: 'none', stroke: 'currentColor', 'stroke-width': 3.0 - i * 0.45, 'stroke-linecap': 'round', opacity: 0.4 }, arcsBack);
    });

    /* the vessel, rotated to vertical */
    const shipOuter = g(layer), shipIn = g(shipOuter, { transform: `translate(${CX} ${CY}) rotate(-90) scale(${S} ${-S})` });
    const ship = LCARS.ships.plan(shipIn, { seed: 61 }), P = ship.parts;
    ship.clearFault();
    const ring = g(shipIn, { 'data-part': 'sensors', style: 'color:var(--c4)' });
    el('circle', { r: 384, fill: 'none', stroke: 'currentColor', 'stroke-width': 16, 'stroke-dasharray': '3 13.4' }, ring);
    el('circle', { r: 366, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, opacity: 0.8 }, ring);
    const dish = g(shipIn, { 'data-part': 'deflector', style: 'color:var(--c5)' });
    el('circle', { cx: -392, cy: 0, r: 46, fill: '#000', stroke: 'currentColor', 'stroke-width': 7 }, dish);
    el('circle', { cx: -392, cy: 0, r: 26, fill: 'none', stroke: 'currentColor', 'stroke-width': 4 }, dish);
    el('circle', { cx: -392, cy: 0, r: 9, fill: 'currentColor' }, dish);
    core.bindMsd(sys, { sensors: [ring, arcsBack], deflector: [dish], warpCore: [P.warpCore], nacelleP: [P.nacelleP], nacelleS: [P.nacelleS], impulse: [P.impulse], phasers: [P.phasers] });
    app.on((e, v) => e === 'alert' && ship.halo.classList.toggle('hidden', !v));

    /* callouts sit in the wide margins of the screen, each on one long orthogonal leader with a single turn */
    const lab = g(layer), dim = { stroke: 'var(--c2)', sw: 1.4 };
    const callout = (lx, ly, str, anchor, pts) => {
      text(lab, lx, ly, str, { anchor, fill: 'var(--g6)', size: 14, weight: 500, ls: '.04em' });
      leader(lab, pts, dim);
      const end = pts[pts.length - 1];
      el('circle', { cx: end[0], cy: end[1], r: 2.6, fill: 'var(--c4)' }, lab);
    };
    const [L0, R0] = [150, 670];
    callout(L0, CY - 150, 'SAUCER', 'start', [[L0 + 56, CY - 154], [CX - 72, CY - 154], [CX - 72, CY - 102]]);
    callout(L0, CY + 254, 'SECONDARY HULL', 'start', [[L0 + 108, CY + 250], [CX - 14, CY + 250], [CX - 14, CY + 226]]);
    callout(R0, CY + 198, 'DEFLECTOR', 'end', [[R0 - 70, CY + 194], [CX + 16, CY + 194], [CX + 16, CY + 168]]);
    callout(L0, CY + 346, 'PORT NACELLE', 'start', [[L0 + 94, CY + 342], [CX - 72, CY + 342]]);
    callout(R0, CY + 346, 'STBD NACELLE', 'end', [[R0 - 94, CY + 342], [CX + 72, CY + 342]]);

    /* ---- right bay (x 712..935): four tall gauges in two columns, then the sweep-mode pills ---- */
    const RX = 712, RW = 223, CW = 105, CG = 13;
    colHead(layer, RX, 148, RW, 'SENSOR CHANNELS', 132);
    const MH = [['GRAV', 'var(--c2)', 'var(--c6)'], ['SUBSP', 'var(--g3)', '#000'], ['EM FLX', 'var(--o4)', '#000'], ['THRM', 'var(--g2)', 'var(--g6)']];
    const meters = MH.map(([n, f, ink], i) => meter(layer, RX + (i % 2) * (CW + CG), i < 2 ? 180 : 504, n, 204, '0' + (i + 1), CW, [f, ink]));

    text(layer, RX, 842, 'ARRAY SWEEP MODE', { fill: 'var(--g4)', size: 12, weight: 600, ls: '.05em' });
    el('line', { x1: RX + 118, y1: 838, x2: RX + RW, y2: 838, stroke: 'var(--g2)', 'stroke-width': 1.2 }, layer);
    const MODES = [['passive', 'PASV', 24], ['active', 'ACTV', 40], ['narrow', 'NARW', 12], ['wide', 'WIDE', 60], ['deep', 'DEEP', 16], ['lock', 'LOCK', 0]];
    let mode = 'passive', step = 24;
    /* flush rail segments: each row is one bar split in two, capped at its outer ends and square where the halves meet */
    const modeBtns = MODES.map(([k, label], i) => Object.assign(block(layer, RX + (i % 2) * 112, 854 + Math.floor(i / 2) * 40, 111, 32, { label, size: 16, align: 'middle', btn: true, id: `pg:mode:${k}`, fill: 'var(--g2)', color: 'var(--g5)', cap: i % 2 ? 'end' : 'start' }), { key: k, step: MODES[i][2] }));
    const paintModes = () => modeBtns.forEach((b) => {
      const act = b.key === mode;
      paint(b, act ? ['var(--c2)', 'var(--c6)'] : ['var(--g2)', 'var(--g5)']);   // flat pills: the chosen mode is a filled one, never an outlined box
      b.rect.setAttribute('stroke', 'none');
    });
    paintModes();

    /* ---- bottom row: muted LCARS status segments bound to the ship model ---- */
    const SYSN = [['warpCore', 'Warp Core', 126], ['impulse', 'Impulse', 106], ['sensors', 'Sensors', 112], ['deflector', 'Deflector', 112], ['phasers', 'Phasers', 92]];
    const BT_STYLE = {
      nominal: ['var(--c1)', 'var(--c5)'],
      standby: ['var(--g2)', 'var(--g5)'],
      degraded: ['var(--g2)', 'var(--o4)'],
      caution: ['var(--g2)', 'var(--o4)'],
      fault: ['var(--o2)', '#000'],
      offline: ['var(--g1)', 'var(--g4)'],
    };
    let bx = 129;
    const btiles = SYSN.map(([id, label, w], i) => {
      const x = bx; bx += w + 4;   // one flush rail, capped at both ends
      const b = block(layer, x, 954, w, 46, { label, align: 'start', inset: i === 0 ? 24 : 14, dot: true, size: 14, color: 'var(--c5)', cap: i === 0 ? 'start' : i === SYSN.length - 1 ? 'end' : undefined });
      b.label.setAttribute('y', 973); b.sys = id;
      b.val = text(b, x + w - 12, 992, '', { anchor: 'end', fill: 'var(--c5)', size: 13, weight: 600, ls: '.04em' });
      return b;
    });
    const showTile = (b, s) => {
      const st = BT_STYLE[s] || SYS_STYLE[s] || ['var(--g2)', 'var(--g5)'];
      tone(b, st);
      b.rect.setAttribute('stroke', 'none');   // flat blocks with rounded ends, no outlines
      b.val.textContent = s.toUpperCase();
    };
    btiles.forEach((b) => showTile(b, sys.get(b.sys).state));
    sys.on((n, s) => btiles.forEach((b) => b.sys === n.id && showTile(b, s)));

    /* ---- ambient ---- */
    let phase = 0, cell = 0, ang = 0;
    sc.every(430, () => { phase = (phase + 1) % arcs.length; arcs.forEach((a, i) => a.setAttribute('opacity', i === phase ? 1 : 0.35)); });
    sc.every(260, () => { cell = (cell + 1) % ship.cellCount; ship.runCells(cell); });
    sc.every(700, () => { ang += step; sweep.style.transform = `rotate(${ang}deg)`; });
    sc.every(2100, () => { const i = R.int(0, contacts.length - 1), c = contacts[i]; if (R.chance(0.12)) Object.assign(c, mk()); else { c.brg = (c.brg + R.int(-7, 7) + 360) % 360; c.rng = Math.max(0.12, Math.min(0.97, c.rng + R.range(-0.05, 0.05))); } place(i); });
    sc.every(2700, () => { if (sys.get('sensors').state === 'nominal') meters.forEach((m, i) => sc.after(i * 140, () => m.set(R.range(0.15, 0.95)))); });
    core.ambient.lights(lit);
    stemMx.forEach((m) => m.run(sc));

    /* mode buttons: each sets the sweep rate; LOCK holds the dial still */
    const press = (e) => {
      const b = e.target.closest('.btn'), id = b && b.getAttribute('data-id');
      if (!id || id.indexOf('pg:') !== 0) return;
      if (id === 'pg:nav:main') { app.page(app.pageMain); return; }
      const m = modeBtns.find((x) => id === `pg:mode:${x.key}`);
      if (!m) return;
      mode = m.key; step = (MODES.find((x) => x[0] === mode) || MODES[0])[2];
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

    /* header: segmented outer bar with light slots, flush nav button, bottom lights */
    el('rect', { x: 18, y: 31, width: 170, height: 20, fill: '#000' }, fr.top);
    lit.push(...lights(fr.top, 30, 41, 10, { fill: 'var(--g6)', pitch: 13 }).children);
    dots(fr.top, 354, 37, ['var(--c3)', 'var(--g6)', 'var(--o2)', 'var(--g6)', 'var(--c3)', 'var(--g6)']);
    block(fr.top, 462, 24, 126, 34, { fill: 'var(--g4)', label: 'Main <', size: 14, color: '#000', align: 'middle', btn: true, id: 'pg:nav:main' });
    text(fr.bot, 25, 1049, 'Console Configuration', { fill: '#000', size: 16, weight: 600 });
    el('rect', { x: 314, y: 1035, width: 148, height: 15, fill: '#000' }, fr.bot);
    lit.push(...lights(fr.bot, 326, 1042.5, 8, { fill: 'var(--g6)', pitch: 13, r: 3.5 }).children);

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
      { id: 'margin', tile: 7, title: 'Margin', opts: [['0', 'None'], ['2', '2%'], ['4', '4%'], ['6', '6%']], get: () => S.margin, act: () => S.margin !== '0', val: () => (S.margin === '0' ? 'None' : S.margin + '%'), sub: () => 'screen inset',
        set: (k) => { S.margin = k; svg.style.transition = 'transform .6s ease'; svg.style.transform = k === '0' ? '' : `scale(${1 - (2 * k) / 100})`; } },
      { id: 'shift', title: 'Shift', opts: onoff, get: () => (cfg.shift ? 'on' : 'off'), set: (k) => { cfg.shift = k === 'on'; } },
    ];
    const byId = Object.fromEntries(specs.map((s) => [s.id, s]));

    /* ---- bold structural LCARS frame: top-left elbow, warm SETTINGS tab, thick spine, foot bar ---- */
    const wp = g(layer);
    el('path', { d: elbow({ x: 24, y: 76, w: 230, h: 162, bar: 32, stem: 42, R: 48, r: 24, corner: 'tl' }), fill: 'url(#frameA)' }, wp);
    el('rect', { x: 56, y: 222, width: 10, height: 10, fill: '#000' }, wp);
    block(wp, 264, 76, 178, 32, { fill: 'var(--o4)', label: 'SETTINGS', align: 'end', inset: 12, dot: true, size: 20, weight: 600, color: '#000' });
    el('rect', { x: 452, y: 76, width: 114, height: 32, fill: 'var(--g1)' }, wp);
    el('rect', { x: 460, y: 83, width: 98, height: 18, fill: '#000' }, wp);
    lit.push(...lights(wp, 471, 92, 6, { fill: 'var(--g6)', pitch: 13, r: 3 }).children);
    block(wp, 576, 76, 82, 32, { fill: 'var(--g2)', label: 'SYS-09', align: 'end', inset: 10, size: 13, color: 'var(--g5)' });

    /* thick segmented vertical spine + bottom-left foot elbow */
    el('rect', { x: 24, y: 248, width: 42, height: 176, fill: 'var(--g3)' }, wp);
    text(wp, 60, 414, 'WS-40', { anchor: 'end', fill: '#000', size: 12, weight: 600 });
    el('rect', { x: 24, y: 434, width: 42, height: 132, fill: 'var(--c2)' }, wp);
    text(wp, 60, 556, 'C-12', { anchor: 'end', fill: 'var(--c6)', size: 12, weight: 600 });
    el('rect', { x: 24, y: 576, width: 42, height: 136, fill: 'var(--g2)' }, wp);
    text(wp, 60, 702, 'M-08', { anchor: 'end', fill: 'var(--g5)', size: 12, weight: 600 });
    el('path', { d: elbow({ x: 24, y: 722, w: 190, h: 128, bar: 20, stem: 42, R: 38, r: 19, corner: 'bl' }), fill: 'url(#frameAb)' }, wp);
    el('rect', { x: 56, y: 730, width: 10, height: 10, fill: '#000' }, wp);
    el('rect', { x: 224, y: 830, width: 210, height: 20, fill: 'var(--g2)' }, wp);
    text(wp, 234, 844, 'STATIC SHELL MODEL • REFERENCE', { fill: 'var(--g5)', size: 12, weight: 500, ls: '.04em' });
    el('rect', { x: 444, y: 830, width: 98, height: 20, fill: 'var(--g1)' }, wp);
    el('rect', { x: 450, y: 834, width: 86, height: 12, fill: '#000' }, wp);
    lit.push(...lights(wp, 460, 840, 5, { fill: 'var(--g6)', pitch: 14, r: 2.8 }).children);
    el('rect', { x: 552, y: 830, width: 106, height: 20, fill: 'var(--g3)' }, wp);

    /* the static warp shell sits in one recessed screen, held by open corner brackets instead of an outlined box */
    el('rect', { x: 74, y: 116, width: 590, height: 706, rx: 18, fill: '#04080e', 'fill-opacity': 0.6 }, wp);
    el('path', { d: 'M88 122H132M80 132V176M608 122H652M660 132V176M88 816H132M80 762V806M608 816H652M660 762V806', fill: 'none', stroke: 'var(--c2)', 'stroke-width': 2.6, opacity: 0.8 }, wp);
    el('line', { x1: 82, y1: 638, x2: 654, y2: 638, stroke: 'var(--g2)', 'stroke-width': 1.2 }, wp);

    /* ---- enlarged hero static warp shell diagram ---- */
    const CXs = 384, CYs = 390;
    el('rect', { x: 82, y: 126, width: 5, height: 20, fill: 'var(--c4)' }, wp);
    text(wp, 96, 143, 'STATIC WARP SHELL', { fill: 'var(--g6)', size: 22, weight: 300, ls: '.04em' });
    text(wp, 654, 142, 'MARIPOSA ALGORITHM • COCHRANE MODEL', { anchor: 'end', fill: 'var(--g4)', size: 12, weight: 500, ls: '.04em' });
    el('line', { x1: 82, y1: 154, x2: 654, y2: 154, stroke: 'var(--g2)', 'stroke-width': 1.2 }, wp);

    /* graduated scale on two edges (left transverse radius + bottom longitudinal axis) */
    const axes = g(wp);
    el('path', { d: 'M114 186V594M122 602H646', fill: 'none', stroke: 'var(--g3)', 'stroke-width': 1.2 }, axes);
    for (let i = 0; i <= 20; i++) {
      const y = 186 + i * 20.4, maj = i % 5 === 0;
      el('line', { x1: 114 - (maj ? 8 : 4), y1: y, x2: 114, y2: y, stroke: maj ? 'var(--g4)' : 'var(--g3)', 'stroke-width': maj ? 1.2 : 0.7 }, axes);
      if (maj) {
        const val = (2 - i / 5).toFixed(1);
        text(axes, 102, y + 3.5, (val > 0 ? '+' : '') + val, { anchor: 'end', fill: 'var(--g4)', size: 10 });
        if (i !== 0 && i !== 20) el('line', { x1: 122, y1: y, x2: 644, y2: y, stroke: 'var(--g2)', 'stroke-width': 0.7, opacity: 0.38 }, axes);
      }
    }
    for (let i = 0; i <= 24; i++) {
      const x = 144 + i * 20, maj = i % 4 === 0;
      el('line', { x1: x, y1: 602, x2: x, y2: 602 + (maj ? 8 : 4), stroke: maj ? 'var(--g4)' : 'var(--g3)', 'stroke-width': maj ? 1.2 : 0.7 }, axes);
      if (maj) {
        const val = -3 + i / 4;
        text(axes, x, 622, (val > 0 ? '+' : '') + val + '.0', { anchor: 'middle', fill: 'var(--g4)', size: 10 });
        if (i !== 0 && i !== 24) el('line', { x1: x, y1: 188, x2: x, y2: 594, stroke: 'var(--g2)', 'stroke-width': 0.7, opacity: 0.35 }, axes);
      }
    }

    /* blueprint layering: translucent low-opacity fills -> hairline flux -> harmonic contours ->
       offset second shell contour (structure) -> vessel -> focal bow stress -> outer silhouette last */
    const shell = g(wp);
    const rg = el('radialGradient', { id: 'lcShellRg', cx: '56%', cy: '50%', r: '50%' }, defs);
    el('stop', { offset: 0, 'stop-color': '#37A6D1', 'stop-opacity': 0.2 }, rg);
    el('stop', { offset: 1, 'stop-color': '#37A6D1', 'stop-opacity': 0 }, rg);
    el('ellipse', { cx: CXs - 8, cy: CYs, rx: 250, ry: 172, fill: 'var(--c0)', opacity: 0.56 }, shell);
    el('ellipse', { cx: CXs - 2, cy: CYs, rx: 214, ry: 142, fill: 'var(--c1)', opacity: 0.44 }, shell);
    el('ellipse', { cx: CXs + 6, cy: CYs, rx: 164, ry: 104, fill: 'var(--c1)', opacity: 0.36 }, shell);
    el('ellipse', { cx: CXs + 12, cy: CYs, rx: 134, ry: 82, fill: 'var(--c2)', opacity: 0.24 }, shell);
    el('ellipse', { cx: CXs + 18, cy: CYs, rx: 106, ry: 62, fill: 'var(--c2)', opacity: 0.26 }, shell);
    el('ellipse', { cx: CXs + 24, cy: CYs, rx: 76, ry: 40, fill: 'var(--c3)', opacity: 0.22 }, shell);
    el('ellipse', { cx: CXs + 14, cy: CYs, rx: 220, ry: 140, fill: 'url(#lcShellRg)', filter: 'url(#lcShellGlow)' }, shell);

    for (let k = -3; k <= 3; k++) {
      if (!k) continue;
      el('path', { d: `M${CXs - 256} ${CYs}C${CXs - 130} ${CYs + k * 54} ${CXs + 96} ${CYs + k * 56} ${CXs + 240} ${CYs}`, fill: 'none', stroke: 'var(--c2)', 'stroke-width': 0.8, opacity: 0.65 }, shell);
    }
    el('line', { x1: CXs - 262, y1: CYs, x2: CXs + 258, y2: CYs, stroke: 'var(--c2)', 'stroke-width': 0.9, 'stroke-dasharray': '8 6', opacity: 0.8 }, shell);
    [[164, 104, 6, 'var(--c3)', 0.72], [134, 82, 12, 'var(--c2)', 0.65], [106, 62, 18, 'var(--c3)', 0.58], [76, 40, 24, 'var(--c2)', 0.52]].forEach(([rx, ry, dx, stroke, op]) => {
      el('ellipse', { cx: CXs + dx, cy: CYs, rx, ry, fill: 'none', stroke, 'stroke-width': 1.2, opacity: op }, shell);
    });
    /* second shell contour offset inside the first (structure weight 2.8) */
    el('ellipse', { cx: CXs - 2, cy: CYs, rx: 214, ry: 142, fill: 'none', stroke: 'var(--c4)', 'stroke-width': 2.8, opacity: 0.9 }, shell);
    el('ellipse', { cx: CXs - 2, cy: CYs, rx: 204, ry: 134, fill: 'none', stroke: 'var(--c5)', 'stroke-width': 0.9, 'stroke-dasharray': '10 6', opacity: 0.6 }, shell);

    /* a side elevation, so the panel does not repeat the top-down saucer of the other two screens */
    const sg = g(shell, { transform: `translate(${CXs + 93} ${CYs - 8}) scale(.25)` });
    const sh = LCARS.ships.side(sg, { seed: 19 });

    /* outermost shell silhouette last (weight 5.2) + single warm bow-compression focal arc */
    el('ellipse', { cx: CXs - 8, cy: CYs, rx: 250, ry: 172, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 5.2 }, shell);
    const bx0 = CXs - 8 + 250 * Math.cos(rad(-28)), by0 = CYs + 172 * Math.sin(rad(-28));
    const bx1 = CXs - 8 + 250 * Math.cos(rad(28)), by1 = CYs + 172 * Math.sin(rad(28));
    el('path', { d: `M${bx0.toFixed(1)} ${by0.toFixed(1)}A250 172 0 0 1 ${bx1.toFixed(1)} ${by1.toFixed(1)}`, fill: 'none', stroke: 'var(--o3)', 'stroke-width': 3.2 }, shell);
    leader(wp, [[606, 294], [606, 206], [648, 206]], { stroke: 'var(--o3)', sw: 1.2 });
    el('circle', { cx: 606, cy: 294, r: 2.5, fill: 'var(--o4)' }, wp);
    text(wp, 648, 198, 'BOW COMPRESSION • 1.2 KM', { anchor: 'end', fill: 'var(--o4)', size: 11, weight: 500, ls: '.04em' });

    text(wp, 128, 176, 'WARP 4.0', { fill: 'var(--g6)', size: 14, weight: 500 });
    text(wp, 232, 176, 'BUBBLE 1.2 KM', { fill: 'var(--o4)', size: 14, weight: 500 });
    text(wp, 376, 176, 'SIGMA 0.84', { fill: 'var(--c5)', size: 14, weight: 500 });

    /* four wide sliders below the enlarged warp shell, with large readouts */
    const sl = ['Warp', 'Bubble', 'Sigma', 'Flux'].map((n, i) => ({
      g: gaugeH(wp, 96, 658 + i * 38, 470, { label: n, fill: i === 1 ? 'var(--o2)' : 'var(--c3)' }),
      v: text(wp, 648, 679 + i * 38, '', { anchor: 'end', fill: i === 1 ? 'var(--o4)' : 'var(--c5)', size: 21, weight: 400 }),
    }));

    /* ---- right column: autopilot readouts, 2 x 2 buttons and the warp X/Y pad: three large zones, no hairline tables ---- */
    const RC = 682, RW = 253;
    colHead(layer, RC, 170, RW, 'AUTOPILOT STATUS', 150);
    const readout = ['Mode', 'Tick Period', 'Dwell Minimum', 'Idle Wait', 'Retention'].map((t, i) => {
      const y = 202 + i * 40;
      block(layer, RC, y, 156, 34, { fill: 'var(--g2)', label: t, align: 'start', inset: 12, size: 16, color: 'var(--g6)' });
      return block(layer, RC + 160, y, 93, 34, { fill: 'var(--c1)', label: '', size: 20, color: 'var(--c5)' });
    });

    const SQ = [['pg:shift', 'Shift', 'var(--g2)', 'var(--g6)'], ['pg:restore', 'Restore', 'var(--o4)', '#000'], ['pg:nav:main', 'Centre', 'var(--g2)', 'var(--g6)'], ['pg:save', 'Save', 'var(--c2)', 'var(--c6)']];
    /* four bar buttons of different lengths on one straight left edge, each with a half-pill cap: the LCARS bar, not a web pill */
    const BAR_W = [RW, 206, 160, 232];
    const sq = SQ.map(([id, label, f, c], i) => block(layer, RC, 418 + i * 46, BAR_W[i], 40, { btn: true, id, label, size: 20, align: 'end', inset: 18, fill: f, color: c, cap: 'start' }));
    text(layer, RC, 626, 'RESTORE RETURNS DEFAULT SETTINGS', { fill: 'var(--g5)', size: 14, weight: 500, ls: '.04em' });
    const pad = xyPad(layer, RC, 646, RW, 204, 'WARP X/Y', { spin: true, period: 11, sc });

    /* ---- bottom single-row key strip: large state words under quiet labels, muted fills & state pips ---- */
    text(layer, 24, 910, 'CONSOLE PARAMETERS • RETAINED', { fill: 'var(--g5)', size: 15, weight: 600, ls: '.06em' });
    el('line', { x1: 290, y1: 905, x2: 838, y2: 905, stroke: 'var(--g2)', 'stroke-width': 1.2 }, layer);
    const KEY_W = [110, 104, 94, 106, 86, 90, 84, 100];
    const tileSpecs = specs.filter((s) => s.tile != null).sort((a, b) => a.tile - b.tile);
    let kx = 24;
    tileSpecs.forEach((sp, i) => {
      const x = kx, y = 922, w = KEY_W[i], h = 90;
      kx += w + 4;   // flush: one rail of segments, capped at both ends
      sp.G = block(layer, x, y, w, h, { fill: 'var(--g1)', label: sp.title.toUpperCase(), align: 'start', inset: 10, size: 14, weight: 600, ls: '.05em', color: 'var(--g4)', btn: true, id: `pg:set:${sp.id}`, cap: i === 0 ? 'start' : i === tileSpecs.length - 1 ? 'end' : undefined, capR: 20 });
      sp.G.label.setAttribute('y', y + 24);
      const last = i === tileSpecs.length - 1;
      sp.bar = el('rect', { x: i === 0 ? x + 20 : x, y, width: w - (i === 0 ? 20 : 0) - (last ? 20 : 0), height: 3, fill: 'var(--g2)' }, sp.G);
      sp.pip = el('rect', { x: x + w - 19, y: y + 13, width: 9, height: 9, fill: 'var(--g3)' }, sp.G);
      sp.tv = text(sp.G, x + 10, y + 56, '', { fill: 'var(--g5)', size: 22, weight: 500, ls: '.02em' });
      sp.ts = text(sp.G, x + 10, y + 78, '', { fill: 'var(--g4)', size: 12, weight: 500, ls: '.04em' });
    });

    /* ---- refresh: muted fills and crisp state pips; uppercase left-aligned readouts ---- */
    const refresh = () => {
      tileSpecs.forEach((sp) => {
        const on = sp.act ? sp.act() : sp.get() === 'on';
        sp.G.rect.setAttribute('fill', on ? 'var(--c1)' : 'var(--g1)');   // an enabled setting is a quiet teal tile; coral stays for real warnings
        sp.bar.setAttribute('fill', on ? 'var(--c4)' : 'var(--g2)');
        sp.pip.setAttribute('fill', on ? 'var(--c5)' : 'var(--g3)');
        sp.G.label.setAttribute('fill', on ? 'var(--c5)' : 'var(--g4)');
        sp.tv.setAttribute('fill', on ? 'var(--g6)' : 'var(--g5)');
        sp.ts.setAttribute('fill', on ? 'var(--c4)' : 'var(--g4)');
        const cur = sp.get(), o = sp.opts.find((p) => p[0] === cur);
        sp.tv.textContent = (sp.val ? sp.val() : o ? o[1] : String(cur)).toUpperCase();
        sp.ts.textContent = (sp.sub ? sp.sub() : '').toUpperCase();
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
    sc.every(1100, () => sl.forEach((s) => { const v = R.range(0.1, 0.95); s.g.set(v); s.v.textContent = (v * 4).toFixed(2); }));
    sc.every(1500, pad);
    let cell = 0;
    sc.every(260, () => { cell = (cell + 1) % sh.cellCount; sh.runCells(cell); });
    core.ambient.lights(lit);
  }

  window.CONSOLE_PAGES = {
    left(layer, app) { when((C) => buildLeft(layer, app, C)); },
    right(layer, app) { when((C) => buildRight(layer, app, C)); },
  };
})();
