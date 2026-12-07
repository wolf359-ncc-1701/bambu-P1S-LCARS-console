/* Home module: the Master Systems Display.
   A top-down cutaway of the ship in which each region is a system and its colour is that
   system's state. Rows on the left are the same systems as readouts, tied in by leaders. */
(window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push({
  id: 'home', label: 'MSD', title: 'EPS Power Distribution Status - Main Bus A', frame: 'standard',

  build(layer) {
    const C = window.CONSOLE, { el, g, block, lights, leader, R, FMT } = LCARS, { rowY, RH, paint, STYLES, SYS_STYLE, sys } = C;
    const parts = (this.parts = {});

    /* Column 2: real metrics bound to systems, mixed with texture rows */
    const realRows = [8, 9, 10, 12, 14];
    this.metricBlocks = C.CONFIG.metrics.map((m, i) => {
      const b = block(layer, 231, rowY(realRows[i]), 182, RH, { label: `${m.label} ${m.value}`, size: 17, dot: true });
      b.sys = m.sys; paint(b, SYS_STYLE[sys.get(m.sys)?.state || 'nominal']); return b;
    });
    this.texture = [4, 7, 11, 13].map((i) => { const b = block(layer, 231, rowY(i), 182, RH, { label: FMT.pair(), size: 19 }); paint(b, R.pick(STYLES)); return b; });
    block(layer, 231, rowY(1), 182, RH, { fill: 'var(--g3)', label: FMT.pair(), color: 'var(--g6)', size: 19 });
    block(layer, 231, rowY(17), 182, RH, { fill: 'var(--g4)', label: 'Full Screen', size: 18, btn: true, id: 'fs', color: '#000', dot: true });

    /* Leaders: real rows run to the part they describe */
    const wires = (parts.wires = g(layer));
    const dim = { stroke: 'var(--c1)', sw: 3 };
    const lw = (r, x2) => { const y = rowY(r) + RH / 2; leader(wires, [[420, y + 13], [420, y - 15], [x2, y - 15]], dim); };
    [4, 8, 9, 10, 11, 12, 13, 14].forEach((r) => lw(r, 660));
    lw(1, 690); lw(17, 1070);
    [[9, 'var(--c1)'], [5, 'var(--o2)'], [10, 'var(--o2)'], [15, 'var(--c1)']].forEach(([r, c]) => { const y = rowY(r) + 2; leader(wires, [[1802, y + 26], [1802, y], [1500 + R.int(0, 120), y]], { stroke: c, sw: 3 }); });
    const lt = [];
    [[445, 4, 7, 13], [445, 11, 6, 13], [460, 17, 12, 13], [1590, 17, 14, 13], [1670, 2, 8, 12], [1720, 7, 5, 12]].forEach(([x, r, n, p]) => lt.push(lights(wires, x, rowY(r) + (r === 2 ? 8 : 19), n, { fill: 'var(--g6)', pitch: p })));

    /* The vessel */
    /* zoomG wraps the ship so a spotlight can scale it without fighting its own placement */
    parts.clipG = g(layer); parts.zoomG = g(parts.clipG);
    const shipG = (parts.shipG = g(parts.zoomG, { transform: 'translate(1322 528)' }));
    const ship = (this.ship = LCARS.ships.plan(shipG, { seed: 47 }));
    const P = ship.parts;
    this.msd = LCARS.core.bindMsd(sys, {
      warpCore: [P.warpCore], nacelleP: [P.nacelleP], nacelleS: [P.nacelleS], impulse: [P.impulse],
      phasers: [P.phasers], bridge: [P.bridge], eps: [P.saucer, P.secondary], sif: [P.pylons],
    });
    sys.on((n, s) => this.metricBlocks.forEach((b) => b.sys === n.id && paint(b, SYS_STYLE[s])));

    /* Ambient: stepped lights everywhere, cell banks running, compartments breathing */
    LCARS.core.ambient.lights(lt.flatMap((x) => [...x.children]));
    this.cellPhase = 0;
  },

  enter(ctx, { boot }) {
    const { sc } = ctx, P = this.parts, core = LCARS.core;
    /* Staged intro: wires and rows slide in, the ship fades up dim, then systems power up. */
    core.prepare([P.wires], { dx: -60 });
    core.prepare(this.metricBlocks.concat(this.texture), { dx: -40 });
    core.prepare([P.shipG]);
    const rows = this.metricBlocks.concat(this.texture);
    sc.chain([
      [boot ? 200 : 60, () => core.release(P.wires)],
      ...rows.map((b) => [70, () => core.release(b)]),
      [300, () => { core.release(P.shipG); P.shipG.style.opacity = .3; }],
      [600, () => (P.shipG.style.opacity = '')],
    ]);
    sc.after(boot ? 2900 : 1200, () => this.msd.powerUp(sc, boot ? 520 : 260));
    sc.every(230, () => { this.cellPhase = (this.cellPhase + 1) % this.ship.cellCount; this.ship.runCells(this.cellPhase); });
    sc.every(700, () => { const s = LCARS.R.pick(this.ship.secs); s.setAttribute('opacity', LCARS.R.pick([.35, .55, .7, .85, 1])); });
    sc.every(3790, () => LCARS.R.chance(.5) && this.ship.setFault());
  },

  alert(on) { this.ship.halo.classList.toggle('hidden', !on); },

  /* Autopilot sub-actions: small, plausible engineering events */
  tasks: [
    { p: 0.35, run() {
      const C = window.CONSOLE, id = LCARS.R.pick(['nacelleP', 'nacelleS', 'impulse', 'sif', 'deflector', 'sensors']);
      C.sys.set(id, LCARS.R.chance(.3) ? 'alert' : 'caution');
      setTimeout(() => C.sys.set(id, 'nominal'), LCARS.R.range(15000, 40000));
    } },
    { p: 0.4, run() { const m = window.CONSOLE_MODULES.find((x) => x.id === 'home'); m.ship && m.ship.setFault(); } },
    { p: 0.25, run() { const m = window.CONSOLE_MODULES.find((x) => x.id === 'home'); Object.values(m.ship.parts).forEach((p, i) => setTimeout(() => LCARS.core.flick(p, 1), i * 120)); } },
  ],
});
