/* Select Destination: the lift's main screen. One job: choose a deck.
   The big deck plates are the controls; the route they imply is drawn as a routed bus
   to the shaft diagram, and the planned route is the only trace that lights. */
(window.FIXTURE_MODULES = window.FIXTURE_MODULES || []).push({
  id: 'select', label: 'Select', title: 'Select Destination', frame: 'standard', bars: 'select',

  build(layer) {
    const F = window.FX, { el, g, text } = LCARS, { decks, deckY, SH, pad } = F;
    const P = (this.p = {});
    const BTN = { x: [150, 580], y0: 428, w: 410, h: 116, pitch: 142 };

    /* Current-deck read-out: legible from across a room */
    P.info = g(layer);
    P.label = text(P.info, 158, 112, 'Now at deck', { fill: 'var(--c4)', size: 30, weight: 400, ls: '.05em' });
    P.num = text(P.info, 152, 380, '00', { fill: 'var(--g6)', size: 290, weight: 200 });
    P.name = text(P.info, 456, 198, '', { fill: 'var(--g6)', size: 68, weight: 300 });
    P.status = text(P.info, 458, 252, '', { fill: 'var(--c4)', size: 32, weight: 400, ls: '.02em' });
    P.route = text(P.info, 458, 372, '', { fill: 'var(--o4)', size: 32, weight: 400, ls: '.02em' });
    /* Headway meter: fills as the next car approaches (derived from the shaft traffic) */
    P.head = g(P.info); P.segs = [];
    for (let i = 0; i < 20; i++) P.segs.push(el('rect', { x: 458 + i * 16, y: 286, width: 12, height: 18, fill: 'var(--g2)' }, P.head));
    text(P.head, 458 + 20 * 16 - 4, 330, 'Headway', { anchor: 'end', fill: 'var(--g4)', size: 22, weight: 500, ls: '.05em' });
    /* Stats column */
    P.stats = g(P.info);
    const stat = (y, label) => { text(P.stats, 990, y - 40, label, { anchor: 'end', fill: 'var(--g4)', size: 22, weight: 500, ls: '.05em' }); return text(P.stats, 990, y, '--', { anchor: 'end', fill: 'var(--g6)', size: 42, weight: 300 }); };
    P.s1 = stat(160, 'Next car'); P.s2 = stat(260, 'Cars moving'); P.s3 = stat(360, 'Lift status');

    /* Destination plates */
    P.cells = decks.map((d, i) => {
      const col = i % 2, row = Math.floor(i / 2), x = BTN.x[col], y = BTN.y0 + row * BTN.pitch;
      const G = g(layer, { class: 'btn', 'data-id': 'deck:' + i, role: 'button', tabindex: 0, 'aria-label': `Deck ${d.n} ${d.name}` });
      el('rect', { x, y, width: BTN.w, height: BTN.h, rx: 14, fill: 'url(#plateOut)', stroke: '#787775', 'stroke-width': 1 }, G);
      const face = el('rect', { x: x + 7, y: y + 7, width: BTN.w - 14, height: BTN.h - 14, rx: 8, fill: 'var(--g5)', stroke: '#32302C', 'stroke-width': 1, class: 'face' }, G);
      const num = text(G, x + 22, y + 90, pad(d.n), { fill: '#000', size: 80, weight: 500 });
      const bar = el('rect', { x: x + 118, y: y + 18, width: 6, height: BTN.h - 36, fill: 'var(--o1)' }, G);
      const lab = text(G, x + BTN.w - 24, y + 74, d.name, { anchor: 'end', fill: '#000', size: 40, weight: 500 });
      const on = () => { if (F.lift.state === 'IDLE' && i !== F.lift.cur) { F.lift.preview = i; this.paint(); } };
      const off = () => { if (F.lift.preview === i) { F.lift.preview = null; this.paint(); } };
      ['mouseenter', 'focus'].forEach((t) => G.addEventListener(t, on));
      ['mouseleave', 'blur'].forEach((t) => G.addEventListener(t, off));
      return { G, face, num, lab, bar, x, y };
    });

    /* Traces: one routed bus from each button to its deck on the shaft. Each button leaves at a
       monotonic y, so lanes can be assigned without crossings. */
    P.bus = g(layer);
    const TAP = SH.x, LANE0 = 1032, LANEP = 18, BEND = 10;
    P.routes = decks.map((d, i) => {
      const c = P.cells[i], col = i % 2, yb = col === 0 ? c.y - 13 : c.y + BTN.h / 2;
      return { i, yb, yt: deckY(d.n), start: col === 0 ? [c.x + BTN.w - 34, c.y] : [c.x + BTN.w, yb], col };
    });
    const ups = P.routes.filter((r) => r.yt <= r.yb), downs = P.routes.filter((r) => r.yt > r.yb);
    ups.forEach((r, k) => { r.lane = LANE0 + k * LANEP; });
    downs.forEach((r, k) => { r.lane = LANE0 + (downs.length - 1 - k) * LANEP; });
    P.routes.forEach((r) => {
      const s = Math.sign(r.yt - r.yb), c = BEND, pts = [r.start];
      if (r.col === 0) pts.push([r.start[0], r.yb]);
      pts.push([r.lane - c, r.yb], [r.lane, r.yb + s * c], [r.lane, r.yt - s * c], [r.lane + c, r.yt], [TAP, r.yt]);
      const str = pts.map((p) => p.join(',')).join(' ');
      r.base = el('polyline', { points: str, fill: 'none', stroke: 'var(--quiet)', 'stroke-width': 2 }, P.bus);
      r.lit = el('polyline', { points: str, fill: 'none', stroke: 'transparent', 'stroke-width': 3 }, P.bus);
      r.pulse = el('polyline', { points: str, fill: 'none', stroke: 'transparent', 'stroke-width': 3, pathLength: 100, class: 'flow', 'stroke-linecap': 'round' }, P.bus);
      el('circle', { cx: r.start[0], cy: r.start[1], r: 3, fill: 'var(--quiet)' }, P.bus);
      el('circle', { cx: TAP - 5, cy: r.yt, r: 3.5, fill: '#000', stroke: 'var(--quiet)', 'stroke-width': 1.4 }, P.bus);
    });
  },

  enter(ctx, { boot }) {
    const F = window.FX, core = LCARS.core, P = this.p, { sc } = ctx, self = this;
    this.off = F.app.on((e) => { if (['lift', 'alert', 'sys'].includes(e)) self.paint(); });
    this.paint(); this.tick();
    sc.every(250, () => this.tick());

    /* Staged intro: read-out first, then the plates in an uneven order, then the bus. The doors
       are still opening when this starts, so the screen is revealed by the doors and the chain. */
    const cells = P.cells.map((c) => c.G), order = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => Math.random() - .5);
    core.prepare([P.label, P.name, P.status], { dx: -50 });
    core.prepare([P.num], { dx: -80 });
    core.prepare([P.head, P.stats], { dy: -30 });
    cells.forEach((c, i) => core.prepare([c], { dx: i % 2 ? 60 : -60 }));
    core.prepare([P.bus, P.route]);
    const k = boot ? 1 : .6;
    const run = () => {
      if (F.app.state.module !== 'select') return;
      sc.chain([
        [60, () => core.release(P.label)], [240, () => core.release(P.num)], [320, () => { core.release(P.name); core.release(P.status); }],
        [200, () => core.release(P.head)], [260, () => core.release(P.stats)],
        ...order.map((o, n) => [[110, 90, 180, 120, 150, 80, 200, 100][n], () => core.release(cells[o])]),
        [500, () => core.release(P.bus)], [300, () => core.release(P.route)],
      ], k);
    };
    boot ? F.ready(run) : run();
  },

  exit() { this.off && this.off(); window.FX.lift.preview = null; },
  alert() { this.paint(); },

  /* Everything on this screen derives from the lift state. */
  paint() {
    const F = window.FX, { lift, decks, pad } = F, P = this.p; if (!P) return;
    const tg = F.target(), alertOn = F.alertOn;
    P.cells.forEach((c, i) => {
      const here = i === lift.cur, dest = i === lift.pending, mus = i === lift.muster && lift.pending == null && !here;
      const red = alertOn && !here && !dest, ink = here ? 'var(--c5)' : red ? '#FFF1EB' : '#000';
      c.face.setAttribute('fill', here ? '#000' : dest ? 'var(--o4)' : mus ? '#D8240C' : red ? '#A81C0A' : 'var(--g5)');
      c.face.setAttribute('stroke', mus ? '#FFF1EB' : '#32302C'); c.face.setAttribute('stroke-width', mus ? 4 : 1);
      c.num.setAttribute('fill', ink); c.lab.setAttribute('fill', ink);
      c.bar.setAttribute('fill', here ? 'var(--c3)' : red ? '#FFF1EB' : 'var(--o1)');
      c.G.classList.toggle('destBlink', dest);
      if (here) c.G.setAttribute('aria-current', 'location'); else c.G.removeAttribute('aria-current');
    });
    P.routes.forEach((r) => {
      const here = r.i === lift.cur, dest = r.i === tg;
      r.lit.setAttribute('stroke', dest ? (alertOn ? '#FF3B1F' : 'var(--o3)') : here ? 'var(--c3)' : 'transparent');
      r.pulse.setAttribute('stroke', dest ? '#FFE3CF' : 'transparent');
    });
    P.num.textContent = pad(decks[lift.cur].n); P.name.textContent = decks[lift.cur].name;
    this.text();
    P.route.textContent = tg != null && tg !== lift.cur ? `Route ${pad(decks[lift.cur].n)} > ${pad(decks[tg].n)}  ${decks[tg].name}` : '';
    P.route.setAttribute('fill', 'var(--o4)');
    F.paintShaft();
  },

  /* Status line: the most important true thing, in order. */
  text() {
    const F = window.FX, { lift } = F, P = this.p, w = F.warnings(), now = performance.now();
    const busy = !(lift.state === 'IDLE' || lift.state === 'BOOT');
    let s, fill = F.alertOn ? 'var(--o3)' : 'var(--c4)';
    if (busy) s = lift.state === 'OPENING' ? 'Doors opening' : 'In transit';
    else if (lift.notice && lift.notice.until > now) { s = lift.notice.text; fill = 'var(--o4)'; }
    else if (F.alertOn) s = 'Priority route to transfer';
    else if (w.length) { s = w[0].text; fill = w[0].level === 'alert' ? '#FF3B1F' : 'var(--o4)'; }
    else s = 'Select destination';
    if (P.status.textContent !== s) P.status.textContent = s;
    P.status.setAttribute('fill', fill);
    P.status.classList.toggle('warnBlink', !busy && w.length > 0 && !F.alertOn);
  },

  /* Quarter-second derived read-outs: headway, traffic, status. */
  tick() {
    const F = window.FX, P = this.p, nc = F.nextCar(), w = F.warnings();
    const mm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    P.s1.textContent = nc.hold ? 'Hold' : `${nc.id} • ${mm(Math.round(nc.eta))}`;
    const moving = F.others.filter((c) => c.state === 'move').length;
    P.s2.textContent = F.alertOn ? 'Held' : String(moving);
    P.s3.textContent = F.alertOn ? 'Priority' : w.length ? (w[0].level === 'alert' ? 'Fault' : 'Reduced') : 'Nominal';
    P.s3.setAttribute('fill', F.alertOn ? 'var(--o4)' : w.length ? (w[0].level === 'alert' ? '#FF3B1F' : 'var(--o4)') : 'var(--g6)');
    const lit = nc.hold ? 0 : Math.round(20 * Math.max(0, 1 - Math.min(1, nc.eta / 60)));
    P.segs.forEach((s, i) => s.setAttribute('fill', i < lit ? (lit > 15 ? 'var(--o4)' : 'var(--c3)') : 'var(--g2)'));
    this.text();
    /* While nothing is chosen, show the nearest call under way. */
    const tg = F.target();
    if (tg == null || tg === F.lift.cur) {
      const e = [...F.calls.entries()].find(([, v]) => v.car);
      P.route.textContent = e ? `Call deck ${F.pad(e[0])} • car ${e[1].car} responding` : '';
      P.route.setAttribute('fill', 'var(--c4)');
    }
  },

  /* Autopilot: a panel on standby with other people using the network. */
  tasks: [
    { p: 0.6, run() { const F = window.FX; F.app.state.module === 'select' && F.simCall(); } },
    { p: 0.2, run() { const F = window.FX; F.app.state.module === 'select' && F.simCall(); } },
    { p: 0.24, run() { window.FX.visit('directory', 26000); } },
    { p: 0.1, run() { const F = window.FX; F.visit('maintenance', 30000, () => F.app.mods.get('maintenance').runTest(true), 1200); } },
    { p: 0.16, run() {
      const F = window.FX; if (F.app.state.module !== 'select' || F.lift.state !== 'IDLE' || F.alertOn) return;
      F.go(LCARS.R.pick(F.decks.map((d, i) => i).filter((i) => i !== F.lift.cur)));
    } },
  ],
});
