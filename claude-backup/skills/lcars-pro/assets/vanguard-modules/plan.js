/* Plan module: the same vessel from above, each region a system. */
(window.VG.MODULES = window.VG.MODULES || []).push({
  id: 'plan', label: 'Plan', title: 'Deck Plan',

  build(layer) {
    const V = window.VG, { el, g, R } = LCARS, { busy, defs } = V;
    const PY = 303, map = {};
    const add = (id, G) => ((map[id] ||= []).push(G), G);
    const stroke = (w, c = 'currentColor') => ({ fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    this.hull = g(layer, { class: 'arr' });
    const body = g(this.hull, { transform: 'translate(0 295) scale(1 .95) translate(0 -303)' });
    const half = [[1790, 0], [1500, 36], [1240, 72], [1040, 110], [925, 116], [860, 100], [590, 48], [335, 42], [215, 18], [190, 0]];
    const planD = 'M' + half.map(([x, d]) => `${x} ${PY - d}`).join('L') + 'L' + half.slice(1, -1).reverse().map(([x, d]) => `${x} ${PY + d}`).join('L') + 'Z';
    el('path', { d: planD }, el('clipPath', { id: 'planClip' }, defs));

    /* Shield envelope behind everything */
    const sh = add('shields', g(body, { 'data-part': 'shields', style: 'color:var(--tl)' }));
    el('path', { d: planD, transform: `translate(990 ${PY}) scale(1.045 1.2) translate(-990 ${-PY})`, ...stroke(2), 'stroke-dasharray': '16 8', 'vector-effect': 'non-scaling-stroke' }, sh);
    /* Drive pods with their struts */
    for (const s of [-1, 1]) {
      const Y = (v) => PY + s * v;
      const G = add(s < 0 ? 'podP' : 'podS', g(body, { 'data-part': s < 0 ? 'podP' : 'podS' }));
      el('path', { d: `M500 ${Y(40)}L440 ${Y(124)}M600 ${Y(44)}L540 ${Y(124)}`, ...stroke(5) }, G);
      el('path', { d: `M280 ${Y(122)}H760L800 ${Y(134)}L760 ${Y(146)}H280A12 12 0 0 ${s > 0 ? 1 : 0} 280 ${Y(122)}Z`, fill: 'var(--dk2)', stroke: 'currentColor', 'stroke-width': 3 }, G);
      for (let i = 0; i < 34; i++) el('rect', { x: 284 + i * 14, y: Y(134) - 6, width: 10, height: 12, fill: i < 4 ? 'var(--cy3)' : 'none', stroke: 'var(--cy2)', 'stroke-width': 1 }, G);
    }
    /* Main drive: the aft nozzle */
    const md = add('mainDrive', g(body, { 'data-part': 'mainDrive' }));
    el('path', { d: `M198 ${PY - 11}L150 ${PY - 30}V${PY + 30}L198 ${PY + 11}`, fill: 'var(--dk)', ...stroke(4) }, md);
    el('path', { d: `M138 ${PY - 22}V${PY + 22}`, ...stroke(2.4) }, md);

    el('path', { d: planD, fill: 'var(--dk)' }, body);
    el('path', { d: planD, fill: 'var(--b3)', opacity: .75 }, body);
    const inside = g(body, { 'clip-path': 'url(#planClip)' });
    busy(inside, 250, 1790, PY - 112, PY + 112);
    /* Compartments, each tied to the system it stands for */
    [[800, 226, 110, 38, 'computer'], [800, 340, 110, 38, 'fuel'], [1040, 218, 170, 48, 'lifeSupport'], [1040, 340, 170, 48, 'coolant'], [1260, 248, 150, 32, 'lifeSupport'], [1260, 324, 150, 32, 'computer'], [1440, 286, 110, 30, 'shields'], [360, 272, 190, 22, 'driveCore'], [360, 310, 190, 22, 'mainDrive']].forEach(([x, y, w, h, id], i) => {
      const G = add(id, g(inside, { 'data-part': id, style: 'color:var(--cy2)' }));
      el('rect', { x, y, width: w, height: h, fill: i % 3 === 0 ? 'var(--tl2)' : 'var(--b1)', opacity: .5 }, G);
      el('rect', { x, y, width: w, height: h, ...stroke(1.2) }, G);
    });
    /* The spine: drive core aft of the reactor, power bus forward */
    const dc = add('driveCore', g(inside, { 'data-part': 'driveCore', style: 'color:var(--cy3)' }));
    el('rect', { x: 260, y: PY - 3, width: 640, height: 6, fill: 'currentColor', opacity: .85 }, dc);
    const bus = add('bus', g(inside, { 'data-part': 'bus', style: 'color:var(--cy3)' }));
    el('rect', { x: 1020, y: PY - 3, width: 730, height: 6, fill: 'currentColor', opacity: .85 }, bus);
    el('path', { d: planD, ...stroke(5, 'var(--cy)') }, body);
    /* Reactor and bow sensor */
    const rx = add('reactor', g(body, { 'data-part': 'reactor', style: 'color:var(--cy3)' }));
    el('circle', { cx: 960, cy: PY, r: 62, fill: 'var(--dk)', stroke: 'currentColor', 'stroke-width': 5 }, rx);
    el('circle', { cx: 960, cy: PY, r: 44, fill: 'currentColor', opacity: .75 }, rx);
    el('circle', { cx: 960, cy: PY, r: 52, ...stroke(1.6), 'stroke-dasharray': '30 8 10 8', class: 'rh', style: '--d:149s' }, rx);
    el('circle', { cx: 960, cy: PY, r: 14, fill: 'var(--dk)', stroke: 'var(--cy4)', 'stroke-width': 3 }, rx);
    const sn = add('sensors', g(body, { 'data-part': 'sensors', style: 'color:var(--cy4)' }));
    el('circle', { cx: 1650, cy: PY, r: 8, fill: 'currentColor', class: 'blink3' }, sn);
    el('path', { d: `M1760 ${PY - 22}Q1796 ${PY} 1760 ${PY + 22}M1730 ${PY - 34}Q1786 ${PY} 1730 ${PY + 34}`, ...stroke(2.4) }, sn);

    this.labels = V.fan(layer, V.CONFIG.labelsPlan);
    this.labels.forEach((l) => add(l.sys, l));
    this.msd = V.bind(map);
  },

  enter(ctx, { boot }) {
    const { sc } = ctx, V = window.VG, core = V.core, ls = this.labels;
    core.prepare([this.hull], { dy: 40 });
    core.prepare(ls, { dx: (i) => (i % 2 ? 26 : -26) });
    const gaps = [90, 60, 170, 80, 130, 60, 220, 70, 150, 90, 60, 190, 110, 70, 160, 100];
    sc.chain([
      [boot ? 240 : 60, () => { core.release(this.hull); this.hull.style.opacity = .35; }],
      ...ls.map((l, i) => [gaps[i % gaps.length] + (i === 8 ? 260 : 0), () => core.release(l)]),
      [800, () => (this.hull.style.opacity = '')],
    ]);
    if (boot) V.sys.all('off');
    sc.after(boot ? 2600 : 1200, () => this.msd.powerUp(sc, boot ? 470 : 300));
  },

  tasks: window.VG.common.concat([
    { p: .45, run() { const m = window.VG.MODULES.find((x) => x.id === 'plan'); m.labels.forEach((l, i) => setTimeout(() => LCARS.core.flick(l, 1), i * 130)); } },
    { p: .4, run() { const m = window.VG.MODULES.find((x) => x.id === 'plan'); window.VG.focusSystem(LCARS.R.pick(m.labels).sys); } },
  ]),
});
