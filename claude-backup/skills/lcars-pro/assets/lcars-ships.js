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
    const R = rng(o.seed || 47), P = { line: 'var(--c4)', bright: 'var(--c5)', dim: 'var(--c2)', f: ['var(--c0)', 'var(--c1)', 'var(--c0)', 'var(--c1)', 'var(--c0)'], solid: 'var(--c4)', mid: 'var(--c3)', hotDark: '#7A3024', hot: '#A5452D', hot2: 'var(--o3)', hotEdge: 'var(--o4)',   /* faults are translucent terracotta; only one small cell burns */ lamp: 'var(--g6)', halo: 'var(--o1)', ...o.palette };
    const id = `shipP${++uid}`, root = g(parent), halo = g(root, { class: 'hidden', 'data-part-halo': '' });
    const stroke = (w, c = P.line) => ({ fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    /* Volume: a key light from the upper left on the saucer, a top-to-bottom falloff across the whole hull, and a shade for the lower half of each nacelle. */
    const defs = el('defs', null, root);
    const stopAt = (gr, off, color, op) => el('stop', { offset: off, style: `stop-color:${color};stop-opacity:${op}` }, gr);
    const gl = el('radialGradient', { id: id + 'l', cx: '30%', cy: '26%', r: '80%' }, defs);
    stopAt(gl, 0, 'var(--c4)', .06); stopAt(gl, .55, 'var(--c3)', .02); stopAt(gl, 1, 'var(--c0)', 0);
    const gv = el('linearGradient', { id: id + 'v', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    stopAt(gv, 0, 'var(--c4)', .08); stopAt(gv, .5, 'var(--c4)', 0); stopAt(gv, 1, '#000', .36);
    const gn = el('linearGradient', { id: id + 'n', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    stopAt(gn, 0, '#000', 0); stopAt(gn, 1, '#000', .5);
    const RS = 350, A0 = -2.2, A1 = 2.2, secs = [];
    const [ax, ay] = polar(0, 0, RS, A1);

    /* Silhouette: saucer, a small rear hook, flank into the secondary hull, rounded stern. */
    const hullD = `M${ax} ${-ay}A${RS} ${RS} 0 1 1 ${ax} ${ay}L${ax - 24} ${ay - 34}L${ax - 4} ${ay - 58}C-292 182 -336 132 -368 104C-470 92 -590 116 -690 86C-766 62 -806 30 -806 0C-806 -30 -766 -62 -690 -86C-590 -116 -470 -92 -368 -104C-336 -132 -292 -182 ${ax - 4} ${-(ay - 58)}L${ax - 24} ${-(ay - 34)}Z`;
    const RI = RS - 5.5, [iax, iay] = polar(0, 0, RI, A1);
    const hullInnerD = `M${iax} ${-iay}A${RI} ${RI} 0 1 1 ${iax} ${iay}L${ax - 17} ${ay - 34}L${ax + 2} ${ay - 60}C-289 177 -333 127 -366 98.5C-469 86.5 -590 110.5 -688 80.5C-762 57.5 -800.5 27 -800.5 0C-800.5 -27 -762 -57.5 -688 -80.5C-590 -110.5 -469 -86.5 -366 -98.5C-333 -127 -289 -177 ${ax + 2} ${-(ay - 60)}L${ax - 17} ${-(ay - 34)}Z`;
    const nacD = (y) => `M-1170 ${y - 25}H-430C-372 ${y - 25} -324 ${y - 12} -300 ${y}C-324 ${y + 12} -372 ${y + 25} -430 ${y + 25}H-1170Q-1186 ${y + 25} -1186 ${y + 10}V${y - 10}Q-1186 ${y - 25} -1170 ${y - 25}Z`;
    const nacInnerD = (y) => `M-1168 ${y - 20.5}H-430C-375 ${y - 20.5} -331 ${y - 9.5} -309 ${y}C-331 ${y + 9.5} -375 ${y + 20.5} -430 ${y + 20.5}H-1168Q-1181.5 ${y + 20.5} -1181.5 ${y + 8}V${y - 8}Q-1181.5 ${y - 20.5} -1168 ${y - 20.5}Z`;
    const arc = (r, a0, a1) => { const [x0, y0] = polar(0, 0, r, a0), [x1, y1] = polar(0, 0, r, a1); return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`; };
    const NY = 242;
    /* The alert contour: a steady red ring standing off the silhouette. A red stroke and a black stroke over it leave only the outer band,
       so there is a dark gap between the ship's own outline and the red line, and the pylons are inside it too. */
    const GAP = 9, RW = 4, pylD = [-1, 1].map((q) => `M-650 ${q * 100}L-548 ${q * (NY - 24)}H-500L-606 ${q * 100}Z`), ringD = [hullD, nacD(-NY), nacD(NY), ...pylD];
    ringD.forEach((d) => el('path', { d, ...stroke(2 * (GAP + RW), P.halo) }, halo));
    ringD.forEach((d) => el('path', { d, ...stroke(2 * GAP, '#000') }, halo));

    /* An optional warm rim: a copper fringe just outside the bold outline, under everything else (the fleet viewer uses it) */
    if (o.rim) [hullD, nacD(-NY), nacD(NY)].forEach((d) => el('path', { d, ...stroke(12, o.rim), opacity: .5 }, root));

    /* Pylons sit under the hull */
    const pyl = g(root, { 'data-part': 'pylons', style: `color:${P.line}` });
    for (const s of [-1, 1]) {
      const Y = (v) => s * v;
      el('path', { d: `M-650 ${Y(100)}L-548 ${Y(NY - 24)}H-500L-606 ${Y(100)}Z`, fill: '#000' }, pyl);
      el('path', { d: `M-650 ${Y(100)}L-548 ${Y(NY - 24)}H-500L-606 ${Y(100)}Z`, fill: P.f[1], opacity: .42 }, pyl);
      el('path', { d: `M-638 ${Y(100)}L-536 ${Y(NY - 24)}H-512L-616 ${Y(100)}Z`, fill: P.f[0], opacity: .5 }, pyl);
      el('path', { d: `M-574 ${Y(187)}L-556 ${Y(209)}H-509L-528 ${Y(187)}Z`, fill: P.dim, opacity: .34 }, pyl);
      el('path', { d: `M-650 ${Y(100)}L-548 ${Y(NY - 24)}M-606 ${Y(100)}L-500 ${Y(NY - 24)}`, ...stroke(3.2, 'currentColor') }, pyl);
      el('path', { d: `M-430 ${Y(NY - 26)}C-440 ${Y(158)} -520 ${Y(92)} -700 ${Y(74)}`, ...stroke(2.6, 'currentColor') }, pyl);
      /* Thin conduit lines, structural cross-ribs and hairline subdivisions along pylon */
      el('path', { d: `M-628 ${Y(100)}L-524 ${Y(NY - 24)}`, ...stroke(1.4, P.bright), opacity: .88 }, pyl);
      const subPyl = `M-620 ${Y(100)}L-516 ${Y(NY - 24)}M-636 ${Y(100)}L-534 ${Y(NY - 24)}M-438 ${Y(NY - 26)}C-448 ${Y(162)} -524 ${Y(98)} -696 ${Y(80)}` +
        [.23, .42, .61, .78, .93].map((t) => `M${-650 + t * 102} ${Y(100 + t * (NY - 124))}H${-606 + t * 106}`).join('');
      el('path', { d: subPyl, ...stroke(.8, P.mid), opacity: .62 }, pyl);
      const ribs = [.14, .32, .52, .7, .86].map((t) => `M${-650 + t * 102} ${Y(100 + t * (NY - 124))}H${-606 + t * 106}`).join('');
      el('path', { d: ribs, ...stroke(1.2, P.line), opacity: .82 }, pyl);
      /* Small status pips along pylon junction */
      [.78, .84, .9].forEach((t, i) => el('circle', { cx: -618 + t * 104, cy: Y(100 + t * (NY - 124)), r: 1.8, fill: i === 1 ? P.bright : P.lamp }, pyl));
    }

    /* Nacelles */
    const CW = [8, 9, 11, 13, 15, 16, 17, 19, 17, 18, 20, 18, 20, 18, 17, 19, 17, 16, 15, 13, 11, 10, 9, 8];
    const CG = [4.3, 4.3, 4.3, 4.3, 6.5, 4.3, 4.3, 4.3, 4.3, 6.5, 4.3, 4.3, 4.3, 6.5, 4.3, 4.3, 4.3, 4.3, 6.5, 4.3, 4.3, 4.3, 4.3];
    const cells = [], parts = { pylons: pyl };
    for (const s of [-1, 1]) {
      const y = s * NY, G = g(root, { 'data-part': s < 0 ? 'nacelleP' : 'nacelleS', style: `color:${P.line}` });
      parts[s < 0 ? 'nacelleP' : 'nacelleS'] = G;
      el('path', { d: nacD(y), fill: '#000' }, G);
      /* Recessed translucent compartment bays */
      el('rect', { x: -1166, y: y - 16, width: 112, height: 32, fill: P.f[0], opacity: .5 }, G);
      el('rect', { x: -1048, y: y - 15, width: 128, height: 30, fill: P.f[1], opacity: .4 }, G);
      el('rect', { x: -904, y: y - 18, width: 468, height: 36, fill: P.f[0], opacity: .5 }, G);
      /* Aft machinery: stepped blocks, rails, bulkhead and bright machinery blocks */
      [[-1160, 16, 8], [-1136, 10, 8], [-1120, 62, 8]].forEach(([x, w, h]) => el('rect', { x, y: y - h / 2, width: w, height: h, fill: P.dim, opacity: .42 }, G));
      el('rect', { x: -1048, y: y - 10, width: 110, height: 6, fill: P.f[1], opacity: .5 }, G);
      el('rect', { x: -1040, y: y + 3, width: 52, height: 5, fill: P.f[0], opacity: .65 }, G);
      el('rect', { x: -1146, y: y - 6, width: 22, height: 5, fill: P.bright, opacity: .88 }, G);
      el('rect', { x: -1012, y: y + 3, width: 14, height: 5, fill: P.bright, opacity: .88 }, G);
      el('path', { d: `M-1166 ${y - 12}H-916M-1166 ${y + 12}H-916M-1054 ${y - 16}V${y + 16}M-930 ${y - 14}H-914V${y + 14}H-930Z`, ...stroke(1.2, P.line), opacity: .78 }, G);
      el('path', { d: `M-916 ${y - 19}V${y + 19}`, ...stroke(2.6, P.bright), opacity: .9 }, G);
      /* Coil bank: dim spine, faint inner glow, bus rails, fine ticks and tapered moving cells */
      el('rect', { x: -902, y: y - 3.5, width: 464, height: 7, fill: P.mid, opacity: .16 }, G);
      el('path', { d: `M-904 ${y}H-436`, ...stroke(1.4, P.dim), opacity: .58 }, G);
      el('path', { d: `M-902 ${y}H-438`, ...stroke(.8, P.bright), opacity: .36 }, G);
      el('path', { d: `M-904 ${y - 18}H-436M-904 ${y + 18}H-436`, ...stroke(1, P.mid), opacity: .45 }, G);
      let nTicks = '';
      for (let x = -896; x <= -444; x += 14) nTicks += `M${x} ${y + s * 16}V${y + s * 20}`;
      el('path', { d: nTicks, ...stroke(.7, P.dim), opacity: .32 }, G);
      const bank = [];
      let cx = -901;
      for (let i = 0; i < 24; i++) {
        const t = (i - 11.5) / 11.5, ch = +(30 - t * t * 5.5).toFixed(1);
        bank.push(el('rect', { x: cx, y: +(y - ch / 2).toFixed(1), width: CW[i], height: ch, rx: 2.2, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3 }, G));
        cx += CW[i] + (CG[i] || 0);
      }
      cells.push(bank);
      /* Injector and collector head */
      el('path', { d: `M-430 ${y - 16}H-380C-352 ${y - 14} -326 ${y - 6} -314 ${y}C-326 ${y + 6} -352 ${y + 14} -380 ${y + 16}H-430Z`, fill: P.f[1], opacity: .42 }, G);
      el('path', { d: `M-430 ${y - 18}V${y + 18}M-404 ${y - 16}V${y + 16}M-384 ${y - 15}V${y + 15}`, ...stroke(2.6, P.bright), opacity: .9 }, G);
      el('path', { d: `M-430 ${y - 16}H-404M-430 ${y + 16}H-404M-404 ${y - 8}H-326M-404 ${y + 8}H-344M-366 ${y - 11}V${y + 11}M-348 ${y - 7}V${y + 7}`, ...stroke(1.2, P.line), opacity: .82 }, G);
      el('rect', { x: -400, y: y - 3, width: 12, height: 6, fill: P.bright, opacity: .88 }, G);
      /* Small status pips aft and forward */
      [-1164, -1157, -1150].forEach((px, i) => el('circle', { cx: px, cy: y + s * 10, r: 1.7, fill: i === 1 ? P.bright : P.lamp }, G));
      [-422, -415, -408].forEach((px, i) => el('circle', { cx: px, cy: y - s * 11, r: 1.7, fill: i === 0 ? P.bright : P.lamp }, G));
      el('rect', { x: -1166, y: y + 1, width: 736, height: 23, fill: `url(#${id}n)` }, G);   /* the lower half falls into shade */
      el('path', { d: `M-1160 ${y - 21}H-445`, ...stroke(1.3, P.bright), opacity: .5 }, G);   /* a specular line along the top */
      /* Machined inner edge and silhouette stroke last */
      el('path', { d: nacInnerD(y), ...stroke(1.1, P.mid), opacity: .45 }, G);
      el('path', { d: nacD(y), ...stroke(5, 'currentColor') }, G);
    }

    /* Hull */
    el('clipPath', { id: id + 'h' }, root).appendChild(el('path', { d: hullD }));
    el('path', { d: hullD, fill: '#000' }, root);
    const inside = g(root, { 'clip-path': `url(#${id}h)` });

    /* Secondary hull: recessed translucent compartments, fine blueprint subdivisions, bulkhead ribs and bright solids */
    const sec = g(inside);
    [[-806, -115, 136, 230, 'var(--c1)', .36], [-670, -115, 196, 230, 'var(--c0)', .6], [-474, -115, 126, 230, 'var(--c1)', .4]].forEach(([x, y, w, h, fill, opacity]) => el('rect', { x, y, width: w, height: h, fill, opacity }, sec));
    for (let i = 0; i < 28; i++) {
      const x = -784 + R.int(0, 24) * 17, y = R.pick([-84, -64, -44, -26, 12, 30, 50, 68]);
      const w = R.int(16, 66), h = R.int(8, 22), lit = R.chance(.18);
      const dy = y + (R.chance(.5) ? 0 : 2);
      el('rect', { x, y: dy, width: w, height: h, fill: lit ? P.dim : R.pick(P.f), opacity: lit ? .36 : R.pick([.3, .4, .5, .58]) }, sec);
      if (R.chance(.3)) el('rect', { x, y: dy, width: w, height: h, ...stroke(1.1, P.mid), opacity: .5 }, sec);
    }
    /* Longitudinal deck hairlines, stern subdivisions and irregular transverse bulkhead ribs */
    let secFine = [-88, -72, -56, -40, -24, -15, 15, 24, 40, 56, 72, 88].map((y) => `M-806 ${y}H-348`).join('');
    for (let x = -780; x <= -696; x += 14) secFine += `M${x} -52V-22M${x} 22V52`;
    for (const s of [-1, 1]) {
      const Y = (v) => s * v;
      secFine += `M-744 ${Y(31)}H-612M-452 ${Y(48)}H-396M-452 ${Y(66)}H-396M-424 ${Y(32)}V${Y(82)}`;
      for (let x = -722; x <= -634; x += 22) secFine += `M${x} ${Y(22)}V${Y(40)}`;
    }
    el('path', { d: secFine, ...stroke(.7, P.mid), opacity: .3 }, sec);
    let majRibs = '', priRibs = '', minRibs = '', rx = -788;
    while (rx < -352) {
      if (R.chance(.26)) majRibs += `M${rx} -120V120`;
      else minRibs += `M${rx} -120V120`;
      rx += R.int(16, 44);
    }
    [-690, -560, -440, -368].forEach((x) => { priRibs += `M${x} -120V120`; });
    el('path', { d: minRibs, ...stroke(1, P.mid), opacity: .38 }, sec);
    el('path', { d: majRibs, ...stroke(2.4, P.line), opacity: .82 }, sec);
    el('path', { d: priRibs, ...stroke(2.8, P.bright), opacity: .88 }, sec);
    /* Engineering bay frames and small asymmetric bright machinery blocks */
    for (const s of [-1, 1]) {
      const Y = (v) => s * v;
      el('path', { d: `M-744 ${Y(22)}H-612V${Y(40)}H-744Z`, fill: P.f[0], opacity: .48, stroke: P.line, 'stroke-width': 1.3 }, sec);
      el('path', { d: `M-452 ${Y(32)}H-396V${Y(82)}H-452Z`, fill: P.f[1], opacity: .42, stroke: P.bright, 'stroke-width': 1.3 }, sec);
      el('path', { d: `M-390 ${Y(30)}L-432 ${Y(52)}V${Y(84)}H-384Z`, fill: P.dim, opacity: .32 }, sec);
    }
    [[-446, 38, 28, 9, P.bright], [-442, -54, 18, 12, P.bright], [-524, 44, 34, 8, P.solid], [-536, -48, 20, 7, P.bright],
      [-594, 26, 11, 24, P.bright], [-604, -64, 14, 18, P.solid], [-662, 56, 36, 7, P.solid], [-680, -34, 24, 8, P.bright],
      [-724, 28, 14, 6, P.bright], [-492, 68, 22, 6, P.bright], [-410, -76, 16, 6, P.solid]].forEach(([x, y, w, h, fill]) => el('rect', { x, y, width: w, height: h, fill, opacity: .86 }, sec));
    /* The bright heart of the engineering hull: one flat light-cyan mass with dark bays cut into it */
    const heart = g(sec);
    el('path', { d: 'M-618 -58H-470L-450 -38V38L-470 58H-618L-634 40V-40Z', fill: P.line, opacity: .9 }, heart);
    [[-604, -46, 40, 24], [-556, -46, 24, 24], [-524, -46, 44, 24], [-604, 22, 54, 24], [-542, 22, 30, 24], [-504, 22, 40, 24]].forEach(([x, y, w, h]) => el('rect', { x, y, width: w, height: h, fill: '#000', opacity: .8 }, heart));
    el('rect', { x: -636, y: -13, width: 190, height: 26, fill: '#000', opacity: .92 }, heart);
    /* Reactor line: centre spine conduit with flanking rails, collars, tick marks and lamps */
    const core = g(sec, { 'data-part': 'warpCore', style: `color:${P.bright}` }); parts.warpCore = core;
    el('path', { d: 'M-770 -11H-364M-770 11H-364', ...stroke(1.2, 'currentColor'), opacity: .75 }, core);
    let spTicks = '';
    for (let x = -764, k = 0; x <= -384; x += 10, k++) { const len = k % 4 === 0 ? 15 : 12; spTicks += `M${x} -9V${-len}M${x} 9V${len}`; }
    el('path', { d: spTicks, ...stroke(.7, P.bright), opacity: .55 }, core);
    el('rect', { x: -780, y: -3, width: 416, height: 6, fill: 'currentColor' }, core);
    [[-776, 16], [-690, 22], [-610, 18], [-512, 20], [-374, 16]].forEach(([x, h]) => el('rect', { x, y: -h / 2, width: 6, height: h, fill: 'currentColor' }, core));
    LCARS.lights(core, -576, 0, 8, { fill: P.lamp, pitch: 12 });
    el('circle', { cx: -440, cy: 0, r: 12, fill: '#000', stroke: 'currentColor', 'stroke-width': 2.6 }, core);
    el('circle', { cx: -440, cy: 0, r: 4.5, fill: P.bright }, core);

    /* Saucer compartments: recessed dark slate-blue deck tints, merged polar rooms and fine subdivisions */
    const RINGS = [64, 116, 170, 226, 280, 322, RS];
    const TONES = [['var(--c0)', .6], ['var(--c1)', .3], ['var(--c1)', .5], ['var(--c2)', .17]];   /* four tonal steps, navy to teal */
    const saucer = g(inside, { style: 'opacity:.72' });   /* the recessed tier: darker than the engineering hull, but stepped so it still reads as a body */
    [[64, 116, 'var(--c0)', .3], [116, 226, 'var(--c1)', .08], [226, 322, 'var(--c1)', .12], [322, 344, 'var(--c2)', .1]].forEach(([r0, r1, fill, opacity]) => el('path', { d: sector(0, 0, r0, r1, A0, A1), fill, opacity }, saucer));
    RINGS.slice(0, -1).forEach((r0, i) => {
      const n = [10, 16, 22, 28, 34, 40][i], step = (A1 - A0) / n;
      for (let j = 0; j < n;) {
        const span = R.pick([1, 1, 2, 2, 3, 4]), a = A0 + j * step, b = Math.min(A1, a + span * step);
        if (R.chance(.68)) {   // about a third of the cells stay black: the voids are what make the lit ones read as cutaway
          /* stepped luminance: four tones, and the outer rings catch more light than the inner ones */
          const lit = R.chance(.12), [fc, fo] = R.pick(TONES), k = .74 + i * .05;
          const s = el('path', { d: sector(0, 0, r0 + 1.5, RINGS[i + 1] - 1.5, a + .006, b - .006), fill: lit ? P.dim : fc, opacity: lit ? Math.min(.4, .2 + i * .03) : Math.min(.9, fo * k) }, saucer); secs.push(s);
        }
        j += span;
      }
    });
    /* Multi-ring merged bays that break up the concentric grid */
    [[-1.82, -1.56, 1, 3], [-1.18, -.92, 2, 4], [-.44, -.2, 1, 3], [.16, .42, 2, 4], [.88, 1.14, 1, 3], [1.48, 1.78, 2, 4]].forEach(([a, b, i0, i1]) => {
      const d = sector(0, 0, RINGS[i0] + 2, RINGS[i1] - 2, a, b);
      secs.push(el('path', { d, fill: R.pick([P.f[1], P.f[0], P.dim]), opacity: .3 }, saucer));
      el('path', { d, ...stroke(1.4, P.dim), opacity: .7 }, saucer);
    });
    /* Fine hairline deck subdivisions inside the saucer rings */
    let saucerFine = '';
    [[90, 4], [143, 5], [198, 6], [253, 6], [301, 7]].forEach(([r, cnt]) => {
      const st = (A1 - A0) / cnt;
      for (let k = 0; k < cnt; k++) saucerFine += arc(r, A0 + k * st + .09, A0 + (k + 1) * st - .14);
    });
    for (let i = 0; i < 24; i++) {
      const a = A0 + .12 + ((A1 - A0 - .24) * i) / 23, ri = i % 4 + 1, [x0, y0] = polar(0, 0, RINGS[ri] + 4, a), [x1, y1] = polar(0, 0, RINGS[ri + 1] - 4, a);
      saucerFine += `M${x0} ${y0}L${x1} ${y1}`;
    }
    el('path', { d: saucerFine, ...stroke(.7, P.dim), opacity: .4 }, saucer);
    el('circle', { cx: 0, cy: 0, r: RS - 2, fill: `url(#${id}l)` }, saucer);   /* the key light */
    const faults = g(inside);   /* above the dimmed saucer group so a fault stays visible */
    /* Ring walls lowered below primary hull so outer silhouette leads */
    RINGS.slice(0, -1).forEach((r, i) => { const [x0, y0] = polar(0, 0, r, A0), [x1, y1] = polar(0, 0, r, A1); el('path', { d: `M${x0} ${y0}A${r} ${r} 0 1 1 ${x1} ${y1}`, ...stroke(i % 2 ? 2.4 : 1, P.dim), opacity: i % 2 ? .72 : .5 }, saucer); });
    /* Off-grid radial bulkheads and secondary partitions */
    let bhMaj = '', bhMin = '';
    [[-2.04, 64, 344], [-1.71, 116, 322], [-1.37, 64, 344], [-1.09, 170, 344], [-.73, 64, 280], [-.38, 116, 344], [-.06, 64, 322], [.29, 116, 344], [.61, 64, 280], [.97, 116, 344], [1.31, 64, 322], [1.63, 170, 344], [1.92, 64, 344]].forEach(([a, r0, r1]) => {
      const [x0, y0] = polar(0, 0, r0, a), [x1, y1] = polar(0, 0, r1, a); bhMaj += `M${x0} ${y0}L${x1} ${y1}`;
    });
    [[-1.88, 170, 280], [-1.52, 64, 226], [-1.22, 226, 322], [-.89, 116, 226], [-.55, 170, 322], [-.21, 116, 280], [.12, 226, 322], [.46, 116, 280], [.78, 170, 322], [1.14, 64, 226], [1.47, 226, 322], [1.79, 116, 280]].forEach(([a, r0, r1]) => {
      const [x0, y0] = polar(0, 0, r0, a), [x1, y1] = polar(0, 0, r1, a); bhMin += `M${x0} ${y0}L${x1} ${y1}`;
    });
    el('path', { d: bhMin, ...stroke(1, P.dim), opacity: .46 }, saucer);
    el('path', { d: bhMaj, ...stroke(2.2, P.dim), opacity: .8 }, saucer);
    /* Room outlines, deck hatches and small asymmetric bright solids */
    for (let i = 0; i < 38; i++) { const a = R.range(A0 + .05, A1 - .15), r0 = R.pick([120, 176, 232, 286]), w = R.range(.03, .1); el('path', { d: sector(0, 0, r0, r0 + R.int(10, 34), a, a + w), ...stroke(1, P.dim), opacity: .5 }, saucer); }
    for (let i = 0; i < 18; i++) { const a = R.range(A0 + .06, A1 - .06), r = R.pick([196, 252, 300, 330]), [x, y] = polar(0, 0, r, a), deg = (a * 180) / Math.PI, solid = R.chance(.45); el('rect', { x: x - 6, y: y - 5, width: 12, height: 10, fill: solid ? P.f[1] : '#000', stroke: P.mid, 'stroke-width': 1.1, opacity: .72, transform: `rotate(${deg} ${x} ${y})` }, saucer); }
    [[-1.62, 184, 196, .048], [-.66, 242, 254, .062], [.08, 134, 146, .04], [.52, 294, 304, .055], [1.22, 186, 198, .038], [1.68, 246, 256, .05]].forEach(([a, r0, r1, w]) => el('path', { d: sector(0, 0, r0, r1, a, a + w), fill: P.bright, opacity: .8 }, saucer));
    /* Rim: quiet tick scale cleanly inside the machined inner edge and forward emitter strip */
    let rimMaj = '', rimMin = '';
    for (let i = 0; i <= 200; i++) {
      const a = A0 + ((A1 - A0) * i) / 200, major = i % 10 === 0, [x0, y0] = polar(0, 0, major ? 331 : 337, a), [x1, y1] = polar(0, 0, 342, a);
      if (major) rimMaj += `M${x0} ${y0}L${x1} ${y1}`; else rimMin += `M${x0} ${y0}L${x1} ${y1}`;
    }
    el('path', { d: rimMin, ...stroke(.75, P.dim), opacity: .52 }, saucer);
    el('path', { d: rimMaj, ...stroke(.9, P.mid), opacity: .68 }, saucer);
    const phasers = g(saucer, { 'data-part': 'phasers', style: `color:${P.line}` }); parts.phasers = phasers;
    for (const [a, b] of [[-1.05, -.25], [.25, 1.05]]) el('path', { d: sector(0, 0, 322, 331, a, b), fill: 'currentColor', opacity: .88 }, phasers);

    /* Aft deck between saucer and neck: subdivided compartments, ribs and unequal bright solids */
    const aft = g(inside, { 'data-part': 'impulse', style: `color:${P.line}` }); parts.impulse = aft;
    for (const s of [-1, 1]) {
      const Y = (v) => s * v;
      el('path', { d: `M-250 ${Y(190)}L-300 ${Y(140)}L-214 ${Y(112)}L-178 ${Y(180)}Z`, fill: P.f[1], opacity: .38 }, aft);
      el('path', { d: `M-266 ${Y(164)}L-220 ${Y(144)}L-204 ${Y(172)}L-246 ${Y(184)}Z`, fill: P.f[0], opacity: .48 }, aft);
      el('path', { d: `M-282 ${Y(148)}L-218 ${Y(126)}M-260 ${Y(178)}L-196 ${Y(156)}M-230 ${Y(118)}L-196 ${Y(176)}M-336 ${Y(66)}H-216M-312 ${Y(48)}V${Y(100)}M-270 ${Y(48)}V${Y(86)}M-238 ${Y(48)}V${Y(86)}`, ...stroke(.8, P.mid), opacity: .58 }, aft);
      el('path', { d: `M-274 ${Y(156)}L-202 ${Y(134)}M-244 ${Y(122)}L-214 ${Y(176)}`, ...stroke(1.2, P.line), opacity: .78 }, aft);
      el('path', { d: `M-250 ${Y(190)}L-300 ${Y(140)}L-214 ${Y(112)}L-178 ${Y(180)}Z`, ...stroke(2.6, 'currentColor') }, aft);
      el('path', { d: `M-340 ${Y(112)}L-282 ${Y(86)}H-214V${Y(48)}H-340Z`, fill: P.f[0], opacity: .46 }, aft);
      el('rect', { x: -332, y: s > 0 ? 52 : -84, width: 42, height: 32, fill: P.f[1], opacity: .36 }, aft);
      el('rect', { x: -276, y: s > 0 ? 52 : -76, width: 52, height: 24, fill: P.dim, opacity: .32 }, aft);
      el('path', { d: `M-340 ${Y(112)}L-282 ${Y(86)}H-214V${Y(48)}H-340M-286 ${Y(48)}V${Y(88)}M-254 ${Y(48)}V${Y(86)}`, ...stroke(1.2, P.line), opacity: .82 }, aft);
      [0, 1, 2].forEach((i) => { el('rect', { x: -326 + i * 34, y: s > 0 ? 58 : -74, width: 26, height: 16, fill: '#000', stroke: 'currentColor', 'stroke-width': 1.2 }, aft); });
    }
    el('rect', { x: -236, y: 122, width: 16, height: 7, fill: P.bright, opacity: .88 }, aft);
    el('rect', { x: -268, y: -146, width: 11, height: 6, fill: P.bright, opacity: .88 }, aft);
    el('rect', { x: -348, y: 88, width: 18, height: 6, fill: P.bright, opacity: .85 }, aft);

    /* Bridge hub and fore-aft corridor */
    const hub = g(inside, { 'data-part': 'bridge', style: `color:${P.line}` }); parts.bridge = hub; parts.saucer = saucer; parts.secondary = sec;
    el('path', { d: 'M-52 -34H-82V34H-52M-82 0H-214', ...stroke(2.6, 'currentColor') }, hub);
    [-30, 18].forEach((y) => el('rect', { x: -212, y, width: 130, height: 12, fill: '#000', stroke: P.line, 'stroke-width': 1.2 }, inside));
    LCARS.lights(inside, -190, -24, 7, { fill: P.lamp, pitch: 15, r: 2.6 });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = s * Math.PI * (.52 + .09 * i), [x, y] = polar(0, 0, 90, a); el('rect', { x: x - 6, y: y - 11, width: 12, height: 22, fill: P.mid, opacity: .22 + i * .09, transform: `rotate(${(a * 180) / Math.PI} ${x} ${y})` }, inside); }
    /* Central hub micro-structure: bezel, translucent deck, segmented rings, 18 radial ticks, bridge module and bright solid */
    el('circle', { cx: 0, cy: 0, r: 58, fill: '#000', stroke: P.line, 'stroke-width': 2.6 }, inside);
    el('circle', { cx: 0, cy: 0, r: 52, fill: P.f[0], opacity: .48 }, inside);
    el('path', { d: [[-2.85, -1.72], [-1.34, -.26], [.26, 1.34], [1.72, 2.85]].map(([a, b]) => arc(50, a, b)).join(''), ...stroke(1.2, P.mid), opacity: .72 }, inside);
    el('path', { d: [[-2.5, -.8], [-.35, 1.15], [1.65, 2.85]].map(([a, b]) => arc(41, a, b)).join(''), ...stroke(.8, P.mid), opacity: .65 }, inside);
    let hubTicks = '';
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, maj = i % 3 === 0, [x0, y0] = polar(0, 0, maj ? 42 : 45, a), [x1, y1] = polar(0, 0, maj ? 51 : 50, a);
      hubTicks += `M${x0} ${y0}L${x1} ${y1}`;
    }
    el('path', { d: hubTicks, ...stroke(.8, P.mid), opacity: .7 }, inside);
    el('ellipse', { cx: 0, cy: 0, rx: 32, ry: 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6 }, hub);
    el('path', { d: arc(16, -1.25, 1.25) + arc(16, 1.9, 4.38), ...stroke(1.2, 'currentColor'), opacity: .82 }, hub);
    el('rect', { x: 8, y: -4.5, width: 10, height: 9, rx: 1.5, fill: P.bright }, inside);
    el('path', { d: 'M0 -11V11M-11 0H11', ...stroke(1.2, P.bright), opacity: .9 }, inside);
    el('path', { d: hullD, fill: `url(#${id}v)`, 'pointer-events': 'none' }, inside);   /* top-to-bottom falloff over the whole hull */

    /* Machined inner edge and crisp silhouette stroke go last */
    el('path', { d: hullInnerD, ...stroke(1.1, P.mid), opacity: .48 }, root);
    const restD = `M${ax} ${ay}` + hullD.slice(hullD.indexOf('L')).replace(/Z$/, `L${ax} ${-ay}`);
    el('path', { d: `M${ax} ${-ay}A${RS} ${RS} 0 1 1 ${ax} ${ay}`, ...stroke(5.2, P.mid), opacity: .75 }, root);   /* the saucer keeps a bold rim so the figure separates from the grid, one notch below the nacelles; its interior is the recessed tier */
    el('path', { d: restD, ...stroke(5.8) }, root);                                              /* the engineering hull and neck lead */

    function setFault(a0 = R.range(A0 + .35, A1 - 1)) {
      faults.replaceChildren();
      const span = R.range(.62, .8);
      [[116, 54], [170, 56], [226, 54]].forEach(([r0, dr], ri) => {
        const n = 2 + ri;
        for (let i = 0; i < n; i++) {
          if (ri === 0 && i === 0) continue;
          const a = a0 + (span * i) / n, burn = ri === 2 && i === n - 1;   // one small bright cell is the focal point, the rest recede
          el('path', {
            d: sector(0, 0, r0 + 2, r0 + dr - 2, a + .012, a + span / n - .012),
            fill: burn ? 'var(--o1)' : (i + ri) % 2 ? P.hotDark : P.hot,
            'fill-opacity': burn ? .85 : R.pick([.5, .62, .74]),
            stroke: P.hotEdge,
            'stroke-width': 1.1,
            'stroke-opacity': burn ? .9 : .5,
          }, faults);
        }
      });
      el('path', { d: arc(282, a0, a0 + span), ...stroke(1.4, P.hotEdge), opacity: .88 }, faults);
    }
    setFault(-.95);
    function runCells(phase) {
      const al = !!(root.closest && root.closest('[data-alert]'));   // at red alert the coil banks run vivid and longer
      cells.forEach((bank) => bank.forEach((c, i) => {
        const d = (i - phase + bank.length) % bank.length, on = d < (al ? 6 : 3);
        c.setAttribute('fill', on ? (al ? (d === 5 ? '#FF3B1F' : '#D2321D') : (d === 2 ? P.hot : P.hotDark)) : 'none');
        c.setAttribute('fill-opacity', on ? (al ? [.45, .55, .65, .78, .9, 1][d] : [.5, .62, .76][d]) : '0');
        c.setAttribute('stroke', on ? P.hotEdge : 'currentColor');
        c.setAttribute('stroke-opacity', on ? .7 : .88);
      }));
    }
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

  /* Side elevation of the console-dialect vessel: a thin saucer under a bridge dome, a raked neck, a long engineering hull and a nacelle on a
     swept pylon. Faces +x, origin at the saucer centre, about x -1090..350 and y -92..160. The same rules as plan(): bold rims (the saucer
     one notch below the rest), recessed tinted compartments, one bright solid in the hull, a top light and a falloff. Returns the plan()
     shape so a caller can swap one for the other (runCells drives the nacelle cells; there are no faults to set). */
  function side(parent, o = {}) {
    const R = rng(o.seed || 19), P = { line: 'var(--c4)', bright: 'var(--c5)', dim: 'var(--c2)', mid: 'var(--c3)', hot: '#A5452D', hotEdge: 'var(--o4)', ...o.palette };
    const id = `shipD${++uid}`, root = g(parent);
    const stroke = (w, c = P.line) => ({ fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    const defs = el('defs', null, root);
    const gv = el('linearGradient', { id: id + 'v', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    [[0, 'var(--c4)', .24], [.45, 'var(--c4)', 0], [1, '#000', .5]].forEach(([off, c, op]) => el('stop', { offset: off, style: `stop-color:${c};stop-opacity:${op}` }, gv));
    const shade = (d) => el('path', { d, fill: `url(#${id}v)` }, root);
    const clip = (d, k) => { el('path', { d }, el('clipPath', { id: id + k }, defs)); return `url(#${id}${k})`; };   // keeps tints inside their shape
    const SAU = 'M-350 0C-350 -26 -200 -46 0 -46C200 -46 350 -26 350 0C350 20 200 34 0 34C-200 34 -350 20 -350 0Z';
    const NECK = 'M-250 26L-440 98L-290 104L-120 32Z';
    const HULL = 'M-290 122C-290 96 -340 84 -420 84H-770C-830 84 -862 100 -862 122C-862 144 -830 160 -770 160H-420C-340 160 -290 148 -290 122Z';
    const PYL = 'M-700 86L-612 -44H-540L-604 86Z';
    const NAC = 'M-500 -68C-500 -82 -520 -92 -560 -92H-1040Q-1086 -92 -1086 -68Q-1086 -44 -1040 -44H-560C-520 -44 -500 -54 -500 -68Z';

    /* Pylon and nacelle sit behind the hull */
    el('path', { d: PYL, fill: '#000' }, root);
    el('path', { d: PYL, fill: 'var(--c1)', opacity: .5 }, root);
    el('path', { d: PYL, ...stroke(3.4) }, root);
    el('path', { d: 'M-668 80L-596 -38M-640 80L-574 -38', ...stroke(1, P.mid), opacity: .6 }, root);
    el('path', { d: NAC, fill: '#000' }, root);
    el('rect', { x: -1040, y: -86, width: 520, height: 36, fill: 'var(--c0)', opacity: .6 }, root);
    const cells = [];
    for (let i = 0; i < 24; i++) cells.push(el('rect', { x: -1030 + i * 20, y: -82, width: 15, height: 28, rx: 2, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, style: `color:${P.line}` }, root));
    el('path', { d: 'M-1036 -68H-520', ...stroke(.9, P.bright), opacity: .4 }, root);
    el('rect', { x: -520, y: -78, width: 12, height: 20, fill: P.bright, opacity: .88 }, root);
    shade(NAC);
    el('path', { d: 'M-1050 -88H-560', ...stroke(1.3, P.bright), opacity: .5 }, root);
    el('path', { d: NAC, ...stroke(5.6) }, root);

    /* Neck and engineering hull */
    el('path', { d: NECK, fill: '#000' }, root);
    el('path', { d: NECK, fill: 'var(--c1)', opacity: .55 }, root);
    el('path', { d: 'M-230 40L-390 98M-190 38L-340 100M-150 34L-300 102', ...stroke(1, P.dim), opacity: .55 }, root);
    el('path', { d: NECK, ...stroke(4.4) }, root);
    el('path', { d: HULL, fill: '#000' }, root);
    const hg = g(root, { 'clip-path': clip(HULL, 'h') });
    [[-862, 90, 'var(--c1)', .6], [-770, 130, 'var(--c0)', .8], [-630, 70, 'var(--c2)', .3], [-550, 80, 'var(--c1)', .7], [-460, 180, 'var(--c0)', .8]].forEach(([x, w, f, op]) => el('rect', { x, y: 84, width: w, height: 78, fill: f, opacity: op }, hg));
    let ribs = '';
    for (let x = -840; x < -300; x += R.int(24, 46)) ribs += `M${x} 88V156`;
    el('path', { d: ribs, ...stroke(1.1, P.dim), opacity: .5 }, hg);
    el('path', { d: 'M-850 122H-296', ...stroke(1.5, P.bright), opacity: .6 }, hg);
    el('rect', { x: -650, y: 104, width: 190, height: 36, fill: P.line, opacity: .9 }, root);
    [[-638, 108, 36], [-584, 108, 24], [-548, 108, 50], [-638, 128, 60], [-566, 128, 40]].forEach(([x, y, w]) => el('rect', { x, y, width: w, height: 8, fill: '#000', opacity: .8 }, root));
    el('path', { d: 'M-300 108V136M-326 104V140', ...stroke(2.4, P.bright), opacity: .85 }, root);
    shade(HULL);
    el('path', { d: 'M-800 88H-360', ...stroke(1.3, P.bright), opacity: .45 }, root);
    el('path', { d: HULL, ...stroke(5.8) }, root);

    /* Saucer and bridge dome */
    el('path', { d: SAU, fill: '#000' }, root);
    const saucer = g(root, { style: 'opacity:.8', 'clip-path': clip(SAU, 's') });
    [[-352, 130, 'var(--c0)', .8], [-220, 110, 'var(--c1)', .38], [-110, 110, 'var(--c1)', .55], [0, 110, 'var(--c0)', .8], [110, 120, 'var(--c1)', .42], [230, 124, 'var(--c2)', .24]].forEach(([x, w, f, op]) => el('rect', { x, y: -44, width: w, height: 76, fill: f, opacity: op }, saucer));
    el('path', { d: 'M-330 -4C-210 -22 210 -22 330 -4M-330 14C-210 0 210 0 330 14', ...stroke(1.1, P.dim), opacity: .55 }, saucer);
    let rt = '';
    for (let i = 0; i <= 60; i++) { const x = -330 + i * 11; rt += `M${x} -33.5V-29`; }
    el('path', { d: rt, ...stroke(.8, P.dim), opacity: .5 }, saucer);
    [[-300, -18, 40], [-210, -22, 56], [150, -22, 50], [250, -16, 36]].forEach(([x, y, w]) => el('rect', { x, y, width: w, height: 10, fill: P.mid, opacity: .3 }, saucer));
    shade(SAU);
    el('path', { d: SAU, ...stroke(5.4, P.mid) }, root);
    el('path', { d: 'M-62 -43C-62 -80 -14 -92 24 -86C52 -81 62 -62 62 -43Z', fill: '#000' }, root);
    el('path', { d: 'M-62 -43C-62 -80 -14 -92 24 -86C52 -81 62 -62 62 -43Z', fill: 'var(--c1)', opacity: .6 }, root);
    el('path', { d: 'M-62 -43C-62 -80 -14 -92 24 -86C52 -81 62 -62 62 -43Z', ...stroke(3.2) }, root);
    el('path', { d: 'M-30 -43V-80M10 -43V-86', ...stroke(1, P.dim), opacity: .6 }, root);
    el('rect', { x: 340, y: -4, width: 10, height: 8, fill: P.bright, opacity: .9 }, root);

    function runCells(phase) {
      cells.forEach((c, i) => {
        const d = (i - phase + cells.length) % cells.length, on = d < 3;
        c.setAttribute('fill', on ? (d === 2 ? P.hot : '#7A3024') : 'none');
        c.setAttribute('fill-opacity', on ? [.5, .62, .76][d] : '0');
        c.setAttribute('stroke', on ? P.hotEdge : 'currentColor');
        c.setAttribute('stroke-opacity', on ? .7 : .88);
      });
    }
    runCells(0);
    return { root, halo: g(root, { class: 'hidden' }), secs: [], setFault() {}, clearFault() {}, runCells, cellCount: cells.length, parts: {}, cells: [cells] };
  }

  LCARS.ships = { plan, profile, side };
})();
