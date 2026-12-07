/* Autopilot events: the things an idle console does that nobody can trigger by hand.
   Each one is added to a module's tasks, so it only fires while that module is showing and the
   autopilot is running. At most one large event plays at a time, so the screen never becomes a
   pile of windows. Add events here rather than inside modules. */
(function () {
  'use strict';
  const L = window.LCARS, core = L.core, R = L.R;
  const mod = (id) => (window.CONSOLE_MODULES || []).find((m) => m.id === id);
  let busy = false;
  /* Wraps an event so it never overlaps another and always releases the lock. */
  const exclusive = (fn) => (app) => { if (busy) return; busy = true; Promise.resolve().then(() => fn(app)).catch(() => {}).finally(() => { busy = false; }); };
  const say = (name) => L.sfx && L.sfx.play(name);
  const stateWord = { off: 'Offline', standby: 'Standby', nominal: 'Nominal', caution: 'Caution', alert: 'Fault' };

  /* ---------- MSD ---------- */
  const home = mod('home');
  if (home) home.tasks.push(
    /* Level 3 diagnostic: a window lists systems one by one with their real state, then reports */
    { p: 0.16, run: exclusive((app) => {
      const C = window.CONSOLE, ids = ['warpCore', 'eps', 'nacelleP', 'nacelleS', 'impulse', 'sif', 'shields', 'deflector', 'sensors', 'lifeSupport', 'computer'];
      const names = { warpCore: 'Warp Core', eps: 'EPS Grid', nacelleP: 'Nacelle Port', nacelleS: 'Nacelle Stbd', impulse: 'Impulse', sif: 'Structural Field', shields: 'Shield Grid', deflector: 'Nav Deflector', sensors: 'Sensor Array', lifeSupport: 'Life Support', computer: 'Computer Core' };
      say('processing');
      return core.popup(home.layer, {
        app, x: 440, y: 452, w: 560, h: 388, title: 'Diagnostic • Level 3', sub: 'Automated System Check', hold: 6500, lh: 23, fs: 15,
        cols: [0, 250, 360], cellColor: (t, k) => (k === 2 ? (t === 'Nominal' ? 'var(--c4)' : t === 'Standby' ? 'var(--g4)' : 'var(--o3)') : null),
        body: ['Running level 3 diagnostic on primary systems', ...ids.map((id) => [names[id], `${R.int(80, 99)}.${R.int(0, 9)} %`, stateWord[C.sys.get(id).state]])],
      }).then((r) => { if (!r || !r.cancelled) say('voice:diagnostic'); });
    }) },
    /* Spotlight: the saucer section grows for inspection while everything else dims */
    { p: 0.14, run: exclusive((app) => {
      const P = home.parts;
      say('zoom');
      return core.spotlight(P.zoomG, { app, ox: 1322, oy: 528, toX: 1220, scale: 1.35, hold: 6500, clip: [426, 162, 1376, 700], dim: [P.wires, ...home.metricBlocks, ...home.texture] });
    }) },
  );

  /* ---------- Propulsion ---------- */
  const prop = mod('propulsion');
  if (prop) prop.tasks.push(
    /* How the warp core works: a short explainer with its own diagram */
    { p: 0.12, run: exclusive((app) => {
      say('voice:library');
      return core.popup(prop.layer, {
        app, x: 470, y: 128, w: 700, h: 300, title: 'Library • Engineering 04', sub: 'Warp Core • Principle of Operation', hold: 9500, lh: 22, fs: 15, color: 'var(--o3)', dim: 'var(--o1)',
        body: ['Matter and antimatter streams meet in the reaction chamber.', 'A dilithium lattice regulates the reaction and passes', 'the antimatter without annihilating with it.', 'The resulting plasma is driven through conduits to the', 'warp coils, which shape a subspace field around the hull.', 'Reactant ratio runs from 25:1 at idle toward 1:1 at high warp.'],
        draw: (G, x, y, w) => {
          const cx = x + w - 120, cy = y + 170, el = L.el;
          el('rect', { x: cx - 26, y: cy - 90, width: 52, height: 180, rx: 8, fill: 'none', stroke: 'var(--g5)', 'stroke-width': 2.5 }, G);
          el('path', { d: `M${cx} ${cy - 120}V${cy - 22}M${cx} ${cy + 120}V${cy + 22}`, stroke: 'var(--c4)', 'stroke-width': 3, 'stroke-dasharray': '6 5', class: 'lc-scan' }, G);
          el('path', { d: `M${cx - 8} ${cy - 34}l8 12l8-12M${cx - 8} ${cy + 34}l8-12l8 12`, stroke: 'var(--c4)', 'stroke-width': 2.5, fill: 'none' }, G);
          el('path', { d: `M${cx - 16} ${cy}L${cx} ${cy - 16}L${cx + 16} ${cy}L${cx} ${cy + 16}Z`, fill: 'var(--o4)' }, G);
          el('circle', { cx, cy, r: 26, fill: 'url(#coreGlow)' }, G);
          L.text(G, cx + 36, cy - 96, 'Matter', { fill: 'var(--g5)', size: 13 }); L.text(G, cx + 36, cy + 104, 'Antimatter', { fill: 'var(--g5)', size: 13 }); L.text(G, cx + 36, cy + 5, 'Dilithium', { fill: 'var(--o4)', size: 13 });
        },
      });
    }) },
  );

  /* ---------- Fleet directory ---------- */
  const fleet = mod('fleet');
  if (fleet) fleet.tasks.push({ p: 0.12, run: exclusive((app) => {
    say('voice:verified');
    return core.popup(fleet.layer, { app, x: 1180, y: 160, w: 600, h: 300, title: 'Registry • Dossier', sub: 'Vessel Record Access', hold: 8000, lh: 22, fs: 15,
      body: ['Record retrieved from Starfleet registry mirror.', `Service record   ${R.int(12, 48)} years   ${R.int(3, 9)} refits`, `Last port   Starbase ${R.int(10, 299)}`, `Mission status   ${R.pick(['Deep space survey', 'Patrol', 'Diplomatic escort', 'Refit'])}`, `Crew complement   ${R.int(80, 1100)}`, 'Access level   Command / Engineering'] });
  }) });

  /* ---------- Stellar cartography ---------- */
  const carto = mod('cartography');
  if (carto) carto.tasks.push({ p: 0.12, run: exclusive((app) => {
    say('message');
    return core.popup(carto.layer, { app, x: 300, y: 560, w: 560, h: 250, title: 'Survey • Sector 047', sub: 'Long Range Sensor Summary', hold: 8000, lh: 22, fs: 15,
      body: ['Long range scan complete.', `Stellar objects catalogued   ${R.int(1200, 1600)}`, `Class M candidates   ${R.int(2, 9)}`, `Subspace anomalies   ${R.int(0, 3)}`, `Ion storm probability   ${R.int(4, 30)} %`] });
  }) });
})();
