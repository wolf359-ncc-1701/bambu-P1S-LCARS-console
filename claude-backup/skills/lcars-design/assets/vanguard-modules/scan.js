/* Scan module: a sector sweep on the left, the contact list on the right.
   The whole display rides on the sensors system: dark when sensors are off. */
(window.VG.MODULES = window.VG.MODULES || []).push({
  id: 'scan', label: 'Scan', title: 'Sector Scan',

  build(layer) {
    const V = window.VG, { el, g, R, polar, sector } = LCARS, { lbl, tri, CONFIG } = V;
    const SC = { x: 400, y: 303, r: 170 };
    this.radar = g(layer, { class: 'arr', 'data-part': 'sensors', style: 'color:var(--cy)' });
    const rd = this.radar;
    [1, .72, .44].forEach((k, i) => el('circle', { cx: SC.x, cy: SC.y, r: SC.r * k, fill: 'none', stroke: i % 2 ? 'var(--b1)' : 'var(--cy)', 'stroke-width': i ? 1.5 : 3, 'stroke-dasharray': i % 2 ? '4 8' : 'none' }, rd));
    const ticks = g(rd, { class: 'rh rhr', style: '--d:167s' });
    for (let i = 0; i < 120; i++) { const a = (i / 120) * 6.283, [x0, y0] = polar(SC.x, SC.y, SC.r + 5, a), [x1, y1] = polar(SC.x, SC.y, SC.r + (i % 10 ? 11 : 19), a); el('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: 'var(--cy2)', 'stroke-width': 1.2 }, ticks); }
    el('path', { d: `M${SC.x - SC.r} ${SC.y}H${SC.x + SC.r}M${SC.x} ${SC.y - SC.r}V${SC.y + SC.r}`, stroke: 'var(--b1)', 'stroke-width': 1 }, rd);
    const sweep = g(rd, { class: 'spin', style: `--d:11s;transform-box:view-box;transform-origin:${SC.x}px ${SC.y}px` });
    el('path', { d: sector(SC.x, SC.y, 2, SC.r, -.42, 0), fill: 'var(--cy3)', opacity: .18 }, sweep);
    el('line', { x1: SC.x, y1: SC.y, x2: SC.x + SC.r, y2: SC.y, stroke: 'var(--cy3)', 'stroke-width': 2 }, sweep);
    this.rows = []; this.pings = []; this.sel = -1;
    this.rowsG = g(layer);
    CONFIG.contacts.forEach((c, i) => {
      const a = (i / CONFIG.contacts.length) * 6.283 + R.range(-.3, .3), [x, y] = polar(SC.x, SC.y, R.range(.42, .82) * SC.r, a);
      el('circle', { cx: x, cy: y, r: 6, fill: i === 3 ? 'var(--v2)' : 'var(--cy3)', class: 'blink3', style: `animation-delay:-${R.range(0, 3.7).toFixed(2)}s` }, rd);
      el('circle', { cx: x, cy: y, r: 12, fill: 'none', stroke: 'var(--tl)', 'stroke-width': 1 }, rd);
      this.pings.push(el('circle', { cx: x, cy: y, r: 12, fill: 'none', stroke: 'var(--cy4)', 'stroke-width': 2, opacity: 0, style: 'transform-box:fill-box;transform-origin:center' }, rd));
      lbl(rd, x + 16, y - 8, c[0], { fill: 'var(--cy4)', size: 18 });
      const ry = 122 + i * 74, sx = 700 + i * 30, G = g(this.rowsG, { class: 'arr', 'data-part': 'sensors', style: 'color:var(--cy)' });
      const plate = el('path', { d: `M${sx + 18} ${ry}H1860V${ry + 44}L1842 ${ry + 62}H${sx}V${ry + 18}Z`, fill: 'var(--dk)', stroke: 'var(--b1)', 'stroke-width': 2 }, G);
      const bar = el('rect', { x: sx + 30, y: ry + 14, width: 12, height: 34, fill: i === 3 ? 'var(--v2)' : 'var(--cy)' }, G);
      lbl(G, sx + 58, ry + 43, c[0], { fill: 'var(--cy4)', size: 36 });
      tri(G, 1230, ry + 31);
      lbl(G, 1330, ry + 42, c[1], { fill: 'var(--tl)', size: 30, weight: 400 });
      lbl(G, 1830, ry + 42, c[2], { anchor: 'end', fill: 'var(--cy2)', size: 30, weight: 400 });
      this.rows.push({ G, plate, bar });
    });
    this.msd = V.bind({ sensors: [rd, ...this.rows.map((r) => r.G)] });
  },

  /* Mark one contact: its row lights, a ring expands on the sweep. */
  select(i) {
    this.rows.forEach((r, k) => { const on = k === i; r.plate.setAttribute('stroke', on ? 'var(--cy3)' : 'var(--b1)'); r.plate.setAttribute('stroke-width', on ? 3.5 : 2); r.plate.setAttribute('fill', on ? 'var(--dk2)' : 'var(--dk)'); });
    const p = this.pings[i]; p.style.transition = 'none'; p.style.transform = 'scale(1)'; p.style.opacity = 1; void p.getBoundingClientRect();
    p.style.transition = 'transform 1.4s ease-out, opacity 1.4s ease-out'; p.style.transform = 'scale(3.2)'; p.style.opacity = 0;
    LCARS.core.flick(this.rows[i].G, 3); this.sel = i;
  },

  enter(ctx, { boot }) {
    const { sc } = ctx, core = window.VG.core;
    core.prepare([this.radar], { dx: -120 });
    core.prepare(this.rows.map((r) => r.G), { dx: 180 });
    this.rows.forEach((r) => { r.plate.setAttribute('stroke', 'var(--b1)'); r.plate.setAttribute('stroke-width', 2); r.plate.setAttribute('fill', 'var(--dk)'); });
    const gaps = [120, 90, 210, 70, 160];
    sc.chain([[80, () => core.release(this.radar)], [380, () => {}], ...this.rows.map((r, i) => [gaps[i % 5], () => core.release(r.G)]), [500, () => this.select(window.LCARS.R.int(0, 4))]]);
    sc.every(6100, () => this.select(LCARS.R.int(0, this.rows.length - 1)));
  },

  tasks: window.VG.common.concat([
    { p: .6, run() { const m = window.VG.MODULES.find((x) => x.id === 'scan'); window.VG.contact(LCARS.R.int(0, m.rows.length - 1)); } },
  ]),
});
