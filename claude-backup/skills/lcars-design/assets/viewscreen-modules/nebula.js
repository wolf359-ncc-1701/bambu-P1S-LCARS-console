/* Nebula transit: a dense cloud flown through. The picture fills with additive puffs, shakes with
   turbulence and flashes with discharges; the deflector load follows the density. */
(window.VS_MODULES = window.VS_MODULES || []).push({
  id: 'nebula', label: 'Nebula', title: 'Nebula Transit', degraded: false,

  build(layer) {
    const VS = window.VS, S = VS.S, { R } = LCARS, cfg = VS.CONFIG.modules.nebula;
    const live = [() => Math.min(1, S.turb * 1.4 + Math.random() * .12), () => S.density, null];
    this.panels = cfg.panels.map((c, i) => VS.panels.build({
      ...c, live: live[i],
      row: i === 2 ? () => `${R.pick(['H2', 'HE', 'O III', 'N II', 'S II', 'NE', 'C', 'FE'])} ${R.range(1, 74).toFixed(1)} % • ${R.int(10, 99)} K • ${R.int(100, 999)} ${R.pick(['EV', 'PPM', 'AMU'])} • ${R.int(1000, 9999)}` : null,
    }));
    this.gauge = VS.edgeGauge(layer, 'TURB');
  },

  enter(ctx, { boot }) {
    const VS = window.VS, S = VS.S, sc = ctx.sc;
    S.profile({ count: 11, dense: true, hazeT: .26, nebGain: .75, theme: 'nebula', reticle: 'off', marksMode: 'stars' });
    S.modCap = 5; VS.api.marks(false);
    VS.api.setWarp(Math.max(2.2, Math.min(S.warpTarget, 4)), true);
    /* ionised gas scatters sensors until the field is cleared */
    sc.after(2500, () => { if (VS.api.level('sensors') > 0) { VS.api.degrade('sensors', 'caution'); this.degraded = true; } });
    sc.every(6100, () => { if (LCARS.R.chance(.4 + S.density * .3)) VS.api.discharge(); });
    VS.stage(this, ctx, boot, [boot ? 300 : 120, 330, 280]);
  },
  exit() { const VS = window.VS; VS.leave(this); if (this.degraded) { VS.api.restore('sensors'); this.degraded = false; } },

  readout() {
    const S = window.VS.S, api = window.VS.api;
    return [`TURB ${(S.turb * 3.2).toFixed(2)} G`, `DENS ${(S.density * 940 + 12).toFixed(0)} P/CM3`, `DEFL LOAD ${Math.round(api.level('deflector') * 100)} %`];
  },
  gaugeValue() { return window.VS.S.turb; },

  tasks: [...window.VS.tasks({ warp: [1.5, 4.8] }),
    { p: .35, run() { window.VS.api.discharge(); } },
    { p: .12, run() { window.VS.api.fault('deflector', 'caution', 24000); } }],
});
