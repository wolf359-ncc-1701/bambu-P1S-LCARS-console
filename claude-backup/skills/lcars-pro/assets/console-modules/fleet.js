/* Fleet Directory module.
   A roster of original fictional vessels. The selected ship is drawn large with LCARS.ships.plan,
   varied per ship by transforms and seed, then restyled by filters that are only CSS classes.
   Switching ships is cut, restyle, stagger: the old drawing is removed in one frame, a wipe
   blocker sweeps the viewer, and the new ship's outlines draw in before its fills. */
(function () {
  const FLEET = [
    { name: 'Halcyon',    reg: 'NCC-61207', cls: 'Vesper',     len: 512, beam: 214, decks: 18, crew: 410,  sd: '41208.3', st: 96,  seed: 11,  sx: .70, sy: .56, nac: 1.00,
      em: { sr: 19, sh: 'c', hl: 40, hw: 9,  nl: 52, nw: 5, sp: 21, pa: 0 } },
    { name: 'Larkspur',   reg: 'NCC-58844', cls: 'Cardell',     len: 388, beam: 156, decks: 14, crew: 233,  sd: '39771.0', st: 71,  seed: 23,  sx: .64, sy: .54, nac: .86,
      em: { sr: 15, sh: 'e', hl: 30, hw: 8,  nl: 38, nw: 5, sp: 17, pa: 8 } },
    { name: 'Tamsin',     reg: 'NCC-70315', cls: 'Oriel',      len: 604, beam: 247, decks: 22, crew: 705,  sd: '44190.6', st: 88,  seed: 37,  sx: .71, sy: .48, nac: 1.0,
      em: { sr: 22, sh: 'v', hl: 46, hw: 11, nl: 58, nw: 6, sp: 23, pa: -6 } },
    { name: 'Brightwater', reg: 'NCC-66029', cls: 'Tessaly',   len: 441, beam: 198, decks: 16, crew: 318,  sd: '42503.9', st: 54,  seed: 52,  sx: .66, sy: .57, nac: .92,
      em: { sr: 17, sh: 'w', hl: 34, hw: 12, nl: 44, nw: 6, sp: 19, pa: 14 } },
    { name: 'Ostrander',  reg: 'NCC-52118', cls: 'Marrow',     len: 326, beam: 121, decks: 11, crew: 142,  sd: '37066.2', st: 100, seed: 64,  sx: .60, sy: .46, nac: .78,
      em: { sr: 12, sh: 'c', hl: 26, hw: 6,  nl: 30, nw: 4, sp: 14, pa: 4 } },
    { name: 'Wrenfield',  reg: 'NCC-74680', cls: 'Ibis',       len: 539, beam: 176, decks: 19, crew: 522,  sd: '45822.4', st: 63,  seed: 79,  sx: .70, sy: .50, nac: 1.0,
      em: { sr: 16, sh: 'v', hl: 52, hw: 8,  nl: 62, nw: 4, sp: 18, pa: -12 } },
    { name: 'Calloway',   reg: 'NCC-81502', cls: 'Perihelion', len: 677, beam: 288, decks: 26, crew: 1048, sd: '47315.1', st: 82,  seed: 91,  sx: .69, sy: .57, nac: .96,
      em: { sr: 23, sh: 'e', hl: 44, hw: 13, nl: 50, nw: 7, sp: 25, pa: 10 } },
    { name: 'Fenwick',    reg: 'NCC-49763', cls: 'Sandpiper',  len: 298, beam: 104, decks: 9,  crew: 96,   sd: '35944.8', st: 38,  seed: 103, sx: .62, sy: .52, nac: .72,
      em: { sr: 11, sh: 'w', hl: 22, hw: 6,  nl: 26, nw: 4, sp: 13, pa: 16 } },
  ];
  const FILTERS = [['chroma', 'Chroma'], ['edge', 'Edge Trace'], ['matrix', 'Matrix'], ['luma', 'Luma']];
  const VX = 360, VY = 252, VW = 1220, VH = 416;           // viewer (leaves room for the ruler above the card strip)
  const CY = 714, CH = 130, CW = 184, CP = 197.2;          // cards (the row ends at y 844, clear of the shell's build label at 864)
  const SX = 1624;                                           // spec panel
  const shipName = (s) => `U.S.S. ${s.name}`;

  const CSS = `
  .fl-ship * { transition: transform .6s ease, opacity .6s ease, fill .4s ease, stroke .4s ease, fill-opacity .5s ease; }
  .fl-ship { transition: filter .5s ease; }
  .fl-chroma { --c0:#2b1100; --c1:#5a2a0b; --c2:#b4561c; --c3:#ee8a3a; --c4:#ffb25e; --c5:#ffe0b0; }
  .fl-matrix { --c0:#00200c; --c1:#0b4a22; --c2:#18a44a; --c3:#35e070; --c4:#7dffa8; --c5:#c8ffd9; filter: drop-shadow(0 0 5px #1f9d4c); }
  .fl-edge [fill]:not([fill=none]) { fill-opacity: 0; }
  .fl-edge { filter: drop-shadow(0 0 4px var(--c3)); }
  .fl-luma { filter: grayscale(1) contrast(1.3) brightness(1.25); }
  .fl-draw [data-d] { stroke-dasharray: 1 2; stroke-dashoffset: 1; animation: flDraw var(--dd, 1.2s) ease-out var(--dl, 0s) forwards; }
  .fl-draw [data-f] { animation: flFill .8s ease-out var(--fd, 1.3s) backwards; }
  .fl-draw [data-d][data-f] { animation: flDraw var(--dd, 1.2s) ease-out var(--dl, 0s) forwards, flFill .8s ease-out var(--fd, 1.3s) backwards; }
  @keyframes flDraw { to { stroke-dashoffset: 0; } }
  @keyframes flFill { from { fill-opacity: 0; } }
  .fl-card.sel rect.fl-bg { stroke: var(--c4); stroke-width: 2.5; }`;

  /* Procedural top-down emblem: saucer, neck, secondary hull, two nacelles on raked pylons. */
  function emblem(parent, e) {
    const { el, g } = LCARS, G = g(parent, { class: 'fl-emb', style: 'color:var(--g4)' });
    const sr = e.sr, hy = sr * .85 + e.hl * .3, nTop = hy - e.nl * .35, nBot = nTop + e.nl;
    const top = -sr * (e.sh === 'v' ? 1.2 : 1), bot = Math.max(nBot, hy + e.hl / 2), h = bot - top, k = Math.min(1.15, 78 / h), oy = -(top + bot) / 2;
    const I = g(G, { transform: `scale(${k}) translate(0 ${oy})` });
    const w = 2.1 / k;
    for (const s of [-1, 1]) {
      el('path', { d: `M${s * e.hw * .6} ${hy - 2}L${s * e.sp} ${nTop + e.nl * .45 - e.pa}`, fill: 'none', stroke: 'currentColor', 'stroke-width': w * .8 }, I);
      el('rect', { x: s * e.sp - e.nw / 2, y: nTop, width: e.nw, height: e.nl, rx: e.nw / 2, fill: '#000', stroke: 'currentColor', 'stroke-width': w }, I);
      el('line', { x1: s * e.sp, y1: nTop + e.nl * .25, x2: s * e.sp, y2: nTop + e.nl * .8, stroke: 'currentColor', 'stroke-width': .8, opacity: .7 }, I);
    }
    el('ellipse', { cx: 0, cy: hy, rx: e.hw, ry: e.hl / 2, fill: '#000', stroke: 'currentColor', 'stroke-width': w }, I);
    el('rect', { x: -2.5, y: sr * .7, width: 5, height: hy - sr * .7, fill: 'currentColor' }, I);
    const sh = { c: `M${-sr} 0A${sr} ${sr} 0 1 1 ${sr} 0A${sr} ${sr} 0 1 1 ${-sr} 0Z`,
      e: `M${-sr * 1.15} 0A${sr * 1.15} ${sr * .92} 0 1 1 ${sr * 1.15} 0A${sr * 1.15} ${sr * .92} 0 1 1 ${-sr * 1.15} 0Z`,
      w: `M0 ${-sr * 1.05}C${sr * .7} ${-sr * 1.05} ${sr * 1.05} ${-sr * .5} ${sr * 1.05} ${sr * .1}C${sr * .9} ${sr * .8} ${sr * .4} ${sr} 0 ${sr}C${-sr * .4} ${sr} ${-sr * .9} ${sr * .8} ${-sr * 1.05} ${sr * .1}C${-sr * 1.05} ${-sr * .5} ${-sr * .7} ${-sr * 1.05} 0 ${-sr * 1.05}Z`,
      v: `M0 ${-sr * 1.2}L${sr * .95} ${-sr * .1}C${sr * 1.02} ${sr * .55} ${sr * .55} ${sr * .95} 0 ${sr * .95}C${-sr * .55} ${sr * .95} ${-sr * 1.02} ${sr * .55} ${-sr * .95} ${-sr * .1}Z` }[e.sh];
    el('path', { d: sh, fill: '#000', stroke: 'currentColor', 'stroke-width': w * 1.1 }, I);
    el('circle', { cx: 0, cy: -sr * .1, r: sr * .38, fill: 'none', stroke: 'currentColor', 'stroke-width': .8, opacity: .8 }, I);
    el('circle', { cx: 0, cy: -sr * .1, r: sr * .13, fill: 'currentColor' }, I);
    return G;
  }

  const mod = {
    id: 'fleet', label: 'Fleet Dir.', title: 'Fleet Directory', frame: 'standard',
    sel: 0, filter: null,

    build(layer) {
      const { el, g, block, text, lights, FMT, R } = LCARS;
      const P = (this.parts = {});
      const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      this.ss = LCARS.core.scope();

      /* Viewer: corner brackets, edge scales, crosshair ticks */
      const frame = (P.frame = g(layer));
      /* The viewer is a framed panel: header bar with a pill end, an elbow and a stem down its left side; its interior is exactly the viewer rectangle. */
      /* The frame is open: four sweeping corner pieces, each a heavy slate stroke with a thin inner line, and nothing along the middle of the edges. */
      const FO = 18, FR = 92, FL = 250, vr = VX + VW, vb = VY + VH;
      const corners = [
        `M${VX - FO} ${VY - FO + FL}V${VY - FO + FR}A${FR} ${FR} 0 0 1 ${VX - FO + FR} ${VY - FO}H${VX - FO + FL}`,
        `M${vr + FO} ${VY - FO + FL}V${VY - FO + FR}A${FR} ${FR} 0 0 0 ${vr + FO - FR} ${VY - FO}H${vr + FO - FL}`,
        `M${VX - FO} ${vb + FO - FL}V${vb + FO - FR}A${FR} ${FR} 0 0 0 ${VX - FO + FR} ${vb + FO}H${VX - FO + FL}`,
        `M${vr + FO} ${vb + FO - FL}V${vb + FO - FR}A${FR} ${FR} 0 0 1 ${vr + FO - FR} ${vb + FO}H${vr + FO - FL}`,
      ];
      corners.forEach((d) => el('path', { d, fill: 'none', stroke: 'var(--g2)', 'stroke-width': 10, 'stroke-linecap': 'butt' }, frame));
      corners.forEach((d) => el('path', { d, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 2, transform: 'translate(0 0)', opacity: .7 }, frame));
      el('rect', { x: VX - FO + FL - 46, y: VY - FO - 5, width: 46, height: 10, fill: 'var(--o3)' }, frame);
      el('rect', { x: vr + FO - FL, y: vb + FO - 5, width: 46, height: 10, fill: 'var(--c2)' }, frame);
      el('rect', { x: VX, y: VY, width: VW, height: VH, fill: '#02060a' }, frame);
      for (let i = 0; i <= Math.floor((VW - 40) / 19.3); i++) { const x = VX + 20 + i * 19.3, M = i % 5 === 0; el('rect', { x, y: VY + VH - 16, width: M ? 1.4 : .8, height: M ? 9 : 5, fill: 'var(--g4)', opacity: M ? .9 : .5 }, frame); if (M) text(frame, x + 3, VY + VH - 21, String(i * 20).padStart(4, '0'), { fill: 'var(--g3)', size: 11, weight: 400 }); }
      [[VX + 90, VY + 40], [VX + VW - 90, VY + 40], [VX + 90, VY + VH - 40], [VX + VW - 90, VY + VH - 40]].forEach(([x, y]) => el('path', { d: `M${x - 7} ${y}H${x + 7}M${x} ${y - 7}V${y + 7}`, stroke: 'var(--c3)', 'stroke-width': 1.2, opacity: .8 }, frame));

      /* The drawing, then the wipe blocker above it */
      P.holder = g(layer, { transform: `translate(${VX + VW / 2} ${VY + VH / 2}) scale(.9)` });
      const cp = el('clipPath', { id: 'flClip' }, layer); el('rect', { x: VX, y: VY, width: VW, height: VH }, cp);
      const bw = g(layer, { 'clip-path': 'url(#flClip)' });
      P.blocker = g(bw);
      el('rect', { x: VX, y: VY, width: VW + 14, height: VH, fill: '#000' }, P.blocker);
      el('rect', { x: VX, y: VY, width: 7, height: VH, fill: 'var(--o3)' }, P.blocker);
      for (let i = 0; i < 9; i++) el('rect', { x: VX + 12, y: VY + 20 + i * 47, width: R.int(14, 60), height: 5, fill: R.pick(['var(--c3)', 'var(--o2)', 'var(--g4)']) }, P.blocker);
      P.blocker.style.opacity = 0;
      /* Edge-trace beam: a thin bright bar with a faint tail that sweeps the viewer once the ship is lit. */
      P.beam = g(bw);
      el('rect', { x: VX - 34, y: VY, width: 34, height: VH, fill: 'var(--c3)', opacity: .07 }, P.beam);
      el('rect', { x: VX, y: VY, width: 3, height: VH, fill: 'var(--c5)', opacity: .5 }, P.beam);
      P.beam.style.opacity = 0;

      /* Title and sub-title */
      /* The vessel's name leads; the access code is secondary and sits above it. */
      P.title = text(layer, 1796, 222, '', { anchor: 'end', fill: 'var(--c3)', size: 58, weight: 300, ls: '.01em' });
      P.access = text(layer, 1796, 152, 'ACCESSING / --', { anchor: 'end', fill: 'var(--g4)', size: 18, weight: 500, ls: '.08em' });
      P.sub = text(layer, VX, 216, 'ORTHOGRAPHIC • PLAN VIEW', { fill: 'var(--g4)', size: 20, weight: 400, ls: '.06em' });
      P.count = text(layer, VX + 330, 216, '', { fill: 'var(--c3)', size: 22, weight: 500 });

      /* Filters and commands (column x231-345) */
      P.filters = {}; P.left = g(layer);
      FILTERS.forEach(([id, label], i) => {
        el('rect', { x: 231, y: VY + i * 44, width: 6, height: 36, fill: 'var(--c2)', opacity: .8 }, P.left);
        P.filters[id] = block(P.left, 240, VY + i * 44, 105, 36, { label, size: 18, btn: true, id: 'fl:filter:' + id, fill: 'var(--g3)', color: '#000' });
      });
      P.rnd = block(P.left, 231, VY + VH - 80, 114, 36, { label: 'Rnd Ship', size: 18, btn: true, id: 'fl:rnd', fill: 'var(--c2)', color: 'var(--c5)', dot: 'var(--o3)' });
      P.reset = block(P.left, 231, VY + VH - 36, 114, 36, { label: 'Default View', size: 16, btn: true, id: 'fl:reset', fill: 'var(--g4)', color: '#000' });
      P.mx1 = LCARS.core.matrix(P.left, { x: 231, y: VY + 220, rows: 7, cols: [0, 42, 80], pitch: 15, size: 12, gen: (c) => (c === 0 ? FMT.int() : c === 1 ? FMT.pair() : FMT.dec()), color: (c) => (c === 2 ? 'var(--c3)' : 'var(--g5)') });
      P.bars = g(P.left); P.barEls = [];
      for (let i = 0; i < 4; i++) { el('rect', { x: 231, y: VY + 180 + i * 9, width: 114, height: 3, fill: 'var(--g2)' }, P.bars); P.barEls.push(el('rect', { x: 231, y: VY + 180 + i * 9, width: 114, height: 3, fill: i % 2 ? 'var(--c3)' : 'var(--o3)' }, P.bars)); }
      LCARS.core.ambient.dashbar(P.barEls, [6, 30]);

      /* Spec readouts (x1520-1796) */
      P.spec = g(layer); P.vals = {}; P.rows = [];
      [['class', 'Class'], ['len', 'Length'], ['beam', 'Beam'], ['decks', 'Decks'], ['crew', 'Crew'], ['sd', 'Launched'], ['st', 'Status']].forEach(([k, lab], i) => {
        const y = VY + i * 42, row = g(P.spec);
        block(row, SX, y, 84, 32, { label: lab, size: 16, fill: i % 3 === 1 ? 'var(--g4)' : 'var(--g3)', color: '#000' });
        P.vals[k] = text(row, 1796, y + 26, '', { anchor: 'end', fill: k === 'st' ? 'var(--o4)' : 'var(--c3)', size: 24, weight: 400 });
        el('rect', { x: SX + 92, y: y + 31, width: 1796 - SX - 92, height: 1, fill: 'var(--g3)' }, row);
        P.rows.push(row);
      });
      P.stBar = g(P.spec); P.stSeg = [];
      for (let i = 0; i < 12; i++) P.stSeg.push(el('rect', { x: SX + i * 14, y: VY + 7 * 42 + 2, width: 10, height: 8, fill: 'var(--g2)' }, P.stBar));
      P.mx2 = LCARS.core.matrix(P.spec, { x: SX, y: VY + 7 * 42 + 40, rows: 5, cols: [0, 46, 92, 134], pitch: 15, size: 11, gen: (c) => (c === 1 ? FMT.pair() : c === 3 ? FMT.dec() : FMT.int()), color: (c) => (c === 1 ? 'var(--c3)' : 'var(--g5)') });
      P.lt = lights(P.spec, SX + 2, VY + VH - 6, 12, { fill: 'var(--g6)', pitch: 12, r: 3 });
      LCARS.core.ambient.lights([...P.lt.children]);

      /* Card row */
      P.cards = g(layer); this.cards = [];
      FLEET.forEach((s, i) => {
        const x = 231 + i * CP, b = block(P.cards, x, CY, CW, CH, { label: s.reg, size: 17, btn: true, id: 'fl:ship:' + i, fill: '#05080d', color: 'var(--o4)', align: 'middle', weight: 500 });
        b.classList.add('fl-card'); b.rect.setAttribute('class', 'fl-bg'); b.rect.setAttribute('rx', 7); b.rect.setAttribute('stroke', 'var(--g3)'); b.rect.setAttribute('stroke-width', 2);
        b.label.setAttribute('y', CY + 24);
        b.emb = emblem(b, s.em); b.emb.setAttribute('transform', `translate(${x + CW / 2} ${CY + 66})`);
        const n = Math.round(s.st / 100 * 8), segs = [];
        for (let k = 0; k < 8; k++) segs.push(el('rect', { x: x + 74 + k * 12, y: CY + CH - 22, width: 9, height: 12, fill: k < n ? (s.st < 60 ? 'var(--o2)' : s.st < 80 ? 'var(--o4)' : 'var(--c3)') : 'var(--g2)' }, b));
        text(b, x + 12, CY + CH - 12, 'FD-' + String(s.seed).padStart(3, '0'), { fill: 'var(--g5)', size: 13, weight: 500 });
        b.segs = segs; b.setAttribute('aria-label', `${shipName(s)} ${s.reg}, ${s.cls} class`);
        this.cards.push(b);
      });
      LCARS.core.ambient.blink(this.cards.map((b, i) => b.segs[Math.max(0, Math.round(FLEET[i].st / 100 * 8) - 1)]), [1.4, 3.2]);
      /* Rule above the cards with a strip of text */
      el('rect', { x: 231, y: CY - 14, width: 1565, height: 2, fill: 'var(--g2)' }, layer);
      el('rect', { x: 231, y: CY - 17, width: 60, height: 5, fill: 'var(--o3)' }, layer);
      el('rect', { x: 297, y: CY - 17, width: 24, height: 5, fill: 'var(--c3)' }, layer);
      P.stripTxt = text(layer, 1790, CY - 22, '', { anchor: 'end', fill: 'var(--g4)', size: 14, weight: 500, ls: '.06em' });   /* right end of the strip: clear of the ruler */

      /* Own ids, handled on this layer */
      const act = (id) => {
        if (!id || !id.startsWith('fl:')) return; const [, kind, arg] = id.split(':');
        if (kind === 'ship') this.show(+arg); else if (kind === 'filter') this.setFilter(this.filter === arg ? null : arg);
        else if (kind === 'rnd') this.random(); else if (kind === 'reset') this.reset();
      };
      layer.addEventListener('click', (e) => { const b = e.target.closest('.btn'); b && act(b.getAttribute('data-id')); });
      layer.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const b = e.target.closest('.btn'); b && act(b.getAttribute('data-id')); });
    },

    /* Draw ship i: cut, restyle, then wipe and draw-in. quick shortens the lead-in. */
    show(i, o = {}) {
      const P = this.parts, s = FLEET[i], { R } = LCARS, ss = this.ss;
      ss.clear(); this.sel = i;
      P.holder.replaceChildren(); this.ship = null; this.shipG = null; this.glowG = null; this.swayG = null; P.beam.style.opacity = 0;
      const bl = P.blocker; bl.style.transition = 'none'; bl.style.transform = 'translateX(0)'; bl.style.opacity = 1; void bl.getBoundingClientRect();
      this.cards.forEach((b, k) => { const on = k === i; b.classList.toggle('sel', on); b.rect.setAttribute('fill', on ? 'var(--c0)' : '#05080d'); b.emb.style.color = on ? 'var(--c4)' : 'var(--g4)'; b.label.setAttribute('fill', on ? 'var(--c5)' : 'var(--o4)'); b.setAttribute('aria-pressed', on); });
      const rec = `${s.cls[0]}${s.name[0]}.${s.reg.slice(4, 6)}-${s.reg.slice(6)}`;
      P.title.textContent = shipName(s).toUpperCase(); P.access.textContent = `ACCESSING / ${rec}`; LCARS.core.flick(P.title, 3);
      P.count.textContent = `${String(i + 1).padStart(2, '0')} / ${String(FLEET.length).padStart(2, '0')}`;
      P.stripTxt.textContent = `FLEET ROSTER • ${FLEET.length} VESSELS`;
      Object.values(P.vals).forEach((t) => (t.textContent = ''));
      P.stSeg.forEach((r) => r.setAttribute('fill', 'var(--g2)'));
      const vals = { class: s.cls, len: s.len + ' m', beam: s.beam + ' m', decks: s.decks, crew: s.crew, sd: s.sd, st: s.st + '%' };
      let t = 380; Object.keys(vals).forEach((k) => { t += R.pick([90, 140, 220]); ss.after(t, () => { P.vals[k].textContent = vals[k]; LCARS.core.flick(P.vals[k], 1); }); });
      P.stSeg.forEach((r, k) => ss.after(700 + k * 45, () => r.setAttribute('fill', k < Math.round(s.st / 100 * P.stSeg.length) ? (s.st < 60 ? 'var(--o2)' : s.st < 80 ? 'var(--o4)' : 'var(--c3)') : 'var(--g2)')));
      ss.after(o.quick ? 0 : 120, () => { bl.style.transition = 'transform .95s cubic-bezier(.6,0,.3,1)'; bl.style.transform = `translateX(${VW + 14}px)`; });
      ss.after(o.quick ? 80 : 260, () => this.draw(s));
      ss.after(3000, () => { bl.style.opacity = 0; });
    },

    draw(s) {
      const P = this.parts, W = (this.swayG = LCARS.g(P.holder));
      /* Glow plate: soft cyan ellipses behind saucer, hull and nacelles; lit by ignite() and then breathing. It takes the same
         filter class as the ship so the chroma and matrix palettes recolour it. */
      const gl = (this.glowG = LCARS.g(W, { class: this.filter ? 'fl-' + this.filter : '', style: 'filter:blur(30px);opacity:0' }));
      [[420 * s.sx, 0, 330 * s.sx, 330 * s.sy], [0, 0, 400 * s.sx, 105 * s.sy], [140 * s.sx, 242 * s.sy, 360 * s.sx * s.nac, 34 * s.sy], [140 * s.sx, -242 * s.sy, 360 * s.sx * s.nac, 34 * s.sy]]
        .forEach(([cx, cy, rx, ry]) => LCARS.el('ellipse', { cx, cy, rx, ry, fill: 'var(--c3)', opacity: .5 }, gl));
      const G = LCARS.g(W, { class: 'fl-ship' + (this.filter ? ' fl-' + this.filter : '') });
      G.setAttribute('transform', `translate(${420 * s.sx} 0) scale(${s.sx} ${s.sy})`);
      const ship = (this.ship = LCARS.ships.plan(G, { seed: s.seed, rim: 'var(--o4)' }));
      ship.clearFault();                                   // a directory shows a vessel, not a power fault
      this.shipG = G;
      /* nacelle length varies per ship, scaled about the forward end so the pylons still land */
      ['nacelleP', 'nacelleS'].forEach((k) => ship.parts[k].setAttribute('transform', `translate(-300 0) scale(${s.nac} 1) translate(300 0)`));
      const els = [...G.querySelectorAll('path,line,rect,circle,ellipse')], n = els.length, R = LCARS.R;
      els.forEach((e, i) => {
        const ds = e.getAttribute('stroke'), fl = e.getAttribute('fill');
        if (ds && ds !== 'none') { e.setAttribute('pathLength', 1); e.setAttribute('data-d', ''); e.style.setProperty('--dl', (i / n * .9 + R.range(0, .25)).toFixed(2) + 's'); e.style.setProperty('--dd', R.range(.7, 1.3).toFixed(2) + 's'); }
        if (fl && fl !== 'none') { e.setAttribute('data-f', ''); e.style.setProperty('--fd', (1.2 + i / n * .5 + R.range(0, .3)).toFixed(2) + 's'); }
      });
      G.classList.add('fl-draw');
      this.ss.after(3200, () => { G.classList.remove('fl-draw'); els.forEach((e) => { e.removeAttribute('data-d'); e.removeAttribute('data-f'); e.removeAttribute('pathLength'); }); });
      ship.halo.classList.toggle('hidden', !this.alerting);
      this.ss.after(3400, () => this.ignite());
    },

    /* Ghost to ignition: the finished drawing flares, the glow comes up and keeps breathing, the edge-trace beam starts its sweeps
       and the whole ship sways a little. All of it belongs to the ship scope, so the next ship cancels it. */
    ignite() {
      const P = this.parts, M = LCARS.motion, ss = this.ss;
      if (!this.shipG) return;
      M.ignite(this.shipG, { flare: 2.1, ms: 900, sc: ss });
      if (LCARS.REDUCED) { if (this.glowG) this.glowG.style.opacity = .6; return; }
      const gl = this.glowG;
      if (gl) { gl.style.opacity = ''; M.own(gl.animate([{ opacity: 0 }, { opacity: .85 }], { duration: 800, easing: 'ease-out' }), ss); ss.after(800, () => M.pulse(gl, { from: .3, to: .8, period: 4.4, sc: ss })); }
      P.beam.style.opacity = 1; M.scan(P.beam, { dx: VW - 40, period: 9, sc: ss });
      M.sway(this.swayG, { rz: 1.3, tx: 6, period: 13, sc: ss });
    },

    /* A ghost of another ship while the directory is accessing it: strokes only, dim, drawn in and replaced. */
    ghostShip(j, ms, sc) {
      const P = this.parts, s = FLEET[j], M = LCARS.motion;
      P.holder.replaceChildren();
      const G = LCARS.g(P.holder, { class: 'fl-ship', style: 'opacity:.22' });
      G.setAttribute('transform', `translate(${420 * s.sx} 0) scale(${s.sx} ${s.sy})`);
      const ship = LCARS.ships.plan(G, { seed: s.seed });
      ['nacelleP', 'nacelleS'].forEach((k) => ship.parts[k].setAttribute('transform', `translate(-300 0) scale(${s.nac} 1) translate(300 0)`));
      const els = [...G.querySelectorAll('path,line,rect,circle,ellipse')];
      els.forEach((e) => { const f = e.getAttribute('fill'); if (f && f !== 'none') e.style.fillOpacity = '0'; });
      M.draw(els.filter((e) => { const d = e.getAttribute('stroke'); return d && d !== 'none'; }), { dur: [Math.round(ms * .35), Math.round(ms * .7)], stagger: [0, Math.round(ms * .5)], order: 'random', sc });
      P.access.textContent = `ACCESSING / ${s.cls[0]}${s.name[0]}.${s.reg.slice(4, 6)}-${s.reg.slice(6)}`; LCARS.core.flick(P.access, 1);
    },

    setFilter(f) {
      this.filter = f;
      FILTERS.forEach(([id]) => { const b = this.parts.filters[id], on = id === f; b.rect.setAttribute('fill', on ? 'var(--c4)' : 'var(--g3)'); b.setAttribute('aria-pressed', on); });
      if (this.shipG) FILTERS.forEach(([id]) => this.shipG.classList.toggle('fl-' + id, id === f));
      if (this.glowG) FILTERS.forEach(([id]) => this.glowG.classList.toggle('fl-' + id, id === f));
    },
    random() { let i; do i = LCARS.R.int(0, FLEET.length - 1); while (i === this.sel); this.show(i); },
    reset() { this.setFilter(null); this.show(0); },

    enter(ctx) {
      const { sc } = ctx, P = this.parts, core = LCARS.core, R = LCARS.R, M = LCARS.motion;
      this.ss.clear(); this.setFilter(this.filter);
      core.prepare([P.frame, P.mx1, P.mx2, P.bars, P.stBar]); core.prepare([P.left], { dx: -50 }); core.prepare(P.rows, { dx: 60 });
      core.prepare(this.cards, { dy: 40 }); core.prepare([P.title, P.sub, P.count], { dy: -20 });
      P.holder.replaceChildren(); P.blocker.style.opacity = 0; P.beam.style.opacity = 0; this.ship = null; this.shipG = null; this.glowG = null; this.swayG = null;
      P.access.textContent = 'ACCESSING / --';
      /* The viewer frame opens narrow and widens once the ghosts have passed (about 4.6 s). */
      if (!LCARS.REDUCED && P.frame.animate) {
        P.frame.style.transformBox = 'fill-box'; P.frame.style.transformOrigin = 'center';
        M.own(P.frame.animate([{ transform: 'scaleX(.84)' }, { transform: 'scaleX(.84)', offset: .85, easing: 'cubic-bezier(.5,0,.2,1)' }, { transform: 'scaleX(1)' }], { duration: 5400 }), sc);
      }
      /* Structure first, on a slowed score. */
      sc.chain([
        [60, () => core.release(P.frame)],
        [260, () => { core.release(P.sub); core.release(P.count); core.release(P.title); }],
        [200, () => core.release(P.left)],
        [180, () => P.rows.forEach((r, i) => sc.after(i * 70, () => core.release(r)))],
        [420, () => this.cards.forEach((b, i) => sc.after(i * R.pick([60, 90, 130]), () => core.release(b)))],
        [700, () => { [P.mx1, P.mx2, P.bars, P.stBar].forEach((n) => core.release(n)); P.mx1.reveal(sc); P.mx2.reveal(sc); }],
      ], 1.4);
      /* Ghost: three other ships are accessed, drawn dim and replaced, then the chosen ship draws in and ignites (about 8.4 s). */
      [1, 3, 5].forEach((k, i) => sc.after(1500 + i * 1150, () => this.ghostShip((this.sel + k) % FLEET.length, i === 2 ? 900 : 1100, sc)));
      sc.after(5000, () => this.show(this.sel, { quick: true }));
      P.mx1.run(sc); P.mx2.run(sc);
      sc.every(230, () => { if (!this.ship) return; this.ph = ((this.ph || 0) + 1) % this.ship.cellCount; this.ship.runCells(this.ph); });
      sc.every(700, () => { if (this.ship) R.pick(this.ship.secs).setAttribute('opacity', R.pick([.35, .55, .7, .85, 1])); });
      sc.every(1300, () => { R.pick(this.cards).segs[R.int(0, 7)].style.opacity = R.pick([.3, 1]); });
      return 12000;
    },
    exit() { this.ss.clear(); if (this.parts) this.parts.beam.style.opacity = 0; },
    alert(on) { this.alerting = on; this.ship && this.ship.halo.classList.toggle('hidden', !on); },

    tasks: [
      { p: 0.30, run() { mod.reset(); } },
      { p: 0.39, run() { mod.setFilter(mod.filter ? null : LCARS.R.pick(FILTERS.map((f) => f[0]))); } },
      { p: 0.25, run() { mod.random(); } },
    ],
  };
  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(mod);
})();
