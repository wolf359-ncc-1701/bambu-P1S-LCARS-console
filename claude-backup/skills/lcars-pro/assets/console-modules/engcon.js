/* Engineering Console module (engcon).
   Five-panel LCARS composition: scaled 3D-staged main engineering cutaway hero driven by an
   LCARS.core.systems fault-cascade graph, Level-3 diagnostics sequence, vertical core
   metrics gauges, keyboard-operable 4x4 neural calibration task, and unified cascade/bus
   telemetry strip, with a 10 s choreographed opening and continuous compositor idle motion. */
(function () {
  'use strict';

  const SYS_DEFS = [
    { id: 'coolant',     label: 'Coolant',  normal: 'nominal' },
    { id: 'reactor',     label: 'Reactor',  deps: ['coolant'], normal: 'nominal' },
    { id: 'coils',       label: 'Coils',    deps: ['reactor'], normal: 'nominal' },
    { id: 'conduits',    label: 'Conduits', deps: ['reactor'], normal: 'nominal' },
    { id: 'eps',         label: 'EPS Bus',  deps: ['reactor', 'conduits'], normal: 'nominal' },
    { id: 'shields',     label: 'Shields',  deps: ['eps'], state: 'standby', normal: 'standby' },
    { id: 'phasers',     label: 'Phasers',  deps: ['eps'], state: 'standby', normal: 'standby' },
    { id: 'lifeSupport', label: 'Life Sup', deps: ['eps', 'coolant'], normal: 'nominal' },
  ];

  const DIAG_ROWS = [
    { id: 'd01', name: 'M/ARA REACTOR CORE',    lvl: 3, sys: 'reactor',     code: 'MR-014' },
    { id: 'd02', name: 'PRIMARY COOLANT LOOP',  lvl: 3, sys: 'coolant',     code: 'CL-208' },
    { id: 'd03', name: 'CONSTRICTOR COIL RING', lvl: 2, sys: 'coils',       code: 'CC-880' },
    { id: 'd04', name: 'PLASMA CONDUIT PORT',   lvl: 3, sys: 'conduits',    code: 'PC-411' },
    { id: 'd05', name: 'PLASMA CONDUIT STBD',   lvl: 3, sys: 'conduits',    code: 'PC-412' },
    { id: 'd06', name: 'EPS MAIN TRUNK BUS A',  lvl: 2, sys: 'eps',         code: 'EP-105' },
    { id: 'd07', name: 'DEFLECTOR SHIELD GRID', lvl: 3, sys: 'shields',     code: 'SH-301' },
    { id: 'd08', name: 'PHASER CAPACITOR BANK', lvl: 2, sys: 'phasers',     code: 'PH-119' },
    { id: 'd09', name: 'LIFE SUPPORT SCRUBBER', lvl: 1, sys: 'lifeSupport', code: 'LS-072' },
    { id: 'd10', name: 'DEUTERIUM FUEL BANK',   lvl: 2, sys: 'reactor',     code: 'DF-508' },
    { id: 'd11', name: 'STRUCTURAL INTEGRITY',  lvl: 1, sys: 'eps',         code: 'SI-640' },
    { id: 'd12', name: 'THERMAL REG VALVE B',   lvl: 3, sys: 'conduits',    code: 'TR-904' },
  ];

  const BULKHEADS = [382, 462, 542, 624, 740, 824, 908, 992];
  const DECK_Y0 = 274;
  const DECK_H = 53;
  const CORE_X = 682;
  const CORE_Y = 433;
  const COIL_YS = [312, 336, 360, 384, 482, 506, 530, 554];

  const TILE_LABELS = [
    'A1', 'A2', 'A3', 'A4',
    'B1', 'B2', 'B3', 'B4',
    'C1', 'C2', 'C3', 'C4',
    'D1', 'D2', 'D3', 'D4',
  ];
  const TILE_TONES = [
    523, 587, 659, 698,
    784, 880, 987, 1046,
    1174, 1318, 1396, 1568,
    1661, 1760, 1975, 2093,
  ];

  const STATE_STYLE = {
    off:     { fill: 'var(--g1)', color: 'var(--g4)', label: 'OFFLINE' },
    standby: { fill: 'var(--g2)', color: 'var(--g5)', label: 'STANDBY' },
    nominal: { fill: 'var(--c1)', color: 'var(--c4)', label: 'NOMINAL' },
    caution: { fill: 'var(--o4)', color: '#000',      label: 'CAUTION' },
    alert:   { fill: 'var(--o1)', color: '#000',      label: 'ALERT'   },
  };

  const HULL_D =
    'M322 298 L362 264 H784 L810 264 L828 250 H896 L886 266 H936 L954 250 H1014 L1002 276 ' +
    'L1068 308 L1098 348 V488 L1078 518 V564 L1032 600 L926 608 H446 L394 594 ' +
    'L362 554 L330 526 L322 474 V352 L334 324 Z';

  const INNER_HULL_D =
    'M333 304 L367 274 H788 L818 274 L834 260 H880 L874 276 H942 L958 260 H998 L988 284 ' +
    'L1058 316 L1086 353 V483 L1066 512 V556 L1024 590 L922 598 H450 L402 584 ' +
    'L372 546 L341 520 L333 470 V356 L344 328 Z';

  /* Six precision 90/45-degree plasma & EPS conduits radiating from the reactor to both ends. */
  const CONDUIT_DEFS = [
    { id: 'cPort', d: 'M718 424 H768 L838 354 H854 L866 342 V246', target: 'nacelleFwd', period: 2.5, dir: -1 },
    { id: 'cStbd', d: 'M718 442 H838 L948 332 H968 L982 318 V246', target: 'nacelleAft', period: 3.3, dir: -1 },
    { id: 'cAft',  d: 'M718 456 H790 L832 498 H942 L978 462 H1058 V376', target: 'lifeAft', period: 4.4, dir: -1 },
    { id: 'cShld', d: 'M646 424 H568 L528 384 V334 H498', target: 'shields', period: 3.0, dir: -1 },
    { id: 'cPhas', d: 'M646 408 H604 L582 386 V324', target: 'phasers', period: 2.2, dir: -1 },
    { id: 'cFwd',  d: 'M646 448 H566 L534 480 H518', target: 'lifeFwd', period: 5.1, dir: -1 },
  ];

  const CSS = `
  .eng-hidden { display: none; }
  .eng-sys { color: var(--c3); }
  .eng-sys[data-sys="off"] { color: var(--g2); opacity: 0.30; }
  .eng-sys[data-sys="standby"] { color: var(--c2); opacity: 0.68; }
  .eng-sys[data-sys="nominal"] { color: var(--c3); opacity: 1; }
  .eng-sys[data-sys="caution"] { color: var(--o4); opacity: 1; }
  .eng-sys[data-sys="alert"] { color: var(--o1); opacity: 1; animation: engSysBlink 1.3s steps(1) infinite; }
  @keyframes engSysBlink { 0%, 62% { opacity: 1; } 63%, 100% { opacity: 0.35; } }
  .eng-fault-pulse { animation: engFaultPulse 1.1s steps(2) infinite; }
  @keyframes engFaultPulse { 0% { opacity: 1; } 50% { opacity: 0.32; } 100% { opacity: 1; } }
  .eng-halo-inner { fill: none; stroke: var(--o1); stroke-width: 9.5; opacity: 0.55; pointer-events: none; }
  .eng-halo-outer { fill: none; stroke: var(--o2); stroke-width: 2.2; opacity: 0.92; pointer-events: none; }
  .eng-alert .eng-accent { fill: var(--o2); }
  .eng-alert .eng-title-tint { fill: var(--o3); }
  .eng-alert .eng-surge-path { stroke: var(--o4); }
  .eng-alert .eng-flow-path { stroke: var(--o3); }
  .eng-drow.scan rect.eng-dbg { fill: var(--c0); }
  .eng-tile rect.eng-tbg { stroke: var(--g2); stroke-width: 1; }
  .eng-tile.lit rect.eng-tbg { fill: var(--c4); stroke: var(--c5); stroke-width: 1.8; }
  .eng-tile.lit text { fill: #000; }
  .eng-tile.demo rect.eng-tbg { fill: var(--c3); stroke: var(--c5); stroke-width: 1.8; }
  .eng-tile.demo text { fill: #000; }
  .eng-tile.err rect.eng-tbg { fill: var(--o2); stroke: var(--o4); stroke-width: 1.8; }
  .eng-tile.err text { fill: #000; }
  .eng-tile:focus-visible rect.eng-tbg { stroke: var(--c5); stroke-width: 2.2; }
  @media (prefers-reduced-motion: reduce) {
    .eng-sys[data-sys="alert"], .eng-fault-pulse { animation: none !important; }
  }
  `;

  function injectStyle() {
    if (document.getElementById('engcon-css')) return;
    const s = document.createElement('style');
    s.id = 'engcon-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* Module state in closure so autopilot tasks never rely on `this`. */
  const state = {
    built: false,
    layer: null,
    activeSc: null,
    alerting: false,
    sys: null,
    msd: null,
    parts: {},
    coilPhase: 0,
    fuelLevels: [8, 7, 9, 6, 8, 9, 7, 6],
    diagRunning: false,
    diagGen: 0,
    diagScanIdx: -1,
    diagComplete: false,
    faultTokens: {},
    mem: {
      seq: [],
      step: 0,
      round: 1,
      score: 0,
      phase: 'idle',
      gen: 0,
    },
  };

  /* ---------- memory task helpers ---------- */
  function setTileVisual(idx, mode) {
    const t = state.parts.tiles && state.parts.tiles[idx];
    if (!t) return;
    t.classList.remove('lit', 'demo', 'err');
    if (mode) t.classList.add(mode);
    t.bar.setAttribute('fill', mode === 'err' ? 'var(--o4)' : mode ? 'var(--c5)' : 'var(--g2)');
  }

  function clearAllTiles() {
    if (!state.parts.tiles) return;
    for (let i = 0; i < 16; i++) setTileVisual(i, null);
  }

  function updateMemHud(statusText, statusColor) {
    const P = state.parts;
    if (!P.memRound) return;
    P.memRound.textContent = 'RND ' + String(state.mem.round).padStart(2, '0');
    P.memScore.textContent = 'SCR ' + String(state.mem.score).padStart(3, '0');
    if (P.memFoot) {
      const len = state.mem.seq.length || state.mem.round + 1;
      P.memFoot.textContent = `SEQ LEN ${String(len).padStart(2, '0')} // KEYBOARD OPERABLE`;
    }
    if (statusText != null && P.memStatus) {
      P.memStatus.textContent = statusText;
      if (statusColor) P.memStatus.setAttribute('fill', statusColor);
    }
  }

  function resetMemory(silent) {
    const m = state.mem;
    m.gen++;
    m.seq = [];
    m.step = 0;
    m.round = 1;
    m.score = 0;
    m.phase = 'idle';
    clearAllTiles();
    if (state.built) {
      updateMemHud('READY', 'var(--g5)');
      if (!silent && state.activeSc) startMemoryRound(false);
    }
  }

  function playMemorySequence(demoMode) {
    const sc = state.activeSc;
    if (!state.built || !sc) return;
    const m = state.mem;
    const gen = ++m.gen;
    m.phase = demoMode ? 'demo' : 'showing';
    m.step = 0;
    clearAllTiles();
    updateMemHud(demoMode ? 'DEMO SEQ' : 'WATCH', 'var(--c4)');

    const steps = [];
    m.seq.forEach((tileIdx, i) => {
      steps.push([i === 0 ? 300 : 210, () => {
        if (m.gen !== gen) return;
        setTileVisual(tileIdx, 'lit');
        LCARS.audio.chirp([TILE_TONES[tileIdx]], 0.06, 0.04);
      }]);
      steps.push([360, () => {
        if (m.gen !== gen) return;
        setTileVisual(tileIdx, null);
      }]);
    });

    const showLen = sc.chain(steps);
    sc.after(showLen + 250, () => {
      if (m.gen !== gen) return;
      if (!demoMode) {
        m.phase = 'input';
        updateMemHud('REPEAT', 'var(--c3)');
        return;
      }
      updateMemHud('DEMO RUN', 'var(--c3)');
      const repSteps = [];
      m.seq.forEach((tileIdx, i) => {
        repSteps.push([i === 0 ? 260 : 190, () => {
          if (m.gen !== gen) return;
          setTileVisual(tileIdx, 'demo');
          LCARS.audio.chirp([TILE_TONES[tileIdx]], 0.05, 0.035);
          m.score += 10;
          updateMemHud();
        }]);
        repSteps.push([300, () => {
          if (m.gen !== gen) return;
          setTileVisual(tileIdx, null);
        }]);
      });
      const repLen = sc.chain(repSteps);
      sc.after(repLen + 320, () => {
        if (m.gen !== gen) return;
        m.round = m.round >= 6 ? 1 : m.round + 1;
        m.score += 15;
        if (m.round === 1) m.seq = [LCARS.R.int(0, 15), LCARS.R.int(0, 15)];
        else m.seq.push(LCARS.R.int(0, 15));
        m.phase = 'input';
        m.step = 0;
        updateMemHud('REPEAT', 'var(--c3)');
      });
    });
  }

  function startMemoryRound(demoMode) {
    const m = state.mem;
    if (!m.seq.length) m.seq = [LCARS.R.int(0, 15), LCARS.R.int(0, 15)];
    playMemorySequence(demoMode);
  }

  function handleTilePress(idx) {
    const m = state.mem;
    const sc = state.activeSc;
    if (!state.built || !sc) return;
    if (m.phase === 'idle') {
      startMemoryRound(false);
      return;
    }
    if (m.phase !== 'input') return;

    const gen = m.gen;
    if (idx === m.seq[m.step]) {
      setTileVisual(idx, 'lit');
      LCARS.audio.chirp([TILE_TONES[idx]], 0.06, 0.045);
      m.step++;
      m.score += 10;
      updateMemHud();
      sc.after(260, () => { if (m.gen === gen) setTileVisual(idx, null); });

      if (m.step >= m.seq.length) {
        m.phase = 'showing';
        m.round++;
        m.score += m.round * 15;
        updateMemHud('SEQ PASS', 'var(--c5)');
        sc.after(740, () => {
          if (m.gen !== gen) return;
          m.seq.push(LCARS.R.int(0, 15));
          playMemorySequence(false);
        });
      }
    } else {
      m.phase = 'fail';
      setTileVisual(idx, 'err');
      LCARS.audio.chirp([320, 220], 0.08, 0.05);
      updateMemHud('SEQ ERR', 'var(--o3)');
      sc.after(800, () => {
        if (m.gen !== gen) return;
        setTileVisual(idx, null);
        playMemorySequence(false);
      });
    }
  }

  /* ---------- diagnostics helpers ---------- */
  function paintDiagRow(i, override) {
    const row = state.parts.diagRows && state.parts.diagRows[i];
    if (!row) return;
    const def = DIAG_ROWS[i];
    const sysNode = state.sys && state.sys.get(def.sys);
    const sysState = sysNode ? sysNode.state : 'nominal';
    const st = override || STATE_STYLE[sysState] || STATE_STYLE.nominal;
    row.badgeRect.setAttribute('fill', st.fill);
    row.badgeLabel.setAttribute('fill', st.color);
    row.badgeLabel.textContent = st.label;
    LCARS.fit(row.badgeLabel);
    row.dot.setAttribute('fill', st.fill);
  }

  function paintAllDiagRows() {
    for (let i = 0; i < DIAG_ROWS.length; i++) {
      if (state.diagRunning && i === state.diagScanIdx) continue;
      paintDiagRow(i, null);
    }
  }

  function setDiagProgress(frac, statusText) {
    const P = state.parts;
    if (!P.diagFill) return;
    const f = Math.max(0, Math.min(1, frac));
    P.diagFill.setAttribute('width', (f * 615).toFixed(1));
    const pct = String(Math.round(f * 100)).padStart(2, '0');
    P.diagPct.textContent = `${pct}% // ${statusText}`;
    P.diagPct.setAttribute('fill', f >= 1 ? 'var(--c5)' : 'var(--c4)');
  }

  function startDiagnostic() {
    const sc = state.activeSc;
    if (!state.built || !sc) return;
    const gen = ++state.diagGen;
    state.diagRunning = true;
    state.diagComplete = false;
    state.diagScanIdx = -1;

    const P = state.parts;
    P.diagRows.forEach((r) => r.el.classList.remove('scan'));
    paintAllDiagRows();
    P.diagStatus.textContent = 'LVL-3 ACTIVE';
    P.diagStatus.setAttribute('fill', 'var(--c4)');
    setDiagProgress(0, 'INITIALIZING');

    const steps = [];
    for (let i = 0; i < DIAG_ROWS.length; i++) {
      const idx = i;
      steps.push([idx === 0 ? 220 : LCARS.R.pick([260, 320, 390, 440]), () => {
        if (state.diagGen !== gen) return;
        if (idx > 0) {
          P.diagRows[idx - 1].el.classList.remove('scan');
          const prevSys = state.sys.get(DIAG_ROWS[idx - 1].sys);
          if (prevSys && (prevSys.state === 'caution' || prevSys.state === 'alert')) {
            paintDiagRow(idx - 1, null);
          } else {
            paintDiagRow(idx - 1, { fill: 'var(--c1)', color: 'var(--c4)', label: 'VERIFIED' });
          }
        }
        state.diagScanIdx = idx;
        P.diagRows[idx].el.classList.add('scan');
        paintDiagRow(idx, { fill: 'var(--c3)', color: '#000', label: 'SCANNING' });
        LCARS.core.flick(P.diagRows[idx].badgeRect, 1);
        setDiagProgress((idx + 1) / DIAG_ROWS.length, `SCAN ${DIAG_ROWS[idx].code}`);
      }]);
    }

    const total = sc.chain(steps);
    sc.after(total + 340, () => {
      if (state.diagGen !== gen) return;
      const last = DIAG_ROWS.length - 1;
      P.diagRows[last].el.classList.remove('scan');
      paintDiagRow(last, { fill: 'var(--c1)', color: 'var(--c4)', label: 'VERIFIED' });
      state.diagScanIdx = -1;
      state.diagComplete = true;
      P.diagStatus.textContent = 'COMPLETE';
      P.diagStatus.setAttribute('fill', 'var(--c5)');
      setDiagProgress(1, 'COMPLETE');
      LCARS.core.flick(P.diagStatus, 2);
      LCARS.audio.chirp([1040, 1320, 1680], 0.05, 0.04);
    });

    sc.after(total + 4200, () => {
      if (state.diagGen !== gen) return;
      state.diagRunning = false;
      state.diagComplete = false;
      P.diagStatus.textContent = 'STANDBY';
      P.diagStatus.setAttribute('fill', 'var(--g5)');
      paintAllDiagRows();
    });
  }

  /* ---------- fuel cells & coils ---------- */
  function updateFuelCell(idx, forceLevel) {
    const cell = state.parts.fuelCells && state.parts.fuelCells[idx];
    if (!cell) return;
    const lvl = forceLevel != null ? forceLevel : state.fuelLevels[idx];
    cell.segs.forEach((seg, s) => {
      const lit = s < lvl;
      let fill = 'var(--g1)';
      if (lit) {
        if (lvl <= 2) fill = 'var(--o3)';
        else if (s === lvl - 1) fill = 'var(--c4)';
        else fill = 'var(--c3)';
      }
      seg.setAttribute('fill', fill);
      seg.setAttribute('opacity', lit ? '0.95' : '0.38');
    });
    cell.pip.setAttribute('fill', lvl === 0 ? 'var(--g2)' : lvl <= 2 ? 'var(--o2)' : 'var(--c4)');
  }

  function updateFuelSummary() {
    if (!state.parts.fuelMean) return;
    const sum = state.fuelLevels.reduce((a, b) => a + b, 0);
    const pct = (sum / (state.fuelLevels.length * 10)) * 100;
    state.parts.fuelMean.textContent = pct.toFixed(1) + ' %';
  }

  function stepCoils() {
    const P = state.parts;
    if (!P.coilPairs) return;
    const coilNode = state.sys && state.sys.get('coils');
    const st = coilNode ? coilNode.state : 'nominal';
    state.coilPhase = (state.coilPhase + 1) % P.coilPairs.length;
    const hot = state.coilPhase;
    const trail = (hot + P.coilPairs.length - 1) % P.coilPairs.length;

    P.coilPairs.forEach((cp, i) => {
      const isHot = i === hot;
      const isTrail = i === trail;
      if (st === 'off') {
        cp.left.setAttribute('fill', 'var(--g1)');
        cp.right.setAttribute('fill', 'var(--g1)');
        cp.bridge.setAttribute('fill', 'var(--g1)');
        cp.pipL.setAttribute('fill', 'var(--g2)');
        cp.pipR.setAttribute('fill', 'var(--g2)');
        return;
      }
      const warm = st === 'caution' || st === 'alert';
      const cHot = warm ? 'var(--o4)' : 'var(--c5)';
      const cTrail = warm ? 'var(--o3)' : 'var(--c3)';
      const cIdle = warm ? 'var(--o1)' : 'var(--c1)';
      const fill = isHot ? cHot : isTrail ? cTrail : cIdle;
      cp.left.setAttribute('fill', fill);
      cp.right.setAttribute('fill', fill);
      cp.bridge.setAttribute('fill', isHot ? cHot : isTrail ? cTrail : 'var(--c0)');
      cp.pipL.setAttribute('fill', isHot ? cHot : 'var(--g3)');
      cp.pipR.setAttribute('fill', isHot ? cHot : 'var(--g3)');
    });

    if (P.coilIdxTxt) {
      P.coilIdxTxt.textContent = `${String(hot + 1).padStart(2, '0')} / 08`;
    }
  }

  /* ---------- power surge set piece & recurring pulse ---------- */
  function triggerPowerSurge(sc, igniteTargets) {
    const P = state.parts;
    const M = LCARS.motion;
    if (!P.surgePaths || !sc) return;

    if (P.surgeInd) {
      P.surgeInd.setAttribute('fill', state.alerting ? 'var(--o3)' : 'var(--c5)');
      sc.after(2800, () => P.surgeInd && P.surgeInd.setAttribute('fill', 'var(--c2)'));
    }

    P.surgePaths.forEach((item, i) => {
      const { path, target } = item;
      const delay = i * 120;
      if (LCARS.REDUCED) {
        if (igniteTargets && target) M.ignite(target, { flare: 2.2, ms: 460, sc });
        return;
      }
      sc.after(delay, () => {
        path.setAttribute('pathLength', '100');
        path.style.strokeDasharray = '22 200';
        path.style.strokeDashoffset = '22';
        path.style.opacity = '1';
        const anim = path.animate(
          [
            { strokeDashoffset: 22, opacity: 1 },
            { strokeDashoffset: -102, opacity: 1 },
          ],
          { duration: 2400, easing: 'cubic-bezier(.25,.08,.25,1)', fill: 'forwards' }
        );
        M.own(anim, sc);
        anim.addEventListener('finish', () => {
          path.style.opacity = '0';
        });
      });
      if (igniteTargets && target) {
        sc.after(delay + 2150, () => {
          M.ignite(target, { flare: 2.6, ms: 560, sc });
          LCARS.core.flick(target, 1);
        });
      }
    });
  }

  function applyAlertState() {
    if (!state.built) return;
    const on = state.alerting;
    const P = state.parts;
    state.layer.classList.toggle('eng-alert', on);
    if (P.heroBox && P.heroBox.svg) P.heroBox.svg.classList.toggle('eng-alert', on);
    P.halo.classList.toggle('eng-hidden', !on);
    P.faultZone.classList.toggle('eng-fault-pulse', on);
    state.sys.set('shields', on ? 'nominal' : 'standby');
    state.sys.set('phasers', on ? 'nominal' : 'standby');
    if (P.heroTag) {
      P.heroTag.textContent = on ? 'CONDITION RED // ENG-MAIN' : 'MARK IX // MATTER-ANTIMATTER';
      P.heroTag.setAttribute('fill', on ? 'var(--o3)' : 'var(--g4)');
    }
    if (P.reactorGlow) {
      LCARS.motion.glow(P.reactorGlow, on ? 'var(--o3)' : 'var(--c4)', 7);
    }
    paintAllDiagRows();
  }

  /* ---------- panel 1: hero engineering cutaway (3D-staged inside LCARS.motion.hero) ---------- */
  function buildHeroCutaway(layer, P) {
    const { el, g, text, panel, R } = LCARS;
    const M = LCARS.motion;

    const pHero = panel(layer, 240, 168, 892, 476, {
      title: 'MAIN ENGINEERING',
      tag: 'SEC-04 // DECKS 12-17',
      corner: 'tl',
      tone: 'gray',
      bar: 28,
      stem: 12,
    });
    P.pHero = pHero;
    P.pHeroChrome = pHero.g.children[1];

    /* 3D perspective stage locked strictly to Hero interior (x 255..1130, y 199..636) */
    const heroBox = M.hero(pHero.g, 255, 199, 875, 437, { perspective: 1200, origin: '50% 52%' });
    heroBox.root.style.overflow = 'hidden';
    P.heroBox = heroBox;

    const defs = el('defs', null, heroBox.svg);
    const cp = el('clipPath', { id: 'engHullClip2' }, defs);
    el('path', { d: INNER_HULL_D }, cp);

    const scanGrad = el('linearGradient', { id: 'engScanGrad', x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#67CAF0', 'stop-opacity': '0' }, scanGrad);
    el('stop', { offset: '68%', 'stop-color': '#37A6D1', 'stop-opacity': '0.20' }, scanGrad);
    el('stop', { offset: '95%', 'stop-color': '#93E1FF', 'stop-opacity': '0.50' }, scanGrad);
    el('stop', { offset: '100%', 'stop-color': '#93E1FF', 'stop-opacity': '0' }, scanGrad);

    const nacGrad = el('linearGradient', { id: 'engNacGrad', x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#67CAF0', 'stop-opacity': '0' }, nacGrad);
    el('stop', { offset: '50%', 'stop-color': '#93E1FF', 'stop-opacity': '0.45' }, nacGrad);
    el('stop', { offset: '100%', 'stop-color': '#67CAF0', 'stop-opacity': '0' }, nacGrad);

    /* Shift into stage coordinates so every cutaway measurement stays exact */
    const root = g(heroBox.g, { transform: 'translate(-255 -199)' });

    P.hullDrawPaths = [];
    P.deckBulkheadPaths = [];
    P.conduitCoolantPaths = [];
    P.calloutPaths = [];
    P.calloutTexts = [];

    /* Hero big key labels in clear upper-left bay above forward hull (y 204..252) */
    const heroHud = (P.heroHud = g(root));
    P.heroTag = text(heroHud, 268, 215, 'MARK IX // MATTER-ANTIMATTER', { fill: 'var(--g4)', size: 10.5, weight: 500, ls: '.07em' });
    text(heroHud, 268, 245, 'M/ARA CORE', { fill: 'var(--c4)', size: 30, weight: 300, ls: '.03em', class: 'eng-title-tint' });

    text(heroHud, 470, 215, 'OUTPUT', { fill: 'var(--g4)', size: 9.5, weight: 500, ls: '.06em' });
    P.hdrPower = text(heroHud, 470, 244, '1.42 TW', { fill: 'var(--c5)', size: 26, weight: 400 });

    text(heroHud, 582, 215, 'CORE TEMP', { fill: 'var(--g4)', size: 9.5, weight: 500, ls: '.06em' });
    P.hdrTemp = text(heroHud, 582, 244, '2.84 MK', { fill: 'var(--c3)', size: 26, weight: 400 });

    text(heroHud, 692, 215, 'COIL SYNC', { fill: 'var(--g4)', size: 9.5, weight: 500, ls: '.06em' });
    P.hdrSync = text(heroHud, 692, 244, '99.4 %', { fill: 'var(--g5)', size: 26, weight: 400 });

    /* Thin deck scale along left edge of hero (x 264..308, y 274..592) */
    const scaleG = (P.scaleG = g(root));
    P.calloutPaths.push(el('path', {
      d: `M306 ${DECK_Y0} V${DECK_Y0 + 6 * DECK_H}`,
      fill: 'none', stroke: 'var(--g3)', 'stroke-width': 0.9,
    }, scaleG));
    for (let d = 0; d < 6; d++) {
      const yTop = DECK_Y0 + d * DECK_H;
      const yMid = yTop + DECK_H / 2;
      P.calloutPaths.push(el('path', {
        d: `M298 ${yTop} H310`,
        fill: 'none', stroke: 'var(--g4)', 'stroke-width': 0.9,
      }, scaleG));
      el('line', { x1: 302, y1: yMid, x2: 306, y2: yMid, stroke: 'var(--g3)', 'stroke-width': 0.8 }, scaleG);
      el('rect', { x: 264, y: yMid - 7, width: 4, height: 14, fill: d === 2 || d === 3 ? 'var(--c3)' : 'var(--g3)' }, scaleG);
      P.calloutTexts.push(text(scaleG, 294, yMid + 4, 'DK-' + (12 + d), { anchor: 'end', fill: 'var(--g5)', size: 11, weight: 500 }));
    }
    P.calloutPaths.push(el('path', {
      d: `M298 ${DECK_Y0 + 6 * DECK_H} H310`,
      fill: 'none', stroke: 'var(--g4)', 'stroke-width': 0.9,
    }, scaleG));

    /* Bottom bulkhead scale (y 614..632) */
    P.calloutPaths.push(el('path', {
      d: 'M332 614 H1088',
      fill: 'none', stroke: 'var(--g3)', 'stroke-width': 0.8,
    }, scaleG));
    for (let i = 0; i <= 48; i++) {
      const tx = 332 + i * 15.75;
      el('line', { x1: tx, y1: 614, x2: tx, y2: i % 6 === 0 ? 619 : 617, stroke: 'var(--g3)', 'stroke-width': 0.8 }, scaleG);
    }

    /* ---------- 1. Outer Hull Silhouette + Ribs + Red Alert Halo ---------- */
    const hullGroup = (P.hullGroup = g(root));
    P.halo = g(hullGroup, { class: 'eng-hidden' });
    el('path', { d: HULL_D, class: 'eng-halo-inner' }, P.halo);
    el('path', {
      d: HULL_D,
      class: 'eng-halo-outer',
      transform: `translate(${CORE_X} ${CORE_Y}) scale(1.015 1.028) translate(${-CORE_X} ${-CORE_Y})`,
    }, P.halo);

    P.hullFill = el('path', { d: HULL_D, fill: '#060c14' }, hullGroup);
    P.hullDrawPaths.push(
      el('path', { d: HULL_D, fill: 'none', stroke: 'var(--g4)', 'stroke-width': 5.2, 'stroke-linejoin': 'miter' }, hullGroup),
      el('path', { d: INNER_HULL_D, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 1.4, 'stroke-linejoin': 'miter' }, hullGroup),
      el('path', { d: 'M328 476 C352 484 368 514 370 554', fill: 'none', stroke: 'var(--c2)', 'stroke-width': 1.4 }, hullGroup),
      el('path', { d: 'M335 466 C364 478 380 512 382 560', fill: 'none', stroke: 'var(--g3)', 'stroke-width': 0.9 }, hullGroup)
    );

    const hullMicro = (P.hullMicro = g(hullGroup));
    for (let x = 376; x <= 776; x += 28) {
      el('line', { x1: x, y1: 265, x2: x, y2: 274, stroke: 'var(--g3)', 'stroke-width': 0.8 }, hullMicro);
    }
    for (let x = 456; x <= 916; x += 28) {
      el('line', { x1: x, y1: 598, x2: x, y2: 607, stroke: 'var(--g3)', 'stroke-width': 0.8 }, hullMicro);
    }
    for (let y = 362; y <= 474; y += 14) {
      el('rect', { x: 1088, y, width: 8, height: 6, fill: 'var(--g2)', stroke: 'var(--g3)', 'stroke-width': 0.8 }, hullMicro);
    }

    /* ---------- 2. Dorsal Warp Nacelle Field-Coil Chamber (for travelling hot coil scan) ---------- */
    const nacelleG = (P.nacelleG = g(root, { class: 'eng-sys' }));
    const nacBack = el('path', {
      d: 'M794 210 H1072 L1096 226 V236 L1072 248 H794 L782 234 V222 Z',
      fill: '#050c14',
    }, nacelleG);
    P.hullDrawPaths.push(
      el('path', {
        d: 'M794 210 H1072 L1096 226 V236 L1072 248 H794 L782 234 V222 Z',
        fill: 'none', stroke: 'var(--g4)', 'stroke-width': 2.8, 'stroke-linejoin': 'miter',
      }, nacelleG),
      el('path', { d: 'M848 248 V264 M884 248 V264 M966 248 V264 M1000 248 V264', fill: 'none', stroke: 'var(--g4)', 'stroke-width': 1.4 }, nacelleG)
    );
    P.nacelleFwdBlock = g(nacelleG);
    el('rect', { x: 848, y: 215, width: 38, height: 28, fill: 'var(--c0)', stroke: 'currentColor', 'stroke-width': 1.2 }, P.nacelleFwdBlock);
    P.nacelleAftBlock = g(nacelleG);
    el('rect', { x: 964, y: 215, width: 38, height: 28, fill: 'var(--c0)', stroke: 'currentColor', 'stroke-width': 1.2 }, P.nacelleAftBlock);

    const nacCoilsG = (P.nacCoilsG = g(nacelleG));
    for (let i = 0; i < 14; i++) {
      const cx = 808 + i * 18.5;
      el('rect', { x: cx, y: 216, width: 10, height: 26, fill: 'var(--c1)', opacity: 0.72 }, nacCoilsG);
      el('line', { x1: cx + 5, y1: 216, x2: cx + 5, y2: 242, stroke: '#000', 'stroke-width': 0.8 }, nacCoilsG);
    }
    const hotPair = (P.nacelleHotPair = g(nacelleG));
    el('rect', { x: 794, y: 214, width: 64, height: 30, fill: 'url(#engNacGrad)' }, hotPair);
    el('rect', { x: 806, y: 214, width: 14, height: 30, fill: 'var(--c5)', opacity: 0.96 }, hotPair);
    el('rect', { x: 825, y: 214, width: 14, height: 30, fill: 'var(--c4)', opacity: 0.92 }, hotPair);
    el('rect', { x: 804, y: 227, width: 38, height: 4, fill: 'var(--c5)' }, hotPair);
    M.glow(hotPair, 'var(--c4)', 6);

    P.calloutTexts.push(text(root, 1084, 206, 'WARP NACELLE COIL BAY', { anchor: 'end', fill: 'var(--g4)', size: 9.5, weight: 500, ls: '.06em' }));

    /* Clipped interior root */
    const interior = g(root, { 'clip-path': 'url(#engHullClip2)' });

    /* ---------- 3. Six Decks + Interior Compartments + Trusses ---------- */
    const decksFillG = (P.decksFillG = g(interior));
    const decksStrokeG = g(interior);
    P.roomRects = [];
    for (let d = 0; d < 6; d++) {
      const y = DECK_Y0 + d * DECK_H;
      el('rect', { x: 320, y, width: 780, height: DECK_H, fill: d % 2 ? '#050b12' : '#08101a' }, decksFillG);
      P.deckBulkheadPaths.push(el('path', {
        d: `M320 ${y} H1100`,
        fill: 'none', stroke: 'var(--g3)', 'stroke-width': 2.6,
      }, decksStrokeG));
      el('line', { x1: 320, y1: y + 4.5, x2: 1100, y2: y + 4.5, stroke: 'var(--g2)', 'stroke-width': 0.8 }, decksFillG);
      for (let tx = 340; tx < 1076; tx += 36) {
        if (tx > 618 && tx < 744) continue;
        el('line', { x1: tx, y1: y, x2: tx + 13, y2: y + 4.5, stroke: 'var(--g2)', 'stroke-width': 0.8 }, decksFillG);
      }
      const rooms = [[392, 60], [472, 60], [750, 64], [836, 62], [918, 64], [1002, 56]];
      rooms.forEach(([rx, rw], k) => {
        if (d >= 3 && rx < 538) return;
        const r = el('rect', {
          x: rx, y: y + 11, width: rw, height: DECK_H - 17,
          fill: (d + k) % 3 === 0 ? 'var(--c0)' : 'var(--g1)',
          opacity: R.pick([0.38, 0.55, 0.7, 0.85]),
        }, decksFillG);
        P.roomRects.push(r);
        el('line', { x1: rx + 6, y1: y + 19, x2: rx + rw - 6, y2: y + 19, stroke: 'var(--g2)', 'stroke-width': 0.8 }, decksFillG);
        el('line', { x1: rx + 6, y1: y + 30, x2: rx + rw - 14, y2: y + 30, stroke: 'var(--g2)', 'stroke-width': 0.8 }, decksFillG);
      });
    }
    P.deckBulkheadPaths.push(el('path', {
      d: `M320 ${DECK_Y0 + 6 * DECK_H} H1100`,
      fill: 'none', stroke: 'var(--g3)', 'stroke-width': 2.6,
    }, decksStrokeG));

    /* ---------- 4. Numbered Bulkheads (BH-01 .. BH-08) ---------- */
    const bulkheadsStrokeG = g(interior);
    const bulkheadsLabelG = g(root);
    BULKHEADS.forEach((bx, i) => {
      const reactorWall = i === 3 || i === 4;
      P.deckBulkheadPaths.push(el('path', {
        d: `M${bx} 266 V604`,
        fill: 'none', stroke: reactorWall ? 'var(--g4)' : 'var(--g3)', 'stroke-width': reactorWall ? 3.0 : 2.6,
      }, bulkheadsStrokeG));
      el('line', { x1: bx + 4, y1: 266, x2: bx + 4, y2: 604, stroke: 'var(--g2)', 'stroke-width': 0.8 }, decksFillG);
      for (let d = 0; d < 6; d++) {
        const hy = DECK_Y0 + d * DECK_H + 20;
        el('rect', {
          x: reactorWall ? bx - 4 : bx - 3,
          y: reactorWall ? hy + 4 : hy,
          width: reactorWall ? 8 : 6,
          height: reactorWall ? 14 : 20,
          fill: reactorWall ? 'var(--g2)' : '#03060a',
          stroke: 'var(--g4)',
          'stroke-width': 0.8,
        }, decksFillG);
      }
      P.calloutPaths.push(el('path', {
        d: `M${bx} 608 V616`,
        fill: 'none', stroke: 'var(--g4)', 'stroke-width': 0.8,
      }, bulkheadsLabelG));
      P.calloutTexts.push(text(bulkheadsLabelG, bx, 629, 'BH-' + String(i + 1).padStart(2, '0'), {
        anchor: 'middle', fill: reactorWall ? 'var(--c4)' : 'var(--g4)', size: 10.5, weight: 500,
      }));
    });

    /* ---------- 5. Auxiliary Systems Regions (Shields, Phasers, Life Support, EPS) ---------- */
    const auxSysGroup = (P.auxSysGroup = g(interior));

    const shieldsG = (P.shieldsG = g(auxSysGroup, { class: 'eng-sys' }));
    el('rect', { x: 388, y: 284, width: 144, height: 88, fill: '#040c18', stroke: 'currentColor', 'stroke-width': 1.4 }, shieldsG);
    for (let k = 0; k < 4; k++) {
      el('path', { d: `M${402 + k * 28} 294 A24 32 0 0 1 ${402 + k * 28} 362`, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }, shieldsG);
      el('rect', { x: 400 + k * 28, y: 315, width: 14, height: 24, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.8 }, shieldsG);
    }
    el('line', { x1: 388, y1: 328, x2: 338, y2: 328, stroke: 'currentColor', 'stroke-width': 2.6 }, shieldsG);
    text(shieldsG, 394, 298, 'SHIELD GRID', { fill: 'currentColor', size: 9.5, weight: 500 });

    const phasersG = (P.phasersG = g(auxSysGroup, { class: 'eng-sys' }));
    el('rect', { x: 548, y: 284, width: 68, height: 40, fill: '#040c18', stroke: 'currentColor', 'stroke-width': 1.4 }, phasersG);
    for (let k = 0; k < 5; k++) {
      el('rect', { x: 554 + k * 12, y: 294, width: 8, height: 23, fill: 'currentColor', opacity: 0.55 }, phasersG);
    }
    el('path', { d: 'M582 284 V266 H518', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6 }, phasersG);
    text(phasersG, 552, 293, 'PHASER CAP', { fill: 'currentColor', size: 8.5, weight: 500 });

    const lifeG = (P.lifeG = g(auxSysGroup, { class: 'eng-sys' }));
    const lifeFwdBlock = (P.lifeFwdBlock = g(lifeG));
    el('rect', { x: 388, y: 388, width: 144, height: 40, fill: '#040c18', stroke: 'currentColor', 'stroke-width': 1.4 }, lifeFwdBlock);
    for (let k = 0; k < 4; k++) {
      el('circle', { cx: 410 + k * 32, cy: 409, r: 9.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }, lifeFwdBlock);
      el('circle', { cx: 410 + k * 32, cy: 409, r: 3.5, fill: 'currentColor' }, lifeFwdBlock);
    }
    const lifeAftBlock = (P.lifeAftBlock = g(lifeG));
    el('rect', { x: 834, y: 334, width: 150, height: 40, fill: '#040c18', stroke: 'currentColor', 'stroke-width': 1.4 }, lifeAftBlock);
    for (let k = 0; k < 6; k++) {
      el('rect', { x: 842 + k * 23, y: 348, width: 15, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.8 }, lifeAftBlock);
      el('line', { x1: 842 + k * 23, y1: 358, x2: 857 + k * 23, y2: 358, stroke: 'currentColor', 'stroke-width': 0.8 }, lifeAftBlock);
    }
    text(lifeAftBlock, 840, 344, 'LIFE SUPPORT // ATMOS', { fill: 'currentColor', size: 9, weight: 500 });

    const epsGroup = (P.epsGroup = g(interior, { class: 'eng-sys' }));
    P.conduitCoolantPaths.push(
      el('path', { d: 'M344 384 H624 M740 384 H1068', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6 }, epsGroup),
      el('path', { d: 'M462 328 V492 M542 284 V438 M908 384 V576 M992 330 V548', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-dasharray': '6 3' }, epsGroup)
    );
    const epsNodes = (P.epsNodes = g(epsGroup));
    [[462, 384], [542, 384], [824, 384], [908, 384], [992, 384], [908, 492]].forEach(([jx, jy]) => {
      el('rect', { x: jx - 5, y: jy - 5, width: 10, height: 10, fill: '#03060a', stroke: 'currentColor', 'stroke-width': 1.3 }, epsNodes);
      el('rect', { x: jx - 2, y: jy - 2, width: 4, height: 4, fill: 'currentColor' }, epsNodes);
    });

    /* ---------- 6. Coolant Loops ---------- */
    const coolantGroup = (P.coolantGroup = g(interior, { class: 'eng-sys' }));
    const coolLoopFwdD = 'M622 356 H560 L548 368 V526 L560 538 H622';
    const coolLoopAftD = 'M742 308 H802 L814 320 V372 L802 384 H742 M742 508 H804 L816 520 V572 L804 584 H742';
    P.conduitCoolantPaths.push(
      el('path', { d: coolLoopFwdD, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6 }, coolantGroup),
      el('path', { d: 'M622 368 H568 L560 376 V518 L568 526 H622', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, opacity: 0.75 }, coolantGroup),
      el('path', { d: coolLoopAftD, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6 }, coolantGroup)
    );
    const coolantEquip = (P.coolantEquip = g(coolantGroup));
    el('rect', { x: 570, y: 336, width: 44, height: 36, fill: '#040a12', stroke: 'currentColor', 'stroke-width': 1.3 }, coolantEquip);
    for (let f = 0; f < 6; f++) {
      el('line', { x1: 576 + f * 6.4, y1: 340, x2: 576 + f * 6.4, y2: 368, stroke: 'currentColor', 'stroke-width': 0.8 }, coolantEquip);
    }
    el('circle', { cx: 590, cy: 464, r: 15, fill: '#040a12', stroke: 'currentColor', 'stroke-width': 1.3 }, coolantEquip);
    el('circle', { cx: 590, cy: 464, r: 6.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.8 }, coolantEquip);
    el('path', { d: 'M579 464 H601 M590 453 V475', stroke: 'currentColor', 'stroke-width': 0.8 }, coolantEquip);
    for (let t = 0; t < 2; t++) {
      el('rect', { x: 756 + t * 24, y: 522, width: 16, height: 48, rx: 4, fill: '#040a12', stroke: 'currentColor', 'stroke-width': 1.3 }, coolantEquip);
      el('line', { x1: 760 + t * 24, y1: 534, x2: 768 + t * 24, y2: 534, stroke: 'currentColor', 'stroke-width': 0.8 }, coolantEquip);
      el('line', { x1: 760 + t * 24, y1: 556, x2: 768 + t * 24, y2: 556, stroke: 'currentColor', 'stroke-width': 0.8 }, coolantEquip);
    }

    /* ---------- 7. Bank of Eight Fuel Cells ---------- */
    const fuelGroup = (P.fuelGroup = g(interior));
    el('rect', { x: 388, y: 444, width: 144, height: 138, fill: '#04080e', stroke: 'var(--g3)', 'stroke-width': 1.3 }, fuelGroup);
    el('line', { x1: 394, y1: 454, x2: 622, y2: 454, stroke: 'var(--c2)', 'stroke-width': 1.3 }, fuelGroup);
    el('line', { x1: 394, y1: 568, x2: 622, y2: 568, stroke: 'var(--g3)', 'stroke-width': 1.3 }, fuelGroup);
    text(fuelGroup, 394, 452, 'FUEL CELL BANK // FC-01..08', { fill: 'var(--g4)', size: 8.5, weight: 500 });

    P.fuelCells = [];
    for (let i = 0; i < 8; i++) {
      const fx = 396 + i * 16.5;
      const cellG = g(fuelGroup);
      el('rect', { x: fx, y: 461, width: 12.5, height: 100, fill: '#020509', stroke: 'var(--g3)', 'stroke-width': 0.8 }, cellG);
      const pip = el('rect', { x: fx + 3.2, y: 456, width: 6, height: 3, fill: 'var(--c4)' }, cellG);
      const segs = [];
      for (let s = 0; s < 10; s++) {
        const sy = 551 - s * 9.0;
        segs.push(el('rect', { x: fx + 2.2, y: sy, width: 8, height: 6.5, fill: 'var(--c3)' }, cellG));
      }
      text(cellG, fx + 6.2, 578, String(i + 1).padStart(2, '0'), { anchor: 'middle', fill: 'var(--g4)', size: 8.5, weight: 400 });
      P.fuelCells.push({ g: cellG, segs, pip });
    }
    for (let i = 0; i < 8; i++) updateFuelCell(i);

    /* ---------- 8. Reactor Chamber, Glow Layer, Dual Plasma Pulses, Rotating Coil Ring & 8 Coil Pairs ---------- */
    const reactorGroup = (P.reactorGroup = g(interior, { class: 'eng-sys' }));
    const chamberShell = (P.chamberShell = g(reactorGroup));
    el('rect', { x: 628, y: 274, width: 108, height: 316, fill: '#020810', stroke: 'currentColor', 'stroke-width': 1.3, opacity: 0.92 }, chamberShell);
    el('path', { d: 'M628 416 H654 M710 416 H736 M628 450 H654 M710 450 H736', stroke: 'var(--g4)', 'stroke-width': 1.3 }, chamberShell);
    el('path', { d: 'M652 276 H712 L722 296 H642 Z', fill: '#05101b', stroke: 'currentColor', 'stroke-width': 2.6 }, chamberShell);
    el('rect', { x: 664, y: 296, width: 36, height: 9, fill: 'currentColor', opacity: 0.52 }, chamberShell);
    el('path', { d: 'M642 570 H722 L712 588 H652 Z', fill: '#05101b', stroke: 'currentColor', 'stroke-width': 2.6 }, chamberShell);
    el('rect', { x: 664, y: 561, width: 36, height: 9, fill: 'currentColor', opacity: 0.52 }, chamberShell);

    el('rect', { x: 662, y: 305, width: 40, height: 256, fill: '#021324', stroke: 'currentColor', 'stroke-width': 2.6 }, chamberShell);
    el('rect', { x: 670, y: 307, width: 24, height: 252, fill: 'var(--c0)' }, chamberShell);

    /* 8 Plasma column bands ordered BOTTOM to TOP for opening ignition */
    P.coreBands = [];
    for (let b = 7; b >= 0; b--) {
      const by = 310 + b * 31.2;
      P.coreBands.push(el('rect', { x: 672, y: by, width: 20, height: 26, fill: 'var(--c4)', opacity: 0.85 }, reactorGroup));
    }

    /* Dedicated reactor column glow layer for smooth 3.1 s breathing pulse */
    const reactorGlow = (P.reactorGlow = g(reactorGroup));
    el('rect', { x: 668, y: 308, width: 28, height: 250, rx: 5, fill: 'var(--c4)', opacity: 0.55 }, reactorGlow);
    el('rect', { x: 674, y: 310, width: 16, height: 246, rx: 4, fill: 'var(--c5)', opacity: 0.92 }, reactorGlow);
    el('circle', { cx: CORE_X, cy: CORE_Y, r: 22, fill: 'var(--c5)', opacity: 0.92 }, reactorGlow);
    M.glow(reactorGlow, 'var(--c4)', 7);

    /* Dual opposing M/ARA injector plasma pulses travelling vertically into the reaction chamber */
    const pulseTop = (P.pulseTop = g(reactorGroup));
    el('rect', { x: 666, y: 308, width: 32, height: 18, rx: 3, fill: 'var(--c5)', opacity: 0.92 }, pulseTop);
    el('rect', { x: 660, y: 314, width: 44, height: 5, fill: 'var(--c4)', opacity: 0.75 }, pulseTop);

    const pulseBot = (P.pulseBot = g(reactorGroup));
    el('rect', { x: 666, y: 540, width: 32, height: 18, rx: 3, fill: 'var(--c5)', opacity: 0.92 }, pulseBot);
    el('rect', { x: 660, y: 547, width: 44, height: 5, fill: 'var(--c4)', opacity: 0.75 }, pulseBot);

    for (let y = 312; y <= 556; y += 15.5) {
      el('line', { x1: 663, y1: y, x2: 701, y2: y, stroke: '#000', 'stroke-width': 0.8, opacity: 0.65 }, reactorGroup);
    }

    const coreSphere = (P.coreSphere = g(reactorGroup));
    el('circle', { cx: CORE_X, cy: CORE_Y, r: 34, fill: '#020e1a', stroke: 'currentColor', 'stroke-width': 2.6 }, coreSphere);
    el('circle', { cx: CORE_X, cy: CORE_Y, r: 17, fill: 'var(--c4)', opacity: 0.86 }, coreSphere);
    el('circle', { cx: CORE_X, cy: CORE_Y, r: 7, fill: 'var(--c5)' }, coreSphere);

    /* Constrictor Coil Ring centered at (CORE_X, CORE_Y) — outer spins Z 24 s, inner counter-spins 17 s */
    const coilRingWrap = (P.coilRingWrap = g(reactorGroup, { transform: `translate(${CORE_X} ${CORE_Y})` }));
    const coilRingSpin = (P.coilRingSpin = g(coilRingWrap));
    coilRingSpin.style.transformOrigin = '50% 50%';
    el('circle', { cx: 0, cy: 0, r: 54, fill: 'transparent' }, coilRingSpin);
    for (let k = 0; k < 4; k++) {
      const a0 = k * (Math.PI / 2) + 0.2;
      const a1 = (k + 1) * (Math.PI / 2) - 0.2;
      const x0 = (49 * Math.cos(a0)).toFixed(2), y0 = (49 * Math.sin(a0)).toFixed(2);
      const x1 = (49 * Math.cos(a1)).toFixed(2), y1 = (49 * Math.sin(a1)).toFixed(2);
      el('path', {
        d: `M${x0} ${y0} A49 49 0 0 1 ${x1} ${y1}`,
        fill: 'none', stroke: 'currentColor', 'stroke-width': 3.6,
      }, coilRingSpin);
    }
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      el('line', {
        x1: (36 * Math.cos(a)).toFixed(2), y1: (36 * Math.sin(a)).toFixed(2),
        x2: (46 * Math.cos(a)).toFixed(2), y2: (46 * Math.sin(a)).toFixed(2),
        stroke: 'var(--c5)', 'stroke-width': k % 3 === 0 ? 1.8 : 1.0,
      }, coilRingSpin);
    }
    [[49, 0], [-49, 0], [0, 49], [0, -49]].forEach(([nx, ny]) => {
      el('circle', { cx: nx, cy: ny, r: 3.0, fill: 'var(--c5)' }, coilRingSpin);
    });

    const coilRingInner = (P.coilRingInner = g(coilRingWrap));
    coilRingInner.style.transformOrigin = '50% 50%';
    el('circle', { cx: 0, cy: 0, r: 34, fill: 'transparent' }, coilRingInner);
    el('circle', { cx: 0, cy: 0, r: 29, fill: 'none', stroke: 'var(--c4)', 'stroke-width': 1.8, 'stroke-dasharray': '10 6' }, coilRingInner);
    el('path', { d: LCARS.sector(0, 0, 18, 32, -0.35, 0.35), fill: 'var(--c5)', opacity: 0.24 }, coilRingInner);
    el('path', { d: LCARS.sector(0, 0, 18, 32, Math.PI - 0.35, Math.PI + 0.35), fill: 'var(--c5)', opacity: 0.24 }, coilRingInner);

    /* Eight flanking constrictor coil pairs */
    const coilsGroup = (P.coilsGroup = g(interior, { class: 'eng-sys' }));
    P.coilPairs = [];
    COIL_YS.forEach((cy, idx) => {
      const pairG = g(coilsGroup);
      const left = el('rect', { x: 640, y: cy - 6.5, width: 21, height: 13, fill: 'var(--c1)', stroke: 'currentColor', 'stroke-width': 1.3 }, pairG);
      const right = el('rect', { x: 703, y: cy - 6.5, width: 21, height: 13, fill: 'var(--c1)', stroke: 'currentColor', 'stroke-width': 1.3 }, pairG);
      const bridge = el('rect', { x: 661, y: cy - 3, width: 42, height: 6, fill: 'var(--c0)', stroke: 'currentColor', 'stroke-width': 0.8 }, pairG);
      el('line', { x1: 647, y1: cy - 6.5, x2: 647, y2: cy + 6.5, stroke: '#000', 'stroke-width': 0.8 }, pairG);
      el('line', { x1: 654, y1: cy - 6.5, x2: 654, y2: cy + 6.5, stroke: '#000', 'stroke-width': 0.8 }, pairG);
      el('line', { x1: 710, y1: cy - 6.5, x2: 710, y2: cy + 6.5, stroke: '#000', 'stroke-width': 0.8 }, pairG);
      el('line', { x1: 717, y1: cy - 6.5, x2: 717, y2: cy + 6.5, stroke: '#000', 'stroke-width': 0.8 }, pairG);
      const pipL = el('rect', { x: 632, y: cy - 2, width: 4, height: 4, fill: 'var(--g3)' }, pairG);
      const pipR = el('rect', { x: 728, y: cy - 2, width: 4, height: 4, fill: 'var(--g3)' }, pairG);
      P.coilPairs.push({ g: pairG, left, right, bridge, pipL, pipR, idx });
    });

    /* Cutaway telemetry diagnostic scan veil inside hull clip */
    const scanBeam = (P.scanBeam = g(interior));
    el('rect', { x: 266, y: 260, width: 66, height: 344, fill: 'url(#engScanGrad)' }, scanBeam);
    el('line', { x1: 329, y1: 260, x2: 329, y2: 604, stroke: 'var(--c5)', 'stroke-width': 1.6, opacity: 0.78 }, scanBeam);

    /* ---------- 9. Plasma Conduits + Continuous Flows + Power Surges ---------- */
    const conduitsGroup = (P.conduitsGroup = g(root, { class: 'eng-sys' }));
    P.conduitRunGroups = [];
    P.idleFlowPaths = [];
    P.surgePaths = [];

    const targetMap = {
      nacelleFwd: P.nacelleFwdBlock,
      nacelleAft: P.nacelleAftBlock,
      lifeAft:    P.lifeAftBlock,
      shields:    P.shieldsG,
      phasers:    P.phasersG,
      lifeFwd:    P.lifeFwdBlock,
    };

    CONDUIT_DEFS.forEach((cd) => {
      const runG = g(conduitsGroup);
      el('path', { d: cd.d, fill: 'none', stroke: '#03080f', 'stroke-width': 7.8, 'stroke-linejoin': 'miter' }, runG);
      const mainPath = el('path', { d: cd.d, fill: 'none', stroke: 'currentColor', 'stroke-width': 3.0, 'stroke-linejoin': 'miter' }, runG);
      P.conduitCoolantPaths.push(mainPath);
      P.conduitRunGroups.push(runG);

      /* Continuous idle plasma dash flow (different periods 2.2..5.1 s) */
      const flowPath = el('path', {
        d: cd.d,
        fill: 'none',
        stroke: 'var(--c5)',
        'stroke-width': 2.6,
        'stroke-linecap': 'round',
        'stroke-dasharray': '18 42',
        opacity: 0.95,
        class: 'eng-flow-path',
      }, conduitsGroup);
      P.idleFlowPaths.push({ path: flowPath, period: cd.period, dashCycle: 60, dir: cd.dir });

      /* Set-piece & recurring power surge bright pulse */
      const surgePath = el('path', {
        d: cd.d,
        fill: 'none',
        stroke: 'var(--c5)',
        'stroke-width': 5.2,
        'stroke-linecap': 'round',
        opacity: 0,
        class: 'eng-surge-path',
      }, conduitsGroup);
      P.surgePaths.push({ path: surgePath, target: targetMap[cd.target] });
    });

    /* Two continuous idle coolant flow loops (different periods 3.7 s & 5.5 s) */
    [
      { d: coolLoopFwdD, period: 3.7, dir: 1 },
      { d: 'M742 308 H802 L814 320 V372 L802 384 H742', period: 5.5, dir: -1 },
    ].forEach((cl) => {
      const fp = el('path', {
        d: cl.d,
        fill: 'none',
        stroke: 'var(--c4)',
        'stroke-width': 2.0,
        'stroke-linecap': 'round',
        'stroke-dasharray': '14 36',
        opacity: 0.88,
        class: 'eng-flow-path',
      }, coolantGroup);
      P.idleFlowPaths.push({ path: fp, period: cl.period, dashCycle: 50, dir: cl.dir });
    });

    const flangesG = (P.flangesG = g(conduitsGroup));
    [[768, 424], [838, 354], [838, 442], [948, 332], [790, 456], [832, 498], [568, 424], [528, 384], [566, 448]].forEach(([fx, fy]) => {
      el('circle', { cx: fx, cy: fy, r: 4.8, fill: '#03080f', stroke: 'currentColor', 'stroke-width': 1.3 }, flangesG);
    });

    /* ---------- 10. ONE Concentrated Orange Fault Region (BH-06 / Stbd Plasma Manifold) ---------- */
    const faultZone = (P.faultZone = g(root));
    el('rect', { x: 786, y: 414, width: 76, height: 56, fill: 'var(--o1)', 'fill-opacity': 0.16 }, faultZone);
    for (let h = 0; h < 6; h++) {
      const hx = 792 + h * 11;
      el('line', {
        x1: hx, y1: 468,
        x2: Math.min(860, hx + 18), y2: Math.max(416, 468 - 18),
        stroke: 'var(--o3)', 'stroke-width': 0.8, opacity: 0.48,
      }, faultZone);
    }
    const fbr = (x, y, sx, sy) => el('path', {
      d: `M${x} ${y + sy * 12}V${y}H${x + sx * 12}`,
      fill: 'none', stroke: 'var(--o2)', 'stroke-width': 2.2,
    }, faultZone);
    fbr(786, 414, 1, 1); fbr(862, 414, -1, 1); fbr(786, 470, 1, -1); fbr(862, 470, -1, -1);
    el('circle', { cx: 824, cy: 442, r: 15, fill: 'none', stroke: 'var(--o3)', 'stroke-width': 1.2, 'stroke-dasharray': '5 3' }, faultZone);
    el('circle', { cx: 824, cy: 442, r: 6, fill: 'none', stroke: 'var(--o2)', 'stroke-width': 1.3 }, faultZone);
    el('circle', { cx: 824, cy: 442, r: 2.2, fill: 'var(--o4)' }, faultZone);
    P.calloutPaths.push(el('path', { d: 'M862 458 H892 V514', fill: 'none', stroke: 'var(--o2)', 'stroke-width': 1.3 }, faultZone));
    el('rect', { x: 882, y: 514, width: 164, height: 36, fill: '#080404' }, faultZone);
    el('rect', { x: 882, y: 514, width: 5, height: 36, fill: 'var(--o2)' }, faultZone);
    el('path', { d: 'M882 514 H1046 V550 H882', fill: 'none', stroke: 'var(--o2)', 'stroke-width': 1.2 }, faultZone);
    P.calloutTexts.push(
      text(faultZone, 895, 529, 'FLT-04 // REG VALVE B', { fill: 'var(--o4)', size: 11, weight: 600, ls: '.04em' }),
      text(faultZone, 895, 543, 'THERMAL DRIFT +4.8 %', { fill: 'var(--o3)', size: 10, weight: 400 })
    );

    /* ---------- 11. Engineering Callouts & Leaders ---------- */
    const calloutsG = g(root);
    const addCallout = (pathD, tx, ty, label, anchor) => {
      P.calloutPaths.push(el('path', { d: pathD, fill: 'none', stroke: 'var(--g4)', 'stroke-width': 0.9 }, calloutsG));
      P.calloutTexts.push(text(calloutsG, tx, ty, label, { anchor: anchor || 'start', fill: 'var(--g5)', size: 9.5, weight: 500, ls: '.05em' }));
    };
    addCallout('M856 260 L842 254 H818', 814, 257, 'PYLON A', 'end');
    addCallout('M976 260 L994 254 H1022', 1026, 257, 'PYLON B', 'start');
    addCallout('M1068 352 H1098', 1102, 355, 'EPS', 'start');
    addCallout('M1066 496 H1098', 1102, 499, 'SIF', 'start');

    P.outwardFilled = [
      P.shieldsG,
      P.lifeFwdBlock,
      P.fuelGroup,
      P.phasersG,
      P.coolantEquip,
      P.chamberShell,
      P.coreSphere,
      P.flangesG,
      P.epsNodes,
      P.lifeAftBlock,
      P.nacCoilsG,
      P.nacelleFwdBlock,
      P.nacelleAftBlock,
      P.faultZone,
    ];
    P.allFilled = [
      P.hullFill,
      nacBack,
      P.hullMicro,
      P.decksFillG,
      P.coilRingWrap,
      ...P.coreBands,
      ...P.coilPairs.map((c) => c.g),
      ...P.outwardFilled,
    ];

    return {
      coolant: [coolantGroup],
      reactor: [reactorGroup],
      coils: [coilsGroup, nacelleG],
      conduits: [conduitsGroup],
      eps: [epsGroup],
      shields: [shieldsG],
      phasers: [phasersG],
      lifeSupport: [lifeG],
    };
  }

  /* ---------- panel 4: slim system-cascade & bus telemetry strip under cutaway ---------- */
  function buildCascadeStrip(layer, P, bindMap) {
    const { el, g, text, panel, gaugeH, trackBar, lights, FMT } = LCARS;

    /* Strictly y 660..856 so x 240..413 stays cleanly above shell build label at y 864..888 */
    const pCascade = panel(layer, 240, 660, 892, 196, {
      title: 'SYSTEM CASCADE & BUS TELEMETRY',
      tag: 'EPS-A',
      corner: 'tr',
      tone: 'gray',
      bar: 22,
      stem: 10,
    });
    P.pCascade = pCascade;
    P.pCascadeChrome = pCascade.g.children[1];

    const body = (P.cascadeContent = g(pCascade.g));

    const busSpecs = [
      ['INJ RATIO', '1:1.00'],
      ['MAG FIELD', '4.28 T'],
      ['EPS LOAD',  '78.4 %'],
      ['HULL SIF',  '99.1 %'],
    ];
    P.busVals = [];
    busSpecs.forEach(([k, v], i) => {
      const y = 708 + i * 21;
      text(body, 252, y, k, { fill: 'var(--g4)', size: 11.5, weight: 500 });
      P.busVals.push(text(body, 438, y, v, { anchor: 'end', fill: 'var(--c4)', size: 13.5, weight: 500 }));
      el('line', { x1: 252, y1: y + 5, x2: 438, y2: y + 5, stroke: 'var(--g1)', 'stroke-width': 0.8 }, body);
    });

    P.dashEls = [];
    for (let i = 0; i < 3; i++) {
      const dy = 794 + i * 9.5;
      el('rect', { x: 252, y: dy, width: 186, height: 3.5, fill: 'var(--g1)' }, body);
      P.dashEls.push(el('rect', { x: 252, y: dy, width: 186, height: 3.5, fill: i === 1 ? 'var(--c4)' : 'var(--c2)' }, body));
    }
    LCARS.core.ambient.dashbar(P.dashEls, [7, 29]);

    const ltLeft = lights(body, 256, 838, 12, { fill: 'var(--g6)', pitch: 13, r: 2.8 });
    LCARS.core.ambient.lights([...ltLeft.children], [13, 42]);

    el('line', { x1: 452, y1: 694, x2: 452, y2: 846, stroke: 'var(--g2)', 'stroke-width': 1 }, body);

    P.gaugeH0 = gaugeH(body, 464, 695, 306, { label: 'PLASMA', fill: 'var(--c3)', value: 0.68 });
    P.gaugeH1 = gaugeH(body, 464, 731, 306, { label: 'COOLANT', fill: 'var(--c4)', value: 0.54 });
    P.track0 = trackBar(body, 464, 767, 306, { label: 'INJ SYNC', col: 'var(--g3)' });

    el('line', { x1: 464, y1: 803, x2: 770, y2: 803, stroke: 'var(--g2)', 'stroke-width': 0.8 }, body);
    P.mx = LCARS.core.matrix(body, {
      x: 464, y: 820, rows: 2, cols: [0, 78, 158, 238], pitch: 17, size: 11.5,
      gen: (c) => (c === 0 ? FMT.code() : c === 1 ? FMT.pair() : c === 2 ? FMT.dec() : FMT.ratio()),
      color: (c) => (c === 2 ? 'var(--c3)' : 'var(--g5)'),
    });

    el('line', { x1: 782, y1: 694, x2: 782, y2: 846, stroke: 'var(--g2)', 'stroke-width': 1 }, body);

    const edges = [
      [852, 718, 868, 718],
      [926, 718, 944, 711],
      [926, 718, 944, 742],
      [1002, 742, 1020, 742],
      [1048, 753, 1048, 782],
      [926, 718, 972, 782],
      [823, 729, 823, 793],
      [823, 793, 1020, 793],
    ];
    edges.forEach(([x1, y1, x2, y2]) => {
      el('line', { x1, y1, x2, y2, stroke: 'var(--g3)', 'stroke-width': 1.3 }, body);
    });

    const topoNodes = [
      { id: 'coolant',     lab: 'COOL', x: 794,  y: 707 },
      { id: 'reactor',     lab: 'REAC', x: 868,  y: 707 },
      { id: 'coils',       lab: 'COIL', x: 944,  y: 700 },
      { id: 'conduits',    lab: 'COND', x: 944,  y: 731 },
      { id: 'eps',         lab: 'EPS',  x: 1020, y: 731 },
      { id: 'shields',     lab: 'SHLD', x: 868,  y: 782 },
      { id: 'phasers',     lab: 'PHAS', x: 944,  y: 782 },
      { id: 'lifeSupport', lab: 'LIFE', x: 1020, y: 782 },
    ];
    topoNodes.forEach((n) => {
      const ng = g(body, { class: 'eng-sys' });
      el('rect', { x: n.x, y: n.y, width: 58, height: 22, fill: '#060c14' }, ng);
      el('rect', { x: n.x, y: n.y, width: 5, height: 22, fill: 'currentColor' }, ng);
      el('rect', { x: n.x, y: n.y + 21, width: 58, height: 1.2, fill: 'currentColor', opacity: 0.65 }, ng);
      text(ng, n.x + 32, n.y + 15, n.lab, { anchor: 'middle', fill: 'currentColor', size: 11.5, weight: 600 });
      bindMap[n.id].push(ng);
    });

    el('line', { x1: 794, y1: 816, x2: 1106, y2: 816, stroke: 'var(--g2)', 'stroke-width': 0.8 }, body);
    text(body, 796, 839, 'COIL PAIR', { fill: 'var(--g4)', size: 11, weight: 500 });
    P.coilIdxTxt = text(body, 902, 839, '01 / 08', { anchor: 'end', fill: 'var(--c4)', size: 14, weight: 600 });
    text(body, 926, 839, 'FUEL BANK', { fill: 'var(--g4)', size: 11, weight: 500 });
    P.fuelMean = text(body, 1054, 839, '75.0 %', { anchor: 'end', fill: 'var(--c4)', size: 14, weight: 600 });
    P.surgeInd = el('rect', { x: 1068, y: 829, width: 38, height: 10, fill: 'var(--c2)' }, body);
    text(body, 1087, 837.5, 'SURGE', { anchor: 'middle', fill: '#000', size: 8, weight: 600 });
  }

  /* ---------- panels 2, 3a, 3b: diagnostics, core metrics & neural sequence task ---------- */
  function buildRightPanels(layer, P) {
    const { el, g, text, block, panel, gaugeV, lights, R } = LCARS;

    /* Panel 2: DIAGNOSTICS */
    const pDiag = panel(layer, 1148, 168, 648, 320, {
      title: 'LEVEL-3 DIAGNOSTIC SEQUENCE',
      tag: 'LVL-3',
      corner: 'tr',
      tone: 'cyan',
      bar: 22,
      stem: 10,
    });
    P.pDiag = pDiag;
    P.pDiagChrome = pDiag.g.children[1];

    const diagTop = (P.diagTop = g(pDiag.g));
    P.diagStatus = text(diagTop, 1656, 214, 'STANDBY', { anchor: 'end', fill: 'var(--g5)', size: 13.5, weight: 600, ls: '.06em' });
    P.diagBtn = block(diagTop, 1666, 198, 110, 22, {
      label: 'RUN DIAG', size: 13, btn: true, id: 'eng:diag:run', fill: 'var(--c2)', color: 'var(--c5)', dot: true,
    });

    text(diagTop, 1158, 224, 'ID', { fill: 'var(--g4)', size: 9.5, weight: 500 });
    text(diagTop, 1186, 224, 'SUBSYSTEM', { fill: 'var(--g4)', size: 9.5, weight: 500 });
    text(diagTop, 1456, 224, 'LVL', { fill: 'var(--g4)', size: 9.5, weight: 500 });
    text(diagTop, 1540, 224, 'NODE', { fill: 'var(--g4)', size: 9.5, weight: 500 });
    text(diagTop, 1648, 224, 'LOAD', { anchor: 'end', fill: 'var(--g4)', size: 9.5, weight: 500 });
    text(diagTop, 1774, 224, 'STATE', { anchor: 'end', fill: 'var(--g4)', size: 9.5, weight: 500 });
    el('line', { x1: 1156, y1: 228, x2: 1776, y2: 228, stroke: 'var(--g2)', 'stroke-width': 0.8 }, diagTop);

    P.diagRows = [];
    const diagListG = g(pDiag.g);
    DIAG_ROWS.forEach((d, i) => {
      const y = 231 + i * 18.8;
      const rg = g(diagListG, { class: 'eng-drow' });
      el('rect', { x: 1156, y, width: 620, height: 16.8, fill: i % 2 ? '#050a11' : '#03060a', class: 'eng-dbg' }, rg);
      const dot = el('rect', { x: 1158, y: y + 3.8, width: 3.2, height: 9, fill: 'var(--c2)' }, rg);
      text(rg, 1166, y + 12.2, String(i + 1).padStart(2, '0'), { fill: 'var(--g4)', size: 10.5, weight: 500 });
      text(rg, 1186, y + 12.2, d.name, { fill: 'var(--g5)', size: 12.5, weight: 400 });
      text(rg, 1456, y + 12.2, 'L' + d.lvl, { fill: 'var(--g4)', size: 10.5, weight: 500 });
      for (let p = 0; p < 3; p++) {
        el('rect', { x: 1478 + p * 7.5, y: y + 5.2, width: 4.5, height: 6.2, fill: p < d.lvl ? 'var(--c3)' : 'var(--g1)' }, rg);
      }
      text(rg, 1540, y + 12.2, d.code, { fill: 'var(--g4)', size: 10.5, weight: 400 });
      const valTxt = text(rg, 1648, y + 12.2, R.range(84, 99.6).toFixed(1) + '%', { anchor: 'end', fill: 'var(--c4)', size: 11, weight: 400 });
      const badgeRect = el('rect', { x: 1662, y: y + 0.8, width: 112, height: 15.2, fill: 'var(--c2)' }, rg);
      const badgeLabel = text(rg, 1766, y + 11.8, 'NOMINAL', { anchor: 'end', fill: 'var(--c5)', size: 11, weight: 600, ls: '.04em' });
      badgeLabel.fitWidth = 98;
      P.diagRows.push({ el: rg, dot, valTxt, badgeRect, badgeLabel });
    });

    const diagFoot = (P.diagFoot = g(pDiag.g));
    el('line', { x1: 1156, y1: 458, x2: 1776, y2: 458, stroke: 'var(--g2)', 'stroke-width': 0.8 }, diagFoot);
    text(diagFoot, 1158, 469, 'DIAGNOSTIC PROGRESS', { fill: 'var(--g4)', size: 9.5, weight: 500, ls: '.05em' });
    P.diagPct = text(diagFoot, 1774, 469, '00% // STANDBY', { anchor: 'end', fill: 'var(--c4)', size: 11, weight: 500 });
    el('rect', { x: 1158, y: 472, width: 615, height: 5.5, fill: '#060c14' }, diagFoot);
    P.diagFill = el('rect', { x: 1158, y: 472, width: 0, height: 5.5, fill: 'var(--c3)' }, diagFoot);
    for (let t = 0; t <= 36; t++) {
      const tx = 1158 + (t * 615) / 36;
      el('line', { x1: tx, y1: 478, x2: tx, y2: t % 6 === 0 ? 484 : 481, stroke: t % 6 === 0 ? 'var(--g4)' : 'var(--g3)', 'stroke-width': 0.8 }, diagFoot);
    }

    /* Panel 3a: CORE METRICS */
    const pMetrics = panel(layer, 1148, 504, 308, 384, {
      title: 'CORE METRICS',
      tag: 'M/ARA',
      corner: 'tl',
      tone: 'gray',
      bar: 22,
      stem: 10,
    });
    P.pMetrics = pMetrics;
    P.pMetricsChrome = pMetrics.g.children[1];

    const gaugesVGroup = (P.gaugesVGroup = g(pMetrics.g));
    const gSpecs = [
      { x: 1170, label: 'M/ARA OUT', val: 0.72 },
      { x: 1266, label: 'COIL FLUX', val: 0.58 },
      { x: 1362, label: 'COOL TEMP', val: 0.44 },
    ];
    P.gaugeSpecs = gSpecs;
    P.gaugesV = gSpecs.map((s) => {
      const gv = gaugeV(gaugesVGroup, s.x, 572, 244, { value: s.val });
      const ny = 572 + (1 - s.val) * 244;
      const needle = el('path', {
        d: `M${s.x + 8} ${ny} L${s.x + 17} ${ny - 3.5} V${ny + 3.5} Z`,
        fill: 'var(--c5)',
      }, gaugesVGroup);
      const jitterDurs = [R.range(420, 950), R.range(520, 1200), R.range(380, 880), R.range(600, 1400), R.range(480, 1100)];
      LCARS.amb.add(needle, ['translateY(-4px)', 'translateY(2px)', 'translateY(-1px)', 'translateY(4px)', 'translateY(0px)'], jitterDurs, 'transform');
      text(gaugesVGroup, s.x + 42, 868, s.label, { anchor: 'middle', fill: 'var(--g5)', size: 11.5, weight: 500, ls: '.04em' });
      return gv;
    });

    /* Panel 3b: NEURAL SEQUENCE TASK */
    const pMem = panel(layer, 1472, 504, 324, 384, {
      title: 'NEURAL SEQ TASK',
      tag: 'CAL-4X4',
      corner: 'tr',
      tone: 'dim',
      bar: 22,
      stem: 10,
    });
    P.pMem = pMem;
    P.pMemChrome = pMem.g.children[1];

    const memPanel = (P.memPanel = g(pMem.g));
    el('rect', { x: 1480, y: 540, width: 82, height: 28, fill: 'var(--g1)' }, memPanel);
    el('rect', { x: 1480, y: 540, width: 4, height: 28, fill: 'var(--c3)' }, memPanel);
    P.memRound = text(memPanel, 1524, 559, 'RND 01', { anchor: 'middle', fill: 'var(--c4)', size: 14, weight: 500 });

    el('rect', { x: 1568, y: 540, width: 92, height: 28, fill: 'var(--g1)' }, memPanel);
    el('rect', { x: 1568, y: 540, width: 4, height: 28, fill: 'var(--g3)' }, memPanel);
    P.memScore = text(memPanel, 1617, 559, 'SCR 000', { anchor: 'middle', fill: 'var(--g5)', size: 14, weight: 500 });

    P.memRestart = block(memPanel, 1668, 540, 108, 28, {
      label: 'RESTART', size: 14, btn: true, id: 'eng:mem:restart', fill: 'var(--g3)', color: '#000', dot: true,
    });

    P.tiles = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const idx = r * 4 + c;
        const tx = 1480 + c * 75.5;
        const ty = 582 + r * 66;
        const tile = block(memPanel, tx, ty, 69.5, 58, {
          label: TILE_LABELS[idx],
          size: 16,
          btn: true,
          id: 'eng:mem:' + idx,
          fill: '#070d15',
          color: 'var(--g5)',
          align: 'end',
          inset: 8,
        });
        tile.classList.add('eng-tile');
        tile.rect.setAttribute('class', 'eng-tbg');
        tile.setAttribute('aria-label', `Memory pad ${TILE_LABELS[idx]}`);
        text(tile, tx + 7, ty + 16, String(idx + 1).padStart(2, '0'), { fill: 'var(--g4)', size: 10, weight: 400 });
        tile.bar = el('rect', { x: tx + 6, y: ty + 48, width: 57.5, height: 3.5, fill: 'var(--g2)' }, tile);
        P.tiles.push(tile);
      }
    }

    P.memStatus = text(memPanel, 1776, 860, 'READY', { anchor: 'end', fill: 'var(--g5)', size: 12, weight: 600, ls: '.05em' });
    P.memFoot = text(memPanel, 1480, 860, 'SEQ LEN 02 // KEYBOARD OPERABLE', { fill: 'var(--g4)', size: 10, weight: 400, ls: '.04em' });
    const ltRight = lights(memPanel, 1690, 874, 7, { fill: 'var(--g6)', pitch: 12, r: 2.5 });
    LCARS.core.ambient.lights([...ltRight.children], [13, 42]);
  }

  /* ---------- helpers for enter() reset ---------- */
  function hideForDraw(paths) {
    paths.forEach((p) => {
      if (!p || !p.setAttribute) return;
      if (LCARS.REDUCED) {
        p.style.strokeDasharray = '';
        p.style.strokeDashoffset = '';
        p.style.opacity = '';
        return;
      }
      p.setAttribute('pathLength', '1');
      p.style.strokeDasharray = '1 2';
      p.style.strokeDashoffset = '1';
      p.style.opacity = '0';
    });
  }

  function revealForDraw(paths) {
    paths.forEach((p) => { if (p) p.style.opacity = ''; });
  }

  /* ---------- module definition ---------- */
  const mod = {
    id: 'engcon',
    label: 'Engineering',
    title: 'Main Engineering',
    frame: 'standard',

    build(layer) {
      injectStyle();
      const P = state.parts;
      state.layer = layer;
      const sys = (state.sys = LCARS.core.systems(SYS_DEFS));

      const bindMap = buildHeroCutaway(layer, P);
      buildCascadeStrip(layer, P, bindMap);
      buildRightPanels(layer, P);

      state.msd = LCARS.core.bindMsd(sys, bindMap);
      sys.on(() => {
        if (!state.diagComplete) paintAllDiagRows();
      });

      const activate = (id) => {
        if (!id || !id.startsWith('eng:')) return;
        const parts = id.split(':');
        if (parts[1] === 'diag' && parts[2] === 'run') {
          startDiagnostic();
        } else if (parts[1] === 'mem') {
          if (parts[2] === 'restart') resetMemory(false);
          else handleTilePress(Number(parts[2]));
        }
      };
      layer.addEventListener('click', (e) => {
        const b = e.target.closest('.btn');
        if (b) { LCARS.flick(b); activate(b.getAttribute('data-id')); }
      });
      layer.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const b = e.target.closest('.btn');
        if (b) { e.preventDefault(); LCARS.flick(b); activate(b.getAttribute('data-id')); }
      });

      state.built = true;
      paintAllDiagRows();
      stepCoils();
      if (state.alerting) applyAlertState();
    },

    enter(ctx) {
      const sc = ctx.sc;
      const P = state.parts;
      const core = LCARS.core;
      const M = LCARS.motion;
      const R = LCARS.R;

      state.activeSc = sc;
      state.diagRunning = false;
      state.diagComplete = false;
      state.diagGen++;
      resetMemory(true);

      /* -------- Reset everything to opening state (replays cleanly on every visit) -------- */
      core.prepare([P.pHero.g], { dx: -160 });
      core.prepare([P.pDiag.g], { dx: 120 });
      core.prepare([P.pMetrics.g, P.pMem.g], { dy: 70 });
      core.prepare([P.pCascade.g], { dy: 50 });

      core.prepare([P.heroHud], { dx: -28 });
      core.prepare([P.cascadeContent], { dy: 24 });
      core.prepare([P.diagTop, P.diagFoot], { dx: 24 });
      core.prepare(P.diagRows.map((r) => r.el), { dx: 36 });
      core.prepare([P.gaugesVGroup], { dy: 22 });
      core.prepare([P.memPanel], { dy: 22 });
      core.prepare(P.calloutTexts, { dy: 6 });

      hideForDraw(P.hullDrawPaths);
      hideForDraw(P.deckBulkheadPaths);
      hideForDraw(P.conduitCoolantPaths);
      hideForDraw(P.calloutPaths);

      P.allFilled.forEach((n) => {
        n.style.transition = 'none';
        n.style.opacity = '0';
        n.style.filter = '';
      });
      P.conduitRunGroups.forEach((n) => { n.style.opacity = '0'; n.style.filter = ''; });
      P.idleFlowPaths.forEach(({ path }) => { path.style.opacity = '0'; });
      P.surgePaths.forEach(({ path }) => { path.style.opacity = '0'; });
      P.reactorGlow.style.opacity = '0';
      P.pulseTop.style.opacity = '0';
      P.pulseBot.style.opacity = '0';
      P.nacelleHotPair.style.opacity = '0';
      P.scanBeam.style.opacity = '0';

      if (P.heroBox && P.heroBox.box) {
        P.heroBox.box.style.transform = LCARS.REDUCED
          ? ''
          : 'translate3d(0px, 0px, 0px) rotateX(24deg) rotateY(-26deg) rotateZ(-2.5deg) scale(0.76)';
      }

      for (let i = 0; i < 8; i++) updateFuelCell(i, 0);
      P.gaugesV.forEach((gv) => gv.set(0.02, true));

      /* -------- BEAT 1 (0 to 1.5 s): Panel frames slide in with uneven delays + bar flicker -------- */
      const panelDrops = [
        [20,  P.pHero.g,    P.pHeroChrome],
        [140, P.pDiag.g,    P.pDiagChrome],
        [320, P.pMetrics.g, P.pMetricsChrome],
        [460, P.pMem.g,     P.pMemChrome],
        [620, P.pCascade.g, P.pCascadeChrome],
      ];
      panelDrops.forEach(([t, pg, chrome]) => {
        sc.after(t, () => {
          core.release(pg);
          sc.after(640, () => chrome && core.flick(chrome, 2));
        });
      });

      /* -------- BEAT 2 (0.8 to 3.5 s): Cutaway 3D perspective sweep + LCARS.motion.draw -------- */
      sc.after(800, () => {
        core.release(P.heroHud);
        if (P.heroBox && P.heroBox.box) {
          M.tilt(
            P.heroBox.box,
            { rx: 24, ry: -26, rz: -2.5, s: 0.76 },
            { rx: -9, ry: 15, rz: 1.5, s: 0.94 },
            { ms: 3650, ease: 'cubic-bezier(.28,.08,.22,1)', sc }
          );
        }
        revealForDraw(P.hullDrawPaths);
        M.draw(P.hullDrawPaths, { dur: [1200, 1400], stagger: [0, 180], order: 'sequence', sc });
      });

      sc.after(1350, () => {
        revealForDraw(P.deckBulkheadPaths);
        M.draw(P.deckBulkheadPaths, { dur: [550, 950], stagger: [0, 620], order: 'center', sc });
      });

      sc.after(1750, () => {
        P.conduitRunGroups.forEach((n) => { n.style.opacity = ''; });
        revealForDraw(P.conduitCoolantPaths);
        M.draw(P.conduitCoolantPaths, { dur: [600, 1200], stagger: [0, 520], order: 'random', sc });
      });

      sc.after(2550, () => {
        revealForDraw(P.calloutPaths);
        M.draw(P.calloutPaths, { dur: [450, 780], stagger: [0, 380], order: 'sequence', sc });
        P.calloutTexts.forEach((t, i) => sc.after(i * 45, () => core.release(t)));
      });

      /* -------- BEAT 3 (2.5 to 5.5 s): Ghosted fills ignite from reactor outward + scan sweep -------- */
      sc.after(2500, () => {
        M.ghost(P.allFilled, { opacity: 0.16 });
        M.ghost(P.conduitRunGroups, { opacity: 0.22 });
      });

      sc.after(2750, () => {
        M.ignite(P.hullFill, { flare: 1.6, ms: 440, sc });
        M.ignite(P.decksFillG, { flare: 1.7, ms: 440, sc });
        M.ignite(P.hullMicro, { flare: 1.5, ms: 380, sc });
        M.powerOn(P.coreBands, { step: [85, 135], order: 'sequence', ghost: false, flare: 2.4, ms: 480, sc });
      });

      /* Opening cutaway diagnostic scan pass */
      sc.after(3150, () => {
        if (LCARS.REDUCED) return;
        P.scanBeam.style.opacity = '1';
        const anim = P.scanBeam.animate(
          [{ transform: 'translateX(0px)' }, { transform: 'translateX(790px)' }],
          { duration: 2400, easing: 'ease-in-out' }
        );
        M.own(anim, sc);
        anim.addEventListener('finish', () => { P.scanBeam.style.opacity = '0'; });
      });

      sc.after(3550, () => {
        M.ignite(P.coilRingWrap, { flare: 2.6, ms: 580, sc });
        P.reactorGlow.style.opacity = '0.9';
        M.ignite(P.reactorGlow, { flare: 2.4, ms: 540, sc });
        M.powerOn(P.coilPairs.map((c) => c.g), { step: [55, 95], order: 'center', ghost: false, flare: 2.1, ms: 440, sc });
      });

      sc.after(3950, () => {
        M.powerOn(P.outwardFilled, { step: [65, 120], order: 'center', ghost: false, flare: 2.1, ms: 480, sc });
      });

      sc.after(4350, () => {
        M.powerOn(P.conduitRunGroups, { step: [120, 190], order: 'sequence', ghost: false, flare: 2.2, ms: 460, sc });
        state.msd.powerUp(sc, 160);
      });

      /* -------- BEAT 4 (4.5 to 8.4 s): Set Piece — 3D Hero Settle, Power Surge & Panels Fill In -------- */
      sc.after(4500, () => {
        if (P.heroBox && P.heroBox.box) {
          M.tilt(
            P.heroBox.box,
            { rx: -9, ry: 15, rz: 1.5, s: 0.94 },
            { rx: 0, ry: 0, rz: 0, s: 1.0 },
            { ms: 3550, ease: 'cubic-bezier(.22,0,.18,1)', sc }
          );
        }
        triggerPowerSurge(sc, true);
      });

      /* Fuel cells step on one by one */
      sc.after(5450, () => {
        for (let i = 0; i < 8; i++) {
          const idx = i;
          sc.after(idx * 175, () => {
            updateFuelCell(idx, state.fuelLevels[idx]);
            M.ignite(P.fuelCells[idx].g, { flare: 2.2, ms: 400, sc });
            updateFuelSummary();
          });
        }
      });

      /* Cascade strip, diagnostics, core metrics & neural sequence panels fill in */
      sc.after(6150, () => {
        core.release(P.cascadeContent);
        P.mx.reveal(sc);
      });

      sc.after(6750, () => {
        core.release(P.diagTop);
        P.diagRows.forEach((r, i) => sc.after(i * 68 + (i % 3) * 24, () => core.release(r.el)));
        sc.after(640, () => core.release(P.diagFoot));
      });

      sc.after(7300, () => {
        core.release(P.gaugesVGroup);
        P.gaugesV.forEach((gv, i) => {
          sc.after(i * 190, () => gv.set(P.gaugeSpecs[i].val));
        });
      });

      sc.after(7650, () => {
        core.release(P.memPanel);
        M.powerOn(P.tiles, { step: [35, 70], order: 'center', flare: 2.0, ms: 380, sc });
      });

      /* -------- IDLE CONTINUOUS MOTION (starts seamlessly at 8.1 s) -------- */
      sc.after(8100, () => {
        if (state.alerting) applyAlertState();

        /* Stately 3D parallax sway of hero box (starts at exact 0,0 via -period/2 delay) */
        if (P.heroBox && P.heroBox.box) {
          M.sway(P.heroBox.box, { rx: 3.6, ry: 6.0, period: 14, delay: -7000, sc });
        }

        /* Continuous plasma & coolant dash flows along all conduits (2.2..5.5 s periods) */
        P.idleFlowPaths.forEach(({ path, period, dashCycle, dir }) => {
          path.style.opacity = '0.95';
          if (LCARS.REDUCED) return;
          const anim = path.animate(
            [{ strokeDashoffset: 0 }, { strokeDashoffset: dir * dashCycle }],
            { duration: period * 1000, iterations: Infinity, easing: 'linear', delay: -R.range(0, period * 1000) }
          );
          M.own(anim, sc);
        });

        /* Reactor column breathes on glow layer (period 3.1 s) */
        P.reactorGlow.style.opacity = '';
        M.pulse(P.reactorGlow, { from: 0.35, to: 1, period: 3.1, sc });

        /* Dual opposing M/ARA injector plasma pulses into central chamber */
        P.pulseTop.style.opacity = '';
        P.pulseBot.style.opacity = '';
        if (!LCARS.REDUCED) {
          M.own(P.pulseTop.animate(
            [{ transform: 'translateY(0px)', opacity: 0.95 }, { transform: 'translateY(112px)', opacity: 0.15 }],
            { duration: 2300, iterations: Infinity, easing: 'ease-in' }
          ), sc);
          M.own(P.pulseBot.animate(
            [{ transform: 'translateY(0px)', opacity: 0.95 }, { transform: 'translateY(-112px)', opacity: 0.15 }],
            { duration: 2300, iterations: Infinity, easing: 'ease-in', delay: -1150 }
          ), sc);
        }

        /* Travelling hot coil pair scans along nacelle */
        P.nacelleHotPair.style.opacity = '';
        M.scan(P.nacelleHotPair, { dx: 204, period: 5.2, sc });

        /* Subtle cutaway telemetry scanner sweep */
        P.scanBeam.style.opacity = '0.72';
        M.scan(P.scanBeam, { dx: 760, period: 11.4, delay: -2800, sc });

        /* Outer coil ring turns slowly (axis Z, period 24 s) + inner counter-ring (17 s) */
        M.spin(P.coilRingSpin, { axis: 'Z', period: 24, sc });
        M.spin(P.coilRingInner, { axis: 'Z', from: 360, to: 0, period: 17, sc });
      });

      sc.after(8600, () => {
        if (!state.diagRunning) startDiagnostic();
      });
      sc.after(9400, () => {
        startMemoryRound(false);
      });

      /* Recurring power surge every 25 to 45 s in idle */
      const scheduleNextSurge = () => {
        sc.after(R.range(25000, 45000), () => {
          triggerPowerSurge(sc, true);
          scheduleNextSurge();
        });
      };
      sc.after(10000, scheduleNextSurge);

      /* Discrete stepped idle updates on unrelated periods */
      P.mx.run(sc);
      sc.every(290, stepCoils);

      sc.every(1070, () => {
        const count = R.chance(0.45) ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const i = R.int(0, state.fuelLevels.length - 1);
          const dir = R.chance(0.5) ? 1 : -1;
          state.fuelLevels[i] = Math.max(2, Math.min(10, state.fuelLevels[i] + dir));
          updateFuelCell(i);
        }
        updateFuelSummary();
      });

      sc.every(1370, () => {
        const row = R.pick(P.diagRows);
        row.valTxt.textContent = R.range(82, 99.8).toFixed(1) + '%';
      });

      sc.every(1930, () => {
        const r = R.pick(P.roomRects);
        if (r) r.setAttribute('opacity', R.pick([0.3, 0.45, 0.65, 0.82]));
      });

      sc.every(4300, () => P.gaugeH0.set(R.range(0.42, 0.88)));
      sc.every(4700, () => {
        const v = R.range(0.55, 0.92);
        P.gaugesV[0].set(v);
        P.gaugesV[0].top.textContent = String(Math.round(v * 1800));
        P.gaugesV[0].bot.textContent = String(Math.round(v * 940));
      });
      sc.every(5300, () => P.track0.drift());
      sc.every(5900, () => {
        const v = R.range(0.35, 0.84);
        P.gaugesV[1].set(v);
        P.gaugesV[1].top.textContent = String(Math.round(v * 4200));
        P.gaugesV[1].bot.textContent = String(Math.round(v * 1100));
      });
      sc.every(6100, () => P.gaugeH1.set(R.range(0.36, 0.78)));
      sc.every(7300, () => {
        const v = R.range(0.28, 0.72);
        P.gaugesV[2].set(v);
        P.gaugesV[2].top.textContent = String(Math.round(240 + v * 160));
        P.gaugesV[2].bot.textContent = String(Math.round(120 + v * 90));
      });

      sc.every(13100, () => {
        P.hdrPower.textContent = R.range(1.36, 1.54).toFixed(2) + ' TW';
        P.hdrTemp.textContent = R.range(2.74, 2.96).toFixed(2) + ' MK';
        P.hdrSync.textContent = R.range(98.6, 99.9).toFixed(1) + ' %';
        P.busVals[1].textContent = R.range(4.12, 4.44).toFixed(2) + ' T';
        P.busVals[2].textContent = R.range(72.0, 86.5).toFixed(1) + ' %';
      });

      sc.every(29000, () => {
        if (!state.diagRunning) startDiagnostic();
      });

      sc.every(47000, () => {
        P.busVals[3].textContent = R.range(98.2, 99.8).toFixed(1) + ' %';
      });

      return 10000;
    },

    exit() {
      state.diagGen++;
      state.diagRunning = false;
      state.diagComplete = false;
      state.activeSc = null;
      resetMemory(true);
      if (state.parts.heroBox && state.parts.heroBox.box) {
        state.parts.heroBox.box.style.transform = '';
      }
      if (state.parts.allFilled) {
        state.parts.allFilled.forEach((n) => {
          n.style.opacity = '';
          n.style.filter = '';
        });
      }
    },

    alert(on) {
      state.alerting = !!on;
      applyAlertState();
    },

    tasks: [
      {
        p: 0.35,
        run() {
          if (!state.built || !state.activeSc || state.diagRunning) return;
          startDiagnostic();
        },
      },
      {
        p: 0.30,
        run() {
          if (!state.built || !state.activeSc || !state.sys) return;
          const pool = ['coolant', 'reactor', 'conduits', 'coils', 'eps', 'shields', 'lifeSupport'];
          const id = LCARS.R.pick(pool);
          const upstream = id === 'coolant' || id === 'reactor' || id === 'conduits' || id === 'eps';
          const level = upstream && LCARS.R.chance(0.45) ? 'alert' : 'caution';
          const tok = (state.faultTokens[id] = (state.faultTokens[id] || 0) + 1);
          state.sys.set(id, level);
          state.activeSc.after(LCARS.R.range(15000, 40000), () => {
            if (state.faultTokens[id] !== tok || !state.sys) return;
            const restore = (id === 'shields' || id === 'phasers')
              ? (state.alerting ? 'nominal' : 'standby')
              : 'nominal';
            state.sys.set(id, restore);
          });
        },
      },
      {
        p: 0.25,
        run() {
          if (!state.built || !state.activeSc) return;
          triggerPowerSurge(state.activeSc, true);
        },
      },
      {
        p: 0.20,
        run() {
          if (!state.built || !state.activeSc) return;
          if (state.mem.phase === 'showing' || state.mem.phase === 'demo') return;
          startMemoryRound(true);
        },
      },
    ],
  };

  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(mod);
})();
