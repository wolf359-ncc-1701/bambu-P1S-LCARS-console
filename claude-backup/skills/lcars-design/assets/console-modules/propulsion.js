/* Propulsion module: the warp core cutaway.
   A vertical core (matter injector above, antimatter injector below, dilithium chamber between,
   magnetic constriction segments pulsing outward) feeds two nacelles through plasma conduits.
   Every drawn group is bound to a ship system, so a fault changes its colour and dims what it feeds.
   Display variants: A core detail, B reactant ratio, TRC coil frequency trace.
   One model drives it all: warp factor -> reactant ratio, power, flow, pulse rate, coil frequency. */
(function () {
  const t01 = (v) => Math.max(0, Math.min(1, v));
  const now = () => performance.now() / 1000;

  const M = {
    id: 'propulsion', label: 'Warp Drive', title: 'Propulsion', frame: 'header',
    st: { warp: 3.2, warpT: 3.2, surge: 0, trim: 0, hold: false, variant: 'A', since: 0, cp: -1, alert: false, heat: [] },

    /* ---------- model: everything derives from the warp factor ---------- */
    derive() {
      const s = this.st, k = t01(s.warp / 9.9);
      const ratio = Math.max(1, 1 + 24 * Math.pow(1 - k, 2) + s.trim);
      const surge = s.surge;
      return {
        k, ratio, surge,
        out: Math.round(12 + 88 * Math.pow(k, .8) + surge * 4),
        eps: Math.round(180 + 520 * k + surge * 40),
        deut: 1 + 15 * Math.pow(k, 1.4) + surge * 3,
        temp: 1.2 + 3.6 * k + surge * .3,
        pres: 0.8 + 6.2 * k,
        base: 28 + 50 * k,
        pd: (3.4 - 2.6 * k) / (1 + surge * .9),
        fl: (1.8 - 1.1 * k) / (1 + surge * .8),
      };
    },

    build(layer) {
      const C = window.CONSOLE, { el: E, g, text, block, elbow, rrect, lights, leader, R, FMT } = LCARS;
      const { sys, rowY, RH, paint, SYS_STYLE, defs } = C;
      const S = this, W = (S.W = {}), V = (S.V = {}), D = (S.D = {});

      /* ----- styles and gradients (once) ----- */
      if (!document.getElementById('pr-css')) {
        const st = document.createElement('style'); st.id = 'pr-css';
        st.textContent = `
        .pr-pulse { animation: prPulse var(--pd, 2.4s) linear infinite; animation-delay: calc(var(--pd, 2.4s) * var(--k, 0) * -1); }
        @keyframes prPulse { 0% { opacity: .05 } 30% { opacity: .95 } 100% { opacity: .05 } }
        .pr-dash { stroke-dasharray: 12 9; animation: prDash var(--fl, 1.6s) linear infinite; }
        @keyframes prDash { to { stroke-dashoffset: -21 } }
        .pr-top { fill: var(--o4) } .pr-bot { fill: var(--c4) }
        html[data-alert] .pr-bot { fill: var(--o3) }
        #prPlasma stop { transition: stop-color .9s ease; }
        html[data-alert] #prPlasma stop:nth-child(1), html[data-alert] #prPlasma stop:nth-child(2) { stop-color: #FF2A10 }
        html[data-alert] #prPlasma stop:nth-child(4) { stop-color: #FF5A2A } html[data-alert] #prPlasma stop:nth-child(5) { stop-color: #E7442A }`;
        document.head.appendChild(st);
      }
      if (!document.getElementById('prPlasma')) {
        const lg = E('linearGradient', { id: 'prPlasma', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
        [[0, '#FF8A4A', 0], [.25, '#FF6753', .85], [.5, '#FFF0E0', 1], [.75, '#67CAF0', .85], [1, '#37A6D1', 0]].forEach(([o, c, a]) => E('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, lg));
      }

      const P = (parent, d, o = {}) => E('path', { d, fill: o.fill || 'none', stroke: o.stroke === null ? null : (o.stroke || 'currentColor'), 'stroke-width': o.sw || 1, opacity: o.op, 'stroke-linejoin': 'round', class: o.cls, style: o.style, 'stroke-dasharray': o.dash }, parent);
      const RC = (parent, x, y, w, h, o = {}) => E('rect', { x, y, width: w, height: h, rx: o.rx || 0, fill: o.fill || 'none', stroke: o.stroke === undefined ? (o.fill ? null : 'currentColor') : o.stroke, 'stroke-width': o.sw || 1, opacity: o.op, class: o.cls, style: o.style }, parent);
      const T = (parent, x, y, str, o = {}) => text(parent, x, y, str, { fill: o.fill || 'var(--g4)', size: o.size || 11, weight: o.weight || 500, anchor: o.anchor, ls: o.ls, opacity: o.op });

      /* wrappers: one per intro beat, so the chain can stage them */
      ['frame', 'tabs', 'nacP', 'nacS', 'cond', 'core', 'bayA', 'var', 'stripL', 'stripR', 'call'].forEach((k) => (W[k] = g(layer)));
      W.rows = [];

      /* ===== frame: bays and the elbows around the core ===== */
      const F = W.frame;
      const bay = (x, y, w, h, title, col) => {
        const G = g(F);
        E('path', { d: elbow({ x, y, w, h: 40, bar: 12, stem: 22, R: 22, r: 11, corner: 'tl' }), fill: col }, G);
        E('rect', { x, y: y + 44, width: 22, height: h - 44, fill: col, opacity: .55 }, G);
        G.title = text(G, x + w, y + 34, title, { anchor: 'end', fill: 'var(--o4)', size: 21, weight: 400, ls: '.03em' });
        return G;
      };
      bay(245, 440, 420, 410, 'Plasma Density', 'var(--g3)');
      V.bay = bay(685, 440, 555, 410, 'Core Detail', 'var(--o2)');
      E('path', { d: elbow({ x: 1345, y: 100, w: 150, h: 340, bar: 18, stem: 26, R: 56, r: 26, corner: 'tl' }), fill: 'var(--g4)' }, F);
      E('path', { d: elbow({ x: 1345, y: 512, w: 150, h: 340, bar: 18, stem: 26, R: 56, r: 26, corner: 'bl' }), fill: 'var(--g4)' }, F);
      [[262, 24, 'var(--c2)'], [292, 12, 'var(--o2)'], [310, 40, 'var(--g2)'], [570, 30, 'var(--g2)'], [606, 14, 'var(--c2)'], [624, 46, 'var(--o2)']].forEach(([y, h, f]) => E('rect', { x: 1345, y, width: 26, height: h, fill: f }, F));

      /* ===== tabs: display variants ===== */
      const tabs = W.tabs;
      E('rect', { x: 245, y: 84, width: 78, height: 23, fill: 'none', stroke: 'var(--o3)', 'stroke-width': 2 }, tabs);
      T(tabs, 284, 101, ':: Display', { fill: 'var(--o4)', size: 15, anchor: 'middle', weight: 600 });
      S.tabBtn = {};
      [['A', 'pr:varA', 'A•1', 330], ['B', 'pr:varB', 'B•2', 382], ['T', 'pr:varT', 'TRC', 434]].forEach(([v, id, lab, x]) => {
        S.tabBtn[v] = block(tabs, x, 84, 46, 23, { fill: '#3a1a14', label: lab, size: 14, color: 'var(--o4)', btn: true, id, align: 'middle', inset: 2 });
      });
      D.mode = T(tabs, 496, 101, 'Core Detail', { fill: 'var(--g5)', size: 15, weight: 500, ls: '.05em' });
      D.chip = T(tabs, 1340, 101, '', { fill: 'var(--o4)', size: 15, weight: 600, anchor: 'end', ls: '.05em' });
      S.tabLights = lights(tabs, 700, 95, 10, { fill: 'var(--g5)', pitch: 12 });

      /* ===== rows: real readouts bound to systems (column 2) ===== */
      const rowDefs = [['nacelleP', 'Nacelle 1'], ['nacelleS', 'Nacelle 2'], ['warpCore', 'Core Output'], ['eps', 'EPS Main'], ['deuterium', 'Deuterium'], ['antimatter', 'Antimatter'], ['dilithium', 'Dilithium']];
      S.rowB = rowDefs.map(([id, name], i) => {
        const b = block(layer, 231, rowY(i), 182, RH, { label: name, size: 17, dot: true });
        b.sys = id; paint(b, SYS_STYLE[sys.get(id)?.state || 'nominal']); W.rows.push(b); return b;
      });
      sys.on((n, s) => {
        S.rowB.forEach((b) => b.sys === n.id && paint(b, SYS_STYLE[s]));
        if (S.listP && n.id === 'nacelleP') paint(S.listP, SYS_STYLE[s]);
        if (S.listS && n.id === 'nacelleS') paint(S.listS, SYS_STYLE[s]);
      });

      /* ===== nacelles ===== */
      S.cells = {};
      const nacelle = (id, wrap, yT, idx, name) => {
        const G = g(wrap, { style: 'color:var(--c3)' }), cy = yT + 30;
        P(G, rrect(450, yT, 750, 60, 30, 10, 10, 30), { fill: '#05090d', stroke: null });
        P(G, rrect(458, yT + 6, 734, 48, 24, 6, 6, 24), { sw: 1.2, op: .8 });
        P(G, `M548 ${yT + 9}H1130M548 ${yT + 51}H1130`, { sw: .8 });
        P(G, `M462 ${cy}C462 ${yT + 10} 484 ${yT + 6} 536 ${yT + 8}V${yT + 52}C484 ${yT + 54} 462 ${yT + 50} 462 ${cy}Z`, { fill: 'var(--o2)', stroke: null, op: .85 });
        P(G, `M488 ${yT + 9}V${yT + 51}M504 ${yT + 8}V${yT + 52}M520 ${yT + 8}V${yT + 52}`, { stroke: 'var(--o5)', sw: 1, op: .7 });
        /* coil bank: the moving part */
        S.cells[id] = [];
        for (let i = 0; i < 22; i++) S.cells[id].push(E('rect', { x: 548 + i * 26.5, y: yT + 12, width: 18, height: 36, rx: 9, fill: 'currentColor', stroke: 'currentColor', 'stroke-width': 1.4, opacity: .3 }, G));
        /* rear machinery, tick rails */
        RC(G, 1136, yT + 14, 22, 32, { sw: 1.4 }); RC(G, 1160, yT + 8, 36, 44, { fill: 'currentColor', op: .22 }); RC(G, 1160, yT + 8, 36, 44, { sw: 1.6 });
        E('circle', { cx: 1178, cy, r: 10, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6 }, G); E('circle', { cx: 1178, cy, r: 3.5, fill: 'var(--o3)' }, G);
        let tk = ''; for (let i = 0; i < 40; i++) tk += `M${548 + i * 14.5} ${yT + 68}v${i % 5 ? 4 : 8}`;
        P(G, tk, { sw: .8, op: .8 });
        let tk2 = ''; for (let i = 0; i < 22; i++) tk2 += `M${557 + i * 26.5} ${yT - 2}v-${i % 3 ? 4 : 8}`;
        P(G, tk2, { sw: 1, op: .8 });
        P(G, rrect(450, yT, 750, 60, 30, 10, 10, 30), { sw: 4.5 });
        /* zone above: tag, readout, matrix, status list */
        const Z = g(wrap);
        block(Z, 460, yT - 70, 236, 24, { fill: 'var(--g3)', label: `Nacelle ${idx} • ${name}`, color: '#000', size: 16 });
        const val = block(Z, 702, yT - 70, 110, 24, { fill: 'var(--g2)', label: 'AM 95.8 %', color: 'var(--o4)', size: 16 });
        const mx = LCARS.core.matrix(Z, { x: 460, y: yT - 30, rows: 3, pitch: 12, size: 11, cols: [0, 62, 124, 186, 248], gen: (c, r) => (c === 0 ? `${String(r).padStart(2, '0')}:${R.int(10, 59)}` : FMT[R.pick(['pair', 'int', 'dec'])]().slice(0, 7)), color: (c) => (c === 0 ? 'var(--c3)' : 'var(--g5)') });
        const lst = ['Primary Warp Coils', 'Main Plasma Injector', 'Pressure Sensor', 'Service Access Panels'].map((lab, i) =>
          block(Z, 1004, yT - 70 + i * 16, 192, 13, { fill: i === 3 ? 'var(--o1)' : 'var(--g2)', label: lab, size: 11, color: i === 3 ? '#000' : 'var(--g5)', inset: 5 }));
        P(Z, `M1004 ${yT - 8}V${yT - 2}M1100 ${yT - 8}V${yT - 2}M1196 ${yT - 8}V${yT - 2}`, { stroke: 'var(--g4)', sw: 1 });
        return { G, val, lst: lst[0], mx };
      };
      const nP = nacelle('nacelleP', W.nacP, 188, 1, 'Port'), nS = nacelle('nacelleS', W.nacS, 338, 2, 'Starboard');
      S.listP = nP.lst; S.listS = nS.lst; D.nac = { nacelleP: nP, nacelleS: nS }; S.matrices = [nP.mx, nS.mx];
      paint(S.listP, SYS_STYLE[sys.get('nacelleP').state]); paint(S.listS, SYS_STYLE[sys.get('nacelleS').state]);

      /* ===== plasma conduits: tubes from the core to each nacelle ===== */
      const conduit = (vx, yEnd) => {
        const G = g(W.cond, { style: 'color:var(--o3)' });
        const d = `M${vx} 476V${yEnd + 24}Q${vx} ${yEnd} ${vx - 24} ${yEnd}H1214`;
        P(G, d, { sw: 17 }); P(G, d, { stroke: '#05090d', sw: 12 });
        P(G, d, { stroke: 'var(--o5)', sw: 2.6, cls: 'pr-dash' });
        RC(G, 1196, yEnd - 17, 20, 34, { fill: '#05090d', stroke: 'currentColor', sw: 2 });
        P(G, `M1203 ${yEnd - 12}v24M1209 ${yEnd - 12}v24`, { sw: 1 });
        return G;
      };
      S.conP = conduit(1290, 218); S.conS = conduit(1262, 368);

      /* ===== the warp core ===== */
      const CX = 1568, CY = 476, core = W.core;
      const gCore = g(core, { style: 'color:var(--g5)' }), gDeut = g(core, { style: 'color:var(--g5)' }), gAnti = g(core, { style: 'color:var(--g5)' });
      const gDil = g(core, { style: 'color:var(--c4)' }), gEps = g(core, { style: 'color:var(--c3)' });
      S.gCore = gCore; S.gDeut = gDeut; S.gAnti = gAnti; S.gDil = gDil; S.gEps = gEps;

      /* plasma column under everything */
      D.glowW = RC(gCore, CX - 36, 150, 72, 652, { fill: 'url(#prPlasma)', stroke: null, op: .2 });
      D.glow = RC(gCore, CX - 17, 150, 34, 652, { fill: 'url(#prPlasma)', stroke: null, op: .6 });
      W.top = g(gCore); W.bot = g(gCore); W.mid = g(gCore);
      const segs = (wrap, up, accent, cls) => {
        let hs = '', tb = '', lg = '', hr = '', rg = '', co = '';
        for (let j = 0; j < 7; j++) {
          const y = up ? 424 - 31 * (j + 1) + 4 : 528 + 31 * j + 4;
          hs += `M${CX - 60} ${y}h120v27h-120z`;
          tb += `M${CX - 22} ${y}v27M${CX + 22} ${y}v27`;
          lg += `M${CX - 60} ${y + 5}h-16v17h16M${CX + 60} ${y + 5}h16v17h-16`;
          for (const q of [30, 38, 46, 54]) hr += `M${CX - q} ${y + 2}v23M${CX + q} ${y + 2}v23`;
          hr += `M${CX - 76} ${y + 13}h-6M${CX + 76} ${y + 13}h6`;
          rg += `M${CX - 63.5} ${y + 13.5}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0M${CX + 72.5} ${y + 13.5}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0`;
          RC(wrap, CX - 21, y + 1, 42, 25, { fill: 'currentColor', stroke: null, cls: 'pr-pulse ' + cls, style: `--k:${(1 - j / 7).toFixed(3)}` });
          if (j % 2 === 0) co += `M${CX - 70} ${up ? y - 3 : y + 27}h140v3h-140z`;
        }
        P(wrap, hs, { sw: 2.6 }); P(wrap, tb, { sw: 1.3 }); P(wrap, lg, { sw: 1.7 }); P(wrap, hr, { sw: .8, op: .75 }); P(wrap, rg, { stroke: accent, sw: 1.8 }); P(wrap, co, { sw: 1.4, op: .9 });
        for (let i = 0; i < 4; i++) { const x = CX + R.int(-14, 14), y1 = up ? R.int(214, 330) : R.int(540, 640); P(wrap, `M${x} ${y1}v${R.int(40, 96)}`, { stroke: i % 2 ? '#fff' : 'var(--o5)', sw: 1, cls: 'pulse', style: `animation-delay:-${R.range(0, 3).toFixed(2)}s` }); }
      };
      segs(W.top, true, 'var(--o3)', 'pr-top'); segs(W.bot, false, 'var(--c3)', 'pr-bot');
      /* ruler beside the column */
      let rl = ''; for (let i = 0; i <= 70; i++) { const y = 211 + i * 7.62; rl += `M${CX + 88} ${y}h${i % 10 === 0 ? 10 : i % 5 === 0 ? 7 : 4}`; }
      P(W.mid, rl, { stroke: 'var(--g4)', sw: .8 });
      /* chamber housing */
      const ch = `M${CX - 62} 424L${CX - 92} 436H${CX - 122}L${CX - 136} 452V500L${CX - 122} 516H${CX - 92}L${CX - 62} 528H${CX + 62}L${CX + 92} 516H${CX + 122}L${CX + 136} 500V452L${CX + 122} 436H${CX + 92}L${CX + 62} 424Z`;
      P(W.mid, ch, { fill: '#05090d', stroke: null });
      P(W.mid, `M${CX - 118} 440h236M${CX - 118} 512h236M${CX - 128} 456v40M${CX + 128} 456v40`, { sw: 1, op: .8 });
      let bolts = ''; for (let i = 0; i < 9; i++) { const x = CX - 112 + i * 28; bolts += `M${x} 433.5a1.5 1.5 0 1 0 .01 0M${x} 518.5a1.5 1.5 0 1 0 .01 0`; }
      P(W.mid, bolts, { sw: 1.2 });
      /* output port and trunk to the conduits */
      RC(W.mid, CX - 170, 460, 34, 32, { fill: 'var(--o2)', stroke: null, op: .9 }); RC(W.mid, CX - 170, 460, 34, 32, { sw: 1.6 });
      const trunk = `M${CX - 170} 476H1262`;
      P(W.mid, trunk, { sw: 28 }); P(W.mid, trunk, { stroke: '#05090d', sw: 23 });
      let lk = ''; for (let i = 0; i < 9; i++) lk += `M${1282 + i * 12.5} 466h8a4 4 0 0 1 4 4v12a4 4 0 0 1 -4 4h-8a4 4 0 0 1 -4 -4v-12a4 4 0 0 1 4 -4z`;
      P(W.mid, lk, { stroke: 'var(--o3)', sw: 1.2, op: .85 });
      P(W.mid, trunk, { stroke: 'var(--o5)', sw: 2.4, cls: 'pr-dash' });
      [1290, 1262].forEach((x) => { E('circle', { cx: x, cy: 476, r: 13, fill: '#05090d', stroke: 'currentColor', 'stroke-width': 2.4 }, W.mid); E('circle', { cx: x, cy: 476, r: 4, fill: 'var(--o3)' }, W.mid); });
      P(W.mid, ch, { sw: 3.4 });

      /* dilithium: window, glow, crystal lattice (system: dilithium) */
      D.cGlow = E('ellipse', { cx: CX, cy: CY, rx: 124, ry: 52, fill: 'url(#coreGlow)', opacity: .7 }, gDil);
      RC(gDil, CX - 84, 446, 168, 60, { rx: 10, sw: 1.8 });
      const hx = (r) => [[-r, 0], [-r * .62, -r * .45], [r * .62, -r * .45], [r, 0], [r * .62, r * .45], [-r * .62, r * .45]].map(([x, y]) => `${CX + x} ${CY + y}`);
      P(gDil, `M${hx(64).join('L')}Z`, { sw: 1.8, fill: 'currentColor', style: 'fill-opacity:.12' });
      P(gDil, `M${hx(40).join('L')}Z`, { sw: 1.3, fill: 'currentColor', style: 'fill-opacity:.2' });
      P(gDil, hx(64).map((p, i) => `M${p}L${hx(40)[i]}`).join(''), { sw: 1, op: .8 });
      P(gDil, `M${CX - 22} ${CY}L${CX} ${CY - 15}L${CX + 22} ${CY}L${CX} ${CY + 15}Z`, { fill: 'var(--o5)', stroke: '#fff', sw: 1 });
      P(gDil, `M${CX - 84} ${CY}H${CX - 64}M${CX + 64} ${CY}H${CX + 84}M${CX} 446v14M${CX} 492v14`, { sw: 1.2 });
      D.dilT = T(gDil, CX + 80, 462, '99.7', { fill: 'var(--c4)', size: 10, anchor: 'end' });

      /* injectors: deuterium above, antimatter mirrored below */
      const inj = (parent, accent) => {
        P(parent, `M${CX - 40} 128h80M${CX - 34} 134h68`, { sw: .8, op: .8 });
        RC(parent, CX - 40, 106, 80, 22, { rx: 3, sw: 2.4 });
        P(parent, `M${CX - 34} 112h68M${CX - 34} 118h68M${CX - 34} 124h68`, { sw: .8, op: .7 });
        P(parent, `M${CX - 44} 150L${CX - 22} 203M${CX + 44} 150L${CX + 22} 203`, { sw: 1.6 });
        P(parent, `M${CX - 66} 160h-20v34h20M${CX + 66} 160h20v34h-20M${CX - 90} 168v18M${CX + 90} 168v18`, { sw: 1.6 });
        E('circle', { cx: CX, cy: 168, r: 10, fill: 'none', stroke: accent, 'stroke-width': 1.8 }, parent);
        E('circle', { cx: CX, cy: 168, r: 17, fill: 'none', stroke: 'currentColor', 'stroke-width': 1 }, parent);
        E('circle', { cx: CX, cy: 186, r: 6, fill: accent }, parent);
        RC(parent, CX - 32, 132, 26, 8, { fill: 'currentColor', stroke: null }); RC(parent, CX + 6, 132, 20, 8, { fill: accent, stroke: null });
        let bo = ''; for (let i = 0; i < 6; i++) bo += `M${CX - 58 + i * 23} 197a1.4 1.4 0 1 0 .01 0`;
        P(parent, bo, { sw: 1 });
        P(parent, `M${CX - 66} 203V172L${CX - 50} 152V128H${CX + 50}V152L${CX + 66} 172V203Z`, { sw: 3.2 });
      };
      inj(gDeut, 'var(--o3)');
      inj(g(gAnti, { transform: `translate(0 ${2 * CY}) scale(1 -1)` }), 'var(--c3)');

      /* EPS: taps off the chamber, a rail each way with feeds into the segments */
      const rx = CX + 164;
      const rail = `M${CX + 136} 452H${rx}V160M${CX + 136} 500H${rx}V792M${CX + 136} 476H${rx}`;
      P(gEps, rail, { sw: 7 }); P(gEps, rail, { stroke: '#05090d', sw: 3.4 });
      let nodes = '', feeds = '';
      for (let i = 0; i < 10; i++) { const y = i < 5 ? 190 + i * 56 : 530 + (i - 5) * 56; nodes += `M${rx - 6} ${y - 6}h12v12h-12z`; }
      const feedYs = []; [1, 3, 5].forEach((j) => feedYs.push(424 - 31 * (j + 1) + 17, 528 + 31 * j + 17));
      feedYs.forEach((y) => { feeds += `M${rx - 6} ${y}H${CX + 82}`; });
      P(gEps, nodes, { sw: 1.5 }); P(gEps, feeds, { sw: 1, dash: '3 3', op: .9 });
      feedYs.forEach((y) => E('circle', { cx: CX + 82, cy: y, r: 2.6, fill: 'currentColor' }, gEps));
      RC(gEps, rx - 12, 148, 24, 12, { fill: 'currentColor', stroke: null, op: .8 }); RC(gEps, rx - 12, 792, 24, 12, { fill: 'currentColor', stroke: null, op: .8 });

      /* every group follows its system */
      S.msd = LCARS.core.bindMsd(sys, {
        warpCore: [gCore], deuterium: [gDeut], antimatter: [gAnti], dilithium: [gDil], eps: [gEps],
        nacelleP: [nP.G, S.conP], nacelleS: [nS.G, S.conS],
      });

      /* ===== callouts ===== */
      const call = W.call;
      const lab = (x, y, str) => T(call, x, y, str, { fill: 'var(--g5)', size: 11, ls: '.06em' });
      lab(1380, 137, 'Deuterium Injector'); leader(call, [[1380, 141], [1488, 141], [1510, 158], [CX - 52, 158]], { stroke: 'var(--g3)', sw: 1 });
      lab(1380, 432, 'Dilithium Chamber'); leader(call, [[1380, 436], [1448, 436], [CX - 120, 452]], { stroke: 'var(--g3)', sw: 1 });
      lab(1380, 532, 'Magnetic'); lab(1380, 544, 'Constriction Segment');
      leader(call, [[1380, 548], [1470, 548], [1488, 566], [CX - 70, 566]], { stroke: 'var(--g3)', sw: 1 });
      T(call, 1756, 132, 'Deut', { fill: 'var(--o4)', size: 11, ls: '.06em' }); T(call, 1756, 826, 'Anti', { fill: 'var(--c4)', size: 11, ls: '.06em' });

      /* ===== left strip: warp factor, ratio, controls, flow ladders ===== */
      const L = W.stripL;
      block(L, 1380, 190, 78, 22, { fill: 'var(--g2)', label: 'Warp Factor', size: 13, color: 'var(--g5)' });
      D.warp = T(L, 1383, 248, '3.2', { fill: 'var(--o5)', size: 40, weight: 300 });
      block(L, 1380, 260, 78, 22, { fill: 'var(--g2)', label: 'M/ARC Ratio', size: 13, color: 'var(--g5)' });
      D.ratio = T(L, 1383, 308, '12.1:1', { fill: 'var(--c4)', size: 28, weight: 300 });
      block(L, 1380, 322, 36, 24, { fill: 'var(--o3)', label: '+', size: 20, btn: true, id: 'pr:wup', align: 'middle', inset: 2 });
      block(L, 1422, 322, 36, 24, { fill: 'var(--o2)', label: '−', size: 20, btn: true, id: 'pr:wdn', align: 'middle', inset: 2 });
      S.holdB = block(L, 1380, 354, 78, 24, { fill: 'var(--g3)', label: 'Hold•Off', size: 14, btn: true, id: 'pr:hold', color: '#000' });
      D.stat = T(L, 1383, 398, 'Cruise', { fill: 'var(--g5)', size: 13, ls: '.06em' });
      T(L, 1380, 580, 'Flow • Kg/S', { fill: 'var(--g4)', size: 11 });
      D.lad = [];
      for (let c = 0; c < 4; c++) {
        const x = 1384 + c * 19, rs = [];
        for (let i = 0; i < 19; i++) rs.push(E('rect', { x, y: 590 + i * 12, width: 14, height: 8, rx: 4, fill: c < 2 ? 'var(--o3)' : 'var(--c3)', opacity: .1 }, L));
        D.lad.push(rs); T(L, x + 7, 826, ['M1', 'M2', 'A1', 'A2'][c], { fill: 'var(--g4)', size: 10, anchor: 'middle' });
      }

      /* ===== right strip: flow ladders and EPS numbers ===== */
      const Rr = W.stripR; D.rl = [];
      for (let c = 0; c < 2; c++) {
        const rs = [], y0 = c ? 534 : 142;
        for (let i = 0; i < 22; i++) rs.push(E('rect', { x: 1756, y: y0 + (c ? i : 21 - i) * 12.8, width: 32, height: 8, rx: 4, fill: c ? 'var(--c3)' : 'var(--o3)', opacity: .1 }, Rr));
        D.rl.push(rs);
      }
      D.epsT = [0, 1, 2].map((i) => T(Rr, 1788, 462 + i * 15, '401 GW', { fill: ['var(--g5)', 'var(--c4)', 'var(--o4)'][i], size: 12, anchor: 'end' }));

      /* ===== bay A (persistent): heat field, mesh ridge, readouts ===== */
      const A = W.bayA, HW = 380, HH = 170;
      const fo = E('foreignObject', { x: 281, y: 490, width: HW, height: HH }, A);
      const cv = document.createElement('canvas'); cv.width = HW; cv.height = HH; cv.style.cssText = 'width:100%;height:100%;display:block;outline:2px solid #1C3C55;outline-offset:-2px'; fo.appendChild(cv);
      D.hc = cv.getContext('2d'); D.HW = HW; D.HH = HH;
      const scanLine = E('rect', { x: 281, y: 490, width: 3, height: HH, fill: 'var(--c5)', opacity: .55 }, A); LCARS.core.ambient.scan([scanLine], HW - 6, [6, 11]);
      T(A, 285, 484, 'Temp MK', { fill: 'var(--g4)', size: 11 });
      E('rect', { x: 281, y: 668, width: HW, height: 124, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 2 }, A);
      D.mesh = []; for (let i = 0; i < 11; i++) D.mesh.push(E('polyline', { fill: 'none', stroke: i > 5 ? 'var(--c3)' : 'var(--c2)', 'stroke-width': 1.4, opacity: .3 + i * .06 }, A));
      D.blk = [];
      [['Core Temp', 'var(--g2)', 'var(--g5)'], ['Pressure', 'var(--g3)', 'var(--g6)'], ['Flow Rate', 'var(--c2)', 'var(--c5)']].forEach(([lb, f, c], i) => {
        T(A, 281 + i * 128, 807, lb, { fill: 'var(--g4)', size: 11 });
        D.blk.push(block(A, 281 + i * 128, 812, 122, 28, { fill: f, label: '', color: c, size: 18 }));
      });

      /* ===== display variants ===== */
      V.A = g(W.var); V.B = g(W.var); V.T = g(W.var);
      S.buildA(V.A); S.buildB(V.B); S.buildT(V.T);
      V.B.classList.add('hidden'); V.T.classList.add('hidden');

      LCARS.core.ambient.lights([...S.tabLights.children]);

      /* clicks and keys on our own layer; the shell ignores ids it does not know */
      const act = (id) => {
        if (!id || !id.startsWith('pr:')) return;
        const s = S.st, a = id.slice(3);
        if (a === 'varA') S.setVariant('A'); else if (a === 'varB') S.setVariant('B'); else if (a === 'varT') S.setVariant('T');
        else if (a === 'wup') s.warpT = Math.min(9.9, +(s.warpT + 0.5).toFixed(1));
        else if (a === 'wdn') s.warpT = Math.max(0, +(s.warpT - 0.5).toFixed(1));
        else if (a === 'hold') { s.hold = !s.hold; S.holdB.label.textContent = s.hold ? 'Hold•On' : 'Hold•Off'; S.holdB.rect.setAttribute('fill', s.hold ? 'var(--o3)' : 'var(--g3)'); }
        else if (a === 'fuelp') s.trim = Math.min(6, s.trim + 1); else if (a === 'fuelm') s.trim = Math.max(-6, s.trim - 1);
      };
      layer.addEventListener('click', (e) => { const b = e.target.closest('.btn'); b && act(b.getAttribute('data-id')); });
      layer.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const b = e.target.closest('.btn'); if (b) { e.preventDefault(); act(b.getAttribute('data-id')); } });
      addEventListener('keydown', (e) => {
        if (!C.app || C.app.state.module !== 'propulsion' || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        if (k === '1') S.setVariant('A'); else if (k === '2') S.setVariant('B'); else if (k === '3') S.setVariant('T');
        else if (k === '+' || k === '=') act('pr:wup'); else if (k === '-') act('pr:wdn');
      });
      S.setVariant('A', true);
      S.update();
      S.drawHeat(0); S.drawMesh(0); S.drawScope(0);
    },

    /* ----- variant A: dilithium chamber section and coil pair list ----- */
    buildA(G) {
      const { el: E, g, text, block, sector, polar, R } = LCARS, S = this, D = S.D;
      const cx = 885, cy = 668;
      const sec = g(G, { style: 'color:var(--g5)' }), dil = g(G, { style: 'color:var(--c4)' });
      const T = (p, x, y, str, o = {}) => text(p, x, y, str, { fill: o.fill || 'var(--g4)', size: o.size || 11, weight: 500, anchor: o.anchor, ls: o.ls });
      /* rings of merged sectors, like the hull compartments */
      [[148, 138, 40], [134, 108, 24], [104, 82, 18], [78, 60, 12]].forEach(([r1, r0, n], ri) => {
        const step = (Math.PI * 2) / n, b = {};
        for (let i = 0; i < n;) {
          const span = Math.min(n - i, R.pick([1, 1, 2, 3]));
          if (R.chance(.8)) { const op = R.pick([.15, .28, .45, .7]); (b[op] = b[op] || []).push(sector(cx, cy, r0, r1, -Math.PI / 2 + i * step + .01, -Math.PI / 2 + (i + span) * step - .01)); }
          i += span;
        }
        Object.entries(b).forEach(([op, ds]) => E('path', { d: ds.join(''), fill: 'currentColor', opacity: op, stroke: 'currentColor', 'stroke-width': .8 }, sec));
        E('circle', { cx, cy, r: r1, fill: 'none', stroke: 'currentColor', 'stroke-width': ri === 0 ? 2.6 : 1.4 }, sec);
      });
      let rooms = '';
      for (let i = 0; i < 14; i++) { const r0 = R.int(62, 130), a = R.range(0, 6.2); rooms += sector(cx, cy, r0, r0 + R.int(8, 22), a, a + R.range(.12, .5)); }
      E('path', { d: rooms, fill: 'none', stroke: 'var(--g4)', 'stroke-width': .8 }, sec);
      let sp = ''; for (let i = 0; i < 6; i++) { const [x1, y1] = polar(cx, cy, 60, i * 1.0472 + .3), [x2, y2] = polar(cx, cy, 148, i * 1.0472 + .3); sp += `M${x1} ${y1}L${x2} ${y2}`; }
      E('path', { d: sp, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, opacity: .8 }, sec);
      const rim = g(sec, { class: 'spin', style: `transform-origin:${cx}px ${cy}px` });
      let tk = ''; for (let i = 0; i < 120; i++) { const a = i * Math.PI / 60, [x1, y1] = polar(cx, cy, 152, a), [x2, y2] = polar(cx, cy, i % 5 ? 156 : 161, a); tk += `M${x1} ${y1}L${x2} ${y2}`; }
      E('path', { d: tk, fill: 'none', stroke: 'var(--g4)', 'stroke-width': .9 }, rim);
      [0, 90, 180, 270].forEach((a) => { const [x, y] = polar(cx, cy, 172, a * Math.PI / 180 - Math.PI / 2); T(sec, x, y + 4, String(a).padStart(3, '0'), { anchor: 'middle', size: 10 }); });
      /* centre: plasma and crystal (system: dilithium) */
      D.aGlow = E('circle', { cx, cy, r: 62, fill: 'url(#coreGlow)', opacity: .8 }, dil);
      const hx = (r) => [0, 1, 2, 3, 4, 5].map((i) => polar(cx, cy, r, i * Math.PI / 3 + Math.PI / 6).join(' '));
      E('path', { d: `M${hx(56).join('L')}Z`, fill: 'currentColor', 'fill-opacity': .12, stroke: 'currentColor', 'stroke-width': 2 }, dil);
      E('path', { d: `M${hx(34).join('L')}Z`, fill: 'currentColor', 'fill-opacity': .22, stroke: 'currentColor', 'stroke-width': 1.4 }, dil);
      E('path', { d: hx(56).map((p, i) => `M${p}L${hx(34)[i]}`).join(''), fill: 'none', stroke: 'currentColor', 'stroke-width': 1 }, dil);
      E('path', { d: `M${cx - 16} ${cy}L${cx} ${cy - 22}L${cx + 16} ${cy}L${cx} ${cy + 22}Z`, fill: 'var(--o5)', stroke: '#fff', 'stroke-width': 1 }, dil);
      D.aTxt = T(dil, 735, 514, 'Lattice 99.7 %', { fill: 'var(--c4)', size: 13 });
      /* coil pair list */
      S.cpRows = [];
      T(G, 1052, 500, 'Coil Pair • Frequency MHz', { fill: 'var(--g5)', size: 12, ls: '.05em' });
      for (let i = 0; i < 8; i++) {
        const y = 510 + i * 41;
        const b = block(G, 1052, y, 70, 32, { fill: 'var(--g2)', label: `CP-0${i + 1}`, size: 17, color: 'var(--g5)', dot: true });
        const v = text(G, 1132, y + 23, '47.31', { fill: 'var(--c4)', size: 23, weight: 400 });
        E('rect', { x: 1214, y: y + 8, width: 96, height: 14, fill: 'var(--g1)' }, G);
        const bar = E('rect', { x: 1214, y: y + 8, width: 60, height: 14, fill: 'var(--c3)' }, G);
        const led = E('rect', { x: 1316, y: y + 10, width: 10, height: 10, fill: 'var(--c3)' }, G);
        E('rect', { x: 1052, y: y + 35, width: 274, height: 1, fill: 'var(--g2)' }, G);
        S.cpRows.push({ b, v, bar, led });
      }
    },

    /* ----- variant B: reactant ratio control ----- */
    buildB(G) {
      const { el: E, text, block, gaugeH } = LCARS, S = this, D = S.D;
      const T = (p, x, y, str, o = {}) => text(p, x, y, str, { fill: o.fill || 'var(--g4)', size: o.size || 11, weight: o.weight || 500, anchor: o.anchor, ls: o.ls });
      block(G, 735, 502, 120, 24, { fill: 'var(--g3)', label: 'Reactant Ratio', size: 15, color: '#000' });
      block(G, 861, 502, 76, 24, { fill: 'var(--g2)', label: 'M / ARC', size: 15, color: 'var(--o4)' });
      D.bRatio = T(G, 733, 612, '25.0:1', { fill: 'var(--o5)', size: 104, weight: 300 });
      /* log scale: 25:1 left, 1:1 right */
      const sx = 735, sw = 262, sy = 646;
      E('rect', { x: sx, y: sy, width: sw, height: 16, fill: 'var(--g1)' }, G);
      D.bFill = E('rect', { x: sx, y: sy, width: 60, height: 16, fill: 'var(--o3)' }, G);
      let tk = ''; [25, 15, 10, 7, 5, 3, 2, 1].forEach((r) => { const x = sx + (1 - Math.log(r) / Math.log(25)) * sw; tk += `M${x} ${sy + 18}v8`; T(G, x, sy + 38, String(r), { anchor: 'middle', size: 11 }); });
      E('path', { d: tk, stroke: 'var(--g4)', 'stroke-width': 1, fill: 'none' }, G);
      D.bMark = E('path', { d: `M-7 ${sy - 11}H7L0 ${sy - 1}Z`, fill: 'var(--o5)' }, G);
      /* fuel controls */
      T(G, 735, 722, 'Fuel Trim', { fill: 'var(--g5)', size: 13, ls: '.06em' });
      block(G, 735, 730, 60, 26, { fill: 'var(--o3)', label: '+', size: 20, btn: true, id: 'pr:fuelp', align: 'middle', inset: 2 });
      block(G, 801, 730, 60, 26, { fill: 'var(--o2)', label: '−', size: 20, btn: true, id: 'pr:fuelm', align: 'middle', inset: 2 });
      D.bTrim = block(G, 867, 730, 130, 26, { fill: 'var(--g2)', label: 'Trim +0.0', size: 15, color: 'var(--g5)' });
      D.bG1 = gaugeH(G, 735, 772, 262, { label: 'Matter', fill: 'var(--o3)', value: .4 });
      D.bG2 = gaugeH(G, 735, 806, 262, { label: 'Anti', fill: 'var(--c3)', value: .3 });
      /* ladders: eight injector columns */
      D.bLad = []; D.bLadV = [];
      for (let c = 0; c < 8; c++) {
        const x = 1022 + c * 38, rs = [];
        for (let i = 0; i < 20; i++) rs.push(E('rect', { x, y: 508 + i * 14.4, width: 30, height: 10, rx: 5, fill: c < 4 ? 'var(--o3)' : 'var(--c3)', opacity: .1 }, G));
        D.bLad.push(rs); T(G, x + 15, 812, (c < 4 ? 'M' : 'A') + (c % 4 + 1), { anchor: 'middle', size: 12, fill: 'var(--g5)' });
        D.bLadV.push(T(G, x + 15, 830, '00', { anchor: 'middle', size: 12, fill: c < 4 ? 'var(--o4)' : 'var(--c4)' }));
      }
    },

    /* ----- variant TRC: coil frequency traces ----- */
    buildT(G) {
      const { el: E, text, block } = LCARS, S = this, D = S.D;
      const T = (p, x, y, str, o = {}) => text(p, x, y, str, { fill: o.fill || 'var(--g4)', size: o.size || 11, weight: o.weight || 500, anchor: o.anchor, ls: o.ls });
      const x0 = 735, y0 = 520, w = 590, h = 250;
      E('rect', { x: x0, y: y0, width: w, height: h, fill: '#03070b', stroke: 'var(--c1)', 'stroke-width': 2 }, G);
      let grid = ''; for (let i = 1; i < 10; i++) grid += `M${x0 + i * w / 10} ${y0}v${h}`; for (let i = 1; i < 6; i++) grid += `M${x0} ${y0 + i * h / 6}h${w}`;
      E('path', { d: grid, stroke: 'var(--g2)', 'stroke-width': 1, fill: 'none' }, G);
      let sub = ''; for (let i = 0; i < 100; i++) sub += `M${x0 + i * w / 100} ${y0 + h / 2 - 3}v${i % 5 ? 3 : 6}`; E('path', { d: sub, stroke: 'var(--g4)', 'stroke-width': .8, fill: 'none' }, G);
      const cols = ['var(--o3)', 'var(--c3)', 'var(--o5)', 'var(--c4)', 'var(--o4)', 'var(--c5)'];
      D.tr = cols.map((c, i) => E('polyline', { fill: 'none', stroke: c, 'stroke-width': i === 0 ? 2 : 1.4, opacity: .9 }, G));
      D.tx = { x0, y0, w, h };
      const cur = E('rect', { x: x0, y: y0, width: 2, height: h, fill: 'var(--g6)', opacity: .5 }, G); LCARS.core.ambient.scan([cur], w - 4, [8, 15]);
      block(G, x0, 492, 130, 20, { fill: 'var(--g3)', label: 'Coil Frequency', size: 14, color: '#000' });
      T(G, x0 + w, 508, 'f0 • 10 ms / div', { anchor: 'end', size: 12, fill: 'var(--g5)' });
      D.trB = cols.map((c, i) => {
        const x = x0 + i * 99;
        E('rect', { x, y: 782, width: 91, height: 4, fill: c }, G);
        T(G, x, 800, `CH${i + 1} • CP-0${i + 1}`, { fill: 'var(--g5)', size: 11 });
        return T(G, x, 826, '47.3', { fill: c, size: 24, weight: 400 });
      });
    },

    setVariant(v, quiet) {
      const S = this, st = S.st, V = S.V;
      st.variant = v; st.since = now();
      ['A', 'B', 'T'].forEach((k) => {
        V[k].classList.toggle('hidden', k !== v);
        const b = S.tabBtn[k]; b.rect.setAttribute('fill', k === v ? 'var(--o3)' : '#3a1a14'); b.label.setAttribute('fill', k === v ? '#000' : 'var(--o4)');
      });
      const nm = { A: 'Core Detail', B: 'Reactant Ratio', T: 'Coil Frequency' }[v];
      V.bay.title.textContent = nm; S.D.mode.textContent = nm;
      if (!quiet) { LCARS.core.flick(V[v], 3); LCARS.core.flick(V.bay.title, 2); }
      S.update();
    },

    /* ----- one clock updates readouts from the model ----- */
    update() {
      const S = this, st = S.st, D = S.D, v = S.derive(), t = now();
      if (!S.W || !S.W.core) return;
      const set = (n, s) => { if (n && n.textContent !== s) n.textContent = s; };
      const fx = (n, d = 1) => n.toFixed(d);
      S.v = v;
      set(D.warp, fx(st.warp)); set(D.ratio, `${fx(v.ratio)}:1`);
      set(D.stat, st.alert ? 'Emergency Power' : v.k < .02 ? 'Impulse' : v.k < .45 ? 'Cruise' : v.k < .8 ? 'High Warp' : 'Max Cruise');
      set(S.rowB[0].label, `Nacelle 1  ${fx(v.out * .98 + Math.sin(t * .31) * .6)} %`);
      set(S.rowB[1].label, `Nacelle 2  ${fx(v.out * .97 + Math.cos(t * .27) * .6)} %`);
      set(S.rowB[2].label, `Core Output ${v.out} %`);
      set(S.rowB[3].label, `EPS Main ${v.eps} GW`);
      set(S.rowB[4].label, `Deuterium ${fx(v.deut)} kg/s`);
      set(S.rowB[5].label, `Antimatter ${fx(v.deut / v.ratio * 1.04, 2)} kg/s`);
      set(S.rowB[6].label, `Dilithium ${fx(99.2 + Math.sin(t * .13) * .4)} %`);
      set(D.nac.nacelleP.val.label, `AM ${fx(94.5 + v.k * 3.5 + Math.sin(t * .2))} %`);
      set(D.nac.nacelleS.val.label, `AM ${fx(94.2 + v.k * 3.5 + Math.cos(t * .23))} %`);
      set(D.blk[0].label, `${fx(v.temp)} MK`); set(D.blk[1].label, `${fx(v.pres)} GPa`); set(D.blk[2].label, `${fx(v.deut + 5)} kg/s`);
      D.epsT.forEach((n, i) => set(n, [`${v.eps} GW`, `${Math.round(v.eps * .62)} GW`, `${Math.round(v.eps * .31)} GW`][i]));
      set(D.dilT, fx(99.2 + Math.sin(t * .13) * .4));
      /* continuous visuals through CSS variables and opacity */
      S.W.core.style.setProperty('--pd', `${fx(v.pd, 2)}s`); S.W.core.style.setProperty('--fl', `${fx(v.fl, 2)}s`);
      S.W.cond.style.setProperty('--fl', `${fx(v.fl, 2)}s`);
      const gl = .3 + .7 * v.k;
      D.glow.setAttribute('opacity', fx(Math.min(1, .35 + .65 * gl), 2)); D.glowW.setAttribute('opacity', fx(.08 + .3 * gl, 2));
      D.cGlow.setAttribute('opacity', fx(.4 + .6 * gl, 2)); D.aGlow.setAttribute('opacity', fx(.3 + .7 * gl, 2));
      const vr = st.variant;
      if (vr === 'A') {
        S.cpRows.forEach((r, i) => {
          const f = v.base + i * 1.73 + Math.sin(t * .4 + i) * .08, caut = st.cp === i;
          set(r.v, fx(f, 2)); r.bar.setAttribute('width', fx(18 + 76 * t01((f - 25) / 62) + Math.sin(t + i * 2) * 3, 1));
          r.b.rect.setAttribute('fill', caut ? 'var(--o4)' : 'var(--g2)'); r.b.label.setAttribute('fill', caut ? '#000' : 'var(--g5)');
          r.v.setAttribute('fill', caut ? 'var(--o4)' : 'var(--c4)'); r.bar.setAttribute('fill', caut ? 'var(--o3)' : 'var(--c3)'); r.led.setAttribute('fill', caut ? 'var(--o1)' : 'var(--c3)');
        });
        set(D.aTxt, `Lattice ${fx(99.2 + Math.sin(t * .13) * .4)} %`);
      } else if (vr === 'B') {
        set(D.bRatio, `${fx(v.ratio)}:1`);
        const x = 735 + (1 - Math.log(v.ratio) / Math.log(25)) * 262;
        D.bMark.setAttribute('transform', `translate(${fx(x, 1)} 0)`); D.bFill.setAttribute('width', fx(Math.max(2, x - 735), 1));
        set(D.bTrim.label, `Trim ${st.trim >= 0 ? '+' : '−'}${Math.abs(st.trim).toFixed(1)}`);
        D.bG1.set(t01(v.deut / 20)); D.bG2.set(t01(v.deut / v.ratio / 12));
        D.bLadV.forEach((n, i) => set(n, String(Math.round(10 + v.k * 60 + (i % 4) * 3 + Math.sin(t + i) * 2))));
      } else {
        D.trB.forEach((n, i) => set(n, fx(v.base + i * 1.73 + Math.sin(t * .4 + i) * .08)));
      }
    },

    step() {
      const s = this.st, tgt = s.alert ? Math.max(s.warpT, 8.6) : s.warpT;
      s.warp += (tgt - s.warp) * .05; if (Math.abs(tgt - s.warp) < .004) s.warp = tgt;
      s.surge = Math.max(0, s.surge - .004);
    },

    /* coil cells: a bright run travels along both nacelles */
    wave(t) {
      const S = this, v = S.v || S.derive(), ph = t * (.6 + v.k * 2.6);
      ['nacelleP', 'nacelleS'].forEach((id, n) => {
        S.cells[id].forEach((c, i) => {
          const d = (((i - ph * 4 + (n ? 7 : 0)) % 22) + 22) % 22, wv = Math.max(0, 1 - Math.min(d, 22 - d) / 4.5);
          const caut = S.st.cp >= 0 && i >= S.st.cp * 2 + 1 && i <= S.st.cp * 2 + 3, col = caut ? 'var(--o4)' : 'currentColor';
          c.setAttribute('opacity', (.12 + v.k * .18 + wv * (.55 + v.k * .3)).toFixed(2)); c.setAttribute('fill', col); c.setAttribute('stroke', col);
        });
      });
    },
    /* ladders are level meters: the lit span follows the model, the top rung stays bright */
    ladders(t) {
      const S = this, v = S.v || S.derive(), D = S.D;
      const set = (rs, lvl) => rs.forEach((r, i) => { const d = lvl - i; r.setAttribute('opacity', (d >= 0 ? (d < 1.5 ? 1 : .8 - Math.min(.5, d * .03)) : .09).toFixed(2)); });
      const base = 3 + v.k * 12;
      D.lad.forEach((rs, c) => set(rs, base + Math.sin(t * .8 + c * 1.3) * 2 + (c > 1 ? -v.ratio * .05 : 0) + v.surge * 3 + 2));
      D.rl.forEach((rs, c) => set(rs, 4 + v.k * 14 + Math.sin(t * .6 + c * 2) * 2 + v.surge * 3));
      if (S.st.variant === 'B') D.bLad.forEach((rs, c) => set(rs, 4 + v.k * 12 + Math.sin(t * .9 + c * .9) * 2.4 + Math.sin(t * .3 + c) * 1.5 + v.surge * 3 + (c > 3 ? -v.ratio * .04 : 0)));
    },

    drawHeat(t) {
      const S = this, D = S.D, hc = D.hc, HW = D.HW, HH = D.HH, v = S.v || S.derive(), al = S.st.alert;
      const base = .3 + v.k * .35 + v.surge * .15, tn = now();
      S.st.heat = S.st.heat.filter((h) => tn - h.t < 6);
      /* Computed at quarter resolution into pixel memory, then scaled up smoothly in one draw:
         the field is soft anyway, and this costs a few percent of drawing 2x2 cells one by one. */
      const Q = 4, w = Math.ceil(HW / Q), h = Math.ceil(HH / Q);
      if (!D.heatSmall) { D.heatSmall = document.createElement('canvas'); D.heatSmall.width = w; D.heatSmall.height = h; D.heatImg = D.heatSmall.getContext('2d').createImageData(w, h); }
      const px = D.heatImg.data;
      for (let yy = 0; yy < h; yy++) {
        const y = yy * Q, n = Math.sin(y * .035 + t * .6) * .2 + base + (y / HH) * .14;
        for (let xx = 0; xx < w; xx++) {
          const x = xx * Q;
          let q = n + Math.sin(x * .03 + y * .018 + t) * .16 + Math.sin(x * .09 - t * 1.4) * .05;
          for (const hh of S.st.heat) { const dx = x - hh.x, dy = y - hh.y; q += .6 * Math.exp(-(dx * dx + dy * dy) / 1400) * (1 - (tn - hh.t) / 6); }
          q = t01(q - .12);
          let r, g, b;
          if (al) { r = 20 + q * 235; g = 8 + q * 70; b = 8 + q * 40; }
          else if (q < .5) { const u = q * 2; r = 8 + u * 30; g = 18 + u * 62; b = 40 + u * 120; }
          else { const u = (q - .5) * 2; r = 38 + u * 217; g = 80 + u * 100; b = 160 - u * 90; }
          const k = (yy * w + xx) * 4; px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = 255;
        }
      }
      D.heatSmall.getContext('2d').putImageData(D.heatImg, 0, 0);
      hc.imageSmoothingEnabled = true; hc.drawImage(D.heatSmall, 0, 0, w, h, 0, 0, w * Q, h * Q);
    },
    drawMesh(t) {
      const D = this.D, v = this.v || this.derive();
      D.mesh.forEach((l, i) => {
        const pts = [];
        for (let k = 0; k <= 36; k++) { const x = 285 + (k / 36) * 372, h = (Math.abs(Math.sin(k * .85 + i * .2 + t * .8)) * .6 + Math.abs(Math.sin(k * .317 - i * .41 + t * .37)) * .4) * (14 + i * 4 + v.k * 14); pts.push(`${x.toFixed(1)},${(786 - i * 2.2 - h).toFixed(1)}`); }
        l.setAttribute('points', pts.join(' '));
      });
    },
    drawScope(t) {
      const D = this.D, st = this.st, v = this.v || this.derive(), { x0, y0, h } = D.tx;
      D.tr.forEach((pl, i) => {
        const pts = [], amp = (h / 2 - 24) * (.5 + .3 * Math.sin(t * .2 + i)) * (st.cp === i ? 1.4 : 1), f = .07 + v.k * .06 + i * .004, ph = t * (1 + v.k * 3 + i * .17);
        const cy = y0 + h / 2 + (i - 2.5) * 6;
        for (let k = 0; k <= 118; k++) {
          const x = k * 5, noise = st.cp === i ? Math.sin(k * 1.9 + t * 9) * .25 : 0;
          const y = cy - amp * (Math.sin(x * f + ph) * .7 + Math.sin(x * f * 2.03 + ph * 1.4) * .25 + noise) * (.6 + .4 * Math.sin(x * .011 + t * .3));
          pts.push(`${(x0 + x).toFixed(1)},${y.toFixed(1)}`);
        }
        pl.setAttribute('points', pts.join(' '));
      });
    },

    enter(ctx, { boot }) {
      const S = this, { sc } = ctx, core = LCARS.core, W = S.W, R = LCARS.R, st = S.st;
      st.since = now();

      /* staged intro: frame shapes, then core, then instruments, then micro detail */
      core.prepare([W.frame, W.tabs], { dy: -8 });
      core.prepare(W.rows, { dx: -46 });
      core.prepare([W.nacP, W.nacS], { dx: -70 });
      core.prepare([W.cond]);
      core.prepare([W.mid, S.gDil]);
      core.prepare([W.top, S.gDeut], { dy: -26 });
      core.prepare([W.bot, S.gAnti], { dy: 26 });
      core.prepare([S.gEps, W.call]);
      core.prepare([W.bayA, W.var], { dy: 22 });
      core.prepare([W.stripL], { dx: -26 }); core.prepare([W.stripR], { dx: 26 });
      S.matrices.forEach((m) => m.reveal(sc));
      const rel = (n) => () => core.release(n);
      sc.chain([
        [60, rel(W.frame)], [110, rel(W.tabs)],
        ...W.rows.map((b, i) => [i ? 55 : 220, rel(b)]),
        [300, rel(W.nacP)], [190, rel(W.nacS)],
        [330, rel(W.mid)], [60, rel(S.gDil)],
        [210, rel(W.top)], [90, rel(S.gDeut)],
        [180, rel(W.bot)], [90, rel(S.gAnti)],
        [280, rel(W.cond)], [260, rel(S.gEps)], [120, rel(W.call)],
        [380, rel(W.bayA)], [240, rel(W.var)],
        [300, rel(W.stripL)], [160, rel(W.stripR)],
        [260, () => S.matrices.forEach((m) => m.run(sc))],
        [500, () => [S.gCore, S.gDeut, S.gAnti, S.gDil, S.gEps, S.conP, S.conS].forEach((n, i) => sc.after(i * 140, () => core.flick(n, 1)))],
      ], boot ? 1 : .85);

      /* ambient loops: model clock, coil wave, level meters, canvases */
      sc.every(100, () => { S.step(); S.update(); });
      sc.every(220, () => S.wave(now()));
      sc.every(360, () => S.ladders(now()));
      sc.every(120, () => S.drawHeat(now()));
      sc.every(160, () => S.drawMesh(now()));
      sc.every(130, () => { if (st.variant === 'T') S.drawScope(now()); });
      sc.every(1700, () => { const b = R.pick(S.D.blk); if (R.chance(.25)) core.flick(b, 1); });
      S.update(); S.wave(now()); S.ladders(now());
    },

    /* red alert: plasma goes red, the model drops to emergency power and the pulse rate climbs */
    alert(on) {
      const S = this, st = S.st;
      st.alert = on; S.D.chip.textContent = on ? 'Condition Red • Emergency Power' : '';
      if (on) LCARS.core.ambient.blink([S.D.chip], [.6, .9]); else { LCARS.amb.remove(S.D.chip); S.D.chip.style.opacity = ''; }
      S.update();
    },

    /* ----- autopilot sub-actions ----- */
    tasks: [
      /* 85% per tick once a variant has been on screen for 47 s */
      { p: 1, run() {
        const s = M.st, R = LCARS.R;
        if (now() - s.since > 47 && R.chance(.85)) { if (R.chance(.75)) M.setVariant(R.pick(['A', 'B', 'T'].filter((v) => v !== s.variant))); else LCARS.core.flick(M.V[s.variant], 3); }
      } },
      { p: .37, run() {
        const s = M.st, R = LCARS.R; if (s.hold || s.alert) return;
        const steps = [0, 2, 3.2, 4.5, 6, 7.5, 9, 9.6];
        const i = steps.reduce((b, v, j) => (Math.abs(v - s.warpT) < Math.abs(steps[b] - s.warpT) ? j : b), 0);
        s.warpT = steps[Math.max(0, Math.min(steps.length - 1, i + R.pick([-2, -1, -1, 1, 1, 2])))];
      } },
      { p: .17, run() {
        const s = M.st, R = LCARS.R; if (s.cp >= 0 || s.alert) return;
        s.cp = R.int(0, 7); M.D.chip.textContent = `Coil Pair ${s.cp + 1} • Caution`;
        setTimeout(() => { s.cp = -1; if (!s.alert) M.D.chip.textContent = ''; }, R.range(12000, 26000));
      } },
      { p: .22, run() { M.st.surge = 1; LCARS.core.flick(M.W.top, 2); LCARS.core.flick(M.W.bot, 2); } },
      { p: .3, run() { const s = M.st; s.trim = Math.max(-4, Math.min(4, s.trim + LCARS.R.pick([-1, 1, -2, 2]))); setTimeout(() => (s.trim *= .4), 14000); } },
      { p: .24, run() { M.st.heat.push({ x: LCARS.R.int(40, 340), y: LCARS.R.int(20, 150), t: now() }); } },
      { p: .25, run() { const R = LCARS.R; LCARS.core.flick(R.pick([M.gCore, M.gDeut, M.gAnti, M.gDil, M.gEps, M.conP, M.conS]), R.pick([1, 2])); } },
      { p: .14, run() {
        const C = window.CONSOLE, R = LCARS.R, id = R.pick(['nacelleP', 'nacelleS', 'dilithium', 'eps']);
        C.sys.set(id, R.chance(.2) ? 'alert' : 'caution'); setTimeout(() => C.sys.set(id, 'nominal'), R.range(12000, 30000));
      } },
      { p: .2, run() { const R = LCARS.R; M.matrices.forEach((m) => R.chance(.6) && LCARS.core.flick(m, 1)); LCARS.core.flick(M.V.bay, 2); } },
    ],
  };
  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(M);
})();
