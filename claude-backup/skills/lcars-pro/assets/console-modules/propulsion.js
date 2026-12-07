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
      const C = window.CONSOLE, { el: E, g, text, block, elbow, rrect, lights, leader, sector, polar, amb, R, FMT } = LCARS;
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
      S.dashPaths = []; S.nacGlows = []; S.pulseRects = []; S.condPulses = [];

      /* ===== frame: bays and the elbows around the core ===== */
      const F = W.frame;
      const bay = (x, y, w, h, title) => {
        const G = g(F);
        E('path', { d: elbow({ x, y, w, h: 40, bar: 12, stem: 22, R: 22, r: 11, corner: 'tl' }), fill: 'var(--g3)' }, G);
        E('rect', { x, y: y + 44, width: 22, height: h - 44, fill: 'var(--g2)' }, G);
        E('path', { d: `M${x + 34} ${y + 15}H${x + w}M${x + 22.5} ${y + 44}V${y + h}`, fill: 'none', stroke: 'var(--c2)', 'stroke-width': 1, opacity: .75 }, G);
        G.title = text(G, x + w, y + 33, title, { anchor: 'end', fill: 'var(--g5)', size: 19, weight: 400, ls: '.03em' });
        return G;
      };
      W.frameBayL = bay(245, 440, 420, 410, 'Plasma Density');
      V.bay = W.frameBayM = bay(685, 440, 555, 410, 'Core Detail');
      W.frameTop = g(F); W.frameBot = g(F);
      E('path', { d: elbow({ x: 1345, y: 100, w: 150, h: 340, bar: 18, stem: 26, R: 56, r: 26, corner: 'tl' }), fill: 'var(--g4)' }, W.frameTop);
      E('path', { d: elbow({ x: 1345, y: 512, w: 150, h: 340, bar: 18, stem: 26, R: 56, r: 26, corner: 'bl' }), fill: 'var(--g4)' }, W.frameBot);
      [[262, 24, 'var(--c2)'], [292, 12, 'var(--o2)'], [310, 40, 'var(--g2)']].forEach(([y, h, f]) => E('rect', { x: 1345, y, width: 26, height: h, fill: f }, W.frameTop));
      [[570, 30, 'var(--g2)'], [606, 14, 'var(--c2)'], [624, 46, 'var(--o2)']].forEach(([y, h, f]) => E('rect', { x: 1345, y, width: 26, height: h, fill: f }, W.frameBot));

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
      const paintRow = (b, s) => {
        const st = s || 'nominal';
        paint(b, SYS_STYLE[st]);
        if (st === 'nominal') { b.rect.setAttribute('fill', 'var(--g1)'); if (b.label) b.label.setAttribute('fill', 'var(--g5)'); }   /* slate bars: the sidebar recedes, the core and nacelles lead */
      };
      const rowDefs = [['nacelleP', 'Nacelle 1'], ['nacelleS', 'Nacelle 2'], ['warpCore', 'Core Output'], ['eps', 'EPS Main'], ['deuterium', 'Deuterium'], ['antimatter', 'Antimatter'], ['dilithium', 'Dilithium']];
      S.rowB = rowDefs.map(([id, name], i) => {
        const b = block(layer, 231, rowY(i), 182, RH, { label: name, size: 17, dot: true });
        b.sys = id; paintRow(b, sys.get(id)?.state); W.rows.push(b); return b;
      });
      sys.on((n, s) => {
        S.rowB.forEach((b) => b.sys === n.id && paintRow(b, s));
        if (S.listP && n.id === 'nacelleP') paintRow(S.listP, s);
        if (S.listS && n.id === 'nacelleS') paintRow(S.listS, s);
      });

      /* ===== nacelles: tapered blueprint profiles ===== */
      S.cells = {};
      const coilSpec = [
        [579, 10], [598, 10], [617, 10], [636, 10], [655, 10],
        [691, 13], [716, 13], [741, 13], [766, 13], [791, 13], [816, 13],
        [861, 12], [885, 12], [909, 12], [933, 12], [957, 12], [981, 12],
        [1019, 10], [1039, 10], [1059, 10], [1079, 10], [1099, 10],
      ];
      const nacelle = (id, wrap, yT, idx, name) => {
        const G = g(wrap, { style: 'color:var(--c3)' }), cy = yT + 30;
        const ytAt = (x) => yT + 6 + Math.max(0, Math.min(1, (x - 574) / 546)) * 8;
        const ybAt = (x) => yT + 54 - Math.max(0, Math.min(1, (x - 574) / 546)) * 8;
        const sil = `M446 ${cy}C446 ${yT + 8} 468 ${yT + 2} 516 ${yT + 2}H564L574 ${yT + 6}L1120 ${yT + 14}L1144 ${yT + 17}H1192L1200 ${yT + 23}V${yT + 37}L1192 ${yT + 43}H1144L1120 ${yT + 46}L574 ${yT + 54}L564 ${yT + 58}H516C468 ${yT + 58} 446 ${yT + 52} 446 ${cy}Z`;
        /* 1. black backing */
        P(G, sil, { fill: '#05090d', stroke: null });
        /* 2. translucent tinted compartments */
        const glowG = g(G);
        P(glowG, `M452 ${cy}C452 ${yT + 11} 471 ${yT + 5} 514 ${yT + 5}V${yT + 55}C471 ${yT + 55} 452 ${yT + 49} 452 ${cy}Z`, { fill: 'var(--o2)', stroke: null, op: .45 });
        P(glowG, `M458 ${cy}C458 ${yT + 16} 474 ${yT + 11} 502 ${yT + 11}V${yT + 49}C474 ${yT + 49} 458 ${yT + 44} 458 ${cy}Z`, { fill: 'var(--o3)', stroke: null, op: .32 });
        P(glowG, `M518 ${yT + 4}H563V${yT + 56}H518ZM1124 ${yT + 15}L1144 ${yT + 18}H1190V${yT + 42}H1144L1124 ${yT + 45}Z`, { fill: 'var(--c1)', stroke: null, op: .52 });
        P(glowG, `M574 ${yT + 7}L1120 ${yT + 15}V${yT + 45}L574 ${yT + 53}Z`, { fill: 'var(--c0)', stroke: null, op: .46 });
        P(glowG, `M574 ${yT + 12}L1120 ${yT + 19}V${yT + 41}L574 ${yT + 48}Z`, { fill: 'var(--c1)', stroke: null, op: .34 });
        P(glowG, `M574 ${yT + 19}L1120 ${yT + 23}V${yT + 37}L574 ${yT + 41}Z`, { fill: 'var(--c2)', stroke: null, op: .2 });
        S.nacGlows.push(glowG);
        /* 3. internal plasma conduit + coil micro-ticks + injector row */
        RC(G, 522, cy + 2, 676, 6, { fill: 'var(--c0)', stroke: 'currentColor', sw: 1.0, op: .92 });
        let cTk = '';
        for (let x = 528, i = 0; x <= 1188; x += 9, i++) {
          cTk += `M${x} ${cy + 8}v${i % 2 ? 2.2 : 4.2}M${x} ${cy + 2}v-${i % 2 ? 1.8 : 3.2}`;
        }
        P(G, cTk, { stroke: 'currentColor', sw: .75, op: .72 });
        const intDash = P(G, `M524 ${cy + 5}H1196`, { stroke: 'var(--c4)', sw: .9, dash: '10 6', op: .85 });
        S.dashPaths.push({ node: intDash, len: 16 });
        let injD = '', injFill = '';
        [591, 631, 706, 756, 806, 876, 924, 972, 1032, 1074].forEach((ix) => {
          injD += `M${ix} ${cy + 2}l2 -5h6l2 5M${ix + 5} ${cy - 3}v-4`;
          injFill += `M${ix + 2} ${cy - 2}h6v3h-6z`;
        });
        P(G, injFill, { fill: 'var(--c4)', stroke: null, op: .45 });
        P(G, injD, { stroke: 'currentColor', sw: 1.0, op: .85 });
        /* 4. coil rings: varied spacing, tapered upper coil + lower magnetic shoe */
        S.cells[id] = [];
        for (let i = 0; i < coilSpec.length; i++) {
          const [cx0, cw] = coilSpec[i], yt = ytAt(cx0 + cw / 2) + 3.5, yb = ybAt(cx0 + cw / 2) - 3.5;
          const d = `M${cx0} ${yt.toFixed(1)}h${cw}v${(cy - 1 - yt).toFixed(1)}h-${cw}zM${cx0 + 1} ${(cy + 9.5).toFixed(1)}h${cw - 2}v${Math.max(2.5, yb - cy - 9.5).toFixed(1)}h-${cw - 2}z`;
          S.cells[id].push(E('path', { d, fill: 'currentColor', stroke: 'currentColor', 'stroke-width': 1.0, opacity: .3 }, G));
        }
        /* 5. internal structure lines (1.4) */
        const struct = `M516 ${yT + 3}V${yT + 57}M564 ${yT + 3}V${yT + 57}M680 ${ytAt(680).toFixed(1)}V${ybAt(680).toFixed(1)}M844 ${ytAt(844).toFixed(1)}V${ybAt(844).toFixed(1)}M852 ${ytAt(852).toFixed(1)}V${ybAt(852).toFixed(1)}M1008 ${ytAt(1008).toFixed(1)}V${ybAt(1008).toFixed(1)}M1122 ${yT + 14}V${yT + 46}M564 ${yT + 8}L1122 ${yT + 16}M564 ${yT + 52}L1122 ${yT + 44}`;
        P(G, struct, { sw: 1.4, op: .74 });
        /* 6. hairline bulkheads, Bussard collector vanes, aft governor, tick scales (0.8-1.2) */
        P(G, `M472 ${yT + 12}C466 ${yT + 22} 466 ${yT + 38} 472 ${yT + 48}M486 ${yT + 8}C480 ${yT + 20} 480 ${yT + 40} 486 ${yT + 52}M500 ${yT + 6}C495 ${yT + 19} 495 ${yT + 41} 500 ${yT + 54}M450 ${cy}H516`, { stroke: 'var(--o4)', sw: .9, op: .75 });
        let hl = `M526 ${yT + 8}V${yT + 52}M538 ${yT + 8}V${yT + 52}M550 ${yT + 8}V${yT + 52}M518 ${yT + 18}H564M518 ${yT + 42}H564`;
        hl += `M844 ${ytAt(844).toFixed(1)}L852 ${(cy + 1).toFixed(1)}M852 ${ytAt(852).toFixed(1)}L844 ${(cy + 1).toFixed(1)}`;
        hl += `M1134 ${yT + 18}V${yT + 42}M1174 ${yT + 20}v20M1180 ${yT + 21}v18M1186 ${yT + 22}v16`;
        P(G, hl, { sw: .85, op: .72 });
        E('circle', { cx: 1156, cy, r: 7.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2 }, G);
        E('circle', { cx: 1156, cy, r: 2.5, fill: 'var(--c4)' }, G);
        let tk = ''; for (let i = 0; i < 42; i++) tk += `M${520 + i * 16} ${yT + 62}v${i % 5 ? 3 : 7}`;
        for (let i = 0; i < 24; i++) tk += `M${568 + i * 24} ${yT - 1}v-${i % 4 ? 3 : 6}`;
        P(G, tk, { sw: .8, op: .7 });
        /* 7. small status pips */
        [[521, yT + 10, 'var(--o4)'], [555, yT + 10, 'var(--c4)'], [678, yT + 11, 'var(--c4)'], [846, yT + 13, 'var(--g5)'], [1006, yT + 15, 'var(--c4)'], [1128, yT + 20, 'var(--c5)']].forEach(([px, py, col], pi) => {
          const pip = RC(G, px, py, 3.5, 3, { fill: col, stroke: null });
          if (pi % 2 === 1) amb.light(pip, R.range(3200, 8800));
        });
        /* 8. outermost hull stroke last (3.4) */
        P(G, sil, { sw: 3.4 });
        /* zone above: tag, readout, compact single-row matrix, status list */
        const Z = g(wrap);
        block(Z, 460, yT - 74, 236, 24, { fill: 'var(--g3)', label: `Nacelle ${idx} • ${name}`, color: '#000', size: 16 });
        const val = block(Z, 702, yT - 74, 110, 24, { fill: 'var(--g2)', label: 'AM 95.8 %', color: 'var(--o4)', size: 16 });
        const mx = LCARS.core.matrix(Z, { x: 460, y: yT - 26, rows: 1, pitch: 12, size: 11.5, cols: [0, 68, 140, 212, 284], gen: (c, r) => (c === 0 ? `${String(r).padStart(2, '0')}:${R.int(10, 59)}` : FMT[R.pick(['pair', 'int', 'dec'])]().slice(0, 7)), color: (c) => (c === 0 ? 'var(--c3)' : 'var(--g5)') });
        const lst = ['Primary Warp Coils', 'Main Plasma Injector', 'Pressure Sensor', 'Service Access Panels'].map((lab, i) =>
          block(Z, 1004, yT - 74 + i * 15, 192, 13, { fill: i === 3 ? 'var(--g3)' : 'var(--g2)', label: lab, size: 11, color: i === 3 ? '#000' : 'var(--g5)', inset: 5 }));
        P(Z, `M1004 ${yT - 14}V${yT - 9}M1100 ${yT - 14}V${yT - 9}M1196 ${yT - 14}V${yT - 9}`, { stroke: 'var(--g4)', sw: .9 });
        return { G, val, lst: lst[0], mx };
      };
      const nP = nacelle('nacelleP', W.nacP, 188, 1, 'Port'), nS = nacelle('nacelleS', W.nacS, 338, 2, 'Starboard');
      S.listP = nP.lst; S.listS = nS.lst; D.nac = { nacelleP: nP, nacelleS: nS }; S.matrices = [nP.mx, nS.mx];
      paintRow(S.listP, sys.get('nacelleP').state); paintRow(S.listS, sys.get('nacelleS').state);

      /* ===== plasma conduits: 90/45 deg routed network linking core, nacelles, and lower bays ===== */
      const jNode = (parent, x, y, r = 5, coreCol = 'var(--o4)') => {
        E('circle', { cx: x, cy: y, r, fill: '#05090d', stroke: 'currentColor', 'stroke-width': 1.4 }, parent);
        E('circle', { cx: x, cy: y, r: Math.max(1.8, r * .36), fill: coreCol }, parent);
      };
      const conduit = (vx, yEnd, midY) => {
        const G = g(W.cond, { style: 'color:var(--o3)' });
        const d = `M${vx} 476V${yEnd + 16}L${vx - 16} ${yEnd}H1202`;
        G._draw = [P(G, d, { sw: 11, op: .34 }), P(G, d, { stroke: '#05090d', sw: 6 }), P(G, d, { sw: 1.0, op: .55 })];
        const dashP = P(G, d, { stroke: 'var(--o5)', sw: 1.8, dash: '12 9' });
        S.dashPaths.push({ node: dashP, len: 21 });
        G._pulse = P(G, d, { stroke: 'var(--o5)', sw: 4.4, op: 0, style: 'stroke-linecap:round' });
        S.condPulses.push(G._pulse);
        const fit = (G._fittings = g(G));
        let ft = `M1204 ${yEnd - 8}v16`;
        for (let x = 1214, i = 0; x <= vx - 20; x += 9, i++) ft += `M${x} ${yEnd - 6}v-${i % 2 ? 2 : 4}M${x} ${yEnd + 6}v${i % 2 ? 2 : 4}`;
        for (let y = yEnd + 24, i = 0; y <= 462; y += 9, i++) if (!midY || Math.abs(y - midY) > 8) ft += `M${vx - 6} ${y}h-${i % 2 ? 2 : 4}M${vx + 6} ${y}h${i % 2 ? 2 : 4}`;
        RC(fit, 1198, yEnd - 11, 12, 22, { fill: '#05090d', stroke: 'currentColor', sw: 1.5 });
        P(fit, ft, { stroke: 'var(--o4)', sw: .8, op: .72 });
        jNode(fit, vx, yEnd + 16, 4.2, 'var(--o5)');
        if (midY) jNode(fit, vx, midY, 4.5, 'var(--o4)');
        return G;
      };
      S.conP = conduit(1290, 218, 344); S.conS = conduit(1262, 368);
      /* continuous plasma-telemetry conduit linking core trunk to Core Detail & Plasma Density bays */
      const conBay = (S.conBay = g(W.cond, { style: 'color:var(--c3)' }));
      const dBay = 'M1262 476L1250 488H1046L1034 476H720L714 482H666L660 488';
      conBay._draw = [P(conBay, dBay, { sw: 7.5, op: .28 }), P(conBay, dBay, { stroke: '#05090d', sw: 4.2 })];
      const bayDash = P(conBay, dBay, { stroke: 'var(--c4)', sw: 1.4, dash: '12 9' });
      S.dashPaths.push({ node: bayDash, len: 21 });
      conBay._pulse = P(conBay, dBay, { stroke: 'var(--c4)', sw: 3.4, op: 0, style: 'stroke-linecap:round' });
      S.condPulses.push(conBay._pulse);
      const bayFit = (conBay._fittings = g(conBay));
      const dTaps = 'M1052 488V496M880 476V492';
      P(bayFit, dTaps, { sw: 5, op: .28 }); P(bayFit, dTaps, { stroke: 'var(--c4)', sw: 1.2 });
      [[1250, 488], [1052, 488], [880, 476], [720, 476], [660, 488]].forEach(([jx, jy]) => jNode(bayFit, jx, jy, 4.2, 'var(--c4)'));

      /* ===== the warp core ===== */
      const CX = 1568, CY = 476, core = W.core;
      W.coreCol = g(core);
      const gCore = g(W.coreCol, { style: 'color:var(--g5)' }), gDeut = g(W.coreCol, { style: 'color:var(--g5)' }), gAnti = g(W.coreCol, { style: 'color:var(--g5)' });
      const gDil = g(W.coreCol, { style: 'color:var(--c4)' }), gEps = g(core, { style: 'color:var(--c3)' });
      S.gCore = gCore; S.gDeut = gDeut; S.gAnti = gAnti; S.gDil = gDil; S.gEps = gEps;

      /* plasma column under everything */
      W.glowWrap = g(gCore);
      D.glowW = RC(W.glowWrap, CX - 36, 150, 72, 652, { fill: 'url(#prPlasma)', stroke: null, op: .2 });
      D.glow = RC(W.glowWrap, CX - 17, 150, 34, 652, { fill: 'url(#prPlasma)', stroke: null, op: .6 });
      W.top = g(gCore); W.bot = g(gCore); W.mid = g(gCore);
      const bulkRings = { 0: [76, 5], 2: [70, 3.2], 5: [74, 5.2], 6: [66, 2.4] };
      const machBlocks = [
        [1, -55, 6, 13, 5, 'var(--c3)'], [2, 36, 4, 16, 4.5, 'var(--g5)'],
        [4, -52, 8, 9, 10, 'var(--c4)'], [5, 42, 6, 12, 6, 'var(--c3)'],
      ];
      const segs = (wrap, up, accent, cls) => {
        const list = [];
        for (let j = 0; j < 7; j++) {
          const sg = g(wrap), y = up ? 424 - 31 * (j + 1) + 4 : 528 + 31 * j + 4;
          /* layered translucent tonal bands along the core flanks */
          P(sg, `M${CX - 60} ${y}h38v27h-38zM${CX + 22} ${y}h38v27h-38zM${CX - 76} ${y + 5}h16v17h-16zM${CX + 60} ${y + 5}h16v17h-16z`, { fill: 'var(--c0)', stroke: null, op: .48 });
          P(sg, `M${CX - 46} ${y + 1}h24v25h-24zM${CX + 22} ${y + 1}h24v25h-24z`, { fill: 'var(--c1)', stroke: null, op: .34 });
          P(sg, `M${CX - 32} ${y + 2}h10v23h-10zM${CX + 22} ${y + 2}h10v23h-10z`, { fill: 'var(--c2)', stroke: null, op: .22 });
          const hull = `M${CX - 60} ${y}v27M${CX + 60} ${y}v27`;
          const div = `M${CX - 60} ${y}h120M${CX - 60} ${y + 27}h120`;
          const tb = `M${CX - 22} ${y}v27M${CX + 22} ${y}v27`;
          const lg = `M${CX - 60} ${y + 5}h-16v17h16M${CX + 60} ${y + 5}h16v17h-16`;
          let hr = '';
          for (const q of [30, 38, 46, 54]) hr += `M${CX - q} ${y + 2}v23M${CX + q} ${y + 2}v23`;
          hr += `M${CX - 76} ${y + 13}h-6M${CX + 76} ${y + 13}h6`;
          const rg = `M${CX - 63.5} ${y + 13.5}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0M${CX + 72.5} ${y + 13.5}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0`;
          const pr = RC(sg, CX - 21, y + 1, 42, 25, { fill: 'currentColor', stroke: null, cls, op: .06 });
          S.pulseRects.push({ node: pr, j });
          if (j === 1 || j === 3 || j === 5) {
            const pipL = RC(sg, CX - 73, y + 7, 3, 3, { fill: j === 3 ? accent : 'var(--c4)', stroke: null });
            const pipR = RC(sg, CX + 70, y + 17, 3, 3, { fill: 'var(--g5)', stroke: null });
            amb.light(pipL, R.range(2600, 7400)); amb.light(pipR, R.range(3400, 8800));
          }
          P(sg, div, { sw: 1.4, op: .78 }); P(sg, tb, { sw: 1.2, op: .82 }); P(sg, lg, { sw: 1.3, op: .8 });
          P(sg, hr, { sw: .8, op: .66 }); P(sg, rg, { stroke: accent, sw: 1.35 });
          P(sg, hull, { sw: 3.2 });
          if (bulkRings[j]) {
            const [hw, bh] = bulkRings[j], by = up ? y - bh + .5 : y + 26.5;
            const co = `M${CX - hw} ${by}h${hw * 2}v${bh}h-${hw * 2}z`;
            const coFill = `M${CX - hw + 2} ${by + .8}h12v${(bh - 1.6).toFixed(1)}h-12zM${CX + hw - 14} ${by + .8}h12v${(bh - 1.6).toFixed(1)}h-12z`;
            P(sg, coFill, { fill: 'var(--g3)', stroke: null, op: .55 }); P(sg, co, { sw: 1.5, op: .88 });
          }
          /* unequal bright machinery blocks */
          machBlocks.forEach(([sj, dx, dy, mw, mh, col]) => {
            if (sj === j) RC(sg, CX + dx, y + dy, mw, mh, { fill: col, stroke: null, op: .85 });
          });
          list.push(sg);
        }
        const sparks = g(wrap);
        for (let i = 0; i < 4; i++) { const x = CX + R.int(-14, 14), y1 = up ? R.int(214, 330) : R.int(540, 640); P(sparks, `M${x} ${y1}v${R.int(40, 96)}`, { stroke: i % 2 ? 'var(--g6)' : 'var(--o5)', sw: 1, cls: 'pulse', style: `animation-delay:-${R.range(0, 3).toFixed(2)}s` }); }
        return { segs: list, sparks };
      };
      const topS = segs(W.top, true, 'var(--o3)', 'pr-top'), botS = segs(W.bot, false, 'var(--c3)', 'pr-bot');
      S.topSegs = topS.segs; S.botSegs = botS.segs; W.topSparks = topS.sparks; W.botSparks = botS.sparks;
      /* graduated scales beside and framing the core column */
      let rl = '';
      for (let i = 0; i <= 70; i++) { const y = 211 + i * 7.62; rl += `M${CX + 88} ${y}h${i % 10 === 0 ? 10 : i % 5 === 0 ? 7 : 4}`; }
      for (let i = 0; i <= 28; i++) { const yu = 211 + i * 7.5, yl = 532 + i * 7.5; rl += `M${CX - 86} ${yu}h-${i % 7 === 0 ? 8 : 3.5}M${CX - 86} ${yl}h-${i % 7 === 0 ? 8 : 3.5}`; }
      for (let i = 0; i <= 20; i++) { const x = CX - 50 + i * 5; rl += `M${x} 99v-${i % 5 === 0 ? 6 : 3}M${x} 853v${i % 5 === 0 ? 6 : 3}`; }
      P(W.mid, rl, { stroke: 'var(--g4)', sw: .8 });
      [[215, '100'], [367, '050'], [586, '050'], [742, '000']].forEach(([sy, lb]) => T(W.mid, CX + 101, sy, lb, { fill: 'var(--g4)', size: 8.5 }));
      /* chamber housing */
      const ch = `M${CX - 62} 424L${CX - 92} 436H${CX - 122}L${CX - 136} 452V500L${CX - 122} 516H${CX - 92}L${CX - 62} 528H${CX + 62}L${CX + 92} 516H${CX + 122}L${CX + 136} 500V452L${CX + 122} 436H${CX + 92}L${CX + 62} 424Z`;
      P(W.mid, ch, { fill: '#05090d', stroke: null });
      P(W.mid, ch, { fill: 'var(--c0)', stroke: null, op: .44 });
      RC(W.mid, CX - 118, 440, 236, 72, { fill: 'var(--c1)', stroke: null, op: .26 });
      P(W.mid, `M${CX - 118} 440h236M${CX - 118} 512h236M${CX - 128} 456v40M${CX + 128} 456v40`, { sw: 1.0, op: .72 });
      /* unequal bright machinery blocks on chamber shoulders */
      RC(W.mid, CX - 116, 443, 20, 4.5, { fill: 'var(--c3)', stroke: null, op: .85 });
      RC(W.mid, CX + 94, 443, 12, 4.5, { fill: 'var(--g5)', stroke: null, op: .85 });
      RC(W.mid, CX - 108, 504, 14, 5, { fill: 'var(--g5)', stroke: null, op: .85 });
      RC(W.mid, CX + 96, 504, 22, 4.5, { fill: 'var(--c3)', stroke: null, op: .85 });
      let bolts = ''; for (let i = 0; i < 9; i++) { const x = CX - 112 + i * 28; bolts += `M${x} 433.5a1.5 1.5 0 1 0 .01 0M${x} 518.5a1.5 1.5 0 1 0 .01 0`; }
      P(W.mid, bolts, { sw: 1.1, op: .75 });
      /* output port and trunk to the conduits */
      RC(W.mid, CX - 170, 460, 34, 32, { fill: 'var(--o2)', stroke: null, op: .85 }); RC(W.mid, CX - 170, 460, 34, 32, { sw: 1.5 });
      const trunk = `M${CX - 170} 476H1262`;
      P(W.mid, trunk, { sw: 24, op: .34, stroke: 'var(--o2)' }); P(W.mid, trunk, { sw: 24, stroke: 'none' });
      P(W.mid, trunk, { sw: 16 }); P(W.mid, trunk, { stroke: '#05090d', sw: 11 });
      let lk = ''; for (let i = 0; i < 8; i++) lk += `M${1304 + i * 11.5} 468h6a3 3 0 0 1 3 3v10a3 3 0 0 1 -3 3h-6a3 3 0 0 1 -3 -3v-10a3 3 0 0 1 3 -3z`;
      P(W.mid, lk, { stroke: 'var(--o3)', sw: 1.0, op: .85 });
      const trunkDash = P(W.mid, trunk, { stroke: 'var(--o5)', sw: 2.0, dash: '12 9' });
      S.dashPaths.push({ node: trunkDash, len: 21 });
      [1290, 1262].forEach((x) => { E('circle', { cx: x, cy: 476, r: 9.5, fill: '#05090d', stroke: 'currentColor', 'stroke-width': 2.2 }, W.mid); E('circle', { cx: x, cy: 476, r: 3.4, fill: 'var(--o4)' }, W.mid); });
      P(W.mid, ch, { sw: 3.4 });

      /* dilithium: window, glow, concentric chamber luminosity, crystal lattice (system: dilithium) */
      D.cGlow = E('ellipse', { cx: CX, cy: CY, rx: 124, ry: 52, fill: 'url(#coreGlow)', opacity: .7 }, gDil);
      [[74, 28, 'var(--c2)', .14], [54, 22, 'var(--c3)', .18], [36, 17, 'var(--o4)', .24], [24, 12, 'var(--o5)', .34]].forEach(([rx, ry, f, op]) =>
        E('ellipse', { cx: CX, cy: CY, rx, ry, fill: f, opacity: op }, gDil));
      RC(gDil, CX - 84, 446, 168, 60, { rx: 10, sw: 1.4 });
      const hx = (r) => [[-r, 0], [-r * .62, -r * .45], [r * .62, -r * .45], [r, 0], [r * .62, r * .45], [-r * .62, r * .45]].map(([x, y]) => `${CX + x} ${CY + y}`);
      P(gDil, `M${hx(64).join('L')}Z`, { sw: 1.4, fill: 'currentColor', style: 'fill-opacity:.12' });
      P(gDil, `M${hx(40).join('L')}Z`, { sw: 1.1, fill: 'currentColor', style: 'fill-opacity:.2' });
      P(gDil, hx(64).map((p, i) => `M${p}L${hx(40)[i]}`).join(''), { sw: .9, op: .8 });
      P(gDil, `M${CX - 22} ${CY}L${CX} ${CY - 15}L${CX + 22} ${CY}L${CX} ${CY + 15}Z`, { fill: 'var(--o5)', stroke: 'var(--o6)', sw: 1 });
      P(gDil, `M${CX - 84} ${CY}H${CX - 64}M${CX + 64} ${CY}H${CX + 84}M${CX} 446v14M${CX} 492v14`, { sw: 1.1 });
      D.dilT = T(gDil, CX + 80, 462, '99.7', { fill: 'var(--c4)', size: 10, anchor: 'end' });

      /* injectors: deuterium above, antimatter mirrored below */
      const inj = (parent, accent) => {
        const hull = `M${CX - 66} 203V172L${CX - 50} 152V128H${CX + 50}V152L${CX + 66} 172V203Z`;
        P(parent, hull, { fill: 'var(--c0)', stroke: null, op: .46 });
        P(parent, `M${CX - 44} 150L${CX - 22} 203H${CX + 22}L${CX + 44} 150Z`, { fill: 'var(--c1)', stroke: null, op: .34 });
        RC(parent, CX - 22, 152, 44, 51, { fill: 'var(--c2)', stroke: null, op: .2 });
        P(parent, `M${CX - 40} 128h80M${CX - 34} 134h68`, { sw: .8, op: .75 });
        RC(parent, CX - 40, 106, 80, 22, { rx: 3, fill: 'var(--c0)', stroke: 'currentColor', sw: 1.5, op: .85 });
        P(parent, `M${CX - 34} 112h68M${CX - 34} 118h68M${CX - 34} 124h68`, { sw: .8, op: .68 });
        P(parent, `M${CX - 44} 150L${CX - 22} 203M${CX + 44} 150L${CX + 22} 203`, { sw: 1.3, op: .8 });
        P(parent, `M${CX - 66} 160h-20v34h20M${CX + 66} 160h20v34h-20M${CX - 90} 168v18M${CX + 90} 168v18`, { sw: 1.3, op: .8 });
        E('circle', { cx: CX, cy: 168, r: 10, fill: 'none', stroke: accent, 'stroke-width': 1.5 }, parent);
        E('circle', { cx: CX, cy: 168, r: 17, fill: 'none', stroke: 'currentColor', 'stroke-width': 1, opacity: .75 }, parent);
        E('circle', { cx: CX, cy: 186, r: 6, fill: accent }, parent);
        RC(parent, CX - 32, 132, 26, 8, { fill: 'currentColor', stroke: null }); RC(parent, CX + 6, 132, 20, 8, { fill: accent, stroke: null });
        let bo = ''; for (let i = 0; i < 6; i++) bo += `M${CX - 58 + i * 23} 197a1.4 1.4 0 1 0 .01 0`;
        P(parent, bo, { sw: 1 });
        P(parent, hull, { sw: 3.2 });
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

      /* ===== callouts & margin instrumentation ===== */
      const call = W.call;
      const lab = (x, y, str, col = 'var(--g5)', sz = 11) => T(call, x, y, str, { fill: col, size: sz, ls: '.05em' });
      const sub = (x, y, str) => T(call, x, y, str, { fill: 'var(--g4)', size: 10, ls: '.04em' });
      lab(1380, 138, 'Deuterium Injector', 'var(--g5)', 12); sub(1380, 161, 'INJ-01 • 4.2 KPA');
      leader(call, [[1380, 145], [1488, 145], [1506, 158], [CX - 52, 158]], { stroke: 'var(--g3)', sw: .9 });
      lab(1304, 505, 'Plasma Trunk', 'var(--o4)', 11);
      leader(call, [[1366, 501], [1378, 501], [1386, 485]], { stroke: 'var(--g3)', sw: .9 });
      lab(1380, 422, 'Dilithium Chamber', 'var(--g5)', 11.5); sub(1380, 445, 'LATTICE • 0.02°');
      leader(call, [[1380, 429], [1446, 429], [CX - 120, 444]], { stroke: 'var(--g3)', sw: .9 });
      lab(1380, 526, 'Magnetic', 'var(--g5)', 11); lab(1380, 542, 'Constriction', 'var(--g5)', 11);
      leader(call, [[1432, 524], [1484, 524], [1492, 538]], { stroke: 'var(--g3)', sw: .9 });
      /* right-margin structural callouts (clear of tick scale at 1666 and EPS feeds) */
      lab(1664, 126, 'Matter Intake', 'var(--g5)', 11); sub(1664, 141, 'VALVE A-01');
      leader(call, [[1658, 125], [1638, 125], [CX + 52, 138]], { stroke: 'var(--g3)', sw: .9 });
      lab(1674, 281, 'EPS Tap', 'var(--c4)', 11); sub(1674, 296, 'RAIL 01');
      leader(call, [[1714, 279], [1726, 279]], { stroke: 'var(--g3)', sw: .9 });
      lab(1674, 336, 'Intermix', 'var(--g5)', 11); sub(1674, 351, 'STAGE 03');
      lab(1674, 408, 'Power Bus', 'var(--c4)', 11);
      leader(call, [[1674, 415], [1725, 415]], { stroke: 'var(--g3)', sw: .9 });
      lab(1674, 609, 'Field Ring', 'var(--g5)', 11); sub(1674, 624, 'PHASE B');
      lab(1674, 674, 'EPS Return', 'var(--c4)', 11);
      leader(call, [[1674, 681], [1726, 681]], { stroke: 'var(--g3)', sw: .9 });
      lab(1658, 821, 'AM Injector', 'var(--c4)', 11); sub(1658, 836, 'MAG-SEAL');
      leader(call, [[1652, 818], [1634, 818], [CX + 52, 808]], { stroke: 'var(--g3)', sw: .9 });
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

      /* ===== bay A (persistent): segmented coil cross-section, harmonic traces, readouts ===== */
      const A = W.bayA, HW = 380, HH = 172;
      D.HW = HW; D.HH = HH;
      T(A, 283, 483, 'Coil Cross-Section • Radial Flux', { fill: 'var(--g5)', size: 10, ls: '.05em' });
      T(A, 659, 483, 'Sector MK', { fill: 'var(--c4)', size: 9.5, anchor: 'end', ls: '.05em' });
      RC(A, 281, 488, HW, HH, { fill: '#05090d', stroke: 'var(--c1)', sw: 1.0 });
      P(A, 'M281 498V488H291M651 488H661V498M281 650V660H291M651 660H661V650M462 492V656', { stroke: 'var(--c2)', sw: 1.0, op: .8 });
      /* left half: segmented coil cross-section */
      const cxA = 372, cyA = 574;
      D.csSectors = [];
      for (let i = 0; i < 12; i++) {
        const a0 = -Math.PI / 2 + (i * Math.PI * 2) / 12 + .035, a1 = -Math.PI / 2 + ((i + 1) * Math.PI * 2) / 12 - .035;
        D.csSectors.push(E('path', { d: sector(cxA, cyA, 45, 62, a0, a1), fill: 'var(--c2)', opacity: .35, stroke: 'var(--c3)', 'stroke-width': .9 }, A));
      }
      D.csInner = [];
      for (let i = 0; i < 6; i++) {
        const a0 = -Math.PI / 2 + (i * Math.PI) / 3 + .05, a1 = -Math.PI / 2 + ((i + 1) * Math.PI) / 3 - .05;
        D.csInner.push(E('path', { d: sector(cxA, cyA, 26, 40, a0, a1), fill: 'var(--c1)', opacity: .45, stroke: 'var(--c3)', 'stroke-width': .9 }, A));
      }
      let csTk = `M${cxA - 68} ${cyA}H${cxA - 20}M${cxA + 20} ${cyA}H${cxA + 68}M${cxA} ${cyA - 68}V${cyA - 20}M${cxA} ${cyA + 20}V${cyA + 68}`;
      for (let i = 0; i < 36; i++) {
        const a = (i * Math.PI) / 18, [x1, y1] = polar(cxA, cyA, 65, a), [x2, y2] = polar(cxA, cyA, i % 3 ? 68 : 71, a);
        csTk += `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
      }
      P(A, csTk, { stroke: 'var(--g4)', sw: .8, op: .75 });
      E('circle', { cx: cxA, cy: cyA, r: 64, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 2.4 }, A);
      E('circle', { cx: cxA, cy: cyA, r: 42, fill: 'none', stroke: 'var(--g4)', 'stroke-width': 1.2 }, A);
      E('circle', { cx: cxA, cy: cyA, r: 22, fill: 'var(--c1)', 'fill-opacity': .4, stroke: 'var(--c4)', 'stroke-width': 1.4 }, A);
      const bore = [0, 1, 2, 3, 4, 5].map((i) => polar(cxA, cyA, 13, (i * Math.PI) / 3).map((n) => n.toFixed(1)).join(' '));
      P(A, `M${bore.join('L')}Z`, { fill: 'var(--c2)', stroke: 'var(--c5)', sw: 1.1, op: .75 });
      E('circle', { cx: cxA, cy: cyA, r: 2.5, fill: 'var(--o4)' }, A);
      [[cxA, cyA - 74, '000'], [cxA + 76, cyA + 3, '090'], [cxA, cyA + 81, '180'], [cxA - 76, cyA + 3, '270']].forEach(([tx, ty, lb]) =>
        T(A, tx, ty, lb, { fill: 'var(--g4)', size: 8, anchor: 'middle' }));
      /* right half: radial density strata profile */
      T(A, 470, 504, 'Radial Strata • MK', { fill: 'var(--g5)', size: 9, ls: '.05em' });
      T(A, 616, 504, 'LIM', { fill: 'var(--o4)', size: 8, anchor: 'middle' });
      let sGrid = 'M498 634H648';
      for (let i = 0; i <= 4; i++) { const gx = 498 + i * 37.5; sGrid += `M${gx} 510V638`; T(A, gx, 649, String(i * 2), { fill: 'var(--g4)', size: 8, anchor: 'middle' }); }
      P(A, sGrid, { stroke: 'var(--g2)', sw: .8, op: .85 });
      P(A, 'M616 510V634', { stroke: 'var(--o3)', sw: .9, dash: '3 3', op: .75 });
      D.csBars = [];
      for (let i = 0; i < 8; i++) {
        const by = 514 + i * 14.8;
        T(A, 493, by + 7, `R-0${i + 1}`, { fill: 'var(--g4)', size: 8.5, anchor: 'end' });
        RC(A, 498, by, 150, 7, { fill: 'var(--g1)', stroke: null, op: .65 });
        D.csBars.push(RC(A, 498, by, 72, 7, { fill: 'var(--c3)', stroke: null }));
      }
      /* lower box: harmonic traces on graduated grid */
      RC(A, 281, 668, HW, 124, { fill: '#05090d', stroke: 'var(--c1)', sw: 1.0 });
      T(A, 287, 679, 'Harmonic Traces • Coil Flux', { fill: 'var(--g5)', size: 9, ls: '.05em' });
      T(A, 654, 679, 'H1 / H2 / H3 • Δφ', { fill: 'var(--c4)', size: 8.5, anchor: 'end' });
      const gx0 = 304, gy0 = 685, gw = 348, gh = 88;
      let hGrid = `M${gx0} ${gy0}H${gx0 + gw}M${gx0} ${gy0 + gh}H${gx0 + gw}M${gx0} ${gy0}V${gy0 + gh}`;
      for (let i = 1; i <= 8; i++) hGrid += `M${gx0 + (gw * i) / 8} ${gy0}V${gy0 + gh}`;
      for (let i = 1; i < 4; i++) hGrid += `M${gx0} ${gy0 + (gh * i) / 4}H${gx0 + gw}`;
      P(A, hGrid, { stroke: 'var(--g2)', sw: .75, op: .7 });
      P(A, `M${gx0} ${gy0 + gh / 2}H${gx0 + gw}`, { stroke: 'var(--g3)', sw: .8, dash: '4 3' });
      let hTk = '';
      for (let i = 0; i <= 40; i++) hTk += `M${gx0 + (gw * i) / 40} ${gy0 + gh}v${i % 10 === 0 ? 5 : i % 5 === 0 ? 3.5 : 2}`;
      for (let i = 0; i <= 8; i++) hTk += `M${gx0} ${gy0 + (gh * i) / 8}h-${i % 4 === 0 ? 4 : 2}`;
      P(A, hTk, { stroke: 'var(--g4)', sw: .8 });
      [[gy0 + 5, '+2'], [gy0 + gh / 2 + 3, '0'], [gy0 + gh, '-2']].forEach(([ty, lb]) => T(A, gx0 - 6, ty, lb, { fill: 'var(--g4)', size: 8, anchor: 'end' }));
      [0, 25, 50, 75, 100].forEach((v, i) => T(A, gx0 + (gw * i) / 4, 787, String(v).padStart(2, '0'), { fill: 'var(--g4)', size: 8, anchor: 'middle' }));
      D.mesh = [
        E('polyline', { fill: 'none', stroke: 'var(--c4)', 'stroke-width': 1.4, opacity: .95 }, A),
        E('polyline', { fill: 'none', stroke: 'var(--c3)', 'stroke-width': 1.0, opacity: .8 }, A),
        E('polyline', { fill: 'none', stroke: 'var(--g4)', 'stroke-width': .9, opacity: .65 }, A),
        E('polyline', { fill: 'none', stroke: 'var(--o3)', 'stroke-width': .9, 'stroke-dasharray': '5 3', opacity: .75 }, A),
      ];
      D.blk = [];
      [['Core Temp', 'var(--g1)', 'var(--c3)'], ['Pressure', 'var(--g1)', 'var(--c3)'], ['Flow Rate', 'var(--c0)', 'var(--c3)']].forEach(([lb, f, c], i) => {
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
      const cx = 880, cy = 668;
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
      let tk = ''; for (let i = 0; i < 120; i++) { const a = i * Math.PI / 60, [x1, y1] = polar(cx, cy, 152, a), [x2, y2] = polar(cx, cy, i % 5 ? 156 : 160, a); tk += `M${x1} ${y1}L${x2} ${y2}`; }
      E('path', { d: tk, fill: 'none', stroke: 'var(--g4)', 'stroke-width': .85 }, rim);
      [0, 90, 180, 270].forEach((a) => { const [x, y] = polar(cx, cy, 166, a * Math.PI / 180 - Math.PI / 2); T(sec, x, y + 3.5, String(a).padStart(3, '0'), { anchor: 'middle', size: 9 }); });
      /* centre: plasma, concentric luminosity rings and crystal (system: dilithium) */
      D.aGlow = E('circle', { cx, cy, r: 62, fill: 'url(#coreGlow)', opacity: .8 }, dil);
      [[56, 'var(--c2)', .14], [42, 'var(--c3)', .2], [30, 'var(--o4)', .24], [20, 'var(--o5)', .34]].forEach(([r, f, op]) =>
        E('circle', { cx, cy, r, fill: f, opacity: op }, dil));
      const hx = (r) => [0, 1, 2, 3, 4, 5].map((i) => polar(cx, cy, r, i * Math.PI / 3 + Math.PI / 6).join(' '));
      E('path', { d: `M${hx(56).join('L')}Z`, fill: 'currentColor', 'fill-opacity': .12, stroke: 'currentColor', 'stroke-width': 1.8 }, dil);
      E('path', { d: `M${hx(34).join('L')}Z`, fill: 'currentColor', 'fill-opacity': .22, stroke: 'currentColor', 'stroke-width': 1.3 }, dil);
      E('path', { d: hx(56).map((p, i) => `M${p}L${hx(34)[i]}`).join(''), fill: 'none', stroke: 'currentColor', 'stroke-width': .9 }, dil);
      E('path', { d: `M${cx - 16} ${cy}L${cx} ${cy - 22}L${cx + 16} ${cy}L${cx} ${cy + 22}Z`, fill: 'var(--o5)', stroke: 'var(--o6)', 'stroke-width': 1 }, dil);
      D.aTxt = T(dil, 725, 514, 'Lattice 99.7 %', { fill: 'var(--c4)', size: 12 });
      /* slimmed, grid-aligned coil pair list */
      S.cpRows = [];
      T(G, 1052, 508, 'Coil Pair • Freq MHz', { fill: 'var(--g5)', size: 11, ls: '.06em' });
      T(G, 1324, 508, 'Sync', { fill: 'var(--g4)', size: 9, anchor: 'end', ls: '.06em' });
      const barX = 1192, barW = 112;
      let cpGrid = 'M1052 513H1324M1192 746H1304';
      for (let k = 0; k <= 4; k++) { const gx = barX + (barW * k) / 4; cpGrid += `M${gx} 516V750`; T(G, gx, 761, String(25 + k * 15), { fill: 'var(--g4)', size: 8.5, anchor: 'middle' }); }
      for (let i = 0; i < 8; i++) {
        const y = 520 + i * 28;
        cpGrid += `M1052 ${y + 22}H1324`;
        const b = block(G, 1052, y, 58, 17, { fill: 'var(--g2)', label: `CP-0${i + 1}`, size: 12, color: 'var(--g5)', dot: true, inset: 6 });
        const v = text(G, 1180, y + 13, '47.31', { anchor: 'end', fill: 'var(--c4)', size: 15, weight: 400 });
        E('rect', { x: barX, y: y + 5, width: barW, height: 7, fill: 'var(--g1)' }, G);
        const bar = E('rect', { x: barX, y: y + 5, width: 64, height: 7, fill: 'var(--c3)' }, G);
        const led = E('rect', { x: 1316, y: y + 5.5, width: 6, height: 6, fill: 'var(--c3)' }, G);
        S.cpRows.push({ b, v, bar, led });
      }
      E('path', { d: cpGrid, fill: 'none', stroke: 'var(--g2)', 'stroke-width': .8 }, G);
      /* grid-aligned harmonic bus footer */
      E('path', { d: 'M1052 774H1324M1052 806H1324M1052 838H1324M1188 774V838', fill: 'none', stroke: 'var(--g2)', 'stroke-width': .8 }, G);
      [['Phase Lock', '0.002 MS', 1056, 786], ['Bus Balance', '99.6 %', 1194, 786], ['Impedance', '4.18 OHM', 1056, 818], ['Field Sym', '0.998', 1194, 818]].forEach(([k, vl, tx, ty]) => {
        T(G, tx, ty, k, { fill: 'var(--g4)', size: 8.5, ls: '.05em' });
        T(G, tx, ty + 14, vl, { fill: 'var(--c4)', size: 12 });
      });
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
      /* continuous visuals through CSS variables, compositor rates and opacity */
      S.W.core.style.setProperty('--pd', `${fx(v.pd, 2)}s`); S.W.core.style.setProperty('--fl', `${fx(v.fl, 2)}s`);
      S.W.cond.style.setProperty('--fl', `${fx(v.fl, 2)}s`);
      S.syncRates(v);
      const gl = .3 + .7 * v.k;
      D.glow.setAttribute('opacity', fx(Math.min(1, .35 + .65 * gl), 2)); D.glowW.setAttribute('opacity', fx(.08 + .3 * gl, 2));
      D.cGlow.setAttribute('opacity', fx(.4 + .6 * gl, 2)); D.aGlow.setAttribute('opacity', fx(.3 + .7 * gl, 2));
      const vr = st.variant;
      if (vr === 'A') {
        S.cpRows.forEach((r, i) => {
          const f = v.base + i * 1.73 + Math.sin(t * .4 + i) * .08, caut = st.cp === i;
          set(r.v, fx(f, 2)); r.bar.setAttribute('width', fx(18 + 90 * t01((f - 25) / 62) + Math.sin(t + i * 2) * 3, 1));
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

    syncRates(v) {
      const S = this, k = v ? v.k : 0.32;
      const setRate = (a, r) => { if (a && a.playState !== 'idle' && Math.abs(a.playbackRate - r) > 0.005) a.playbackRate = r; };
      const spinRate = (4.5 / (5.5 - k * 2.3)) * (S._spinBoost || 1);
      if (S._spinAnims) S._spinAnims.forEach((a) => setRate(a, spinRate));
      const pulseRate = 2.4 / Math.max(0.25, v ? v.pd : 2.4);
      if (S._pulseAnims) S._pulseAnims.forEach((a) => setRate(a, pulseRate));
      const dashRate = 1.6 / Math.max(0.2, v ? v.fl : 1.6);
      if (S._dashAnims) S._dashAnims.forEach((a) => setRate(a, dashRate));
    },

    /* coil cells: a bright run travels along both nacelles */
    wave(t) {
      const S = this;
      if (!S._coilsReady) return;
      const v = S.v || S.derive(), ph = t * (.6 + v.k * 2.6);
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
      const S = this, D = S.D, v = S.v || S.derive(), al = S.st.alert, tn = now();
      S.st.heat = S.st.heat.filter((h) => tn - h.t < 6);
      if (!D.csSectors) return;
      const ph = t * (1.1 + v.k * 2.4);
      D.csSectors.forEach((p, i) => {
        let q = .24 + v.k * .24 + .18 * Math.sin(i * .5236 - ph) + v.surge * .16, hot = false;
        for (const hh of S.st.heat) {
          const si = Math.floor((hh.x / 380) * 12) % 12, d = Math.min(Math.abs(i - si), 12 - Math.abs(i - si));
          if (d <= 1) { q += (1 - d * .45) * .42 * (1 - (tn - hh.t) / 6); hot = true; }
        }
        p.setAttribute('opacity', t01(q).toFixed(2));
        p.setAttribute('fill', al || hot ? 'var(--o3)' : (q > .52 ? 'var(--c4)' : 'var(--c2)'));
      });
      D.csInner.forEach((p, i) => {
        const q = .22 + v.k * .2 + .16 * Math.cos(i * 1.047 + ph * .7);
        p.setAttribute('opacity', t01(q).toFixed(2));
        p.setAttribute('fill', al ? 'var(--o2)' : 'var(--c1)');
      });
      D.csBars.forEach((r, i) => {
        const arch = 1 - Math.abs(i - 3.5) * .15;
        let lvl = t01((.28 + v.k * .46 + v.surge * .16) * arch + Math.sin(t * .9 + i * .72) * .06), hot = false;
        for (const hh of S.st.heat) {
          if (Math.abs(i - Math.floor((hh.y / 172) * 8)) <= 1) { lvl = t01(lvl + .28 * (1 - (tn - hh.t) / 6)); hot = true; }
        }
        r.setAttribute('width', Math.max(10, Math.round(lvl * 146)));
        r.setAttribute('fill', al || hot ? 'var(--o3)' : (lvl > .76 ? 'var(--c4)' : 'var(--c3)'));
      });
    },
    drawMesh(t) {
      const D = this.D, v = this.v || this.derive(), gx0 = 304, gw = 348, cy = 729;
      const specs = [
        [1, 1.0, .85, 0],
        [2, .62, 1.4, .9],
        [3, .38, 2.0, 1.7],
        [.5, .48, .55, 2.4],
      ];
      D.mesh.forEach((l, i) => {
        const [harm, scale, spd, off] = specs[i] || specs[0], pts = [];
        const amp = (16 + v.k * 18 + v.surge * 6) * scale;
        for (let k = 0; k <= 58; k++) {
          const u = k / 58, x = gx0 + u * gw, env = .55 + .45 * Math.sin(u * Math.PI);
          const w = Math.sin(u * Math.PI * 4 * harm + t * (1 + v.k * 2.2) * spd + off) * .72
            + Math.sin(u * Math.PI * 10 * harm - t * 1.6 + i) * .28;
          const y = Math.max(689, Math.min(769, cy - w * amp * env));
          pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        }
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
      const S = this, { sc } = ctx, core = LCARS.core, motion = LCARS.motion, W = S.W, R = LCARS.R, st = S.st, REDUCED = LCARS.REDUCED;
      st.since = now();
      st.surge = 0;

      /* clean reset so repeated visits or overlapping enters always replay cleanly */
      if (S._resetAnims) S._resetAnims();
      const ownAnims = [];
      const track = (a) => { if (a) ownAnims.push(a); return a; };
      S._spinAnims = []; S._pulseAnims = []; S._dashAnims = []; S._spinBoost = 1; S._coilsReady = false;
      S._resetAnims = () => {
        ownAnims.forEach((a) => { try { a.cancel(); } catch (e) { /* gone */ } });
        ownAnims.length = 0;
        S._spinAnims = []; S._pulseAnims = []; S._dashAnims = []; S._spinBoost = 1;
      };
      sc.onClear(S._resetAnims);

      const coreParts = [S.gAnti, ...S.botSegs, W.botSparks, W.mid, S.gDil, W.glowWrap, ...S.topSegs, W.topSparks, S.gDeut];
      const allCoils = [...S.cells.nacelleP, ...S.cells.nacelleS];
      const allCondDraw = [...S.conP._draw, ...S.conS._draw, ...S.conBay._draw];
      const allCondFit = [S.conP._fittings, S.conS._fittings, S.conBay._fittings];

      /* reset styles on all animated nodes */
      [W.tabs, W.coreCol, W.cond, ...coreParts, ...allCondFit, ...S.nacGlows].forEach((n) => {
        if (!n) return;
        n.removeAttribute('data-init');
        n.style.transition = ''; n.style.opacity = ''; n.style.transform = ''; n.style.filter = '';
      });
      allCoils.forEach((c) => {
        c.style.transition = ''; c.style.opacity = ''; c.style.transform = ''; c.style.filter = ''; c.style.transformOrigin = '';
        c.setAttribute('opacity', '.3');
      });
      S.pulseRects.forEach(({ node }) => { node.style.opacity = ''; node.setAttribute('opacity', '.06'); });
      allCondDraw.forEach((p) => { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; p.style.fillOpacity = ''; p.removeAttribute('pathLength'); });
      S.condPulses.forEach((p) => { p.style.opacity = '0'; p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; p.removeAttribute('pathLength'); });
      S.dashPaths.forEach(({ node }) => { node.style.opacity = ''; node.style.strokeDashoffset = ''; });

      /* helper: bright travelling plasma pulse along a conduit (2.4 s) */
      const fireConduitPulse = (p, dur = 2400) => {
        if (!p || REDUCED || !p.animate) return;
        p.setAttribute('pathLength', '1');
        p.style.strokeDasharray = '0.16 2';
        p.style.strokeDashoffset = '0.16';
        p.style.opacity = '1';
        const a = track(motion.own(p.animate([
          { strokeDashoffset: 0.16, opacity: .95 },
          { strokeDashoffset: -0.45, opacity: 1, offset: .5 },
          { strokeDashoffset: -1.04, opacity: .15 },
        ], { duration: dur, easing: 'cubic-bezier(.35,0,.2,1)' }), sc));
        if (a) a.addEventListener('finish', () => {
          p.style.opacity = '0'; p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; p.removeAttribute('pathLength');
        });
      };

      /* helper: start compositor-driven plasma dash flow */
      const startDashFlow = () => {
        S.dashPaths.forEach(({ node, len }) => {
          node.style.opacity = '';
          if (REDUCED || !node.animate) return;
          const a = track(motion.own(node.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: -len }], { duration: 1600, iterations: Infinity, easing: 'linear' }), sc));
          if (a) S._dashAnims.push(a);
        });
        S.syncRates(S.derive());
      };

      /* helper: start compositor-driven outward constriction pulses */
      const startConstrictionPulses = () => {
        if (REDUCED) return;
        const basePer = 2400;
        S.pulseRects.forEach(({ node, j }) => {
          const a = track(motion.own(node.animate([
            { opacity: .06 },
            { opacity: .96, offset: .3 },
            { opacity: .06 },
          ], { duration: basePer, iterations: Infinity, easing: 'linear', delay: (j / 7) * basePer }), sc));
          if (a) S._pulseAnims.push(a);
        });
        S.syncRates(S.derive());
      };

      /* reduced-motion fast path: land in final state immediately */
      if (REDUCED) {
        S._coilsReady = true;
        S.update(); S.wave(now()); S.ladders(now());
        return 0;
      }

      /* ===== initial hidden/prepared state ===== */
      core.prepare([W.frameBayL, ...W.rows], { dx: -170 });
      core.prepare([W.frameTop, W.var], { dy: -100 });
      core.prepare([W.frameBot, W.frameBayM, W.bayA], { dy: 100 });
      core.prepare([W.nacP, W.nacS], { dx: -160 });
      core.prepare([W.stripL], { dx: -40 });
      core.prepare([W.stripR], { dx: 230 });
      core.prepare([W.call, S.gEps], { dx: 200 });
      coreParts.forEach((n) => { n.style.transition = 'none'; n.style.opacity = '0'; });
      W.cond.style.transition = 'none'; W.cond.style.opacity = '0';
      allCondFit.forEach((n) => { n.style.opacity = '0'; });
      S.dashPaths.forEach(({ node }) => { node.style.opacity = '0'; });
      motion.ghost(allCoils, { opacity: .12 });
      S.matrices.forEach((m) => m.reveal(sc));

      /* ===== 0 to 0.8 s: title header colour bar draws from the left (scaleX 0 -> 1 in 700 ms) ===== */
      W.tabs.style.transformOrigin = '245px 95px';
      if (W.tabs.animate) {
        track(motion.own(W.tabs.animate([
          { transform: 'scaleX(0)', opacity: 0 },
          { transform: 'scaleX(1)', opacity: 1 },
        ], { duration: 700, easing: 'cubic-bezier(.25,.1,.25,1)' }), sc));
      }

      /* ===== 0.2 to 4.5 s: groups slide in via the 17-step uneven timer chain ===== */
      const rel = (n) => () => core.release(n);
      const slideSteps = [
        [60, rel(W.frameTop)],
        [600, rel(W.frameBot)],
        [1000, rel(W.nacP)],
        [300, rel(W.nacS)],
        [250, rel(W.frameBayL)],
        [200, rel(W.frameBayM)],
        [200, rel(W.rows[0])],
        [400, rel(W.rows[1])],
        [400, rel(W.rows[2])],
        [150, rel(W.rows[3])],
        [350, rel(W.rows[4])],
        [600, () => { core.release(W.rows[5]); core.release(W.rows[6]); }],
        [600, rel(W.bayA)],
        [200, rel(W.var)],
        [200, rel(W.stripL)],
        [1000, rel(W.stripR)],
        [100, () => { core.release(W.call); core.release(S.gEps); }],
      ];
      sc.after(200, () => sc.chain(slideSteps, 0.65));

      /* ===== 1 to 5 s: GHOST then IGNITION ===== */
      /* 1.0 s: core column ghosts in */
      sc.after(1000, () => {
        motion.ghost(coreParts.filter((n) => n !== W.glowWrap), { opacity: .22 });
        motion.ghost(W.glowWrap, { opacity: .12 });
      });

      /* 1.65 to 3.47 s: bottom-to-top ignition (antimatter -> lower segs -> chamber -> upper segs -> matter) */
      const ig = (n, flare = 2.1, ms = 420) => () => motion.ignite(n, { flare, ms, sc });
      sc.after(1650, ig(S.gAnti, 2.3, 460));
      [6, 5, 4, 3, 2, 1, 0].forEach((j, idx) => {
        sc.after(1800 + idx * 95, () => {
          motion.ignite(S.botSegs[j], { flare: 2.1, ms: 400, sc });
          if (j === 0) motion.ignite(W.botSparks, { flare: 1.8, ms: 380, sc });
        });
      });
      sc.after(2520, () => {
        motion.ignite(W.mid, { flare: 2.2, ms: 460, sc });
        motion.ignite(S.gDil, { flare: 2.6, ms: 540, sc });
        motion.ignite(W.glowWrap, { flare: 2.2, ms: 480, sc });
      });
      [0, 1, 2, 3, 4, 5, 6].forEach((j, idx) => {
        sc.after(2740 + idx * 95, () => {
          motion.ignite(S.topSegs[j], { flare: 2.1, ms: 400, sc });
          if (j === 6) motion.ignite(W.topSparks, { flare: 1.8, ms: 380, sc });
        });
      });
      sc.after(3470, ig(S.gDeut, 2.3, 460));

      /* 2.05 to 3.1 s: plasma conduits draw from the core to the nacelles */
      sc.after(2050, () => {
        [...S.conS._draw, ...S.conBay._draw].forEach((p) => {
          p.setAttribute('pathLength', '1'); p.style.strokeDasharray = '1 2'; p.style.strokeDashoffset = '1';
        });
        W.cond.style.opacity = '';
        motion.draw(S.conP._draw, { dur: [720, 720], stagger: [0, 0], order: 'sequence', sc });
        sc.after(120, () => motion.draw(S.conS._draw, { dur: [680, 680], stagger: [0, 0], order: 'sequence', sc }));
        sc.after(240, () => motion.draw(S.conBay._draw, { dur: [800, 800], stagger: [0, 0], order: 'sequence', sc }));
        sc.after(520, () => allCondFit.forEach((f) => { f.style.opacity = ''; }));
      });

      /* 2.76 & 2.88 s (120 ms apart): bright travelling pulse dash along each conduit (2.4 s) */
      sc.after(2760, () => fireConduitPulse(S.conP._pulse, 2400));
      sc.after(2880, () => fireConduitPulse(S.conS._pulse, 2400));
      sc.after(3020, () => fireConduitPulse(S.conBay._pulse, 2200));
      sc.after(3500, startDashFlow);

      /* 2.85 to 5.07 s: nacelle coils light one after another from the core end (100 ms per coil index) */
      ['nacelleP', 'nacelleS'].forEach((id, ni) => {
        const baseT = 2850 + ni * 120;
        const cells = S.cells[id];
        for (let stepIdx = 0; stepIdx < cells.length; stepIdx++) {
          const coil = cells[cells.length - 1 - stepIdx];
          sc.after(baseT + stepIdx * 100, () => {
            coil.setAttribute('opacity', '0.78');
            motion.ignite(coil, { flare: 2.3, ms: 400, sc });
          });
        }
      });

      /* ===== 5 to 9 s: SET PIECE — warp-up ===== */
      /* 5.05 s: coil rings spin up (axis 'Y', phase offset per coil, playbackRate 4 -> 1 over 3 s) */
      sc.after(5050, () => {
        S._coilsReady = true;
        S._spinBoost = 4;
        const basePeriod = 4.5;
        ['nacelleP', 'nacelleS'].forEach((id, ni) => {
          const cells = S.cells[id];
          cells.forEach((cell, i) => {
            const phase = -((cells.length - 1 - i) / cells.length) * basePeriod * 1000 - (ni ? basePeriod * 280 : 0);
            const a = track(motion.spin(cell, { period: basePeriod, axis: 'Y', delay: phase, sc }));
            if (a) S._spinAnims.push(a);
          });
        });
        S.syncRates(S.derive());
        /* decay spin-up boost from 4 to 1 over 3000 ms in 20 steps (150 ms each) */
        const steps = 20;
        for (let k = 1; k <= steps; k++) {
          sc.after(k * 150, () => {
            const u = k / steps;
            S._spinBoost = 1 + 3 * Math.pow(1 - u, 2);
            S.syncRates(S.derive());
          });
        }
      });

      /* 5.20 s: core column swells (scale 1.04 and back) */
      sc.after(5200, () => {
        st.surge = 0.75;
        W.coreCol.style.transformOrigin = '1568px 476px';
        if (W.coreCol.animate) {
          track(motion.own(W.coreCol.animate([
            { transform: 'scale(1)', filter: 'brightness(1)' },
            { transform: 'scale(1.04)', filter: 'brightness(1.42)', offset: .42 },
            { transform: 'scale(1)', filter: 'brightness(1)' },
          ], { duration: 2800, easing: 'cubic-bezier(.35,0,.2,1)' }), sc));
        }
      });

      /* 5.35 s: constriction pulses start outward, nacelle and core glows begin breathing (2.6 s) */
      sc.after(5350, () => {
        startConstrictionPulses();
        S.nacGlows.forEach((gNode, i) => track(motion.pulse(gNode, { from: .32, to: 1, period: 2.6, delay: i ? -650 : 0, sc })));
        track(motion.pulse(W.glowWrap, { from: .72, to: 1, period: 2.6, delay: -320, sc }));
      });

      /* 4.5 s: matrices begin irregular live refresh */
      sc.after(4500, () => S.matrices.forEach((m) => m.run(sc)));

      /* ===== idle clocks & periodic conduit pulse ===== */
      sc.every(100, () => { S.step(); S.update(); });
      sc.every(220, () => S.wave(now()));
      sc.every(360, () => S.ladders(now()));
      sc.every(120, () => S.drawHeat(now()));
      sc.every(160, () => S.drawMesh(now()));
      sc.every(130, () => { if (st.variant === 'T') S.drawScope(now()); });
      sc.every(1700, () => { const b = R.pick(S.D.blk); if (R.chance(.25)) core.flick(b, 1); });
      sc.every(28000, () => {
        fireConduitPulse(S.conP._pulse, 2400);
        sc.after(120, () => fireConduitPulse(S.conS._pulse, 2400));
      });
      S.update(); S.ladders(now());
      return 10000;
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
