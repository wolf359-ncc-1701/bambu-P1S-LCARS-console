/* Cruise: star flight. Warp-driven streaks, a few drifting nebulae, rulers and the sensor-net
   panels. The default home of the viewscreen. */
(window.VS_MODULES = window.VS_MODULES || []).push({
  id: 'cruise', label: 'Cruise', title: 'Star Flight',

  build(layer) {
    const VS = window.VS, S = VS.S, cfg = VS.CONFIG.modules.cruise;
    const live = [() => Math.min(1, S.warp / 9.99 * .8 + Math.random() * .18), () => S.warp / 9.99, null];
    this.panels = cfg.panels.map((c, i) => VS.panels.build({ ...c, live: live[i] }));
    this.gauge = VS.edgeGauge(layer, 'WARP');
  },

  enter(ctx, { boot }) {
    const VS = window.VS, S = VS.S, api = VS.api;
    S.profile({ count: 3, hazeT: 0, nebGain: 1, theme: 'cruise', reticle: 'off', marksMode: 'stars' });
    S.modCap = 9.99; api.marks(false);
    api.setWarp(S.warpTarget < 1 ? 2.4 : S.warpTarget, true);
    VS.stage(this, ctx, boot, [boot ? 300 : 120, 260, 410]);
  },
  exit() { window.VS.leave(this); },

  readout() {
    const S = window.VS.S, sc = window.VS.api.level('sensors');
    return [`VEL ${(Math.pow(S.warp, 3.333) || 0).toFixed(0)} C`, `HDG ${(((S.heading % 360) + 360) % 360).toFixed(0)} / ${S.elev.toFixed(0)}`, `SENSOR RNG ${(12.4 * sc).toFixed(1)} LY`];
  },
  gaugeValue() { return window.VS.S.warp / 9.99; },

  tasks: [...window.VS.tasks({ warp: [0.8, 7.5] }),
    { p: .1, run() { window.VS.api.fault('sensors', 'caution', 22000); } }],
});
