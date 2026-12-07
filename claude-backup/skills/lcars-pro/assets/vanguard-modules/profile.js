/* Profile module: the hull in side view as a master systems display.
   The drawing itself lives in the shell (it is shared with the zoom inset); this module adds
   the leader labels, bound to the same systems, and the staged arrival and power-up. */
(window.VG.MODULES = window.VG.MODULES || []).push({
  id: 'profile', label: 'Profile', title: 'Hull Profile',

  build(layer) {
    const V = window.VG, { el, g } = LCARS;
    this.hull = g(layer, { class: 'arr' });
    el('use', { href: '#hullArt' }, this.hull);
    /* One moving element: a lit run travelling down each pod, bound to the pod it rides in. */
    const mk = (y, id) => { const r = el('rect', { x: 232, y: y - 11, width: 44, height: 22, rx: 3, fill: 'var(--tl)', opacity: .55 }, this.hull); LCARS.core.ambient.scan([r], 360, [5.5, 9]); const G = g(this.hull, { 'data-part': id }); G.appendChild(r); return G; };
    const runP = mk(198, 'podP'), runS = mk(404, 'podS');
    this.labels = V.fan(layer, V.CONFIG.labelsProfile);
    const map = { podP: [runP], podS: [runS] };
    this.labels.forEach((l) => (map[l.sys] ||= []).push(l));
    this.msd = V.bind(map);
  },

  enter(ctx, { boot }) {
    const { sc } = ctx, V = window.VG, core = V.core, ls = this.labels;
    core.prepare([this.hull], { dx: -90 });
    core.prepare(ls, { dy: (i) => (i < 8 ? -22 : 22) });
    if (boot) V.sys.all('off');
    /* Frame, then structure, then the labels one by one on an uneven score. */
    const gaps = [70, 110, 60, 190, 80, 150, 60, 230, 90, 140, 70, 180, 100, 60, 210, 120];
    sc.chain([
      [boot ? 240 : 60, () => { core.release(this.hull); this.hull.style.opacity = .35; }],
      ...ls.map((l, i) => [gaps[i % gaps.length] + (i === 8 ? 300 : 0), () => core.release(l)]),
      [900, () => (this.hull.style.opacity = '')],
    ]);
    sc.after(boot ? 2600 : 1300, () => this.msd.powerUp(sc, boot ? 470 : 300));
  },

  tasks: window.VG.common.concat([
    { p: .45, run() { const m = window.VG.MODULES.find((x) => x.id === 'profile'); m.labels.forEach((l, i) => setTimeout(() => LCARS.core.flick(l, 1), i * 130)); } },
    { p: .4, run() { const m = window.VG.MODULES.find((x) => x.id === 'profile'); window.VG.focusSystem(LCARS.R.pick(m.labels).sys); } },
  ]),
});
