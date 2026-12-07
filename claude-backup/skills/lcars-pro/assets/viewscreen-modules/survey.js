/* Survey: one target held in the glass. A reticle rides on it, ref marks orbit its edge and the
   right-hand card reads the object out row by row. Warp is held low; the view pans around it. */
(window.VS_MODULES = window.VS_MODULES || []).push({
  id: 'survey', label: 'Survey', title: 'Object Survey', idx: 0, lock: 0,

  build(layer) {
    const VS = window.VS, S = VS.S, { R } = LCARS, cfg = VS.CONFIG.modules.survey, self = this;
    const live = [null, () => Math.min(1, .25 + self.lock * .5 + Math.random() * .22), null];
    this.panels = cfg.panels.map((c, i) => VS.panels.build({
      ...c, live: live[i],
      image: i === 0 ? () => S.artImage(cfg.targets[self.idx].art) : null,
      row: i === 2 ? () => `${R.pick(['H-ALPHA', 'O III', 'N II', 'S II', 'HE I', 'H-BETA', 'C IV'])} ${R.range(400, 700).toFixed(1)} NM • ${R.int(10, 99)}.${R.int(0, 9)}% • ${R.pick(['EMIT', 'ABSORB', 'BLEND'])}` : null,
    }));
    this.gauge = VS.edgeGauge(layer, 'LOCK');
    /* the object card, down the right edge */
    const card = (this.card = document.createElement('div')); card.id = 'objcard'; card.style.display = 'none';
    card.innerHTML = '<h4></h4><div class="rows"></div><div class="bars"><i></i><i></i></div>';
    document.getElementById('ui').appendChild(card);
    this.head = card.querySelector('h4');
    this.rows = [];
    ['Designation', 'Class', 'Range', 'Diameter', 'Mass', 'Temp', 'Composition', 'Expansion'].forEach((k) => {
      const r = document.createElement('div'); r.innerHTML = `<b>${k}</b><span></span>`; card.querySelector('.rows').appendChild(r); this.rows.push(r);
    });
  },

  target(i, soft) {
    const VS = window.VS, S = VS.S, cfg = VS.CONFIG.modules.survey, t = cfg.targets[i % cfg.targets.length];
    this.idx = i % cfg.targets.length; this.lock = 0;
    const vals = [t.code, t.cls, `${t.range} LY`, `${t.diam} LY`, `${t.mass} MSOL`, `${t.temp} K`, t.comp, `${t.exp} KM/S`];
    this.rows.forEach((r, k) => { r.lastChild.textContent = vals[k]; });
    this.head.textContent = t.name;
    S.label = { code: t.name.toUpperCase(), sub: t.cls.slice(0, 12).toUpperCase() };
    if (soft) S.retarget(t.art);
    S.pickMarks();
    const img = this.panels[0];
    if (img.type === 'image') VS.panels.setGraph(img, 'image');
    if (img.caption) img.caption.textContent = t.name;
  },

  enter(ctx, { boot }) {
    const VS = window.VS, S = VS.S, core = LCARS.core, sc = ctx.sc, cfg = VS.CONFIG.modules.survey;
    S.profile({ count: 3, hold: cfg.targets[this.idx].art, hazeT: .05, nebGain: 1, theme: 'survey', reticle: 'target', marksMode: 'target' });
    S.modCap = 1.2; VS.api.setWarp(.35, true); VS.api.marks(true, true);
    this.card.style.display = '';
    this.target(this.idx, false);
    /* the card slides in, then its rows print one by one */
    const rows = [this.head, ...this.rows];
    core.prepare([this.card], { dx: 50 });
    rows.forEach((r) => (r.style.visibility = 'hidden'));
    sc.after(boot ? 900 : 360, () => core.release(this.card));
    rows.forEach((r, i) => sc.after((boot ? 1000 : 460) + i * 160, () => { r.style.visibility = ''; }));
    VS.stage(this, ctx, boot, [boot ? 300 : 120, 380, 300]);
    sc.every(500, () => { this.lock = Math.min(1, this.lock + .035); });
    sc.every(2300, () => core.flick(LCARS.R.pick(this.rows), 1));
  },
  exit() { const VS = window.VS; VS.leave(this); this.card.style.display = 'none'; },

  readout() {
    const VS = window.VS, t = VS.CONFIG.modules.survey.targets[this.idx];
    return [`TGT ${t.name.toUpperCase()}`, `RNG ${(parseFloat(t.range) * (1 - this.lock * .02)).toFixed(2)} LY`, `LOCK ${Math.round(this.lock * 100)} %`];
  },
  gaugeValue() { return this.lock; },

  tasks: [...window.VS.tasks({ warp: [0.1, 0.9] }),
    { p: .22, run() { const VS = window.VS, m = VS.app.mods.get('survey'); m.target(m.idx + 1, true); VS.api.log('Target ' + VS.CONFIG.modules.survey.targets[m.idx].name); } }],
});
