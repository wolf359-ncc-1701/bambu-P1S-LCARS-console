/* lcars-ships.js: original vessel line art drawn in code.
   Every ship follows the same recipe (see references/line-art.md):
   one heavy silhouette, a mid-weight structure, hairline detail, tinted compartments
   under the lines, and a few bright solids. Seeded, so a ship looks the same every load. */
(function () {
  'use strict';
  const { el, g, sector, polar, rng } = LCARS;
  let uid = 0;

  /* Top-down plan: saucer forward (+x), secondary hull aft, two nacelles on swept pylons.
     Origin is the saucer centre. Spans about x -1190..350, y -270..270. */
  function plan(parent, o = {}) {
    const R = rng(o.seed || 47), P = { line: 'var(--c4)', bright: 'var(--c5)', dim: 'var(--c2)', f: ['var(--c1)', 'var(--c1)', 'var(--c2)', '#123047', 'var(--c0)'], solid: 'var(--c4)', mid: 'var(--c3)', hot: 'var(--o2)', hot2: 'var(--o3)', lamp: 'var(--g6)', halo: 'var(--o1)', ...o.palette };
    const id = `shipP${++uid}`, root = g(parent), halo = g(root, { class: 'hidden', 'data-part-halo': '' });
    const stroke = (w, c = P.line) => ({ fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    const RS = 350, A0 = -2.2, A1 = 2.2, secs = [];
    const [ax, ay] = polar(0, 0, RS, A1);

    /* Silhouette: saucer, a small rear hook, flank into the secondary hull, rounded stern. */
    const hullD = `M${ax} ${-ay}A${RS} ${RS} 0 1 1 ${ax} ${ay}L${ax - 24} ${ay - 34}L${ax - 4} ${ay - 58}C-292 182 -336 132 -368 104C-470 92 -590 116 -690 86C-766 62 -806 30 -806 0C-806 -30 -766 -62 -690 -86C-590 -116 -470 -92 -368 -104C-336 -132 -292 -182 ${ax - 4} ${-(ay - 58)}L${ax - 24} ${-(ay - 34)}Z`;
    const nacD = (y) => `M-1170 ${y - 25}H-430C-372 ${y - 25} -324 ${y - 12} -300 ${y}C-324 ${y + 12} -372 ${y + 25} -430 ${y + 25}H-1170Q-1186 ${y + 25} -1186 ${y + 10}V${y - 10}Q-1186 ${y - 25} -1170 ${y - 25}Z`;
    const NY = 242;
    [hullD, nacD(-NY), nacD(NY)].forEach((d) => el('path', { d, ...stroke(20, P.halo), opacity: .75 }, halo));

    /* Pylons sit under the hull */
    const pyl = g(root, { 'data-part': 'pylons', style: `color:${P.line}` });
    for (const s of [-1, 1]) {
      const Y = (v) => s * v;
      el('path', { d: `M-650 ${Y(100)}L-548 ${Y(NY - 24)}H-500L-606 ${Y(100)}Z`, fill: P.f[2], opacity: .55 }, pyl);
      el('path', { d: `M-650 ${Y(100)}L-548 ${Y(NY - 24)}M-606 ${Y(100)}L-500 ${Y(NY - 24)}`, ...stroke(5, 'currentColor') }, pyl);
      el('path', { d: `M-430 ${Y(NY - 26)}C-440 ${Y(158)} -520 ${Y(92)} -700 ${Y(74)}`, ...stroke(2.4) }, pyl);
      for (let i = 1; i < 5; i++) el('path', { d: `M${-650 + i * 21} ${Y(100 + i * 23)}H${-606 + i * 21}`, ...stroke(1.2, P.bright), opacity: .7 }, pyl);
    }

    /* Nacelles */
    const cells = [], parts = { pylons: pyl };
    for (const s of [-1, 1]) {
      const y = s * NY, G = g(root, { 'data-part': s < 0 ? 'nacelleP' : 'nacelleS', style: `color:${P.line}` });
      parts[s < 0 ? 'nacelleP' : 'nacelleS'] = G;
      el('path', { d: nacD(y), fill: '#000' }, G);
      /* Aft machinery: stepped blocks and rails read as engineering at a glance */
      [[-1160, 16, 8], [-1136, 10, 8], [-1120, 62, 8]].forEach(([x, w, h]) => el('rect', { x, y: y - h / 2, width: w, height: h, fill: P.f[0] }, G));
      el('rect', { x: -1048, y: y - 9, width: 110, height: 6, fill: P.f[0] }, G);
      el('rect', { x: -1040, y: y + 3, width: 52, height: 5, fill: P.f[0] }, G);
      el('rect', { x: -930, y: y - 13, width: 16, height: 26, fill: 'none', ...{ stroke: P.dim, 'stroke-width': 1.6 } }, G);
      /* Coil bank: the moving part */
      const bank = [];
      for (let i = 0; i < 24; i++) bank.push(el('rect', { x: -900 + i * 19.4, y: y - 17, width: 15.5, height: 34, rx: 3.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4 }, G));
      cells.push(bank);
      /* Injector and collector head */
      el('path', { d: `M-428 ${y - 16}H-404V${y + 16}H-428M-404 ${y - 8}H-326M-404 ${y + 8}H-344M-386 ${y - 16}V${y + 16}M-368 ${y - 12}V${y + 12}`, ...stroke(2) }, G);
      el('path', { d: nacD(y), ...stroke(6.5, 'currentColor') }, G);
    }

    /* Hull */
    el('clipPath', { id: id + 'h' }, root).appendChild(el('path', { d: hullD }));
    el('path', { d: hullD, fill: '#000' }, root);
    const inside = g(root, { 'clip-path': `url(#${id}h)` });

    /* Secondary hull: bright solids first, because they set the contrast of the whole ship */
    const sec = g(inside);
    for (let x = -800; x < -360; x += 28) el('line', { x1: x, y1: -120, x2: x, y2: 120, stroke: P.dim, 'stroke-width': .8, opacity: .55 }, sec);
    [-78, -54, -28, 28, 54, 78].forEach((y) => el('line', { x1: -810, y1: y, x2: -360, y2: y, stroke: P.dim, 'stroke-width': 1, opacity: .7 }, sec));
    for (let i = 0; i < 16; i++) { const x = -780 + R.int(0, 21) * 19, y = R.pick([-74, -50, -24, 6, 30, 56]); el('rect', { x, y: y + (R.chance(.5) ? 0 : 2), width: R.int(16, 54), height: R.int(10, 19), fill: R.pick(P.f), opacity: R.pick([.6, .8, 1]) }, sec); }
    for (const s of [-1, 1]) {
      const Y = (v) => (s > 0 ? v : -v - 0);
      [[-452, 34, 52, 52], [-528, 42, 40, 14], [-592, 22, 14, 44], [-528, 72, 62, 10], [-656, 60, 70, 9]].forEach(([x, y, w, h]) => el('rect', { x, y: s > 0 ? y : -y - h, width: w, height: h, fill: P.solid }, sec));
      el('path', { d: `M-744 ${Y(22)}H-612V${Y(38)}H-744Z`, ...stroke(1.8) }, sec);
      el('path', { d: `M-390 ${Y(30)}L-432 ${Y(52)}V${Y(84)}H-384Z`, fill: P.f[2], opacity: .9 }, sec);
    }
    /* Reactor line: a centre spine with its own lamps */
    const core = g(sec, { 'data-part': 'warpCore', style: `color:${P.bright}` }); parts.warpCore = core;
    el('rect', { x: -780, y: -2.5, width: 395, height: 5, fill: 'currentColor' }, core);
    [-790, -700, -610].forEach((x) => el('rect', { x, y: -9, width: 7, height: 18, fill: 'currentColor' }, core));
    LCARS.lights(core, -570, 0, 8, { fill: P.lamp, pitch: 12 });
    el('circle', { cx: -440, cy: 0, r: 10, fill: '#000', stroke: 'currentColor', 'stroke-width': 3 }, core);

    /* Saucer compartments: a polar grid with merged cells, so it reads as rooms and not a target */
    const RINGS = [64, 116, 170, 226, 280, 322, RS];
    const saucer = g(inside);
    RINGS.slice(0, -1).forEach((r0, i) => {
      const n = [10, 16, 22, 28, 34, 40][i], step = (A1 - A0) / n;
      for (let j = 0; j < n;) {
        const span = R.pick([1, 1, 2, 2, 3]), a = A0 + j * step, b = Math.min(A1, a + span * step);
        if (R.chance(.84)) { const s = el('path', { d: sector(0, 0, r0 + 1.5, RINGS[i + 1] - 1.5, a + .006, b - .006), fill: R.pick(P.f), opacity: R.pick([.35, .55, .7, .85, 1]) }, saucer); secs.push(s); }
        j += span;
      }
    });
    const faults = g(saucer);
    /* Ring walls in two weights */
    RINGS.slice(0, -1).forEach((r, i) => { const [x0, y0] = polar(0, 0, r, A0), [x1, y1] = polar(0, 0, r, A1); el('path', { d: `M${x0} ${y0}A${r} ${r} 0 1 1 ${x1} ${y1}`, ...stroke(i % 2 ? 2.6 : 1.3), opacity: .9 }, saucer); });
    /* Main bulkheads */
    for (let k = 0; k <= 16; k++) { const a = A0 + ((A1 - A0) * k) / 16 + R.range(-.012, .012), r0 = R.pick([64, 116, 116, 170]), r1 = R.pick([280, 322, 322, RS]); const [x0, y0] = polar(0, 0, r0, a), [x1, y1] = polar(0, 0, r1, a); el('line', { x1: x0, y1: y0, x2: x1, y2: y1, ...stroke(2.4) }, saucer); }
    /* Room outlines: hairline detail that only shows up close */
    for (let i = 0; i < 46; i++) { const a = R.range(A0 + .05, A1 - .15), r0 = R.pick([120, 176, 232, 286]), w = R.range(.03, .1); el('path', { d: sector(0, 0, r0, r0 + R.int(10, 34), a, a + w), ...stroke(1.1), opacity: .8 }, saucer); }
    for (let i = 0; i < 26; i++) { const a = R.range(A0 + .06, A1 - .06), r = R.pick([196, 252, 300, 334]), [x, y] = polar(0, 0, r, a), deg = (a * 180) / Math.PI, solid = R.chance(.5); el('rect', { x: x - 6.5, y: y - 6.5, width: 13, height: 13, fill: solid ? P.mid : '#000', stroke: P.line, 'stroke-width': 1.8, transform: `rotate(${deg} ${x} ${y})` }, saucer); }
    /* Rim: tick scale and the forward emitter strip */
    for (let i = 0; i <= 200; i++) { const a = A0 + ((A1 - A0) * i) / 200, major = i % 10 === 0, [x0, y0] = polar(0, 0, major ? 332 : 338, a), [x1, y1] = polar(0, 0, 346, a); el('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: P.line, 'stroke-width': major ? 1.6 : .7, opacity: major ? .95 : .5 }, saucer); }
    const phasers = g(saucer, { 'data-part': 'phasers', style: `color:${P.bright}` }); parts.phasers = phasers;
    for (const [a, b] of [[-1.05, -.25], [.25, 1.05]]) el('path', { d: sector(0, 0, 322, 332, a, b), fill: 'currentColor' }, phasers);

    /* Aft deck between saucer and neck */
    const aft = g(inside, { 'data-part': 'impulse', style: `color:${P.line}` }); parts.impulse = aft;
    for (const s of [-1, 1]) {
      const Y = (v) => s * v;
      el('path', { d: `M-250 ${Y(190)}L-300 ${Y(140)}L-214 ${Y(112)}L-178 ${Y(180)}Z`, fill: P.f[2], opacity: .85 }, aft);
      el('path', { d: `M-250 ${Y(190)}L-300 ${Y(140)}L-214 ${Y(112)}L-178 ${Y(180)}Z`, ...stroke(2, 'currentColor') }, aft);
      el('path', { d: `M-340 ${Y(112)}L-282 ${Y(86)}H-214V${Y(48)}H-340Z`, fill: P.f[0] }, aft);
      el('path', { d: `M-340 ${Y(112)}L-282 ${Y(86)}H-214V${Y(48)}H-340`, ...stroke(1.6) }, aft);
      [0, 1, 2].forEach((i) => { el('rect', { x: -326 + i * 34, y: s > 0 ? 58 : -74, width: 26, height: 16, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6 }, aft); });
    }
    /* Bridge hub and fore-aft corridor */
    const hub = g(inside, { 'data-part': 'bridge', style: `color:${P.line}` }); parts.bridge = hub; parts.saucer = saucer; parts.secondary = sec;
    el('path', { d: 'M-52 -34H-82V34H-52M-82 0H-214', ...stroke(4, 'currentColor') }, hub);
    [-30, 18].forEach((y) => el('rect', { x: -212, y, width: 130, height: 12, fill: '#000', stroke: P.line, 'stroke-width': 2 }, inside));
    LCARS.lights(inside, -190, -24, 7, { fill: P.lamp, pitch: 15, r: 2.6 });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = s * Math.PI * (.52 + .09 * i), [x, y] = polar(0, 0, 90, a); el('rect', { x: x - 6, y: y - 11, width: 12, height: 22, fill: P.solid, opacity: .25 + i * .15, transform: `rotate(${(a * 180) / Math.PI} ${x} ${y})` }, inside); }
    el('circle', { cx: 0, cy: 0, r: 58, fill: '#000', stroke: P.line, 'stroke-width': 1.6 }, inside);
    el('ellipse', { cx: 0, cy: 0, rx: 36, ry: 24, fill: 'none', stroke: 'currentColor', 'stroke-width': 7 }, hub);
    el('path', { d: 'M0 -13V13M-13 0H13', ...stroke(1.8, P.bright) }, inside);

    /* Heavy silhouette goes last so it sits crisply on top of everything */
    el('path', { d: hullD, ...stroke(7) }, root);

    function setFault(a0 = R.range(A0 + .35, A1 - 1)) {
      faults.replaceChildren();
      const span = R.range(.42, .68);
      [[116, 54], [170, 56], [226, 54]].forEach(([r0, dr], ri) => { const n = 2 + ri; for (let i = 0; i < n; i++) { if (ri === 0 && i === 0) continue; const a = a0 + (span * i) / n; el('path', { d: sector(0, 0, r0 + 2, r0 + dr, a + .01, a + span / n - .01), fill: i % 2 ? P.hot : P.hot2, opacity: R.pick([.72, .85, .95]) }, faults); } });
    }
    setFault(-.95);
    function runCells(phase) { cells.forEach((bank) => bank.forEach((c, i) => { const on = (i - phase + bank.length) % bank.length < 3; c.setAttribute('fill', on ? P.hot : 'none'); c.setAttribute('stroke', on ? 'none' : 'currentColor'); })); }
    runCells(0);
    return { root, halo, secs, fills: P.f, setFault, clearFault: () => faults.replaceChildren(), runCells, cellCount: 24, parts, cells };
  }

  /* Side profile: a long dart with a raised superstructure, a deep belly and slim outrigger
     pods. Drawn in stage coordinates around y=300, spanning about x 165..1790. */
  function profile(parent, o = {}) {
    const R = rng(o.seed || 74), P = { line: 'var(--cy)', bright: 'var(--cy4)', dim: 'var(--cy2)', f: ['var(--b1)', 'var(--b3)', 'var(--v1)'], accent: 'var(--tl2)', solid: 'var(--cy3)', dark: 'var(--dk)', ...o.palette };
    const id = `shipS${++uid}`, root = g(parent);
    const stroke = (w, c = P.line) => ({ fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    const hullD = 'M1790 300C1650 288 1450 262 1250 238C1180 230 1125 204 1040 197L925 192L862 208C780 224 690 240 590 250L335 258C290 260 250 270 215 284L190 300L215 318C260 332 300 340 340 342L590 350C700 362 800 392 940 404C1100 416 1240 384 1400 350C1560 322 1690 308 1790 300Z';
    const pod = (y, x1) => `M180 ${y - 20}H${x1 - 70}C${x1 - 30} ${y - 20} ${x1 - 10} ${y - 8} ${x1} ${y}C${x1 - 10} ${y + 8} ${x1 - 30} ${y + 20} ${x1 - 70} ${y + 20}H180Q165 ${y + 20} 165 ${y + 6}V${y - 6}Q165 ${y - 20} 180 ${y - 20}Z`;

    /* Outrigger pods and pylons sit behind the hull */
    [[198, 700, -1], [404, 770, 1]].forEach(([y, x1, s]) => {
      el('path', { d: `M560 ${300 + s * 42}L440 ${y - s * 18}H520L640 ${300 + s * 44}Z`, fill: P.f[0], opacity: .55 }, root);
      el('path', { d: `M560 ${300 + s * 42}L440 ${y - s * 18}M640 ${300 + s * 44}L520 ${y - s * 18}`, ...stroke(3.4) }, root);
      el('path', { d: pod(y, x1), fill: P.dark }, root);
      for (let i = 0; i < 30; i++) el('rect', { x: 232 + i * ((x1 - 340) / 30), y: y - 11, width: (x1 - 340) / 30 - 4, height: 22, rx: 2, fill: i < 5 ? P.solid : 'none', stroke: i < 5 ? 'none' : P.dim, 'stroke-width': 1.2 }, root);
      el('path', { d: `M176 ${y - 8}H220M176 ${y + 8}H204M${x1 - 92} ${y - 6}H${x1 - 22}M${x1 - 92} ${y + 6}H${x1 - 36}`, ...stroke(1.6) }, root);
      el('path', { d: pod(y, x1), ...stroke(3.6) }, root);
    });

    el('clipPath', { id: id + 'h' }, root).appendChild(el('path', { d: hullD }));
    el('path', { d: hullD, fill: P.dark }, root);
    const c = g(root, { 'clip-path': `url(#${id}h)` });

    /* Tinted compartments by section: stern, waist, main body, bow */
    [[180, 590, P.f[0], .42], [590, 860, P.f[2], .5], [860, 1250, P.f[1], .75], [1250, 1800, P.f[0], .38]].forEach(([x0, x1, f, op]) => el('rect', { x: x0, y: 170, width: x1 - x0, height: 260, fill: f, opacity: op }, c));
    for (let i = 0; i < 34; i++) { const x = R.int(250, 1560), y = R.int(205, 385), w = R.int(24, 132), h = R.int(8, 36); el('rect', { x, y, width: w, height: h, fill: R.pick([...P.f, P.accent]), opacity: R.pick([.3, .45, .6]) }, c); el('rect', { x, y, width: w, height: h, fill: 'none', stroke: P.dim, 'stroke-width': 1, opacity: .85 }, c); }

    /* Contour lines: the hull shape repeated toward the centre gives the form its volume */
    [.86, .72, .58, .44, .3, .16].forEach((k, i) => el('path', { d: hullD, transform: `translate(0 300) scale(1 ${k}) translate(0 -300)`, fill: 'none', stroke: P.dim, 'stroke-width': i % 2 ? .9 : 1.5, opacity: i % 2 ? .55 : .85, 'vector-effect': 'non-scaling-stroke' }, c));
    /* Irregular frames */
    let fx = 240; while (fx < 1740) { const major = R.chance(.2); el('line', { x1: fx, y1: 180, x2: fx, y2: 420, stroke: P.dim, 'stroke-width': major ? 1.5 : .7, opacity: major ? .8 : .4 }, c); fx += R.int(14, 46); }
    /* Windows run along the decks */
    [[-58, 900, 1500], [-30, 620, 1600], [34, 700, 1470], [66, 860, 1300]].forEach(([dy, x0, x1]) => { for (let x = x0; x < x1; x += R.pick([9, 9, 13, 22])) el('rect', { x, y: 300 + dy, width: 5, height: 2.6, fill: P.bright, opacity: R.pick([.35, .7, 1]) }, c); });
    /* Spine with section joints */
    el('rect', { x: 240, y: 297, width: 1470, height: 6, fill: P.solid, opacity: .9 }, c);
    [590, 860, 1250].forEach((x) => { el('path', { d: `M${x} 170V430`, ...stroke(3.2) }, c); el('path', { d: `M${x + 7} 170V430`, ...stroke(1, P.bright) }, c); });
    /* Bright solids */
    [[1000, 212, 56, 12], [1068, 222, 44, 10], [1280, 262, 96, 8], [720, 330, 74, 10], [1290, 340, 68, 8], [930, 384, 110, 9]].forEach(([x, y, w, h]) => el('rect', { x, y, width: w, height: h, fill: P.bright, opacity: .9 }, c));

    /* Heavy silhouette, then a fine inner line for a machined edge */
    el('path', { d: hullD, transform: 'translate(0 300) scale(1 .955) translate(0 -300)', ...stroke(1.2, P.bright), opacity: .7, 'vector-effect': 'non-scaling-stroke' }, root);
    el('path', { d: hullD, ...stroke(5.5) }, root);

    /* Reactor: the single brightest thing on the stage */
    const gr = el('radialGradient', { id: id + 'r' }, root);
    [[0, 'var(--cy4)', 1], [.45, 'var(--cy3)', .85], [.8, 'var(--b1)', .55], [1, P.dark, 1]].forEach(([s, col, a]) => el('stop', { offset: s, 'stop-color': col, 'stop-opacity': a }, gr));
    el('circle', { cx: 960, cy: 302, r: 74, fill: P.dark, stroke: P.solid, 'stroke-width': 5 }, root);
    el('circle', { cx: 960, cy: 302, r: 54, fill: `url(#${id}r)` }, root);
    for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.283, [x0, y0] = polar(960, 302, 58, a), [x1, y1] = polar(960, 302, i % 3 ? 66 : 70, a); el('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: P.dim, 'stroke-width': 2.2 }, root); }
    el('circle', { cx: 960, cy: 302, r: 15, fill: P.dark, stroke: P.bright, 'stroke-width': 3.5 }, root);
    /* Drive bell at the stern, sensor at the bow */
    el('path', { d: 'M222 288L150 268V332L222 312Z', fill: P.dark, ...{ stroke: P.line, 'stroke-width': 3 } }, root);
    el('rect', { x: 140, y: 268, width: 10, height: 64, fill: P.solid }, root);
    el('circle', { cx: 1700, cy: 301, r: 8, fill: P.bright }, root);
    return { root };
  }

  LCARS.ships = { plan, profile };
})();
