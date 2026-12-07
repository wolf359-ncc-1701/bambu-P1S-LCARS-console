/* Course module: orbits on the left, the route across the band, leg strip below.
   The route and legs ride on the computer; the ship marker rides on the main drive. */
(window.VG.MODULES = window.VG.MODULES || []).push({
  id: 'course', label: 'Course', title: 'Course Plot',

  build(layer) {
    const V = window.VG, { el, g, R } = LCARS, { lbl, CONFIG } = V;
    this.stars = g(layer, { class: 'arr' });
    for (let i = 0; i < 240; i++) { const s = R.pick([1, 1, 2, 3]); el('rect', { x: R.int(40, 1880), y: R.int(112, 490), width: s, height: s, fill: R.pick(['var(--cy4)', 'var(--cy2)', 'var(--tl)', 'var(--v2)']), opacity: R.range(.25, 1).toFixed(2) }, this.stars); }
    const NC = { x: 300, y: 303 };
    this.orbits = g(layer, { class: 'arr' });
    [[70, 42], [130, 80], [190, 118], [250, 158]].forEach(([rx, ry], i) => el('ellipse', { cx: NC.x, cy: NC.y, rx, ry, transform: `rotate(-16 ${NC.x} ${NC.y})`, fill: 'none', stroke: i % 2 ? 'var(--b1)' : 'var(--cy)', 'stroke-width': 1.4, 'stroke-dasharray': i % 2 ? '3 7' : 'none' }, this.orbits));
    el('circle', { cx: NC.x, cy: NC.y, r: 12, fill: 'var(--cy4)' }, this.orbits); el('circle', { cx: NC.x, cy: NC.y, r: 20, fill: 'none', stroke: 'var(--cy3)', 'stroke-width': 1.5 }, this.orbits);
    this.planets = [[.5, 70, 42, 7], [2.4, 130, 80, 5], [4.3, 190, 118, 9], [5.4, 250, 158, 6]].map(([a, rx, ry, r]) => { const c = Math.cos(-.28), n = Math.sin(-.28), ex = rx * Math.cos(a), ey = ry * Math.sin(a); return el('circle', { cx: NC.x + ex * c - ey * n, cy: NC.y + ex * n + ey * c, r, fill: 'var(--tl)' }, this.orbits); });
    const ROUTE = (this.ROUTE = [[560, 230], [840, 170], [1110, 330], [1400, 170], [1760, 300]]);
    this.route = g(layer, { class: 'arr', 'data-part': 'computer', style: 'color:var(--cy3)' });
    el('path', { d: 'M' + ROUTE.map((p) => p.join(' ')).join('L'), fill: 'none', stroke: 'currentColor', 'stroke-width': 3, class: 'slide', style: '--d:13s' }, this.route);
    this.wp = ROUTE.map(([x, y], i) => {
      const W = g(this.route, { class: 'arr' });
      el('rect', { x: x - 9, y: y - 9, width: 18, height: 18, fill: i === 1 ? 'var(--v2)' : 'var(--dk)', stroke: 'currentColor', 'stroke-width': 2.5, transform: `rotate(45 ${x} ${y})` }, W);
      const [n, eta] = CONFIG.waypoints[i], up = i % 2 === 1, end = i === 4;
      lbl(W, x + (end ? -14 : 16), y + (up ? -26 : 36), n, { anchor: end ? 'end' : 'start', fill: 'var(--cy4)', size: 26 });
      lbl(W, x + (end ? -14 : 16), y + (up ? -7 : 56), eta, { anchor: end ? 'end' : 'start', fill: 'var(--tl)', size: 18, weight: 400 });
      return W;
    });
    this.shipM = g(this.route, { 'data-part': 'mainDrive', style: 'color:var(--cy4)' });
    this.ship = el('path', { d: 'M14 0L-11 -8L-5 0L-11 8Z', fill: 'currentColor' }, this.shipM);
    this.legs = g(layer, { class: 'arr', 'data-part': 'computer', style: 'color:var(--cy4)' });
    this.legCards = CONFIG.legs.map(([a, b, c], i) => {
      const x = 640 + i * 306, y = 436, G = g(this.legs, { class: 'arr' });
      const plate = el('path', { d: `M${x + 14} ${y}H${x + 292}V${y + 42}L${x + 278} ${y + 56}H${x}V${y + 14}Z`, fill: 'var(--dk)', stroke: 'var(--b1)', 'stroke-width': 2 }, G);
      lbl(G, x + 18, y + 38, a, { fill: 'var(--cy4)', size: 28 });
      lbl(G, x + 150, y + 38, b, { anchor: 'middle', fill: 'var(--cy2)', size: 24, weight: 400 });
      lbl(G, x + 276, y + 38, c, { anchor: 'end', fill: c === 'Dust' ? 'var(--v2)' : 'var(--tl)', size: 24, weight: 400 });
      return { G, plate };
    });
    this.msd = V.bind({ computer: [this.route, this.legs], mainDrive: [this.shipM] });
    this.t0 = performance.now() / 1000 - 30;
    this.place(.36);
  },

  place(t) {
    const R = this.ROUTE, leg = t * (R.length - 1), i = Math.min(R.length - 2, Math.floor(leg)), u = leg - i, a = R[i], b = R[i + 1];
    const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, d = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    this.shipM.setAttribute('transform', `translate(${x} ${y}) rotate(${d})`);
  },

  /* Light one waypoint and its leg */
  mark(i) {
    this.wp.forEach((w, k) => { w.style.opacity = k === i ? 1 : .55; });
    this.legCards.forEach((c, k) => { c.plate.setAttribute('stroke', k === i - 1 || k === i ? 'var(--cy3)' : 'var(--b1)'); c.plate.setAttribute('stroke-width', k === i - 1 || k === i ? 3 : 2); });
    LCARS.core.flick(this.wp[i], 1);
  },

  enter(ctx, { boot }) {
    const { sc } = ctx, core = window.VG.core;
    const all = [this.stars, this.orbits, ...this.wp, ...this.legCards.map((c) => c.G)];
    core.prepare([this.stars, this.orbits], { dx: -60 });
    core.prepare(this.wp, { dy: -26 });
    core.prepare(this.legCards.map((c) => c.G), { dy: 30 });
    const gaps = [90, 120, 80, 200, 70, 150];
    sc.chain([[60, () => core.release(this.stars)], [140, () => core.release(this.orbits)], ...this.wp.map((w, i) => [gaps[i], () => core.release(w)]), ...this.legCards.map((c, i) => [i ? gaps[i + 1 > 5 ? 0 : i + 1] : 260, () => core.release(c.G)])]);
    sc.every(70, () => this.place((((performance.now() / 1000 - this.t0) * .012) % 1)));
    sc.every(5300, () => this.mark(LCARS.R.int(0, 4)));
  },

  tasks: window.VG.common.concat([
    { p: .55, run() { const m = window.VG.MODULES.find((x) => x.id === 'course'); m.mark(LCARS.R.int(0, 4)); } },
    { p: .3, run() { const m = window.VG.MODULES.find((x) => x.id === 'course'); m.planets.forEach((p, i) => { p.style.transform = `translate(${LCARS.R.int(-8, 8)}px, ${LCARS.R.int(-6, 6)}px)`; }); } },
  ]),
});
