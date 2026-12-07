/* Deck Directory: what is on each deck. One page per deck, large type for standing distance.
   Pages cycle by themselves after a few quiet seconds (a kiosk habit, not only autopilot);
   a touch stops the cycling. The rails on the right stay live: tap a deck to open its page. */
(window.FIXTURE_MODULES = window.FIXTURE_MODULES || []).push({
  id: 'directory', label: 'Directory', title: 'Deck Directory', frame: 'standard', bars: 'directory',
  page: 0,

  build(layer) {
    const F = window.FX, { el, g, text } = LCARS, { decks, deckY } = F, P = (this.p = {});
    P.head = g(layer);
    text(P.head, 158, 112, 'Deck directory', { fill: 'var(--c4)', size: 30, weight: 400, ls: '.05em' });
    P.num = text(P.head, 150, 330, '00', { fill: 'var(--g6)', size: 230, weight: 200 });
    P.name = text(P.head, 420, 214, '', { fill: 'var(--g6)', size: 74, weight: 300 });
    P.zone = text(P.head, 422, 268, '', { fill: 'var(--c4)', size: 32, weight: 400, ls: '.03em' });
    P.xfer = text(P.head, 422, 316, '', { fill: 'var(--o4)', size: 32, weight: 400 });
    P.rows = [];
    for (let i = 0; i < 6; i++) {
      const y = 372 + i * 76, G = g(layer);
      el('rect', { x: 150, y, width: 840, height: 64, rx: 8, fill: '#000', opacity: .5, stroke: '#32302C' }, G);
      const tick = el('rect', { x: 150, y, width: 10, height: 64, fill: 'var(--o4)' }, G);
      const nm = text(G, 184, y + 46, '', { fill: 'var(--g6)', size: 44, weight: 300 });
      const loc = text(G, 970, y + 43, '', { anchor: 'end', fill: 'var(--c4)', size: 28, weight: 400, ls: '.03em' });
      P.rows.push({ G, tick, nm, loc });
    }
    P.pager = g(layer); P.dots = decks.map((d, i) => el('rect', { x: 150 + i * 106, y: 846, width: 96, height: 10, fill: 'var(--g3)' }, P.pager));
    P.btns = g(layer);
    F.bevel(P.btns, 150, 880, 190, 96, { id: 'dir:prev', label: 'Prev', size: 44 });
    F.bevel(P.btns, 360, 880, 190, 96, { id: 'dir:next', label: 'Next', size: 44 });
    F.bevel(P.btns, 580, 880, 410, 96, { id: 'dir:back', label: 'Select Deck', size: 44 });
    /* Invisible hit areas over the rails */
    P.hits = g(layer);
    decks.forEach((d, i) => {
      const G = g(P.hits, { class: 'btn', 'data-id': 'dir:' + i, role: 'button', tabindex: 0, 'aria-label': `Directory deck ${d.n} ${d.name}` });
      el('rect', { x: 1296, y: deckY(d.n) - 46, width: 500, height: 56, fill: '#000', 'fill-opacity': 0, class: 'face' }, G);
    });
    F.clicks.push((id) => {
      if (!id.startsWith('dir:') || F.app.state.module !== 'directory') return;
      const k = id.slice(4);
      if (k === 'prev') this.step(-1); else if (k === 'next') this.step(1); else if (k === 'back') F.app.go('select'); else this.show(+k, true);
    });
  },

  enter(ctx, { boot }) {
    const F = window.FX, core = LCARS.core, P = this.p, { sc } = ctx, self = this;
    this.sc = sc; this.at = performance.now();
    this.keys = (e) => { if (F.app.state.module !== 'directory') return; if (e.key === 'ArrowRight') self.step(1); else if (e.key === 'ArrowLeft') self.step(-1); };
    addEventListener('keydown', this.keys);
    core.prepare([P.head, P.pager], { dx: -50 }); core.prepare([P.btns], { dy: 40 });
    this.show(F.lift.cur, false);
    sc.chain([[80, () => core.release(P.head)], [220, () => this.rowsIn()], [380, () => core.release(P.pager)], [260, () => core.release(P.btns)]], boot ? 1 : .7);
    /* Cycle when nobody has touched the panel for a while. */
    sc.every(1000, () => { const now = performance.now(); if (now - F.lastTouch > 9000 && now - this.at > 6500) self.step(1); });
  },
  exit() { removeEventListener('keydown', this.keys); window.FX.lift.preview = null; },

  step(d) { const n = window.FX.decks.length; this.show((this.page + d + n) % n, true); },
  show(i, animate) {
    const F = window.FX, P = this.p, dk = F.decks[i]; this.page = i; this.at = performance.now();
    P.num.textContent = F.pad(dk.n); P.name.textContent = dk.name; P.zone.textContent = dk.zone;
    P.xfer.textContent = dk.junction ? `Transfer to shaft ${dk.junction}` : '';
    P.rows.forEach((r, k) => { const pl = dk.places[k]; r.G.style.display = pl ? '' : 'none'; if (pl) { r.nm.textContent = pl[0]; r.loc.textContent = pl[1]; } });
    P.dots.forEach((d, k) => d.setAttribute('fill', k === i ? 'var(--o4)' : 'var(--g3)'));
    F.lift.preview = i === F.lift.cur ? null : i;   /* the rails show the way there */
    F.paintShaft();
    if (animate) { LCARS.core.flick(P.num, 2); this.rowsIn(); }
  },
  rowsIn() {
    const core = LCARS.core, rows = this.p.rows.filter((r) => r.G.style.display !== 'none');
    core.prepare(rows.map((r) => r.G), { dx: -40 });
    this.sc.chain(rows.map((r, k) => [[90, 140, 70, 160, 100, 120][k % 6], () => core.release(r.G)]));
  },

  /* Autopilot: head home after a while. Cycling itself runs on the module clock. */
  tasks: [{ p: 0.5, run() { const F = window.FX; if (F.app.state.module === 'directory' && F.lift.state === 'IDLE') F.app.go('select'); } }],
});
