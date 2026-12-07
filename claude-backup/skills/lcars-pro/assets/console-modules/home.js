/* Home module: the Master Systems Display.
   A top-down cutaway of the ship in which each region is a system and its colour is that
   system's state. Rows on the left are the same systems as readouts, tied in by leaders. */
(window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push({
  id: 'home', label: 'MSD', title: 'EPS Power Distribution Status - Main Bus A', frame: 'standard',

  build(layer) {
    const C = window.CONSOLE, { el, g, block, lights, leader, R, FMT, sector, polar } = LCARS, { rowY, RH, paint, STYLES, SYS_STYLE, sys } = C;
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
    /* Long routes tie the columns into the vessel: each runs out along a row, turns once and ends in a pip on the hull.
       Salmon routes are muted so they never out-shout a real fault; the pips are drawn later, above the ship, so they land on its rim. */
    const pips = [], SALMON = { stroke: 'var(--o2)', sw: 2.6, op: .78 };
    const route = (pts, style) => { const l = leader(wires, pts, style); if (style.op) l.setAttribute('opacity', style.op); const [px, py] = pts[pts.length - 1]; pips.push([px, py, style.stroke, style.op]); };
    const yL1 = rowY(1) + RH / 2 - 15, yL17 = rowY(17) + RH / 2 - 15, yR0 = rowY(0) + RH / 2 - 12, yR2 = rowY(2) + RH / 2 - 12;
    route([[420, yL1 + 28], [420, yL1], [1106, yL1], [1106, 294]], SALMON);
    route([[420, yL17 + 28], [420, yL17], [1106, yL17], [1106, 762]], dim);
    route([[1802, yR0 + 28], [1802, yR0], [1252, yR0], [1252, 185]], dim);
    route([[1802, yR2 + 28], [1802, yR2], [1535, yR2]], { stroke: 'var(--c1)', sw: 2.6 });
    [[9, 'var(--c1)', 0], [5, 'var(--o2)', .78], [10, 'var(--o2)', .78], [15, 'var(--c1)', 0]].forEach(([r, c, op]) => { const y = rowY(r) + 2; const l = leader(wires, [[1802, y + 26], [1802, y], [1500 + R.int(0, 120), y]], { stroke: c, sw: 3 }); if (op) l.setAttribute('opacity', op); });
    const lt = [];
    [[445, 4, 7, 13], [445, 11, 6, 13], [460, 17, 12, 13], [1590, 17, 14, 13], [1670, 2, 8, 12], [1720, 7, 5, 12]].forEach(([x, r, n, p]) => lt.push(lights(wires, x, rowY(r) + (r === 2 ? 8 : 19), n, { fill: 'var(--g6)', pitch: p })));

    /* Instrument strips in the bands above and below the nacelles: a ruled scale with a caption, stepped dots and a value */
    const strip = (x, y, w, label, up) => {
      el('rect', { x, y, width: w, height: 1.4, fill: 'var(--c1)' }, wires);
      for (let i = 0; i <= w / 10; i++) el('rect', { x: x + i * 10, y: up ? y - (i % 5 ? 4 : 9) : y + 1.4, width: 1, height: i % 5 ? 4 : 9, fill: 'var(--c2)', opacity: i % 5 ? .55 : .85 }, wires);
      const ty = up ? y - 16 : y + 28;
      LCARS.text(wires, x, ty, label, { fill: 'var(--g4)', size: 13, weight: 500, ls: '.08em' });
      LCARS.text(wires, x + w, ty, `${R.int(10, 99)}.${R.int(0, 9)} GW`, { anchor: 'end', fill: 'var(--c3)', size: 13, weight: 500 });
      lt.push(lights(wires, x + w - 260, ty - 4, 9, { fill: 'var(--g6)', pitch: 13 }));
    };
    strip(445, 238, 560, 'PORT NACELLE • PLASMA FLOW', true);

    /* The vessel */
    /* zoomG wraps the ship so a spotlight can scale it without fighting its own placement */
    parts.clipG = g(layer); parts.zoomG = g(parts.clipG);
    const shipG = (parts.shipG = g(parts.zoomG, { transform: 'translate(1322 528)' }));
    const ship = (this.ship = LCARS.ships.plan(shipG, { seed: 47 }));
    const P = ship.parts;
    const tips = (parts.tips = g(layer, { 'pointer-events': 'none' }));
    pips.forEach(([x, y, c, op]) => el('circle', { cx: x, cy: y, r: 4, fill: c, opacity: op || 1 }, tips));
    this.msd = LCARS.core.bindMsd(sys, {
      warpCore: [P.warpCore], nacelleP: [P.nacelleP], nacelleS: [P.nacelleS], impulse: [P.impulse],
      phasers: [P.phasers], bridge: [P.bridge], eps: [P.saucer, P.secondary], sif: [P.pylons],
    });
    sys.on((n, s) => this.metricBlocks.forEach((b) => b.sys === n.id && paint(b, SYS_STYLE[s])));

    /* Ambient: stepped lights everywhere, cell banks running, compartments breathing */
    LCARS.core.ambient.lights(lt.flatMap((x) => [...x.children]));
    this.cellPhase = 0;

    /* Living layers, started by enter(): a sector sweep over the saucer, EPS flow dashes along the real conduit lines of the
       ship drawing, and running lights along both nacelles. Everything is in ship coordinates (origin = saucer centre). */
    const live = (this.live = g(shipG, { 'pointer-events': 'none' }));
    const sweep = (this.sweep = g(live));
    el('circle', { r: 347, fill: 'none' }, sweep);                     // keeps the group's box centred on the saucer centre
    el('path', { d: sector(0, 0, 14, 342, -.26, .26), fill: 'var(--c5)', opacity: .16 }, sweep);
    el('path', { d: 'M14 0H342', fill: 'none', stroke: 'var(--c5)', 'stroke-width': 1.8, opacity: .7 }, sweep);
    const NY = 242, rail = [];
    for (const s of [-1, 1]) {
      rail.push([`M-904 ${s * NY - 18}H-436`, 'var(--c5)', 2.4], [`M-904 ${s * NY + 18}H-436`, 'var(--c5)', 2.4], [`M-628 ${s * 100}L-524 ${s * (NY - 24)}`, 'var(--c5)', 2.6]);
    }
    const [rx0, ry0] = polar(0, 0, 336, -2.12), [rx1, ry1] = polar(0, 0, 336, 2.12);
    rail.push([`M-130 0H-770`, 'var(--c5)', 2.4], [`M${rx0} ${ry0}A336 336 0 1 1 ${rx1} ${ry1}`, 'var(--c4)', 2.6]);
    this.flows = rail.map(([d, stroke, sw]) => el('path', { d, fill: 'none', stroke, 'stroke-width': sw, 'stroke-linecap': 'round', 'stroke-dasharray': '14 66', opacity: .9 }, live));
    this.runners = [-1, 1].map((s) => el('rect', { x: -1150, y: s * NY - 2.5, width: 30, height: 5, rx: 2.5, fill: 'var(--c5)' }, live));
  },

  /* Leaving the module must not leave the ship half ghosted. */
  exit() { if (this.ship) this.ship.secs.forEach((s) => { s.style.opacity = ''; s.style.filter = ''; }); },

  enter(ctx, { boot }) {
    const { sc } = ctx, P = this.parts, core = LCARS.core;
    /* Staged intro: wires and rows slide in, the ship fades up dim, then systems power up. */
    core.prepare([P.wires, P.tips], { dx: -60 });
    core.prepare(this.metricBlocks.concat(this.texture), { dx: -40 });
    core.prepare([P.shipG]);
    const rows = this.metricBlocks.concat(this.texture);
    sc.chain([
      [boot ? 200 : 60, () => { core.release(P.wires); sc.after(900, () => core.release(P.tips)); }],
      ...rows.map((b) => [70, () => core.release(b)]),
      [300, () => { core.release(P.shipG); P.shipG.style.opacity = .3; }],
      [600, () => (P.shipG.style.opacity = '')],
    ]);
    sc.after(boot ? 2900 : 1200, () => this.msd.powerUp(sc, boot ? 520 : 260));
    sc.every(230, () => { this.cellPhase = (this.cellPhase + 1) % this.ship.cellCount; this.ship.runCells(this.cellPhase); });
    sc.every(700, () => { const s = LCARS.R.pick(this.ship.secs); s.setAttribute('opacity', LCARS.R.pick([.35, .55, .7, .85, 1])); });
    sc.every(3790, () => LCARS.R.chance(.5) && this.ship.setFault());

    /* Opening, beats on top of the chain above. STRUCTURE: the wires draw themselves while they slide in. GHOST: every saucer
       sector is dim. IGNITION: the sectors flare ring by ring from the core outward while the systems power up. SET PIECE: the
       sector sweep, the EPS flow and the nacelle runners start and the ship is alive. */
    const M = LCARS.motion, t0 = boot ? 2900 : 1200, rnd = LCARS.R.range;
    M.draw([...P.wires.querySelectorAll('path, polyline')], { dur: [600, 1300], stagger: [0, 1400], order: 'random', sc });
    M.ghost(this.ship.secs, { opacity: .12 });
    sc.after(t0 + 300, () => M.powerOn(this.ship.secs, { step: [5, 15], order: 'sequence', ghost: false, flare: 2.2, ms: 520, sc }));
    const live = this.live, started = t0 + (boot ? 3200 : 2200);
    live.style.opacity = 0;
    sc.after(started, () => {
      live.style.opacity = '';
      if (LCARS.REDUCED) return;                                   // reduced motion: the layers stay, nothing loops
      M.sway(this.sweep, { rz: 118, period: 8.5, sc });
      this.flows.forEach((p, i) => M.own(p.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: -80 }], { duration: rnd(1500, 2800), iterations: Infinity, easing: 'linear', delay: -rnd(0, 2000) }), sc));
      this.runners.forEach((r, i) => M.scan(r, { dx: 700, period: 3.8, delay: -1900 * i, sc }));
    });
    /* Every 3 to 5 s one saucer sector flares, as if the sweep had touched it. */
    const flareLoop = () => { if (LCARS.REDUCED) return; M.ignite(LCARS.R.pick(this.ship.secs), { flare: 2.4, ms: 700, sc }); sc.after(rnd(3000, 5000), flareLoop); };
    sc.after(started + 1500, flareLoop);
    return boot ? 9400 : 7000;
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
