/* Spacedock Wireframe 3D Viewer module.
   Live perspective 3D orbital dock rendered on a DPR-1 canvas inside a foreignObject,
   flanked by three rotating-section hologram plates on the left and an eight-cradle
   docking control table on the right. */
(function () {
  'use strict';

  const CX = 560, CY = 200, CW = 980, CH = 640;
  const ZOOMS = [1, 2, 4, 8];
  const CRADLE_INIT = [
    { id: 'CR-01', arm: 'ARM-01A', vessel: 'SS-4108', state: 'DOCKED' },
    { id: 'CR-02', arm: 'ARM-01B', vessel: 'FV-7291', state: 'DOCKED' },
    { id: 'CR-03', arm: 'ARM-02',  vessel: 'UT-3044', state: 'ARRIVING' },
    { id: 'CR-04', arm: 'ARM-03',  vessel: 'SC-8812', state: 'DOCKED' },
    { id: 'CR-05', arm: 'ARM-04A', vessel: 'AR-5520', state: 'DOCKED' },
    { id: 'CR-06', arm: 'ARM-04B', vessel: 'NX-2194', state: 'DEPARTING' },
    { id: 'CR-07', arm: 'ARM-05',  vessel: 'CV-6407', state: 'DOCKED' },
    { id: 'CR-08', arm: 'ARM-06',  vessel: 'TR-9135', state: 'DOCKED' },
  ];
  const VESSEL_PFX = ['SS', 'FV', 'UT', 'SC', 'AR', 'NX', 'CV', 'TR', 'DV', 'KL'];
  const STATE_STYLE = {
    DOCKED:    { bar: 'var(--c3)', text: 'var(--c4)', bg: '#07131e' },
    ARRIVING:  { bar: 'var(--c5)', text: 'var(--c5)', bg: '#091b29' },
    DEPARTING: { bar: 'var(--o4)', text: 'var(--o4)', bg: '#18100c' },
    HOLD:      { bar: 'var(--o1)', text: 'var(--o3)', bg: '#1e0807' },
  };

  /* ---------- pure 3D geometry & rotation helpers ---------- */
  function rotXYZ(x, y, z, rx, ry, rz) {
    let x1 = x, y1 = y, z1 = z;
    if (rz) { const c = Math.cos(rz), s = Math.sin(rz), tx = x1 * c - y1 * s; y1 = x1 * s + y1 * c; x1 = tx; }
    if (rx) { const c = Math.cos(rx), s = Math.sin(rx), ty = y1 * c - z1 * s; z1 = y1 * s + z1 * c; y1 = ty; }
    if (ry) { const c = Math.cos(ry), s = Math.sin(ry), tx = x1 * c + z1 * s; z1 = -x1 * s + z1 * c; x1 = tx; }
    return [x1, y1, z1];
  }

  /* Build static local-space wireframe geometry (~1,630 line segments, 24 beacons). */
  function buildStationModel(R) {
    const outerSpine = [];  // array of 9 ring-groups so intro draws spine ring by ring
    const coreEdges = [];   // toggled by CORE WIREFRAME
    const rings = [];       // 3 habitat rings, each with own local spin, tilt & spokes
    const armEdges = [];    // 6 docking arms + 8 cradle frames
    const cradles = [];     // 8 cradle anchor frames for the 8 vessels
    const beacons = [];     // 24 beacon points (16 on Ring 3, 6 on arm tips, 2 poles)

    /* 1. Central spine cylinder: 12 sides, 9 rings of cross-sections */
    const SIDES = 12, RINGS = 9;
    const spineY = [-148, -112, -74, -36, 0, 36, 74, 112, 148];
    const spineR = [18, 28, 36, 40, 43, 40, 36, 28, 20];
    const outerPts = [];
    const innerPts = [];

    for (let r = 0; r < RINGS; r++) {
      const oRing = [], iRing = [], y = spineY[r], rad = spineR[r], irad = rad * 0.52;
      for (let s = 0; s < SIDES; s++) {
        const a = (s / SIDES) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        oRing.push([ca * rad, y, sa * rad]);
        iRing.push([ca * irad, y, sa * irad]);
      }
      outerPts.push(oRing);
      innerPts.push(iRing);
    }

    const topPole = [0, -182, 0], botPole = [0, 182, 0];
    for (let r = 0; r < RINGS; r++) {
      const segs = [];
      for (let s = 0; s < SIDES; s++) {
        const n = (s + 1) % SIDES;
        segs.push([outerPts[r][s], outerPts[r][n]]);
        if (r > 0) {
          segs.push([outerPts[r - 1][s], outerPts[r][s]]);
          if (r % 2 === 1) segs.push([outerPts[r - 1][s], outerPts[r][n]]);
        }
      }
      if (r === 0) for (let s = 0; s < SIDES; s++) segs.push([topPole, outerPts[0][s]]);
      if (r === RINGS - 1) for (let s = 0; s < SIDES; s++) segs.push([botPole, outerPts[r][s]]);
      outerSpine.push(segs);
    }

    /* Spine inner core wireframe: inner 12x9 cylinder + radial struts + axial double helix */
    for (let r = 0; r < RINGS; r++) {
      for (let s = 0; s < SIDES; s++) {
        const n = (s + 1) % SIDES;
        coreEdges.push([innerPts[r][s], innerPts[r][n]]);
        if (r > 0) coreEdges.push([innerPts[r - 1][s], innerPts[r][s]]);
        if (s % 2 === 0) coreEdges.push([innerPts[r][s], outerPts[r][s]]);
      }
    }
    const hSteps = 16;
    let prevA = null, prevB = null;
    for (let i = 0; i <= hSteps; i++) {
      const t = i / hSteps, y = -138 + t * 276, a = t * Math.PI * 4, rad = 9.5;
      const pA = [Math.cos(a) * rad, y, Math.sin(a) * rad];
      const pB = [-pA[0], y, -pA[2]];
      if (prevA) {
        coreEdges.push([prevA, pA]);
        coreEdges.push([prevB, pB]);
      }
      if (i % 2 === 0) coreEdges.push([pA, pB]);
      prevA = pA; prevB = pB;
    }

    /* 2. Three concentric habitat rings of different radii and tilts joined by 8, 12, 16 spokes */
    const ringSpecs = [
      { n: 24, rIn: 92,  rOut: 112, h: 16, y: -64, rx:  0.22, rz:  0.11, spokes: 8,  speed:  0.0052 },
      { n: 32, rIn: 152, rOut: 175, h: 20, y:  -6, rx: -0.17, rz: -0.09, spokes: 12, speed: -0.0036 },
      { n: 40, rIn: 214, rOut: 238, h: 18, y:  36, rx:  0.12, rz: -0.14, spokes: 16, speed:  0.0023 },
    ];
    ringSpecs.forEach((sp, idx) => {
      const edges = [], hh = sp.h / 2, rCore = 35;
      const ot = [], ob = [], it = [], ib = [];
      for (let i = 0; i < sp.n; i++) {
        const a = (i / sp.n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        ot.push([ca * sp.rOut, -hh, sa * sp.rOut]);
        ob.push([ca * sp.rOut,  hh, sa * sp.rOut]);
        it.push([ca * sp.rIn,  -hh, sa * sp.rIn]);
        ib.push([ca * sp.rIn,   hh, sa * sp.rIn]);
      }
      for (let i = 0; i < sp.n; i++) {
        const n = (i + 1) % sp.n;
        edges.push([ot[i], ot[n]], [ob[i], ob[n]], [it[i], it[n]], [ib[i], ib[n]]);
        edges.push([it[i], ot[i]], [ot[i], ob[i]]);
        if (i % 2 === 0) edges.push([ib[i], ob[i]], [it[i], ib[i]]);
      }
      /* Spokes joining spine collar to habitat ring */
      for (let k = 0; k < sp.spokes; k++) {
        const a = (k / sp.spokes) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const da = 0.032, ca1 = Math.cos(a - da), sa1 = Math.sin(a - da), ca2 = Math.cos(a + da), sa2 = Math.sin(a + da);
        const pInTop = [ca * rCore, -hh * 0.55, sa * rCore];
        const pInBot = [ca * rCore,  hh * 0.55, sa * rCore];
        const pOutL  = [ca1 * sp.rIn, 0, sa1 * sp.rIn];
        const pOutR  = [ca2 * sp.rIn, 0, sa2 * sp.rIn];
        const pMid   = [ca * ((rCore + sp.rIn) * 0.52), 0, sa * ((rCore + sp.rIn) * 0.52)];
        edges.push([pInTop, pOutL], [pInTop, pOutR], [pInBot, pMid], [pOutL, pOutR]);
      }
      rings.push({ ...sp, idx, angle: R.range(0, Math.PI * 2), edges });
    });

    /* 3. Six docking arms ending in cradle frames (arms 0 & 3 carry twin cradles => 8 cradles) */
    const addBoxCradle = (cx, cy, cz, dirX, dirZ, tanX, tanZ) => {
      const L = 19, W = 10, H = 9;
      const pt = (dl, dt, dh) => [cx + dirX * dl + tanX * dt, cy + dh, cz + dirZ * dl + tanZ * dt];
      const f = [
        pt(-L, -W, -H), pt(L, -W, -H), pt(L, W, -H), pt(-L, W, -H),
        pt(-L, -W,  H), pt(L, -W,  H), pt(L, W,  H), pt(-L, W,  H),
      ];
      /* 12 gantry frame edges + 2 clamp struts = 14 edges */
      armEdges.push(
        [f[0], f[1]], [f[1], f[2]], [f[2], f[3]], [f[3], f[0]],
        [f[4], f[5]], [f[5], f[6]], [f[6], f[7]], [f[7], f[4]],
        [f[0], f[4]], [f[1], f[5]], [f[2], f[6]], [f[3], f[7]],
        [pt(-L * 0.3, -W, -H), pt(-L * 0.3, -W, H)],
        [pt(-L * 0.3,  W, -H), pt(-L * 0.3,  W, H)]
      );
      cradles.push({ cx, cy, cz, dirX, dirZ, tanX, tanZ });
    };

    for (let aIdx = 0; aIdx < 6; aIdx++) {
      const a = (aIdx / 6) * Math.PI * 2 + 0.26;
      const dx = Math.cos(a), dz = Math.sin(a);
      const tx = -dz, tz = dx;
      const r0 = 33, r1 = 106, r2 = 178, y0 = 96, y1 = 108, y2 = 116;
      const pAt = (r, y, w, h) => [dx * r + tx * w, y + h, dz * r + tz * w];

      const b0 = [pAt(r0, y0, -7, -6), pAt(r0, y0, 7, -6), pAt(r0, y0, 7, 6), pAt(r0, y0, -7, 6)];
      const b1 = [pAt(r1, y1, -5.5, -5), pAt(r1, y1, 5.5, -5), pAt(r1, y1, 5.5, 5), pAt(r1, y1, -5.5, 5)];
      const b2 = [pAt(r2, y2, -4.5, -4), pAt(r2, y2, 4.5, -4), pAt(r2, y2, 4.5, 4), pAt(r2, y2, -4.5, 4)];
      for (let i = 0; i < 4; i++) {
        const n = (i + 1) % 4;
        armEdges.push([b0[i], b1[i]], [b1[i], b2[i]], [b1[i], b1[n]], [b2[i], b2[n]]);
      }
      armEdges.push([b0[0], b1[1]], [b1[2], b2[3]]);

      const tipR = r2 + 22;
      if (aIdx === 0 || aIdx === 3) {
        const off = 18;
        const cL = pAt(tipR, y2, -off, 0), cR = pAt(tipR, y2, off, 0);
        armEdges.push([pAt(r2, y2, -off, 0), pAt(r2, y2, off, 0)]);
        addBoxCradle(cL[0], cL[1], cL[2], dx, dz, tx, tz);
        addBoxCradle(cR[0], cR[1], cR[2], dx, dz, tx, tz);
      } else {
        const cM = pAt(tipR, y2, 0, 0);
        addBoxCradle(cM[0], cM[1], cM[2], dx, dz, tx, tz);
      }
      /* 6 beacons at the docking arm outer tips */
      beacons.push({ kind: 'static', pt: pAt(r2 + 44, y2 - 6, 0, 0), phase: R.range(0, 1), period: R.range(1500, 3400) });
    }

    /* 16 beacons around outer habitat ring 3 + 2 pole beacons => 24 total */
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rr = 243, yy = i % 2 === 0 ? -11 : 11;
      beacons.push({ kind: 'ring3', pt: [Math.cos(a) * rr, yy, Math.sin(a) * rr], phase: R.range(0, 1), period: R.range(1400, 3900) });
    }
    beacons.push({ kind: 'static', pt: [0, -186, 0], phase: R.range(0, 1), period: 1600 });
    beacons.push({ kind: 'static', pt: [0,  186, 0], phase: R.range(0, 1), period: 1850 });

    /* 4. Eight tiny vessels: simple wire hulls of exactly 10 edges each */
    const vesselHull = [
      [[ 12,  0,  0], [-9,  0, -5]],
      [[ 12,  0,  0], [-9,  0,  5]],
      [[ 12,  0,  0], [-7, -4,  0]],
      [[ -9,  0, -5], [-9,  0,  5]],
      [[ -9,  0, -5], [-7, -4,  0]],
      [[ -9,  0,  5], [-7, -4,  0]],
      [[ -2,  0, -5], [-11, 2, -8]],
      [[ -2,  0,  5], [-11, 2,  8]],
      [[-11,  2, -8], [-11, 2,  8]],
      [[  4,  0, -2.5], [4, 0, 2.5]],
    ];

    const segTotal = outerSpine.reduce((a, b) => a + b.length, 0)
      + coreEdges.length
      + rings.reduce((a, r) => a + r.edges.length, 0)
      + armEdges.length
      + cradles.length * vesselHull.length;

    return { outerSpine, coreEdges, rings, armEdges, cradles, vesselHull, beacons, segTotal };
  }

  /* ---------- module closure state ---------- */
  const mod = {
    id: 'station',
    label: 'Spacedock',
    title: 'Spacedock Wireframe',
    frame: 'standard',
    built: false,
    active: false,
    alerting: false,
    sc: null,
    parts: null,
    model: null,
    ctx2d: null,

    /* Camera, spin & feature state */
    zoomIdx: 0,
    spinOn: true,
    spinDir: 1,
    spinVel: 0.0085,
    yaw: 0.42,
    pitch: 0.35,
    coreOn: true,
    nextReverseAt: 0,
    lastTick: 0,
    beaconClock: 0,
    plateAngles: [0, 0, 0],
    cam: { zoom: 1, pitch: 0.35 },
    tween: null,

    /* Intro progressive reveal flags */
    intro: { spineRings: 9, coreVisible: true, rings: 3, arms: true, vessels: true, beacons: true },

    /* 8 docking cradles live state */
    cradles: [],

    build(layer) {
      const { el, g, block, text, lights, leader, R, FMT } = LCARS;
      const core = LCARS.core;
      const P = (mod.parts = {});
      mod.model = buildStationModel(R);
      mod.cradles = CRADLE_INIT.map((c, i) => ({
        ...c,
        offset: c.state === 'DOCKED' ? 0 : (c.state === 'ARRIVING' ? 42 : 18),
        targetOffset: c.state === 'DOCKED' ? 0 : (c.state === 'ARRIVING' ? 0 : 48),
        period: [13400, 17900, 22300, 27100, 31700, 36800, 42100, 48700][i],
        busy: false,
      }));

      /* ---------- 1. Header telemetry strip (x 560..1540, y 134..190) ---------- */
      P.header = g(layer);
      text(P.header, CX, 166, 'ORBITAL SPACEDOCK 04', { fill: 'var(--c4)', size: 34, weight: 300, ls: '.02em' });
      P.headerSub = text(P.header, CX, 184, `SOL SECTOR 001 • WIREFRAME ARRAY ${mod.model.segTotal}-SEG • TELEMETRY LIVE`, { fill: 'var(--g4)', size: 12, weight: 500, ls: '.08em' });
      P.headerStatus = text(P.header, CX + CW, 162, 'ORBITAL LOCK • NOMINAL', { anchor: 'end', fill: 'var(--c3)', size: 16, weight: 600, ls: '.06em' });
      el('rect', { x: CX + CW - 230, y: 169, width: 230, height: 1.2, fill: 'var(--g2)' }, P.header);
      P.headerAccent = el('rect', { x: CX + CW - 44, y: 167, width: 44, height: 4, fill: 'var(--c3)' }, P.header);
      P.headerLights = lights(P.header, CX + CW - 224, 181, 15, { fill: 'var(--g6)', pitch: 13, r: 2.8 });
      core.ambient.lights([...P.headerLights.children], [13, 39]);

      /* ---------- 2. Hero canvas container + thin brackets + tick rulers ---------- */
      P.frame = g(layer);
      el('rect', { x: CX, y: CY, width: CW, height: CH, fill: '#02060b' }, P.frame);
      P.canvasBorder = el('rect', { x: CX - 1, y: CY - 1, width: CW + 2, height: CH + 2, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1.2 }, P.frame);

      /* ForeignObject holding the single DPR-1 canvas */
      const fo = el('foreignObject', { x: CX, y: CY, width: CW, height: CH, style: 'pointer-events:none' }, P.frame);
      const canvas = document.createElement('canvas');
      canvas.width = CW;
      canvas.height = CH;
      canvas.style.cssText = `width:${CW}px;height:${CH}px;display:block;pointer-events:none;`;
      fo.appendChild(canvas);
      mod.ctx2d = canvas.getContext('2d');
      mod.canvas = canvas;

      /* Corner brackets around the canvas */
      P.brackets = [];
      const addBr = (x, y, sx, sy) => {
        P.brackets.push(el('path', { d: `M${x} ${y + sy * 36}V${y}H${x + sx * 36}`, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 2.6 }, P.frame));
        P.brackets.push(el('path', { d: `M${x + sx * 8} ${y + sy * 18}V${y + sy * 8}H${x + sx * 18}`, fill: 'none', stroke: 'var(--g4)', 'stroke-width': 1 }, P.frame));
      };
      addBr(CX - 5, CY - 5, 1, 1);
      addBr(CX + CW + 5, CY - 5, -1, 1);
      addBr(CX - 5, CY + CH + 5, 1, -1);
      addBr(CX + CW + 5, CY + CH + 5, -1, -1);

      /* Graduated hairlines around canvas perimeter */
      for (let i = 0; i <= 70; i++) {
        const tx = CX + 20 + i * 13.42, maj = i % 10 === 0, mid = i % 5 === 0;
        el('rect', { x: tx, y: CY - (maj ? 9 : mid ? 6 : 4), width: maj ? 1.2 : 0.8, height: maj ? 7 : mid ? 4.5 : 3, fill: maj ? 'var(--g4)' : 'var(--g3)', opacity: maj ? 0.85 : 0.55 }, P.frame);
        el('rect', { x: tx, y: CY + CH + 2, width: maj ? 1.2 : 0.8, height: maj ? 7 : mid ? 4.5 : 3, fill: maj ? 'var(--g4)' : 'var(--g3)', opacity: maj ? 0.85 : 0.55 }, P.frame);
      }
      for (let i = 0; i <= 32; i++) {
        const ty = CY + 20 + i * 18.75, maj = i % 4 === 0;
        el('rect', { x: CX - (maj ? 10 : 6), y: ty, width: maj ? 7 : 4, height: maj ? 1.2 : 0.8, fill: 'var(--g3)', opacity: maj ? 0.8 : 0.5 }, P.frame);
        el('rect', { x: CX + CW + 3, y: ty, width: maj ? 7 : 4, height: maj ? 1.2 : 0.8, fill: 'var(--g3)', opacity: maj ? 0.8 : 0.5 }, P.frame);
      }
      /* Subtle corner reticles and overlay metadata inside canvas corners */
      [[CX + 26, CY + 24], [CX + CW - 26, CY + 24], [CX + 26, CY + CH - 24], [CX + CW - 26, CY + CH - 24]].forEach(([x, y]) => {
        el('path', { d: `M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}`, stroke: 'var(--c2)', 'stroke-width': 1, opacity: 0.75 }, P.frame);
      });
      text(P.frame, CX + 40, CY + 28, 'PERSPECTIVE PROJECTION // AXIS Y-SPINE', { fill: 'var(--g4)', size: 11, weight: 500, ls: '.08em' });
      P.coreTag = text(P.frame, CX + CW - 40, CY + 28, 'INNER CORE: ACTIVE', { anchor: 'end', fill: 'var(--c3)', size: 11, weight: 500, ls: '.08em' });
      P.segTag = text(P.frame, CX + 40, CY + CH - 18, `SEGMENTS: ${mod.model.segTotal} • BEACONS: 24`, { fill: 'var(--g4)', size: 11, weight: 500, ls: '.06em' });
      P.modeTag = text(P.frame, CX + CW - 40, CY + CH - 18, 'DEPTH CUE: 5-TIER', { anchor: 'end', fill: 'var(--g4)', size: 11, weight: 500, ls: '.06em' });

      /* ---------- 3. Left Controls Column (x 231..353, y 172..852) ---------- */
      P.controls = g(layer);
      text(P.controls, 231, 186, 'DOCK CONTROLS', { fill: 'var(--g4)', size: 13, weight: 600, ls: '.08em' });
      el('rect', { x: 231, y: 192, width: 122, height: 1.5, fill: 'var(--g2)' }, P.controls);
      el('rect', { x: 231, y: 191, width: 28, height: 3.5, fill: 'var(--c3)' }, P.controls);

      P.btns = {};
      const btnSpecs = [
        ['spin',    'SPIN ON',   'Spin On/Off',     'var(--c3)', '#000'],
        ['zoomIn',  'ZOOM +',    'Zoom In',         'var(--g4)', '#000'],
        ['zoomOut', 'ZOOM -',    'Zoom Out',        'var(--g3)', '#000'],
        ['core',    'CORE WIRE', 'Core Wireframe',  'var(--c2)', 'var(--c5)'],
        ['reset',   'RESET',     'Reset View',      'var(--g4)', '#000'],
      ];
      btnSpecs.forEach(([id, label, aria, fill, color], i) => {
        const y = 202 + i * 42;
        el('rect', { x: 231, y, width: 5, height: 34, fill: id === 'spin' || id === 'core' ? 'var(--c3)' : 'var(--g2)' }, P.controls);
        const b = block(P.controls, 239, y, 114, 34, { label, size: 16, btn: true, id: 'st:' + id, fill, color, dot: true });
        b.setAttribute('aria-label', aria);
        P.btns[id] = b;
      });

      /* Micro-structure below controls: dashbar bus load, telemetry matrix, vertical scale, lights */
      P.microLeft = g(layer);
      text(P.microLeft, 231, 428, 'BUS LOAD // EPS', { fill: 'var(--g4)', size: 12, weight: 500, ls: '.06em' });
      el('rect', { x: 231, y: 433, width: 122, height: 1, fill: 'var(--g2)' }, P.microLeft);
      const dashEls = [];
      for (let i = 0; i < 5; i++) {
        const by = 442 + i * 10;
        el('rect', { x: 231, y: by, width: 122, height: 3.5, fill: 'var(--g1)' }, P.microLeft);
        dashEls.push(el('rect', { x: 231, y: by, width: 122, height: 3.5, fill: i === 2 ? 'var(--o3)' : 'var(--c3)' }, P.microLeft));
      }
      core.ambient.dashbar(dashEls, [5, 26]);

      text(P.microLeft, 231, 506, 'ORBITAL EPHEMERIS', { fill: 'var(--g4)', size: 11, weight: 500, ls: '.06em' });
      P.mxLeft = core.matrix(P.microLeft, {
        x: 231, y: 522, rows: 8, cols: [0, 56], pitch: 15, size: 12,
        gen: (c) => (c === 0 ? FMT.pair() : FMT.dec()),
        color: (c) => (c === 1 ? 'var(--c3)' : 'var(--g5)'),
      });

      /* Vertical structural ruler + leader lines + stepped lights */
      el('rect', { x: 231, y: 656, width: 122, height: 1, fill: 'var(--g2)' }, P.microLeft);
      text(P.microLeft, 231, 672, 'VECTOR TRIM', { fill: 'var(--g4)', size: 11, weight: 500, ls: '.06em' });
      el('line', { x1: 242, y1: 682, x2: 242, y2: 812, stroke: 'var(--g3)', 'stroke-width': 1.2 }, P.microLeft);
      for (let i = 0; i <= 20; i++) {
        const ty = 682 + i * 6.5, maj = i % 5 === 0;
        el('rect', { x: 243, y: ty, width: maj ? 9 : 4.5, height: maj ? 1.1 : 0.8, fill: maj ? 'var(--c3)' : 'var(--g3)' }, P.microLeft);
        if (maj) text(P.microLeft, 256, ty + 3.5, String(100 - i * 5).padStart(3, '0'), { fill: 'var(--g4)', size: 10 });
      }
      text(P.microLeft, 353, 704, 'G-LOCK', { anchor: 'end', fill: 'var(--c3)', size: 11, weight: 600 });
      text(P.microLeft, 353, 720, '0.004 RAD', { anchor: 'end', fill: 'var(--g5)', size: 11 });
      text(P.microLeft, 353, 756, 'DAMPING', { anchor: 'end', fill: 'var(--g4)', size: 11, weight: 600 });
      text(P.microLeft, 353, 772, '99.4 %', { anchor: 'end', fill: 'var(--c4)', size: 12 });
      leader(P.microLeft, [[353, 219], [360, 219], [360, 298], [365, 298]], { stroke: 'var(--c1)', sw: 1.4 });
      leader(P.microLeft, [[353, 345], [360, 345], [360, 520], [365, 520]], { stroke: 'var(--c1)', sw: 1.4 });
      const lDots1 = lights(P.microLeft, 235, 830, 9, { fill: 'var(--g6)', pitch: 12, r: 2.8 });
      const lDots2 = lights(P.microLeft, 235, 845, 8, { fill: 'var(--c4)', pitch: 13, r: 2.6 });
      core.ambient.lights([...lDots1.children, ...lDots2.children], [13, 42]);

      /* ---------- 4. Left Stack of Three Flat Hologram Plates (x 365..545, y 200..840) ---------- */
      P.plates = [];
      P.plateStrokes = [];
      P.plateRotors = [];
      P.plateVals = [];

      const plateDefs = [
        { title: 'TRAFFIC CONTROL', code: 'TC-04', val: '08 TRACK', unit: 'CORRIDOR A', accent: 'var(--c3)', y: 200, kind: 'traffic' },
        { title: 'HULL INTEGRITY',  code: 'HI-99', val: '94.2 %',   unit: 'SEC 07 STRESS', accent: 'var(--o3)', y: 419, kind: 'hull' },
        { title: 'POWER GRID',      code: 'PG-12', val: '4.82 GW',  unit: 'TRI-BUS NOM', accent: 'var(--c3)', y: 638, kind: 'power' },
      ];
      const PX = 365, PW = 180, PH = 202;

      plateDefs.forEach((pd, idx) => {
        const pg = g(layer);
        P.plates.push(pg);
        el('rect', { x: PX, y: pd.y, width: PW, height: PH, fill: '#04080e' }, pg);
        const border = el('rect', { x: PX, y: pd.y, width: PW, height: PH, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1.2 }, pg);
        P.plateStrokes.push(border);

        /* Thin corner ticks on each plate */
        [[PX, pd.y, 1, 1], [PX + PW, pd.y, -1, 1], [PX, pd.y + PH, 1, -1], [PX + PW, pd.y + PH, -1, -1]].forEach(([x, y, sx, sy]) => {
          P.plateStrokes.push(el('path', { d: `M${x} ${y + sy * 12}V${y}H${x + sx * 12}`, fill: 'none', stroke: 'var(--c2)', 'stroke-width': 2 }, pg));
        });

        /* Plate header */
        el('rect', { x: PX + 6, y: pd.y + 6, width: PW - 12, height: 19, fill: '#08121d' }, pg);
        el('rect', { x: PX + 6, y: pd.y + 6, width: 3.5, height: 19, fill: pd.accent }, pg);
        text(pg, PX + 15, pd.y + 19.5, pd.title, { fill: 'var(--g6)', size: 12, weight: 600, ls: '.04em' });
        text(pg, PX + PW - 10, pd.y + 19.5, pd.code, { anchor: 'end', fill: 'var(--g4)', size: 10.5, weight: 500 });

        /* Left internal graduated tick scale */
        const sx = PX + 12, sy0 = pd.y + 36, sy1 = pd.y + 162;
        el('line', { x1: sx, y1: sy0, x2: sx, y2: sy1, stroke: 'var(--g2)', 'stroke-width': 0.9 }, pg);
        for (let t = 0; t <= 18; t++) {
          const ty = sy0 + (t / 18) * (sy1 - sy0), maj = t % 6 === 0;
          el('rect', { x: sx + 1, y: ty, width: maj ? 7 : 3.5, height: maj ? 1.1 : 0.75, fill: maj ? 'var(--c3)' : 'var(--g3)' }, pg);
        }

        /* Rotating section outline centered cleanly inside plate */
        const rcx = PX + 104, rcy = pd.y + 101;
        el('circle', { cx: rcx, cy: rcy, r: 52, fill: 'none', stroke: 'var(--g2)', 'stroke-width': 0.8, 'stroke-dasharray': '2 4' }, pg);
        el('path', { d: `M${rcx - 56} ${rcy}H${rcx - 46}M${rcx + 46} ${rcy}H${rcx + 56}M${rcx} ${rcy - 56}V${rcy - 46}M${rcx} ${rcy + 46}V${rcx + 56}`, stroke: 'var(--g3)', 'stroke-width': 0.9 }, pg);

        const rotorWrap = g(pg, { transform: `translate(${rcx} ${rcy})` });
        const rotor = g(rotorWrap, { style: 'transition:none' });
        P.plateRotors.push(rotor);

        if (pd.kind === 'traffic') {
          el('circle', { cx: 0, cy: 0, r: 44, fill: 'none', stroke: 'var(--c2)', 'stroke-width': 1.2 }, rotor);
          el('circle', { cx: 0, cy: 0, r: 28, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 1.1, 'stroke-dasharray': '10 5' }, rotor);
          el('circle', { cx: 0, cy: 0, r: 12, fill: 'none', stroke: 'var(--g4)', 'stroke-width': 1 }, rotor);
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            el('line', { x1: Math.cos(a) * 14, y1: Math.sin(a) * 14, x2: Math.cos(a) * 44, y2: Math.sin(a) * 44, stroke: 'var(--c1)', 'stroke-width': 0.9 }, rotor);
            el('circle', { cx: Math.cos(a) * 36, cy: Math.sin(a) * 36, r: 2.2, fill: k === 1 ? 'var(--c5)' : 'var(--c3)' }, rotor);
          }
          el('path', { d: 'M0 0L38 -20', stroke: 'var(--c4)', 'stroke-width': 1.5 }, rotor);
        } else if (pd.kind === 'hull') {
          /* 12-sided spine + bulkhead cross-section outline with one concentrated stress sector */
          let dOut = '', dIn = '';
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            dOut += (k ? 'L' : 'M') + (Math.cos(a) * 43).toFixed(1) + ' ' + (Math.sin(a) * 43).toFixed(1);
            dIn  += (k ? 'L' : 'M') + (Math.cos(a) * 21).toFixed(1) + ' ' + (Math.sin(a) * 21).toFixed(1);
            el('line', { x1: Math.cos(a) * 21, y1: Math.sin(a) * 21, x2: Math.cos(a) * 43, y2: Math.sin(a) * 43, stroke: k === 7 ? 'var(--o3)' : 'var(--c2)', 'stroke-width': k === 7 ? 1.8 : 0.9 }, rotor);
          }
          el('path', { d: dOut + 'Z', fill: 'none', stroke: 'var(--c3)', 'stroke-width': 1.5 }, rotor);
          el('path', { d: dIn + 'Z', fill: 'none', stroke: 'var(--g4)', 'stroke-width': 1.1 }, rotor);
          el('path', { d: LCARS.sector(0, 0, 24, 41, 3.4, 4.15), fill: 'var(--o2)', opacity: 0.45 }, rotor);
          el('circle', { cx: 0, cy: 0, r: 7, fill: 'none', stroke: 'var(--c4)', 'stroke-width': 1.1 }, rotor);
        } else {
          /* Tri-ring concentric power conduit outline */
          [44, 32, 19].forEach((rr, ri) => {
            el('circle', { cx: 0, cy: 0, r: rr, fill: 'none', stroke: ri === 1 ? 'var(--c4)' : 'var(--c2)', 'stroke-width': ri === 1 ? 1.5 : 1.1, 'stroke-dasharray': ri === 2 ? '5 3' : null }, rotor);
          });
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            el('line', { x1: Math.cos(a) * 8, y1: Math.sin(a) * 8, x2: Math.cos(a) * 44, y2: Math.sin(a) * 44, stroke: 'var(--c1)', 'stroke-width': 0.9 }, rotor);
            el('rect', { x: Math.cos(a) * 32 - 2, y: Math.sin(a) * 32 - 2, width: 4, height: 4, fill: 'var(--c4)' }, rotor);
          }
          el('circle', { cx: 0, cy: 0, r: 6, fill: 'var(--c3)' }, rotor);
        }

        /* Plate footer: value + unit + stepped micro lights */
        el('line', { x1: PX + 8, y1: pd.y + PH - 31, x2: PX + PW - 8, y2: pd.y + PH - 31, stroke: 'var(--g2)', 'stroke-width': 0.9 }, pg);
        const valT = text(pg, PX + 10, pd.y + PH - 11, pd.val, { fill: pd.kind === 'hull' ? 'var(--o4)' : 'var(--c4)', size: 15, weight: 600 });
        P.plateVals.push(valT);
        text(pg, PX + PW - 10, pd.y + PH - 18, pd.unit, { anchor: 'end', fill: 'var(--g4)', size: 9.5, weight: 500, ls: '.05em' });
        const pLt = lights(pg, PX + PW - 64, pd.y + PH - 9, 6, { fill: 'var(--g6)', pitch: 10, r: 2.2 });
        core.ambient.lights([...pLt.children], [11, 35]);
      });

      /* ---------- 5. Right Hologram Plate: 8-Cradle Docking Table (x 1554..1796) ---------- */
      P.rightFrame = g(layer);
      const RX = 1554, RW = 242;
      text(P.rightFrame, RX, 160, 'DOCKING CONTROL', { fill: 'var(--g5)', size: 18, weight: 500, ls: '.05em' });
      text(P.rightFrame, RX + RW, 160, '08 CRADLES', { anchor: 'end', fill: 'var(--c3)', size: 14, weight: 600 });
      el('rect', { x: RX, y: 170, width: RW, height: 1.5, fill: 'var(--g2)' }, P.rightFrame);
      P.dockHeadAccent = el('rect', { x: RX, y: 168.5, width: 38, height: 4, fill: 'var(--o3)' }, P.rightFrame);
      P.dockSub = text(P.rightFrame, RX, 187, 'BAY TRAFFIC MATRIX • AUTO-CYCLE', { fill: 'var(--g4)', size: 11, weight: 500, ls: '.06em' });

      el('rect', { x: RX, y: CY, width: RW, height: CH, fill: '#04080e' }, P.rightFrame);
      P.rightBorder = el('rect', { x: RX, y: CY, width: RW, height: CH, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1.2 }, P.rightFrame);
      [[RX, CY, 1, 1], [RX + RW, CY, -1, 1], [RX, CY + CH, 1, -1], [RX + RW, CY + CH, -1, -1]].forEach(([x, y, sx, sy]) => {
        P.plateStrokes.push(el('path', { d: `M${x} ${y + sy * 16}V${y}H${x + sx * 16}`, fill: 'none', stroke: 'var(--c2)', 'stroke-width': 2.2 }, P.rightFrame));
      });
      /* Outer right graduated micro-ticks */
      for (let i = 0; i <= 32; i++) {
        const ty = CY + 16 + i * 19, maj = i % 4 === 0;
        el('rect', { x: RX + RW + 2, y: ty, width: maj ? 5 : 2.8, height: maj ? 1.1 : 0.8, fill: maj ? 'var(--g4)' : 'var(--g3)', opacity: 0.7 }, P.rightFrame);
      }

      /* Table column header */
      el('rect', { x: RX + 6, y: CY + 6, width: RW - 12, height: 22, fill: '#08121d' }, P.rightFrame);
      text(P.rightFrame, RX + 14, CY + 21, 'CRADLE', { fill: 'var(--g4)', size: 11, weight: 600, ls: '.06em' });
      text(P.rightFrame, RX + 72, CY + 21, 'VESSEL', { fill: 'var(--g4)', size: 11, weight: 600, ls: '.06em' });
      text(P.rightFrame, RX + RW - 14, CY + 21, 'STATE', { anchor: 'end', fill: 'var(--g4)', size: 11, weight: 600, ls: '.06em' });

      /* 8 Cradle rows */
      P.dockRows = [];
      const rowDots = [];
      mod.cradles.forEach((c, i) => {
        const ry = CY + 36 + i * 59;
        const rg = g(layer);
        const st = STATE_STYLE[c.state];
        const bg = el('rect', { x: RX + 8, y: ry, width: RW - 16, height: 52, fill: st.bg, stroke: 'var(--g2)', 'stroke-width': 0.9 }, rg);
        const bar = el('rect', { x: RX + 8, y: ry, width: 4, height: 52, fill: st.bar }, rg);
        const idT = text(rg, RX + 18, ry + 20, c.id, { fill: 'var(--g6)', size: 15, weight: 600, ls: '.03em' });
        const vesT = text(rg, RX + 72, ry + 20, c.vessel, { fill: 'var(--c4)', size: 14, weight: 400, ls: '.04em' });
        const stT = text(rg, RX + RW - 16, ry + 20, c.state, { anchor: 'end', fill: st.text, size: 13, weight: 600, ls: '.05em' });
        text(rg, RX + 18, ry + 41, c.arm, { fill: 'var(--g4)', size: 10.5, weight: 500 });

        /* Micro clamp engagement ticks */
        const ticks = [];
        for (let k = 0; k < 10; k++) {
          ticks.push(el('rect', { x: RX + 72 + k * 8.5, y: ry + 34, width: 5, height: 6, fill: k < 7 ? 'var(--c2)' : 'var(--g1)' }, rg));
        }
        const dot = el('circle', { cx: RX + RW - 20, cy: ry + 37, r: 2.8, fill: st.bar }, rg);
        rowDots.push(dot);

        rg.ui = { bg, bar, idT, vesT, stT, ticks, dot };
        P.dockRows.push(rg);
      });
      core.ambient.lights(rowDots, [9, 27]);

      /* Lower telemetry section inside right plate: 24-node beacon strip + matrix */
      P.microRight = g(layer);
      el('line', { x1: RX + 8, y1: CY + 514, x2: RX + RW - 8, y2: CY + 514, stroke: 'var(--g2)', 'stroke-width': 1 }, P.microRight);
      text(P.microRight, RX + 10, CY + 530, 'BEACON ARRAY // 24 NODES', { fill: 'var(--g4)', size: 10.5, weight: 600, ls: '.06em' });
      P.beaconTicks = [];
      for (let i = 0; i < 24; i++) {
        P.beaconTicks.push(el('rect', { x: RX + 10 + i * 9.3, y: CY + 537, width: 6, height: 6, fill: 'var(--c3)', style: 'transition:none' }, P.microRight));
      }
      P.mxRight = core.matrix(P.microRight, {
        x: RX + 10, y: CY + 566, rows: 4, cols: [0, 72, 152], pitch: 16, size: 11.5,
        gen: (c) => (c === 0 ? FMT.code() : c === 1 ? FMT.pair() : FMT.dec()),
        color: (c) => (c === 2 ? 'var(--c3)' : 'var(--g5)'),
      });

      /* Footer summary under right plate (y 852..894) */
      P.rightFooter = g(layer);
      el('rect', { x: RX, y: 854, width: RW, height: 38, fill: '#04080e', stroke: 'var(--g2)', 'stroke-width': 1 }, P.rightFooter);
      P.baySummary = text(P.rightFooter, RX + 10, 878, 'DOCKED 06 • TRANSIT 02', { fill: 'var(--c4)', size: 13, weight: 600, ls: '.05em' });
      const fLt = lights(P.rightFooter, RX + RW - 52, 874, 4, { fill: 'var(--g6)', pitch: 11, r: 2.5 });
      core.ambient.lights([...fLt.children], [12, 31]);

      /* ---------- 6. Bottom Zoom Bar (1x, 2x, 4x, 8x) & Rotation Readout (x 560..1540, y 852..896) ---------- */
      P.bottom = g(layer);
      text(P.bottom, CX, 869, 'OPTICAL ZOOM', { fill: 'var(--g4)', size: 12, weight: 600, ls: '.07em' });
      P.zoomValTxt = text(P.bottom, CX, 886, '1.00X', { fill: 'var(--c4)', size: 15, weight: 600 });

      P.zoomBtns = ZOOMS.map((z, idx) => {
        const bx = CX + 98 + idx * 88;
        const b = block(P.bottom, bx, 853, 78, 25, { label: `${z}X`, size: 15, btn: true, id: `st:zoom:${idx}`, fill: idx === 0 ? 'var(--c3)' : 'var(--g2)', color: idx === 0 ? '#000' : 'var(--g5)', align: 'middle' });
        b.setAttribute('aria-label', `Zoom ${z}x`);
        return b;
      });
      /* Graduated optical zoom track beneath the 4 step buttons */
      const ztx = CX + 98, ztw = 342;
      el('rect', { x: ztx, y: 884, width: ztw, height: 4, fill: 'var(--g1)' }, P.bottom);
      P.zoomFill = el('rect', { x: ztx, y: 884, width: 12, height: 4, fill: 'var(--c4)', style: 'transition:none' }, P.bottom);
      for (let i = 0; i <= 36; i++) {
        const tx = ztx + (i / 36) * ztw, maj = i % 12 === 0;
        el('rect', { x: tx, y: 889, width: maj ? 1.2 : 0.75, height: maj ? 6 : 3.5, fill: maj ? 'var(--c3)' : 'var(--g3)' }, P.bottom);
      }

      /* Rotation readout in degrees (x 1044..1540) */
      el('line', { x1: 1026, y1: 854, x2: 1026, y2: 892, stroke: 'var(--g2)', 'stroke-width': 1.2 }, P.bottom);
      text(P.bottom, 1044, 866, 'AZIMUTH', { fill: 'var(--g4)', size: 11, weight: 600, ls: '.07em' });
      P.azTxt = text(P.bottom, 1044, 884, '024.1°', { fill: 'var(--c4)', size: 17, weight: 500 });

      text(P.bottom, 1168, 866, 'ELEVATION', { fill: 'var(--g4)', size: 11, weight: 600, ls: '.07em' });
      P.elTxt = text(P.bottom, 1168, 884, '+20.1°', { fill: 'var(--c4)', size: 17, weight: 500 });

      text(P.bottom, 1296, 866, 'SPIN VECTOR', { fill: 'var(--g4)', size: 11, weight: 600, ls: '.07em' });
      P.spinTxt = text(P.bottom, 1296, 884, '+12.2°/S CW', { fill: 'var(--c3)', size: 16, weight: 500 });

      text(P.bottom, 1540, 866, 'SPINE CORE', { anchor: 'end', fill: 'var(--g4)', size: 11, weight: 600, ls: '.07em' });
      P.coreTxt = text(P.bottom, 1540, 884, 'ONLINE', { anchor: 'end', fill: 'var(--c4)', size: 16, weight: 600 });

      for (let i = 0; i <= 48; i++) {
        const tx = 1044 + (i / 48) * 496, maj = i % 8 === 0;
        el('rect', { x: tx, y: 890, width: maj ? 1.1 : 0.7, height: maj ? 5 : 3, fill: maj ? 'var(--g4)' : 'var(--g2)' }, P.bottom);
      }

      /* ---------- 7. Button wiring (keyboard + pointer, fleet.js idiom) ---------- */
      const act = (id) => {
        if (!id || !id.startsWith('st:')) return;
        const parts = id.split(':'), kind = parts[1], arg = parts[2];
        if (kind === 'spin') mod.setSpin(!mod.spinOn);
        else if (kind === 'zoomIn') mod.setZoom(Math.min(ZOOMS.length - 1, mod.zoomIdx + 1));
        else if (kind === 'zoomOut') mod.setZoom(Math.max(0, mod.zoomIdx - 1));
        else if (kind === 'zoom') mod.setZoom(Number(arg));
        else if (kind === 'core') mod.setCore(!mod.coreOn);
        else if (kind === 'reset') mod.reset();
      };
      layer.addEventListener('click', (e) => {
        const b = e.target.closest('.btn');
        if (b) { LCARS.flick(b); act(b.getAttribute('data-id')); }
      });
      layer.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const b = e.target.closest('.btn');
        if (b) { e.preventDefault(); LCARS.flick(b); act(b.getAttribute('data-id')); }
      });

      mod.built = true;
      mod.syncButtons();
      mod.paintTable();
    },

    /* ---------- state controls & tweened camera ---------- */
    setZoom(idx) {
      if (!mod.built) return;
      const clamped = Math.max(0, Math.min(ZOOMS.length - 1, idx));
      mod.zoomIdx = clamped;
      const targetZoom = ZOOMS[clamped];
      const targetPitch = [0.35, 0.30, 0.24, 0.18][clamped];
      mod.tween = {
        t0: performance.now(),
        dur: 600,
        fromZoom: mod.cam.zoom,
        toZoom: targetZoom,
        fromPitch: mod.cam.pitch,
        toPitch: targetPitch,
      };
      mod.syncButtons();
      if (LCARS.REDUCED) {
        mod.cam.zoom = targetZoom;
        mod.cam.pitch = targetPitch;
        mod.tween = null;
        mod.render(performance.now());
      }
    },

    setSpin(on) {
      mod.spinOn = !!on;
      mod.syncButtons();
    },

    setCore(on) {
      mod.coreOn = !!on;
      mod.syncButtons();
      if (mod.parts && mod.parts.coreTag) {
        mod.parts.coreTag.textContent = mod.coreOn ? 'INNER CORE: ACTIVE' : 'INNER CORE: HIDDEN';
        mod.parts.coreTxt.textContent = mod.coreOn ? 'ONLINE' : 'MASKED';
        LCARS.core.flick(mod.parts.coreTag, 1);
      }
      mod.render(performance.now());
    },

    reset() {
      mod.spinOn = true;
      mod.spinDir = 1;
      mod.coreOn = true;
      mod.setZoom(0);
      if (mod.parts) {
        mod.parts.coreTag.textContent = 'INNER CORE: ACTIVE';
        mod.parts.coreTxt.textContent = 'ONLINE';
      }
      mod.syncButtons();
      mod.render(performance.now());
    },

    syncButtons() {
      if (!mod.built) return;
      const P = mod.parts;
      if (P.btns.spin) {
        P.btns.spin.label.textContent = mod.spinOn ? 'SPIN ON' : 'SPIN OFF';
        P.btns.spin.rect.setAttribute('fill', mod.spinOn ? 'var(--c3)' : 'var(--g2)');
        P.btns.spin.label.setAttribute('fill', mod.spinOn ? '#000' : 'var(--g5)');
        P.btns.spin.setAttribute('aria-pressed', String(mod.spinOn));
        LCARS.fit(P.btns.spin.label);
      }
      if (P.btns.core) {
        P.btns.core.rect.setAttribute('fill', mod.coreOn ? 'var(--c2)' : 'var(--g2)');
        P.btns.core.label.setAttribute('fill', mod.coreOn ? 'var(--c5)' : 'var(--g4)');
        P.btns.core.setAttribute('aria-pressed', String(mod.coreOn));
      }
      if (P.zoomBtns) {
        P.zoomBtns.forEach((b, i) => {
          const on = i === mod.zoomIdx;
          b.rect.setAttribute('fill', on ? (mod.alerting ? 'var(--o3)' : 'var(--c3)') : 'var(--g2)');
          b.label.setAttribute('fill', on ? '#000' : 'var(--g5)');
          b.setAttribute('aria-pressed', String(on));
        });
      }
    },

    /* ---------- docking table state & rendering ---------- */
    paintRow(i, doFlick) {
      if (!mod.built) return;
      const c = mod.cradles[i], row = mod.parts.dockRows[i];
      if (!c || !row) return;
      const shown = mod.alerting ? 'HOLD' : c.state;
      const st = STATE_STYLE[shown] || STATE_STYLE.DOCKED;
      row.ui.bg.setAttribute('fill', st.bg);
      row.ui.bar.setAttribute('fill', st.bar);
      row.ui.vesT.textContent = c.vessel;
      row.ui.stT.textContent = shown;
      row.ui.stT.setAttribute('fill', st.text);
      row.ui.dot.setAttribute('fill', st.bar);
      const locked = shown === 'DOCKED' ? 9 : shown === 'HOLD' ? 10 : shown === 'ARRIVING' ? 4 : 3;
      const tickCol = shown === 'HOLD' ? 'var(--o2)' : shown === 'DEPARTING' ? 'var(--o4)' : 'var(--c2)';
      row.ui.ticks.forEach((t, k) => t.setAttribute('fill', k < locked ? tickCol : 'var(--g1)'));
      if (doFlick) LCARS.core.flick(row, 2);
    },

    paintTable(doFlick) {
      if (!mod.built) return;
      for (let i = 0; i < mod.cradles.length; i++) mod.paintRow(i, doFlick);
      let docked = 0;
      mod.cradles.forEach((c) => { if (c.state === 'DOCKED') docked++; });
      mod.parts.baySummary.textContent = mod.alerting
        ? 'ALL BAYS: TRAFFIC HOLD'
        : `DOCKED ${String(docked).padStart(2, '0')} • TRANSIT ${String(8 - docked).padStart(2, '0')}`;
      mod.parts.baySummary.setAttribute('fill', mod.alerting ? 'var(--o3)' : 'var(--c4)');
    },

    newVesselCode() {
      const R = LCARS.R;
      return `${R.pick(VESSEL_PFX)}-${R.int(1040, 9890)}`;
    },

    cycleCradle(i) {
      if (!mod.active || !mod.built) return;
      const c = mod.cradles[i];
      if (!c || c.busy) return;
      if (c.state === 'DOCKED') {
        c.state = 'DEPARTING';
        c.targetOffset = 52;
      } else if (c.state === 'DEPARTING') {
        c.state = 'ARRIVING';
        c.vessel = mod.newVesselCode();
        c.offset = 56;
        c.targetOffset = 0;
      } else {
        c.state = 'DOCKED';
        c.targetOffset = 0;
      }
      mod.paintRow(i, true);
      mod.paintTable(false);
    },

    runArrivalSequence(idx) {
      if (!mod.active || !mod.built || !mod.sc) return;
      const i = idx != null ? idx : LCARS.R.int(0, mod.cradles.length - 1);
      const c = mod.cradles[i];
      if (!c || c.busy) return;
      c.busy = true;
      c.vessel = mod.newVesselCode();
      c.state = 'ARRIVING';
      c.offset = 58;
      c.targetOffset = 18;
      mod.paintRow(i, true);
      mod.paintTable(false);

      mod.sc.chain([
        [2400, () => {
          if (!mod.active) return;
          c.targetOffset = 4;
          mod.paintRow(i, true);
        }],
        [2600, () => {
          if (!mod.active) return;
          c.state = 'DOCKED';
          c.targetOffset = 0;
          c.busy = false;
          mod.paintRow(i, true);
          mod.paintTable(false);
        }],
      ]);
    },

    /* ---------- 3D wireframe perspective renderer ---------- */
    step(now) {
      const dt = mod.lastTick ? Math.min(80, now - mod.lastTick) : 40;
      mod.lastTick = now;

      /* Tween camera pose smoothly from current pose (interrupted moves never jump) */
      if (mod.tween) {
        const u = Math.min(1, (now - mod.tween.t0) / mod.tween.dur);
        const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        mod.cam.zoom = mod.tween.fromZoom + (mod.tween.toZoom - mod.tween.fromZoom) * e;
        mod.cam.pitch = mod.tween.fromPitch + (mod.tween.toPitch - mod.tween.fromPitch) * e;
        if (u >= 1) mod.tween = null;
      }

      /* Spin with reversals every 20-40 s */
      if (mod.spinOn && now >= mod.nextReverseAt) {
        mod.spinDir = -mod.spinDir;
        mod.nextReverseAt = now + LCARS.R.range(20000, 40000);
      }
      const targetVel = mod.spinOn ? mod.spinDir * 0.0082 : 0;
      mod.spinVel += (targetVel - mod.spinVel) * (1 - Math.pow(0.94, dt / 40));
      /* Opening effects: the wire is a dim ghost turning fast, then flares to full while the spin settles. */
      const fx = mod.fx, since = fx ? now - fx.t0 : 1e9;
      mod.alphaMul = !fx ? 1 : since < fx.igniteAt ? fx.ghost : fx.ghost + (1 - fx.ghost) * Math.min(1, (since - fx.igniteAt) / 700);
      const boost = !fx ? 1 : 1 + (fx.boost - 1) * Math.pow(1 - Math.max(0, Math.min(1, (since - fx.igniteAt) / fx.boostMs)), 2);
      mod.yaw = (mod.yaw + mod.spinVel * boost * (dt / 40)) % (Math.PI * 2);
      if (mod.yaw < 0) mod.yaw += Math.PI * 2;

      /* Counter-rotating habitat rings */
      const m = mod.model;
      for (let i = 0; i < m.rings.length; i++) {
        m.rings[i].angle += m.rings[i].speed * (dt / 40);
      }

      /* Smooth vessel approach/departure offset in cradles */
      for (let i = 0; i < mod.cradles.length; i++) {
        const c = mod.cradles[i];
        c.offset += (c.targetOffset - c.offset) * (1 - Math.pow(0.955, dt / 40));
      }

      /* Beacon clock (doubles rate during Red Alert) */
      mod.beaconClock += dt * (mod.alerting ? 2 : 1);

      /* Rotate the 3 left hologram plate outlines on unrelated periods */
      const plateSpeeds = [0.22, -0.14, 0.17];
      for (let i = 0; i < 3; i++) {
        mod.plateAngles[i] = (mod.plateAngles[i] + plateSpeeds[i] * (dt / 40)) % 360;
        if (mod.parts && mod.parts.plateRotors[i]) {
          mod.parts.plateRotors[i].setAttribute('transform', `rotate(${mod.plateAngles[i].toFixed(1)})`);
        }
      }

      mod.render(now);
      if ((mod.frameN = (mod.frameN || 0) + 1) % 4 === 0) mod.updateReadouts();      // text writes at 15 Hz, the canvas runs at the display rate
    },

    render() {
      const ctx = mod.ctx2d, m = mod.model;
      if (!ctx || !m) return;

      const hw = CW / 2, hh = CH / 2;
      const tt = performance.now(), swayP = LCARS.REDUCED ? 0 : 0.11 * Math.sin(tt / 2700), breath = LCARS.REDUCED ? 1 : 1 + 0.02 * Math.sin(tt / 3660);
      const camDist = 780, focal = 810 * mod.cam.zoom * breath;
      const cy = Math.cos(mod.yaw), sy = Math.sin(mod.yaw);
      const cp = Math.cos(mod.cam.pitch + swayP), sp = Math.sin(mod.cam.pitch + swayP);
      const alertOn = mod.alerting;

      ctx.clearRect(0, 0, CW, CH);
      ctx.globalAlpha = mod.alphaMul ?? 1;

      /* Subtle CAD spatial reference ring & crosshairs */
      ctx.save();
      ctx.strokeStyle = alertOn ? 'rgba(130, 32, 22, 0.24)' : 'rgba(47, 55, 73, 0.30)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(28, hh); ctx.lineTo(CW - 28, hh);
      ctx.moveTo(hw, 24); ctx.lineTo(hw, CH - 24);
      ctx.stroke();
      const refR = 232 * Math.min(1.45, 0.8 + mod.cam.zoom * 0.2);
      ctx.beginPath();
      ctx.ellipse(hw, hh, refR, Math.max(0.5, refR * Math.abs(Math.sin(mod.cam.pitch + swayP + 0.08))), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const project = (x, y, z) => {
        const x1 = x * cy + z * sy;
        const z1 = -x * sy + z * cy;
        const y2 = y * cp - z1 * sp;
        const z2 = y * sp + z1 * cp;
        const vz = camDist - z2;
        if (vz < 40) return null;
        const s = focal / vz;
        return [hw + x1 * s, hh + y2 * s, z2];
      };

      /* 5 depth buckets for crisp batched depth-cued strokes */
      const mainBuckets = [[], [], [], [], []];
      const coreBuckets = [[], [], [], [], []];
      const vesselEdges = [];

      const pushSeg = (buckets, a, b) => {
        const pa = project(a[0], a[1], a[2]);
        const pb = project(b[0], b[1], b[2]);
        if (!pa || !pb) return;
        const zAvg = (pa[2] + pb[2]) * 0.5;
        let bi = Math.floor(((zAvg + 260) / 520) * 5);
        if (bi < 0) bi = 0; else if (bi > 4) bi = 4;
        buckets[bi].push(pa[0], pa[1], pb[0], pb[1]);
      };

      /* Outer spine (ring by ring during intro) */
      const maxSpine = Math.min(m.outerSpine.length, mod.intro.spineRings);
      for (let r = 0; r < maxSpine; r++) {
        const segs = m.outerSpine[r];
        for (let i = 0; i < segs.length; i++) pushSeg(mainBuckets, segs[i][0], segs[i][1]);
      }

      /* Spine inner core wireframe */
      if (mod.coreOn && mod.intro.coreVisible) {
        for (let i = 0; i < m.coreEdges.length; i++) pushSeg(coreBuckets, m.coreEdges[i][0], m.coreEdges[i][1]);
      }

      /* Three habitat rings (counter-rotating, individually tilted) */
      const ringCount = Math.min(m.rings.length, mod.intro.rings);
      for (let ri = 0; ri < ringCount; ri++) {
        const rg = m.rings[ri];
        const ca = Math.cos(rg.angle), sa = Math.sin(rg.angle);
        const cxr = Math.cos(rg.rx), sxr = Math.sin(rg.rx);
        const czr = Math.cos(rg.rz), szr = Math.sin(rg.rz);
        const xform = (p) => {
          const lx = p[0] * ca + p[2] * sa;
          const lz = -p[0] * sa + p[2] * ca;
          const ly = p[1];
          const tx = lx * czr - ly * szr;
          const ty1 = lx * szr + ly * czr;
          const ty2 = ty1 * cxr - lz * sxr;
          const tz2 = ty1 * sxr + lz * cxr;
          return [tx, ty2 + rg.y, tz2];
        };
        for (let i = 0; i < rg.edges.length; i++) {
          pushSeg(mainBuckets, xform(rg.edges[i][0]), xform(rg.edges[i][1]));
        }
      }

      /* Six docking arms & eight cradle frames */
      if (mod.intro.arms) {
        for (let i = 0; i < m.armEdges.length; i++) pushSeg(mainBuckets, m.armEdges[i][0], m.armEdges[i][1]);
      }

      /* Eight tiny vessels parked in the cradles */
      if (mod.intro.vessels) {
        for (let ci = 0; ci < m.cradles.length; ci++) {
          const cr = m.cradles[ci], st = mod.cradles[ci];
          const off = st ? st.offset : 0;
          const bx = cr.cx + cr.dirX * off;
          const by = cr.cy;
          const bz = cr.cz + cr.dirZ * off;
          const vPt = (p) => [
            bx + cr.dirX * p[0] + cr.tanX * p[2],
            by + p[1],
            bz + cr.dirZ * p[0] + cr.tanZ * p[2],
          ];
          const hot = alertOn || (st && st.state !== 'DOCKED');
          for (let e = 0; e < m.vesselHull.length; e++) {
            const pa = project(...vPt(m.vesselHull[e][0]));
            const pb = project(...vPt(m.vesselHull[e][1]));
            if (pa && pb) vesselEdges.push([pa[0], pa[1], pb[0], pb[1], hot]);
          }
        }
      }

      /* Stroke depth buckets: core first, then main wireframe, then vessels */
      const mainStyles = alertOn
        ? [
            ['rgba(175, 34, 18, 0.22)', 0.75],
            ['rgba(225, 58, 34, 0.42)', 0.95],
            ['rgba(239, 45, 24, 0.64)', 1.20],
            ['rgba(255, 103, 83, 0.84)', 1.48],
            ['rgba(255, 162, 134, 0.96)', 1.78],
          ]
        : [
            ['rgba(42, 113, 147, 0.22)', 0.75],
            ['rgba(55, 166, 209, 0.40)', 0.95],
            ['rgba(55, 166, 209, 0.60)', 1.20],
            ['rgba(103, 202, 240, 0.80)', 1.45],
            ['rgba(147, 225, 255, 0.95)', 1.75],
          ];
      const coreStyles = alertOn
        ? [
            ['rgba(252, 197, 157, 0.16)', 0.65],
            ['rgba(252, 197, 157, 0.30)', 0.80],
            ['rgba(255, 151, 123, 0.48)', 0.95],
            ['rgba(255, 151, 123, 0.66)', 1.15],
            ['rgba(250, 227, 199, 0.84)', 1.35],
          ]
        : [
            ['rgba(109, 116, 140, 0.20)', 0.65],
            ['rgba(158, 165, 186, 0.36)', 0.80],
            ['rgba(103, 202, 240, 0.52)', 0.95],
            ['rgba(147, 225, 255, 0.72)', 1.15],
            ['rgba(223, 225, 232, 0.88)', 1.35],
          ];

      const flushBuckets = (buckets, styles) => {
        for (let b = 0; b < 5; b++) {
          const arr = buckets[b];
          if (!arr.length) continue;
          ctx.strokeStyle = styles[b][0];
          ctx.lineWidth = styles[b][1];
          ctx.beginPath();
          for (let i = 0; i < arr.length; i += 4) {
            ctx.moveTo(arr[i], arr[i + 1]);
            ctx.lineTo(arr[i + 2], arr[i + 3]);
          }
          ctx.stroke();
        }
      };

      flushBuckets(coreBuckets, coreStyles);
      flushBuckets(mainBuckets, mainStyles);

      /* Vessels drawn crisp on top */
      if (vesselEdges.length) {
        ctx.lineWidth = 1.35;
        ctx.strokeStyle = alertOn ? 'rgba(255, 103, 83, 0.95)' : 'rgba(147, 225, 255, 0.94)';
        ctx.beginPath();
        for (let i = 0; i < vesselEdges.length; i++) {
          const v = vesselEdges[i];
          if (!v[4]) { ctx.moveTo(v[0], v[1]); ctx.lineTo(v[2], v[3]); }
        }
        ctx.stroke();

        ctx.strokeStyle = alertOn ? 'rgba(255, 151, 123, 0.98)' : 'rgba(252, 197, 157, 0.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < vesselEdges.length; i++) {
          const v = vesselEdges[i];
          if (v[4]) { ctx.moveTo(v[0], v[1]); ctx.lineTo(v[2], v[3]); }
        }
        ctx.stroke();
      }

      /* 24 stepped beacon points */
      if (mod.intro.beacons) {
        const rg3 = m.rings[2];
        const ca = Math.cos(rg3.angle), sa = Math.sin(rg3.angle);
        const cxr = Math.cos(rg3.rx), sxr = Math.sin(rg3.rx);
        const czr = Math.cos(rg3.rz), szr = Math.sin(rg3.rz);

        for (let i = 0; i < m.beacons.length; i++) {
          const bc = m.beacons[i];
          let pt = bc.pt;
          if (bc.kind === 'ring3') {
            const lx = pt[0] * ca + pt[2] * sa;
            const lz = -pt[0] * sa + pt[2] * ca;
            const ly = pt[1];
            const tx = lx * czr - ly * szr;
            const ty1 = lx * szr + ly * czr;
            pt = [tx, ty1 * cxr - lz * sxr + rg3.y, ty1 * sxr + lz * cxr];
          }
          const pr = project(pt[0], pt[1], pt[2]);
          /* Discrete 4-step light cycle */
          const cyc = ((mod.beaconClock / bc.period) + bc.phase) % 1;
          const alpha = cyc < 0.34 ? 1 : cyc < 0.58 ? 0.38 : cyc < 0.78 ? 0.1 : 1;

          if (mod.parts && mod.parts.beaconTicks[i]) {
            mod.parts.beaconTicks[i].setAttribute('opacity', alpha.toFixed(2));
            mod.parts.beaconTicks[i].setAttribute('fill', alertOn ? 'var(--o2)' : 'var(--c3)');
          }
          if (!pr) continue;
          const depthScale = Math.max(0.55, Math.min(1.25, (pr[2] + 280) / 480));
          const rad = (1.9 + (alpha > 0.8 ? 0.9 : 0)) * depthScale;
          ctx.fillStyle = alertOn
            ? `rgba(255, 72, 42, ${(alpha * 0.95).toFixed(2)})`
            : `rgba(252, 197, 157, ${(alpha * 0.92).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pr[0], pr[1], rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },

    updateReadouts() {
      if (!mod.built) return;
      const P = mod.parts;
      const azDeg = ((mod.yaw * 180) / Math.PI) % 360;
      const elDeg = (mod.cam.pitch * 180) / Math.PI;
      const degPerSec = (mod.spinVel * 25 * 180) / Math.PI;
      P.azTxt.textContent = `${azDeg.toFixed(1).padStart(5, '0')}°`;
      P.elTxt.textContent = `+${elDeg.toFixed(1)}°`;
      P.spinTxt.textContent = Math.abs(degPerSec) < 0.2
        ? 'HOLD 0.0°/S'
        : `${degPerSec > 0 ? '+' : ''}${degPerSec.toFixed(1)}°/S ${degPerSec > 0 ? 'CW' : 'CCW'}`;
      P.zoomValTxt.textContent = `${mod.cam.zoom.toFixed(2)}X`;
      const normZoom = Math.max(0.03, Math.min(1, Math.log2(mod.cam.zoom) / 3));
      P.zoomFill.setAttribute('width', (14 + normZoom * 328).toFixed(1));
    },

    /* ---------- lifecycle ---------- */
    enter(ctx) {
      const { sc } = ctx, P = mod.parts, core = LCARS.core, R = LCARS.R;
      mod.active = true;
      mod.sc = sc;
      mod.lastTick = performance.now();
      mod.nextReverseAt = mod.lastTick + R.range(20000, 40000);
      mod.cradles.forEach((c) => { c.busy = false; });

      if (LCARS.REDUCED) {
        mod.fx = null;
        mod.intro = { spineRings: 9, coreVisible: true, rings: 3, arms: true, vessels: true, beacons: true };
        mod.render(performance.now());
        mod.updateReadouts();
        return 0;
      }

      /* Opening camera: far away, below the horizon, ghosted and turning fast; dolly-in after the build. */
      const zi = mod.zoomIdx || 0, toZ = ZOOMS[zi], toP = [0.35, 0.30, 0.24, 0.18][zi];
      mod.cam.zoom = 0.55 * toZ; mod.cam.pitch = -0.18; mod.tween = null;
      mod.fx = { t0: performance.now(), igniteAt: 5600, ghost: 0.24, boost: 4, boostMs: 6500 };
      sc.after(5000, () => { mod.tween = { t0: performance.now(), dur: 5200, fromZoom: mod.cam.zoom, toZoom: toZ, fromPitch: mod.cam.pitch, toPitch: toP }; });
      sc.after(5600, () => LCARS.motion.ignite(mod.canvas, { flare: 1.9, ms: 800, sc }));

      /* Reset progressive wireframe build flags */
      mod.intro = { spineRings: 0, coreVisible: false, rings: 0, arms: false, vessels: false, beacons: false };

      /* Prepare SVG sections for uneven staged reveal */
      core.prepare([P.frame, P.header, P.bottom, P.microLeft, P.microRight, P.rightFooter]);
      core.prepare([P.controls], { dx: -46 });
      core.prepare(P.plates, { dx: -34 });
      core.prepare([P.rightFrame], { dx: 44 });
      core.prepare(P.dockRows, { dx: 28 });

      /* Score: frame & plates -> spine ring-by-ring -> habitat rings -> arms & vessels -> tables */
      const spineSteps = [];
      const spineDelays = [95, 85, 110, 80, 95, 90, 105, 85, 115];
      for (let r = 1; r <= 9; r++) {
        spineSteps.push([spineDelays[r - 1], () => { mod.intro.spineRings = r; }]);
      }

      const introLen = sc.chain([
        [60,  () => { core.release(P.frame); core.release(P.header); core.release(P.bottom); }],
        [240, () => core.release(P.controls)],
        [180, () => { core.release(P.plates[0]); core.release(P.rightFrame); }],
        [140, () => core.release(P.plates[1])],
        [170, () => core.release(P.plates[2])],
        [220, () => { mod.intro.spineRings = 1; }],
        ...spineSteps.slice(1),
        [150, () => { mod.intro.coreVisible = true; }],
        [260, () => { mod.intro.rings = 1; }],
        [240, () => { mod.intro.rings = 2; }],
        [290, () => { mod.intro.rings = 3; }],
        [260, () => { mod.intro.arms = true; }],
        [220, () => { mod.intro.vessels = true; mod.intro.beacons = true; }],
        [200, () => {
          P.dockRows.forEach((row, i) => sc.after(i * 75, () => { core.release(row); core.flick(row, 1); }));
        }],
        [320, () => {
          core.release(P.microLeft);
          core.release(P.microRight);
          core.release(P.rightFooter);
          P.mxLeft.reveal(sc);
          P.mxRight.reveal(sc);
        }],
      ], 1.5);

      /* Live 3D wireframe redraw loop (only active while module is on screen) */
      let raf = 0;
      const loop = (t) => { raf = requestAnimationFrame(loop); mod.step(t); };
      raf = requestAnimationFrame(loop);
      sc.onClear(() => cancelAnimationFrame(raf));

      /* Ambient text matrices */
      P.mxLeft.run(sc);
      P.mxRight.run(sc);

      /* Unrelated-period cradle state transitions */
      mod.cradles.forEach((c, i) => {
        const scheduleNext = () => {
          sc.after(c.period + R.range(-2400, 3200), () => {
            if (!mod.active) return;
            mod.cycleCradle(i);
            scheduleNext();
          });
        };
        sc.after(R.range(4500, 14000) + i * 1900, () => {
          if (!mod.active) return;
          mod.cycleCradle(i);
          scheduleNext();
        });
      });

      /* Subtle periodic plate telemetry jitter on unrelated clock */
      sc.every(4700, () => {
        if (!mod.active || !P.plateVals) return;
        const hull = (93.6 + R.range(0, 1.4)).toFixed(1);
        const pwr = (4.65 + R.range(0, 0.38)).toFixed(2);
        P.plateVals[1].textContent = `${hull} %`;
        P.plateVals[2].textContent = `${pwr} GW`;
      });

      mod.syncButtons();
      mod.paintTable(false);
      return Math.max(introLen + 450, 11500);
    },

    exit() {
      mod.active = false;
      mod.sc = null;
      mod.fx = null; mod.alphaMul = 1;
    },

    alert(on) {
      mod.alerting = !!on;
      if (!mod.built) return;
      const P = mod.parts;
      const brCol = on ? 'var(--o2)' : 'var(--c3)';
      const plCol = on ? 'var(--o2)' : 'var(--c1)';
      P.canvasBorder.setAttribute('stroke', plCol);
      P.rightBorder.setAttribute('stroke', plCol);
      P.brackets.forEach((b, i) => b.setAttribute('stroke', i % 2 === 0 ? brCol : (on ? 'var(--o3)' : 'var(--g4)')));
      P.plateStrokes.forEach((s) => s.setAttribute('stroke', on ? 'var(--o2)' : 'var(--c2)'));
      P.headerStatus.textContent = on ? 'CONDITION RED • TRAFFIC HOLD' : 'ORBITAL LOCK • NOMINAL';
      P.headerStatus.setAttribute('fill', on ? 'var(--o3)' : 'var(--c3)');
      P.headerAccent.setAttribute('fill', on ? 'var(--o1)' : 'var(--c3)');
      P.dockHeadAccent.setAttribute('fill', on ? 'var(--o1)' : 'var(--o3)');
      P.dockSub.textContent = on ? 'EMERGENCY LOCKDOWN • ALL BAYS HOLD' : 'BAY TRAFFIC MATRIX • AUTO-CYCLE';
      P.zoomFill.setAttribute('fill', on ? 'var(--o3)' : 'var(--c4)');
      mod.syncButtons();
      mod.paintTable(true);
      mod.render(performance.now());
    },

    /* Autopilot tasks (closure `mod` used so `this` never breaks) */
    tasks: [
      {
        p: 0.3,
        run() {
          if (!mod.built || !mod.active) return;
          let next = LCARS.R.int(0, ZOOMS.length - 1);
          if (next === mod.zoomIdx) next = (next + 1) % ZOOMS.length;
          mod.setZoom(next);
        },
      },
      {
        p: 0.3,
        run() {
          if (!mod.built || !mod.active) return;
          mod.setCore(!mod.coreOn);
        },
      },
      {
        p: 0.2,
        run() {
          if (!mod.built || !mod.active || !mod.sc) return;
          const prev = mod.spinOn;
          mod.setSpin(!prev);
          mod.sc.after(12000, () => {
            if (mod.active) mod.setSpin(prev);
          });
        },
      },
      {
        p: 0.4,
        run() {
          if (!mod.built || !mod.active) return;
          mod.runArrivalSequence();
        },
      },
    ],
  };

  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(mod);
})();
