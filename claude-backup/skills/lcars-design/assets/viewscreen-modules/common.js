/* Shared module helpers: the edge gauge each module carries, the staged entry, and the autopilot
   sub-actions every module shares (tuned per module through ranges). */
(function () {
  'use strict';
  const { R, el, g } = LCARS;
  const VS = (window.VS = window.VS || {});
  const S = VS.S, core = LCARS.core;
  const pad = (n) => String(Math.round(n)).padStart(2, '0');
  VS.pad = pad;

  /* A vertical segmented gauge on the right edge, on the stage svg. Its segments restyle
     through the global opacity transition, so set() is the only animation call. */
  const relayouts = [];
  VS.relayout = () => relayouts.forEach((f) => f());
  VS.edgeGauge = function (layer, label) {
    const svg = VS.app.svg, N = 24;
    const outer = g(layer, { class: 'edge' }), grp = g(outer), segs = [];
    const place = () => { outer.setAttribute('data-init', ''); outer.style.transform = `translate(${svg.w - 44}px, ${Math.round(svg.h * .5 - 100)}px)`; void outer.getBoundingClientRect(); outer.removeAttribute('data-init'); };
    place(); relayouts.push(place);
    LCARS.text(grp, 0, -8, label, { fill: 'var(--hi)', size: 11, weight: 500, anchor: 'start' });
    for (let i = 0; i < N; i++) segs.push(el('rect', { x: 0, y: i * 7.2, width: i % 6 === 5 ? 14 : 10, height: 4.6, rx: 1, fill: 'var(--hi)', opacity: .14 }, grp));
    const val = LCARS.text(grp, 0, N * 7.2 + 14, '00', { fill: 'var(--hi)', size: 13, weight: 500, anchor: 'start' });
    let last = -1;
    return {
      grp, segs,
      set(v) {
        const lit = Math.round(Math.max(0, Math.min(1, v)) * N); if (lit === last) return; last = lit;
        segs.forEach((s, i) => s.setAttribute('opacity', N - 1 - i < lit ? (i % 6 === 5 ? 1 : .8) : .14));
        val.textContent = pad(Math.max(0, Math.min(1, v)) * 99);
      },
    };
  };

  /* Entry choreography shared by all modules: gauge slides, panels arrive with uneven delays,
     and the panels' own data starts to move. */
  VS.stage = function (m, ctx, boot, delays) {
    const { sc } = ctx, P = VS.panels;
    m.panels.forEach(P.showCut);
    core.prepare([m.gauge.grp], { dx: 36 });
    const steps = [[boot ? 200 : 60, () => core.release(m.gauge.grp)]];
    m.panels.forEach((p, i) => steps.push([delays[i], () => { P.setIn(p, true); core.flick(p.wrap, 2); }]));
    sc.chain(steps);
    sc.every(1500, () => m.panels.forEach((p) => p.tick && p.wrap.classList.contains('in') && p.tick()));
    sc.every(700, () => { const p = R.pick(m.panels); if (p.type === 'cascade' && p.tick) p.tick(); });
    if (LCARS.REDUCED) { m.panels.forEach((p) => { P.setIn(p, true); p.tick && p.tick(); }); core.release(m.gauge.grp); }
  };
  VS.leave = (m) => { VS.panels.cutAll(m.panels); };

  /* Sub-actions common to every module. o.warp is the module's warp range. */
  const cur = () => VS.app.mods.get(VS.app.state.module);
  VS.tasks = (o) => [
    { p: .55, run() { VS.api.setWarp(R.range(o.warp[0], o.warp[1])); } },
    { p: .3, run() { VS.api.autoNav(!VS.api.isAutoNav()); } },
    { p: .35, run() { VS.api.marks(!S.marks); } },
    { p: .4, run() { const m = cur(); m && m.panels && VS.panels.cycle(R.pick(m.panels)); } },
    { p: .35, run() { const m = cur(); m && m.panels && VS.panels.recolour(R.pick(m.panels)); } },
    { p: .4, run() { VS.api.pan(); } },
  ];
})();
