/* Transit: the moving-car view. The panel does not move, the environment does.
   Doors are closed (shell), so the read-outs sit on the door leaves; the shaft diagram keeps
   running and a progress ladder runs beside it. Entered by the lift state machine only. */
(window.FIXTURE_MODULES = window.FIXTURE_MODULES || []).push({
  id: 'transit', label: 'Transit', title: 'In Transit', frame: 'standard', bars: 'transit', auto: false,

  build(layer) {
    const F = window.FX, { el, g, text } = LCARS, { SH, deckY, decks } = F;
    const P = (this.p = {});
    /* Door-front read-outs (above the doors, hidden when the module is left) */
    P.o = g(F.over, { style: 'display:none' });
    const ink = '#E9E5DE', dim = '#B7B1A7';
    P.strip = g(P.o);
    P.from = text(P.strip, 170, 116, '', { fill: ink, size: 40, weight: 400, ls: '.02em' });
    P.eta = text(P.strip, 980, 116, '', { anchor: 'end', fill: ink, size: 40, weight: 400 });
    P.prio = text(P.strip, 571, 176, '', { anchor: 'middle', fill: '#FFB08A', size: 26, weight: 600, ls: '.18em' });
    P.bar = g(P.o);
    el('rect', { x: 170, y: 856, width: 802, height: 20, rx: 4, fill: '#000', opacity: .55, stroke: '#000' }, P.bar);
    P.fill = el('rect', { x: 174, y: 860, width: 0, height: 12, rx: 2, fill: 'var(--c4)', class: 'nt' }, P.bar);
    P.head = el('rect', { x: 174, y: 854, width: 4, height: 24, fill: 'var(--o4)', class: 'nt' }, P.bar);
    for (let i = 1; i < 8; i++) el('rect', { x: 170 + (802 / 8) * i - 1, y: 856, width: 2, height: 20, fill: '#000', opacity: .7 }, P.bar);
    P.stats = g(P.o); P.v = [];
    [['Decks / s', 170], ['Now passing', 470], ['Speed limit', 770]].forEach(([l, x]) => {
      text(P.stats, x, 904, l, { fill: dim, size: 22, weight: 500, ls: '.05em' });
      P.v.push(text(P.stats, x, 950, '--', { fill: ink, size: 44, weight: 300 }));
    });
    /* Progress ladder beside the shaft: from deck, to deck, and where the car is on the way */
    P.ladder = g(layer);
    P.lx = SH.x - 38;
    P.rail = el('line', { x1: P.lx, x2: P.lx, y1: 0, y2: 0, stroke: 'var(--g3)', 'stroke-width': 6 }, P.ladder);
    P.lfill = el('line', { x1: P.lx, x2: P.lx, y1: 0, y2: 0, stroke: 'var(--c4)', 'stroke-width': 6, class: 'nt' }, P.ladder);
    P.ticks = g(P.ladder);
    P.pct = text(P.ladder, P.lx - 16, 0, '', { anchor: 'end', fill: 'var(--c5)', size: 34, weight: 400, class: 'nt' });
    P.pct.classList.add('nt');
    P.endA = text(P.ladder, P.lx - 16, 0, '', { anchor: 'end', fill: 'var(--g5)', size: 26, weight: 500 });
    P.endB = text(P.ladder, P.lx - 16, 0, '', { anchor: 'end', fill: 'var(--o4)', size: 26, weight: 600 });
    P.cap = [0, 1].map(() => el('circle', { cx: P.lx, cy: 0, r: 9, fill: '#000', stroke: 'var(--wall)', 'stroke-width': 3 }, P.ladder));
  },

  enter(ctx) {
    const F = window.FX, core = LCARS.core, P = this.p, { sc } = ctx, L = F.lift;
    P.o.style.display = '';
    const yA = F.deckY(L.from), yB = F.deckY(L.to), lo = Math.min(yA, yB), hi = Math.max(yA, yB);
    P.rail.setAttribute('y1', lo); P.rail.setAttribute('y2', hi);
    P.ticks.replaceChildren();
    for (let n = Math.min(L.from, L.to); n <= Math.max(L.from, L.to); n++) {
      const y = F.deckY(n), named = F.decks.some((d) => d.n === n);
      LCARS.el('rect', { x: P.lx + 8, y: y - .8, width: named ? 22 : 12, height: 1.6, fill: named ? 'var(--wall)' : 'var(--g4)' }, P.ticks);
      if (named && n !== L.from && n !== L.to) LCARS.text(P.ticks, P.lx - 16, y + 8, F.pad(n), { anchor: 'end', fill: 'var(--g4)', size: 22, weight: 500 });
    }
    P.cap[0].setAttribute('cy', yA); P.cap[1].setAttribute('cy', yB);
    P.endA.setAttribute('y', yA + (L.dir > 0 ? -16 : 34)); P.endB.setAttribute('y', yB + (L.dir > 0 ? 34 : -16));
    P.endA.textContent = `From ${F.pad(L.from)}`; P.endB.textContent = `To ${F.pad(L.to)}`;
    const A = F.decks.find((d) => d.n === L.from), B = F.decks.find((d) => d.n === L.to);
    P.from.textContent = `From ${F.pad(L.from)} ${A ? A.name : ''}`;
    P.prio.textContent = L.prio ? 'Priority transit' : '';
    core.prepare([P.strip], { dy: -40 }); core.prepare([P.bar], { dx: -60 }); core.prepare([P.stats], { dy: 40 }); core.prepare([P.ladder], { dx: 30 });
    sc.chain([[70, () => core.release(P.strip)], [160, () => core.release(P.bar)], [200, () => core.release(P.stats)], [140, () => core.release(P.ladder)]]);
    sc.every(60, () => this.update());
    this.update();
    this.off = F.app.on((e) => { if (e === 'lift' && F.lift.state === 'ARRIVING') { P.eta.textContent = 'Arrived'; core.flick(P.eta, 3); core.flick(P.pct, 2); } });
  },

  exit() { this.off && this.off(); this.p.o.style.display = 'none'; },

  /* Read-outs are derived from the actual motion, never decoration. */
  update() {
    const F = window.FX, P = this.p, L = F.lift; if (L.state !== 'TRAVEL' && L.state !== 'CLOSING') return;
    const k = L.k || 0, yc = F.deckY(L.carDeck), yA = F.deckY(L.from);
    P.fill.setAttribute('width', 794 * k); P.head.setAttribute('x', 172 + 794 * k);
    P.lfill.setAttribute('y1', yA); P.lfill.setAttribute('y2', yc);
    P.pct.setAttribute('y', yc + 12); P.pct.textContent = `${Math.round(k * 100)} %`;
    P.eta.textContent = `ETA ${(Math.max(0, L.dur - L.t) / 1000).toFixed(1)} s`;
    P.v[0].textContent = (L.deckSpeed || 0).toFixed(1);
    P.v[1].textContent = `Deck ${F.pad(L.carDeck)}`;
    const lim = Math.round(F.speedFactor() * (L.prio ? 1.3 : 1) * 100);
    P.v[2].textContent = lim === 100 ? 'Normal' : lim > 100 ? `Priority ${lim} %` : `Reduced ${lim} %`;
    P.v[2].setAttribute('fill', lim < 100 ? '#FFB08A' : '#E9E5DE');
  },
});
