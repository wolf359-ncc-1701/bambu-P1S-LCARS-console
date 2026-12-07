/* Lift Maintenance: the lift's own systems, as a dependency graph fed from EPS.
   Colour is state (data-sys). A fault cascades: lose EPS and everything downstream drops.
   Tap a node to simulate a fault. The self-test walks the graph and logs results. */
(window.FIXTURE_MODULES = window.FIXTURE_MODULES || []).push({
  id: 'maintenance', label: 'Service', title: 'Lift Maintenance', frame: 'service', bars: 'service', rails: false,
  log: [], testing: false,

  build(layer) {
    const F = window.FX, { el, g, text } = LCARS, core = LCARS.core, P = (this.p = {});
    const WORD = { off: 'Off', standby: 'Standby', nominal: 'Nominal', caution: 'Caution', alert: 'Fault' };
    this.WORD = WORD;
    P.wires = g(layer); P.nodes = {}; P.groups = {};
    const sy = F.SYSL, pos = { eps: [361, 120, 420, 150] };
    F.sys.order().filter((n) => n.id !== 'eps').forEach((n, i) => { pos[n.id] = [165 + i * 168, 400, 150, 250]; });
    /* Traces: EPS down to a bus, then to each system */
    const bx = 571, by = 340;
    const wire = (pts, id) => { const s = pts.map((p) => p.join(',')).join(' '); const base = el('polyline', { points: s, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 3 }, P.wires); const lit = el('polyline', { points: s, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 3, pathLength: 100, class: 'flow', 'stroke-linecap': 'round', opacity: 0 }, P.wires); P.nodes[id] = P.nodes[id] || {}; P.nodes[id].wire = lit; };
    el('polyline', { points: `${bx},270 ${bx},${by}`, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 3 }, P.wires);
    Object.entries(pos).forEach(([id, [x, y, w, h]]) => {
      if (id === 'eps') return;
      const cx = x + w / 2;
      wire([[bx, by], [cx + (cx < bx ? 10 : cx > bx ? -10 : 0), by], [cx, by + (cx === bx ? 0 : 10)], [cx, y]], id);
    });
    P.nodeG = g(layer);
    Object.entries(pos).forEach(([id, [x, y, w, h]]) => {
      const G = g(P.nodeG, { class: 'node btn', 'data-id': 'node:' + id, role: 'button', tabindex: 0, 'aria-label': sy[id].label });
      el('rect', { x, y, width: w, height: h, rx: 14, fill: 'url(#plateOut)', stroke: '#787775' }, G);
      const face = el('rect', { x: x + 7, y: y + 7, width: w - 14, height: h - 14, rx: 8, fill: '#0b0d12', stroke: '#32302C', class: 'face' }, G);
      el('rect', { x: x + 7, y: y + 7, width: w - 14, height: 10, class: 'nc' }, G);
      const big = id === 'eps';
      text(G, x + w / 2, y + (big ? 56 : 62), sy[id].label, { anchor: 'middle', fill: 'var(--g6)', size: big ? 38 : 22, weight: 500 });
      const word = text(G, x + w / 2, y + (big ? 92 : 118), '', { anchor: 'middle', size: big ? 40 : 36, weight: 500, class: 't nc' });
      const val = text(G, x + w / 2, y + (big ? 122 : 178), '', { anchor: 'middle', fill: 'var(--g6)', size: big ? 30 : 42, weight: 300 });
      const un = big ? null : text(G, x + w / 2, y + 204, sy[id].unit, { anchor: 'middle', fill: 'var(--g4)', size: 22, weight: 500 });
      const bar = big ? el('rect', { x: x + 20, y: y + h - 22, width: 0, height: 8, class: 'nc' }, G) : el('rect', { x: x + 20, y: y + h - 28, width: 0, height: 10, class: 'nc' }, G);
      if (!big) el('rect', { x: x + 20, y: y + h - 28, width: w - 40, height: 10, fill: '#fff', opacity: .06 }, G);
      Object.assign(P.nodes[id] = P.nodes[id] || {}, { G, word, val, bar, bw: w - 40, w: big ? w - 40 : w - 40, base: .8 + Math.random() * .15 });
      P.groups[id] = [G];
    });
    this.msd = core.bindMsd(F.sys, P.groups);
    F.sys.on((n) => this.paintNode(n));
    /* Self-test controls and progress */
    P.ctl = g(layer);
    P.btn = F.bevel(P.ctl, 150, 720, 410, 116, { id: 'maint:test', label: 'Run Self-Test', size: 46 });
    P.seg = [0, 1, 2, 3, 4, 5].map((i) => el('rect', { x: 150 + i * 141, y: 876, width: 132, height: 14, fill: 'var(--g2)' }, P.ctl));
    P.state = text(P.ctl, 590, 760, 'Idle', { fill: 'var(--c4)', size: 40, weight: 400 });
    P.sub = text(P.ctl, 590, 812, '', { fill: 'var(--g5)', size: 28, weight: 400 });
    text(P.ctl, 150, 940, 'Tap a system to simulate a fault', { fill: 'var(--g4)', size: 26, weight: 500, ls: '.05em' });
    /* Right side: warnings, then the log */
    P.side = g(layer);
    text(P.side, 1340, 214, 'Warnings', { fill: 'var(--c4)', size: 36, weight: 400, ls: '.05em' });
    P.warn = g(P.side);
    text(P.side, 1340, 640, 'Self-test log', { fill: 'var(--c4)', size: 36, weight: 400, ls: '.05em' });
    P.logT = Array.from({ length: 8 }, (_, i) => text(P.side, 1340, 690 + i * 40, '', { fill: 'var(--g5)', size: 28, weight: 400 }));
    P.warnKey = '';
    F.clicks.push((id) => {
      if (F.app.state.module !== 'maintenance') return;
      if (id === 'maint:test') this.runTest(false);
      else if (id.startsWith('node:')) { const k = id.slice(5), n = F.sys.get(k), nx = { nominal: 'caution', caution: 'alert', alert: 'nominal', standby: 'nominal', off: 'nominal' }[n.own]; F.sys.set(k, nx); if (nx !== 'nominal') this.addLog(`${F.SYSL[k].label} ${WORD[nx]}`, nx); }
    });
  },

  paintNode(n) {
    const P = this.p; if (!P || !P.nodes[n.id]) return; const o = P.nodes[n.id], on = n.state === 'nominal' || n.state === 'caution' || n.state === 'alert';
    o.word.textContent = this.WORD[n.state];
    if (o.wire) { o.wire.setAttribute('opacity', on ? 1 : 0); o.wire.setAttribute('stroke', n.state === 'alert' ? '#FF3B1F' : n.state === 'caution' ? 'var(--o4)' : 'var(--c3)'); }
    this.values();
  },
  /* Read-outs follow state: a limited system reads low, an off system reads zero. */
  values() {
    const P = this.p, F = window.FX; if (!P) return;
    F.sys.nodes.forEach((n) => {
      const o = P.nodes[n.id]; if (!o) return;
      const f = { nominal: 1, caution: .62, alert: .3, standby: .1, off: 0 }[n.state], lv = o.base * f * (1 + (Math.random() - .5) * .04);
      const v = { eps: (lv * 4.6).toFixed(1) + ' GW', drive: Math.round(lv * 100), dampers: Math.round(lv * 100), doorAct: n.state === 'off' ? '--' : (1.8 / Math.max(.3, f)).toFixed(1), shaftLight: Math.round(lv * 100), comms: n.state === 'off' ? '--' : -Math.round(58 + (1 - f) * 30 + Math.random() * 3) }[n.id];
      o.val.textContent = v; o.bar.setAttribute('width', Math.max(0, o.bw * Math.min(1, lv)));
    });
  },
  warnings() {
    const F = window.FX, P = this.p, w = F.warnings(), key = w.map((x) => x.text).join('|');
    if (key === P.warnKey) return; P.warnKey = key; P.warn.replaceChildren();
    if (!w.length) { LCARS.text(P.warn, 1340, 270, 'No active warnings', { fill: 'var(--g5)', size: 34, weight: 300 }); return; }
    w.slice(0, 5).forEach((x, i) => {
      const y = 240 + i * 72, G = LCARS.g(P.warn, { class: x.level === 'alert' ? 'warnBlink' : '' });
      LCARS.el('rect', { x: 1330, y, width: 466, height: 60, rx: 8, fill: x.level === 'alert' ? '#7a1608' : '#4a2a1e' }, G);
      LCARS.el('rect', { x: 1330, y, width: 10, height: 60, fill: x.level === 'alert' ? '#FF3B1F' : 'var(--o4)' }, G);
      LCARS.text(G, 1356, y + 42, x.text, { fill: '#FFE3CF', size: 29, weight: 400 });
    });
  },
  addLog(msg, lvl) {
    const t = new Date(), s = [t.getHours(), t.getMinutes(), t.getSeconds()].map((v) => String(v).padStart(2, '0')).join(':');
    this.log.unshift([`${s}  ${msg}`, lvl]); this.log.length = Math.min(this.log.length, 8); this.showLog();
  },
  showLog() { const P = this.p; if (!P) return; P.logT.forEach((t, i) => { const e = this.log[i]; t.textContent = e ? e[0] : ''; t.setAttribute('fill', e && e[1] === 'alert' ? '#FF3B1F' : e && e[1] === 'caution' ? 'var(--o4)' : 'var(--g5)'); }); },

  enter(ctx) {
    const F = window.FX, core = LCARS.core, P = this.p, { sc } = ctx;
    this.sc = sc; this.testing = false;
    F.sys.nodes.forEach((n) => this.paintNode(n));
    this.warnings(); this.showLog();
    this.off = F.app.on((e) => { if (e === 'sys' || e === 'alert') { this.warnings(); } });
    core.prepare([P.wires], { dy: -30 }); core.prepare([P.nodeG], { dy: 30 }); core.prepare([P.ctl], { dx: -40 }); core.prepare([P.side], { dx: 50 });
    const nodes = Object.values(P.nodes).map((o) => o.G); core.prepare(nodes.slice(1), { dy: 40 });
    sc.chain([[80, () => core.release(P.wires)], [200, () => core.release(P.nodeG)], [180, () => core.release(nodes[0])],
      ...nodes.slice(1).map((n, i) => [[140, 90, 180, 110, 150][i], () => core.release(n)]), [260, () => core.release(P.ctl)], [300, () => core.release(P.side)]]);
    LCARS.core.ambient.dashbar(P.seg.slice(0, 0));
    sc.every(900, () => this.values());
  },
  exit() { this.off && this.off(); this.testing = false; },

  /* Walk the graph in dependency order. With `findings`, one system may report a minor fault
     that then shows up as a warning elsewhere (reduced speed, slow doors...). */
  runTest(findings) {
    const F = window.FX, P = this.p, sc = this.sc, self = this; if (this.testing || !sc || !P) return;
    this.testing = true; P.seg.forEach((s) => s.setAttribute('fill', 'var(--g2)'));
    const order = F.sys.order(), bad = findings && Math.random() < .55 ? LCARS.R.pick(order.filter((n) => n.id !== 'eps')).id : null;
    P.state.textContent = 'Testing'; P.state.classList.add('warnBlink'); let t = 0;
    order.forEach((n, i) => {
      t += LCARS.R.range(700, 1500);
      sc.after(t, () => {
        P.sub.textContent = `${F.SYSL[n.id].label} ${i + 1}/${order.length}`;
        P.nodes[n.id].G.setAttribute('stroke', 'none'); LCARS.core.flick(P.nodes[n.id].G, 2);
        const fail = n.id === bad;
        P.seg[i].setAttribute('fill', fail ? 'var(--o4)' : 'var(--c3)');
        if (fail) {
          F.sys.set(n.id, 'caution'); self.addLog(`${F.SYSL[n.id].label} warn`, 'caution');
          setTimeout(() => { if (F.sys.get(n.id).own === 'caution') F.sys.set(n.id, 'nominal'); }, LCARS.R.range(30000, 55000));
        } else self.addLog(`${F.SYSL[n.id].label} pass`);
      });
    });
    sc.after(t + 900, () => { P.state.classList.remove('warnBlink'); P.state.textContent = bad ? 'Warning' : 'All pass'; P.sub.textContent = bad ? `${F.SYSL[bad].label} needs service` : 'Self-test complete'; self.testing = false; });
  },

  tasks: [
    { p: 0.7, run() { const F = window.FX, m = F.app.mods.get('maintenance'); if (F.app.state.module === 'maintenance' && !m.testing && F.lift.state === 'IDLE') F.app.go('select'); } },
  ],
});
