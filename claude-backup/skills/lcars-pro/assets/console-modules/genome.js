/* Genome Analysis module.
   Wide 3D double-helix hero (26 spinning rungs + 26 end-on axial ring pairs via LCARS.motion.hero),
   a dense 9-row stepped base-pair stream with crossing strands and periodic sweep bracket,
   an 8x8 codon frequency matrix with stepping scan bracket, and a protein synthesis card with
   graduated integrity gauge and mini molecular bond motifs. All data is synthetic and fictional. */
(function () {
  'use strict';

  const SEQUENCES = [
    { name: 'GAMMA-7491',   fold: 'FOLD IV-B',  iso: 'ISO-04B', cls: 'CLASS IV',  len: [1320, 1680], mass: [48.2, 62.4], integrity: [91.2, 97.8], angles: ['121°', '92°', '176°'] },
    { name: 'DELTA-4108',   fold: 'FOLD II-A',  iso: 'ISO-11C', cls: 'CLASS II',  len: [980, 1290],  mass: [36.4, 47.9], integrity: [84.5, 95.4], angles: ['120°', '89°', '172°'] },
    { name: 'SIGMA-8824',   fold: 'FOLD VI-D',  iso: 'ISO-07A', cls: 'CLASS VI',  len: [1710, 2140], mass: [64.1, 79.6], integrity: [88.0, 96.9], angles: ['122°', '94°', '177°'] },
    { name: 'KAPPA-3190',   fold: 'FOLD III-C', iso: 'ISO-02F', cls: 'CLASS III', len: [1120, 1460], mass: [41.5, 53.8], integrity: [78.4, 91.2], angles: ['120°', '91°', '174°'] },
    { name: 'THETA-6047',   fold: 'FOLD V-A',   iso: 'ISO-09E', cls: 'CLASS V',   len: [1540, 1920], mass: [56.8, 71.2], integrity: [89.6, 98.4], angles: ['122°', '92°', '177°'] },
    { name: 'OMEGA-2519',   fold: 'FOLD I-B',   iso: 'ISO-14D', cls: 'CLASS I',   len: [860, 1180],  mass: [31.9, 43.7], integrity: [82.1, 93.8], angles: ['119°', '89°', '171°'] },
    { name: 'LAMBDA-9372',  fold: 'FOLD VII-A', iso: 'ISO-06B', cls: 'CLASS VII', len: [1890, 2320], mass: [70.2, 86.5], integrity: [90.4, 97.1], angles: ['123°', '94°', '178°'] },
    { name: 'EPSILON-5614', fold: 'FOLD IV-C',  iso: 'ISO-12A', cls: 'CLASS IV',  len: [1240, 1590], mass: [45.6, 58.9], integrity: [86.2, 95.9], angles: ['121°', '91°', '175°'] },
  ];

  const BASES = ['A', 'C', 'G', 'T'];
  const BASE_PAIRS = [['A', 'T'], ['T', 'A'], ['G', 'C'], ['C', 'G']];
  const STOP_CODONS = new Set(['TAA', 'TAG', 'TGA']);
  const STATUSES = ['CODON REBUILDING', 'VERIFYING', 'STABLE'];
  const SPIN_STEPS = [
    { label: '1X', mult: 1, omega: '0.84 RAD/S' },
    { label: '2X', mult: 2, omega: '1.68 RAD/S' },
    { label: '3X', mult: 3, omega: '2.51 RAD/S' },
  ];

  /* 64 standard codons mapped into an 8x8 reduced table */
  const CODONS_8X8 = [];
  for (let r = 0; r < 8; r++) {
    const row = [];
    const b1 = BASES[r >> 1];
    for (let c = 0; c < 8; c++) {
      const b2 = BASES[((r & 1) << 1) | (c >> 2)];
      const b3 = BASES[c & 3];
      row.push(b1 + b2 + b3);
    }
    CODONS_8X8.push(row);
  }
  const CODON_ROW_LAB = ['A•AC', 'A•GT', 'C•AC', 'C•GT', 'G•AC', 'G•GT', 'T•AC', 'T•GT'];

  /* Layout constants inside content area x 231..1800, y 130..900 (left strip y 168..858) */
  const LX = 231, LW = 182;

  const HX = 440, HY = 136, HW = 1350, HH = 446;   // Hero panel: GENOME COMPARISON (y 136..582)
  const N_RUNGS = 26, HERO_W = 1240, HERO_H = 286, PROF_H = 96, RUNG_LEN = 90, SPIN_PER = 7.5;
  const RUNG_PAD = 56, RUNG_SPAN = HERO_W - RUNG_PAD * 2;

  const SX = 440, SY = 595, SW = 1350, SH = 168;   // Stream panel: BASE-PAIR STREAM (y 595..763)
  const STREAM_ROW_Y = [620, 632, 656, 668, 680, 704, 716, 728, 751];
  const LABELED_ROWS = new Set([1, 4, 7]);
  const SEG_CLASSES = ['gn-sg2', 'gn-sg3', 'gn-sg4', 'gn-sg5', 'gn-sc1', 'gn-sc2', 'gn-sc3', 'gn-sc4', 'gn-so3'];

  const MX = 440, MY = 777, MW = 650, MH = 121;    // Bottom left: CODON MATRIX (x 440..1090, y 777..898)
  const PX = 1106, PY = 777, PW = 684, PH = 121;   // Bottom right: PROTEIN CARD (x 1106..1790, y 777..898)

  /* Disciplined stroke weights */
  const W_STRUCT = 2.4;
  const W_DETAIL = 1.4;
  const W_TICK = 0.8;

  const CSS = `
  .gn-mod .gn-c1 { fill: var(--c1); }
  .gn-mod .gn-c2 { fill: var(--c2); }
  .gn-mod .gn-c3 { fill: var(--c3); }
  .gn-mod .gn-c4 { fill: var(--c4); }
  .gn-mod .gn-c5 { fill: var(--c5); }
  .gn-mod .gn-g2 { fill: var(--g2); }
  .gn-mod .gn-g3 { fill: var(--g3); }
  .gn-mod .gn-g4 { fill: var(--g4); }
  .gn-mod .gn-g5 { fill: var(--g5); }
  .gn-mod .gn-g6 { fill: var(--g6); }
  .gn-mod .gn-o3 { fill: var(--o3); }
  .gn-mod .gn-o4 { fill: var(--o4); }
  .gn-mod .gn-cap { fill: var(--c5); }
  .gn-mod .gn-bond-bar { fill: var(--g4); }
  .gn-mod .gn-spine { fill: var(--g3); opacity: .82; }
  .gn-mod .gn-ring-out { fill: none; stroke: var(--g5); stroke-width: 2.4; }
  .gn-mod .gn-ring-in { fill: none; stroke-width: 1.6; }
  .gn-mod .gn-ri-c4 { stroke: var(--c4); }
  .gn-mod .gn-ri-c3 { stroke: var(--c3); }
  .gn-mod .gn-ri-c2 { stroke: var(--c2); }
  .gn-mod .gn-ri-g5 { stroke: var(--g5); }
  .gn-mod .gn-ri-o3 { stroke: var(--o3); }
  .gn-mod .gn-strand-c2 { fill: none; stroke: var(--c2); stroke-width: 2.4; }
  .gn-mod .gn-strand-c3 { fill: none; stroke: var(--c3); stroke-width: 2.4; }
  .gn-mod .gn-strand-c4 { fill: none; stroke: var(--c4); stroke-width: 2.4; }
  .gn-mod .gn-strand-o3 { fill: none; stroke: var(--o3); stroke-width: 2.4; }
  .gn-mod .gn-strand-dot { fill: var(--c4); }
  .gn-mod .gn-strand-dot-o { fill: var(--o3); }
  .gn-mod .gn-sg2 { fill: var(--g2); }
  .gn-mod .gn-sg3 { fill: var(--g3); }
  .gn-mod .gn-sg4 { fill: var(--g4); }
  .gn-mod .gn-sg5 { fill: var(--g5); }
  .gn-mod .gn-sc1 { fill: var(--c1); }
  .gn-mod .gn-sc2 { fill: var(--c2); }
  .gn-mod .gn-sc3 { fill: var(--c3); }
  .gn-mod .gn-sc4 { fill: var(--c4); }
  .gn-mod .gn-so3 { fill: var(--o3); }
  .gn-mod .gn-seg-flare { filter: brightness(2.1) saturate(1.4); }
  .gn-mod .gn-no-bonds .gn-bond-el { opacity: 0 !important; }
  .gn-mod .gn-btn-on rect.gn-bface { stroke: var(--c4); stroke-width: 1.4; }

  /* Alert state: recolours helix rungs, caps, rings and crossing strands to orange-red ramp */
  .gn-alert .gn-c1, .gn-alert .gn-c2 { fill: var(--o1); }
  .gn-alert .gn-c3, .gn-alert .gn-g4, .gn-alert .gn-g5 { fill: var(--o2); }
  .gn-alert .gn-c4, .gn-alert .gn-g6 { fill: var(--o3); }
  .gn-alert .gn-o3, .gn-alert .gn-o4 { fill: var(--o4); }
  .gn-alert .gn-cap { fill: var(--o4); }
  .gn-alert .gn-spine { fill: var(--o2); }
  .gn-alert .gn-bond-bar { fill: var(--o3); }
  .gn-alert .gn-ring-out { stroke: var(--o2); }
  .gn-alert .gn-ri-c4, .gn-alert .gn-ri-c3, .gn-alert .gn-ri-c2, .gn-alert .gn-ri-g5 { stroke: var(--o3); }
  .gn-alert .gn-ri-o3 { stroke: var(--o4); }
  .gn-alert .gn-strand-c2, .gn-alert .gn-strand-c3 { stroke: var(--o2); }
  .gn-alert .gn-strand-c4, .gn-alert .gn-strand-o3 { stroke: var(--o3); }
  .gn-alert .gn-strand-dot, .gn-alert .gn-strand-dot-o { fill: var(--o4); }
  .gn-alert .gn-sc3, .gn-alert .gn-sc4 { fill: var(--o2); }
  .gn-alert .gn-so3 { fill: var(--o4); }`;

  function setRate(anim, rate) {
    if (!anim) return;
    try {
      if (typeof anim.updatePlaybackRate === 'function') anim.updatePlaybackRate(rate);
      else anim.playbackRate = rate;
    } catch (e) { /* finished */ }
  }

  function setPlayState(anims, paused) {
    anims.forEach((a) => {
      if (!a) return;
      try { paused ? a.pause() : a.play(); } catch (e) { /* finished */ }
    });
  }

  function cancelList(anims) {
    anims.forEach((a) => {
      if (!a) return;
      try { a.cancel(); } catch (e) { /* gone */ }
    });
    anims.length = 0;
  }

  function poseStr(p) {
    return `translate3d(${p.x || 0}px, ${p.y || 0}px, ${p.z || 0}px) rotateX(${p.rx || 0}deg) rotateY(${p.ry || 0}deg) rotateZ(${p.rz || 0}deg) scale(${p.s ?? 1})`;
  }

  function pickSegClass(rng) {
    const roll = rng();
    if (roll < 0.07) return 'gn-so3';
    if (roll < 0.36) return rng.pick(['gn-sc1', 'gn-sc2', 'gn-sc3', 'gn-sc4']);
    return rng.pick(['gn-sg2', 'gn-sg3', 'gn-sg4', 'gn-sg5']);
  }

  function randomCodon(rng) {
    return rng.pick(BASES) + rng.pick(BASES) + rng.pick(BASES);
  }

  /* Compact molecular bond motifs for the right column of the Protein Card */
  function buildMiniBonds(parent, x0, y0) {
    const { el, g, text } = LCARS;
    const G = g(parent);
    const items = [
      { tag: 'C-N', ang: '121°' },
      { tag: 'S-S', ang: '92°' },
      { tag: 'N·O', ang: '176°' },
    ];
    const groups = [];
    const angleNodes = [];
    const blinks = [];

    items.forEach((it, idx) => {
      const y = y0 + idx * 30;
      const mg = g(G);
      el('rect', { x: x0, y, width: 104, height: 26, fill: '#070d15' }, mg);
      el('rect', { x: x0, y, width: 3, height: 26, fill: idx === 1 ? 'var(--c2)' : 'var(--g3)' }, mg);
      const cy = y + 13;

      if (idx === 0) {
        el('polyline', { points: `${x0 + 10},${cy + 5} ${x0 + 25},${cy - 3} ${x0 + 42},${cy + 3} ${x0 + 57},${cy - 5}`, fill: 'none', stroke: 'var(--g5)', 'stroke-width': W_DETAIL }, mg);
        el('line', { x1: x0 + 25, y1: cy - 3, x2: x0 + 25, y2: cy - 10, stroke: 'var(--c3)', 'stroke-width': W_DETAIL }, mg);
        el('circle', { cx: x0 + 25, cy: cy - 3, r: 3.4, fill: '#070d15', stroke: 'var(--c4)', 'stroke-width': W_DETAIL }, mg);
        el('circle', { cx: x0 + 42, cy: cy + 3, r: 3.4, fill: '#070d15', stroke: 'var(--c3)', 'stroke-width': W_DETAIL }, mg);
        blinks.push(el('circle', { cx: x0 + 25, cy: cy - 3, r: 1.5, fill: 'var(--c5)' }, mg));
      } else if (idx === 1) {
        el('polyline', { points: `${x0 + 10},${cy - 6} ${x0 + 24},${cy} ${x0 + 44},${cy} ${x0 + 57},${cy + 6}`, fill: 'none', stroke: 'var(--g4)', 'stroke-width': W_DETAIL }, mg);
        el('line', { x1: x0 + 24, y1: cy, x2: x0 + 44, y2: cy, stroke: 'var(--c4)', 'stroke-width': W_STRUCT }, mg);
        el('circle', { cx: x0 + 24, cy, r: 3.8, fill: '#070d15', stroke: 'var(--c4)', 'stroke-width': W_DETAIL }, mg);
        el('circle', { cx: x0 + 44, cy, r: 3.8, fill: '#070d15', stroke: 'var(--c4)', 'stroke-width': W_DETAIL }, mg);
        blinks.push(el('circle', { cx: x0 + 24, cy, r: 1.7, fill: 'var(--o4)' }, mg));
        blinks.push(el('circle', { cx: x0 + 44, cy, r: 1.7, fill: 'var(--o4)' }, mg));
      } else {
        const ring = `${x0 + 11},${cy - 4} ${x0 + 19},${cy - 8} ${x0 + 27},${cy - 4} ${x0 + 27},${cy + 4} ${x0 + 19},${cy + 8} ${x0 + 11},${cy + 4}`;
        el('polygon', { points: ring, fill: 'none', stroke: 'var(--g4)', 'stroke-width': W_DETAIL }, mg);
        el('line', { x1: x0 + 29, y1: cy, x2: x0 + 46, y2: cy, stroke: 'var(--c4)', 'stroke-width': W_DETAIL, 'stroke-dasharray': '2.5 2.5' }, mg);
        el('circle', { cx: x0 + 50, cy, r: 3.4, fill: '#070d15', stroke: 'var(--c4)', 'stroke-width': W_DETAIL }, mg);
        blinks.push(el('circle', { cx: x0 + 50, cy, r: 1.6, fill: 'var(--c5)' }, mg));
      }

      text(mg, x0 + 99, y + 11, it.tag, { anchor: 'end', fill: 'var(--c3)', size: 10, weight: 600, ls: '.04em' });
      angleNodes.push(text(mg, x0 + 99, y + 22, it.ang, { anchor: 'end', fill: 'var(--g4)', size: 9, weight: 500 }));
      groups.push(mg);
    });

    return { group: G, groups, angleNodes, blinks };
  }

  const mod = {
    id: 'genome',
    label: 'Genome',
    title: 'Genome Analysis',
    frame: 'standard',

    built: false,
    alerting: false,
    frozen: false,
    showBonds: true,
    testing: false,
    spinIdx: 0,
    statusIdx: 2,
    seqIdx: 0,
    matrixCol: 0,
    matrixDir: 1,
    seq: null,
    rungData: [],
    spinAnims: [],
    swayAnims: [],
    codonRowAnims: [],
    sweepAnim: null,
    testAnim: null,

    build(layer) {
      const { el, g, block, panel, text, lights, FMT, R } = LCARS;
      const M = LCARS.motion;
      const P = (this.parts = {});

      if (!document.getElementById('gn-css')) {
        const st = document.createElement('style');
        st.id = 'gn-css';
        st.textContent = CSS;
        document.head.appendChild(st);
      }
      layer.classList.add('gn-mod');
      this.layerEl = layer;

      this.seqSc = LCARS.core.scope();
      this.testSc = LCARS.core.scope();
      this.freezeSc = LCARS.core.scope();

      const defs = el('defs', null, layer);

      /* ==================== CONTROLS COLUMN (x 231..413, y 168..858) ==================== */
      const ctrlG = (P.ctrlG = g(layer));
      P.ctrlRows = [];

      /* Header strip */
      const hdrRow = g(ctrlG);
      el('rect', { x: LX, y: 170, width: LW, height: 4, fill: 'var(--g3)' }, hdrRow);
      el('rect', { x: LX, y: 170, width: 42, height: 4, fill: 'var(--c3)' }, hdrRow);
      text(hdrRow, LX, 192, 'GENOME BAY 04', { fill: 'var(--g5)', size: 16, weight: 600, ls: '.04em' });
      P.leftLive = text(hdrRow, LX + LW, 192, 'SEQ-LIVE', { anchor: 'end', fill: 'var(--c3)', size: 13, weight: 500 });
      text(hdrRow, LX, 211, '3D HELIX // 26 BASE PAIRS', { fill: 'var(--g4)', size: 11.5, weight: 400, ls: '.04em' });
      el('line', { x1: LX, y1: 220, x2: LX + LW, y2: 220, stroke: 'var(--g2)', 'stroke-width': W_TICK }, hdrRow);
      P.ctrlRows.push(hdrRow);

      /* Five controls (fleet.js keyboard + click parity) */
      P.btns = {};
      P.btnBars = {};
      P.spinPips = [];
      const btnDefs = [
        { key: 'new',    id: 'gn:new',    label: 'NEW SEQUENCE',   fill: 'var(--c2)', color: 'var(--c5)', dot: 'var(--o3)', bar: 'var(--c3)' },
        { key: 'spin',   id: 'gn:spin',   label: 'SPIN RATE 1X',   fill: 'var(--g3)', color: '#000',      dot: true,        bar: 'var(--c2)' },
        { key: 'freeze', id: 'gn:freeze', label: 'FREEZE',         fill: 'var(--g3)', color: '#000',      dot: true,        bar: 'var(--g4)' },
        { key: 'bonds',  id: 'gn:bonds',  label: 'BONDS',          fill: 'var(--c2)', color: 'var(--c5)', dot: true,        bar: 'var(--c4)' },
        { key: 'test',   id: 'gn:test',   label: 'INTEGRITY TEST', fill: 'var(--g4)', color: '#000',      dot: true,        bar: 'var(--c2)' },
      ];
      btnDefs.forEach((d, i) => {
        const y = 230 + i * 42;
        const rg = g(ctrlG);
        if (d.key === 'spin') {
          for (let k = 0; k < 3; k++) {
            P.spinPips.push(el('rect', { x: LX, y: y + (2 - k) * 12, width: 6, height: 9, fill: k === 0 ? 'var(--c4)' : 'var(--g2)' }, rg));
          }
        } else {
          P.btnBars[d.key] = el('rect', { x: LX, y, width: 6, height: 34, fill: d.bar }, rg);
        }
        const b = block(rg, LX + 10, y, LW - 10, 34, {
          label: d.label, size: 16, btn: true, id: d.id, fill: d.fill, color: d.color, dot: d.dot,
        });
        b.rect.classList.add('gn-bface');
        P.btns[d.key] = b;
        P.ctrlRows.push(rg);
      });

      /* Strand telemetry */
      const telRow = g(ctrlG);
      text(telRow, LX, 456, 'STRAND TELEMETRY', { fill: 'var(--g4)', size: 11.5, weight: 600, ls: '.06em' });
      P.metrics = {};
      [
        ['gc', 'GC RATIO', 'var(--c4)'],
        ['at', 'AT RATIO', 'var(--g5)'],
        ['var', 'VARIANTS', 'var(--o4)'],
        ['omega', 'ANGULAR VEL', 'var(--c3)'],
      ].forEach(([k, lab, col], i) => {
        const y = 478 + i * 22;
        text(telRow, LX, y, lab, { fill: 'var(--g4)', size: 12, weight: 500 });
        P.metrics[k] = text(telRow, LX + LW, y, '--', { anchor: 'end', fill: col, size: 13, weight: 500 });
        el('line', { x1: LX, y1: y + 6, x2: LX + LW, y2: y + 6, stroke: 'var(--g2)', 'stroke-width': W_TICK }, telRow);
      });
      P.ctrlRows.push(telRow);

      /* Four ambient dashbars */
      const dashRow = g(ctrlG);
      P.dashEls = [];
      for (let i = 0; i < 4; i++) {
        const y = 562 + i * 9;
        el('rect', { x: LX, y, width: LW, height: 3.5, fill: 'var(--g1)' }, dashRow);
        P.dashEls.push(el('rect', { x: LX, y, width: LW, height: 3.5, fill: i === 2 ? 'var(--o3)' : i % 2 ? 'var(--c3)' : 'var(--g4)' }, dashRow));
      }
      LCARS.core.ambient.dashbar(P.dashEls, [6, 28]);
      P.ctrlRows.push(dashRow);

      /* Variant loci list (flat dark strips, no 1 px borders) */
      const varHdr = g(ctrlG);
      text(varHdr, LX, 616, 'VARIANT LOCI', { fill: 'var(--o4)', size: 11.5, weight: 600, ls: '.06em' });
      P.varCountTxt = text(varHdr, LX + LW, 616, '03 FLAG', { anchor: 'end', fill: 'var(--g4)', size: 11, weight: 500 });
      P.ctrlRows.push(varHdr);

      P.varRows = [];
      for (let i = 0; i < 4; i++) {
        const y = 626 + i * 29;
        const rg = g(ctrlG);
        el('rect', { x: LX, y, width: LW, height: 23, fill: '#060c14' }, rg);
        const pip = el('rect', { x: LX, y, width: 4, height: 23, fill: 'var(--o3)' }, rg);
        const loc = text(rg, LX + 12, y + 15.5, 'BP-00', { fill: 'var(--g5)', size: 12, weight: 500 });
        const bp = text(rg, LX + 78, y + 15.5, 'G-C', { fill: 'var(--c4)', size: 12, weight: 500 });
        const tag = text(rg, LX + LW - 6, y + 15.5, 'VAR', { anchor: 'end', fill: 'var(--o4)', size: 11, weight: 600 });
        P.varRows.push({ g: rg, pip, loc, bp, tag });
        P.ctrlRows.push(rg);
      }

      /* Lower micro-telemetry matrix & stepped light row (<= y 858) */
      const footRow = g(ctrlG);
      el('line', { x1: LX, y1: 752, x2: LX + LW, y2: 752, stroke: 'var(--g2)', 'stroke-width': W_TICK }, footRow);
      P.leftMx = LCARS.core.matrix(footRow, {
        x: LX, y: 774, rows: 3, cols: [0, 62, 124], pitch: 17, size: 11,
        gen: (c) => (c === 0 ? FMT.pair() : c === 1 ? FMT.dec() : FMT.tag()),
        color: (c) => (c === 2 ? 'var(--c3)' : 'var(--g4)'),
      });
      P.leftLights = lights(footRow, LX + 4, 848, 11, { fill: 'var(--g6)', pitch: 15, r: 3.1 });
      LCARS.core.ambient.lights([...P.leftLights.children], [13, 39]);
      P.ctrlRows.push(footRow);

      /* ==================== PANEL 1: HERO — GENOME COMPARISON ==================== */
      P.heroPanel = panel(layer, HX, HY, HW, HH, {
        title: 'GENOME COMPARISON', tag: 'HELIX 26-BP // 3D', corner: 'tl', tone: 'gray', bar: 28, stem: 12,
      });
      const hIn = P.heroPanel;
      const hContent = g(hIn.g);
      const heroX = Math.round(hIn.x + (hIn.w - HERO_W) / 2); // 502
      const heroY = hIn.y + 12;                                // headroom: the top letters must clear the header bar even while the strip sways
      const profY = heroY + HERO_H + 3;                        // 460

      /* Subtle structural guides inside hero panel */
      P.heroDrawPaths = [];
      const guideTop = el('line', { x1: heroX + 36, y1: heroY + HERO_H / 2 - RUNG_LEN, x2: heroX + HERO_W - 36, y2: heroY + HERO_H / 2 - RUNG_LEN, stroke: 'var(--g2)', 'stroke-width': W_TICK, opacity: 0.45 }, hContent);
      const guideBot = el('line', { x1: heroX + 36, y1: heroY + HERO_H / 2 + RUNG_LEN, x2: heroX + HERO_W - 36, y2: heroY + HERO_H / 2 + RUNG_LEN, stroke: 'var(--g2)', 'stroke-width': W_TICK, opacity: 0.45 }, hContent);
      const sepLine = el('line', { x1: heroX + 36, y1: profY - 1, x2: heroX + HERO_W - 36, y2: profY - 1, stroke: 'var(--g2)', 'stroke-width': W_TICK, opacity: 0.55 }, hContent);
      P.heroDrawPaths.push(guideTop, guideBot, sepLine);

      /* Side micro-captions in the hero margins (zero overlap with 1240 px hero boxes) */
      text(hContent, hIn.x + 8, heroY + 26, "5'→3'", { fill: 'var(--c3)', size: 11, weight: 600 });
      text(hContent, hIn.x + 8, heroY + HERO_H / 2 + 4, 'STRAND', { fill: 'var(--g4)', size: 10, weight: 500, ls: '.06em' });
      text(hContent, hIn.x + 8, heroY + HERO_H - 12, "3'→5'", { fill: 'var(--g4)', size: 11, weight: 600 });
      text(hContent, hIn.x + 8, profY + PROF_H / 2 + 4, 'AXIAL', { fill: 'var(--c3)', size: 10, weight: 500, ls: '.06em' });
      P.heroModeTag = text(hContent, hIn.x + hIn.w - 8, heroY + 26, 'SPIN 1X', { anchor: 'end', fill: 'var(--c3)', size: 11, weight: 600 });
      text(hContent, hIn.x + hIn.w - 8, heroY + HERO_H - 12, '26 BP', { anchor: 'end', fill: 'var(--g4)', size: 11, weight: 500 });
      text(hContent, hIn.x + hIn.w - 8, profY + PROF_H / 2 + 4, 'RING', { anchor: 'end', fill: 'var(--g4)', size: 10, weight: 500, ls: '.06em' });
      for (let i = 0; i < 11; i++) {
        const ty = heroY + 46 + i * 19;
        const maj = i % 5 === 0;
        el('line', { x1: hIn.x + 8, y1: ty, x2: hIn.x + (maj ? 22 : 15), y2: ty, stroke: maj ? 'var(--g4)' : 'var(--g2)', 'stroke-width': W_TICK }, hContent);
        el('line', { x1: hIn.x + hIn.w - (maj ? 22 : 15), y1: ty, x2: hIn.x + hIn.w - 8, y2: ty, stroke: maj ? 'var(--g4)' : 'var(--g2)', 'stroke-width': W_TICK }, hContent);
      }

      /* 3D Hero 1: Wide double-helix strip (1240 x 286) */
      P.hero = M.hero(hContent, heroX, heroY, HERO_W, HERO_H, { perspective: 1200 });
      P.hero.svg.classList.add('gn-mod');
      /* 3D Hero 2: Thin end-on ring-pairs strip (1240 x 96) */
      P.prof = M.hero(hContent, heroX, profY, HERO_W, PROF_H, { perspective: 1200 });
      P.prof.svg.classList.add('gn-mod');

      /* 2 px centre spine hairline inside hero 1 (toggleable with BONDS) */
      P.spineLine = el('rect', { x: 36, y: HERO_H / 2 - 1, width: HERO_W - 72, height: 2, class: 'gn-spine gn-bond-el' }, P.hero.g);

      /* Build 26 rungs, 52 edge base letters (size 26), and 26 end-on ring pairs */
      P.rungs = [];
      P.rings = [];
      P.rungNodes = [];
      P.ringNodes = [];
      P.topLetters = [];
      P.botLetters = [];

      const midY = HERO_H / 2;
      const ringCy = PROF_H / 2;
      for (let i = 0; i < N_RUNGS; i++) {
        const x = RUNG_PAD + i * (RUNG_SPAN / (N_RUNGS - 1));

        /* Rung group (spins around X axis) */
        const rg = g(P.hero.g);
        const topHalf = el('rect', { x: x - 7, y: midY - RUNG_LEN, width: 14, height: RUNG_LEN - 9, rx: 7, class: 'gn-c4' }, rg);
        const botHalf = el('rect', { x: x - 7, y: midY + 9, width: 14, height: RUNG_LEN - 9, rx: 7, class: 'gn-g5' }, rg);
        const bondHair = el('rect', { x: x - 1, y: midY - 9, width: 2, height: 18, class: 'gn-bond-bar gn-bond-el' }, rg);
        const bondTick = el('rect', { x: x - 4, y: midY - 0.6, width: 8, height: 1.2, class: 'gn-bond-bar gn-bond-el' }, rg);
        const capTop = el('circle', { cx: x, cy: midY - RUNG_LEN, r: 7.5, class: 'gn-cap' }, rg);
        const capBot = el('circle', { cx: x, cy: midY + RUNG_LEN, r: 7.5, class: 'gn-cap' }, rg);
        P.rungs.push(rg);
        P.rungNodes.push({ g: rg, x, topHalf, botHalf, bondHair, bondTick, capTop, capBot });

        /* Edge base letters A C G T (size 26) along top and bottom */
        P.topLetters.push(text(P.hero.g, x, 30, 'A', { anchor: 'middle', size: 26, weight: 500, fill: 'var(--g5)' }));
        P.botLetters.push(text(P.hero.g, x, HERO_H - 10, 'T', { anchor: 'middle', size: 26, weight: 500, fill: 'var(--g4)' }));

        /* End-on ring pair (spins around Y axis) */
        const ringG = g(P.prof.g);
        const outerE = el('ellipse', { cx: x, cy: ringCy, rx: 18, ry: 22, class: 'gn-ring-out' }, ringG);
        const innerE = el('ellipse', { cx: x, cy: ringCy, rx: 8, ry: 10, class: 'gn-ring-in gn-ri-c4' }, ringG);
        const axisDot = el('circle', { cx: x, cy: ringCy, r: 1.8, class: 'gn-bond-bar gn-bond-el' }, ringG);
        P.rings.push(ringG);
        P.ringNodes.push({ g: ringG, x, outerE, innerE, axisDot });
      }

      /* Graduated tick scale of hairlines running under both hero boxes */
      const scaleY = profY + PROF_H + 5; // 561
      const scaleX0 = heroX + RUNG_PAD;
      const scaleBase = el('line', { x1: scaleX0 - 16, y1: scaleY, x2: scaleX0 + RUNG_SPAN + 16, y2: scaleY, stroke: 'var(--g3)', 'stroke-width': W_TICK }, hContent);
      P.heroDrawPaths.push(scaleBase);
      P.scaleTicks = [];
      for (let i = 0; i <= 100; i++) {
        const tx = scaleX0 + (i / 100) * RUNG_SPAN;
        const isRung = i % 4 === 0;
        const isMaj = i % 20 === 0;
        const len = isMaj ? 8 : isRung ? 5.5 : 3;
        const tk = el('line', { x1: tx, y1: scaleY, x2: tx, y2: scaleY + len, stroke: isMaj ? 'var(--c3)' : isRung ? 'var(--g4)' : 'var(--g2)', 'stroke-width': isMaj ? W_DETAIL : W_TICK }, hContent);
        if (isRung) P.scaleTicks.push(tk);
      }
      for (let i = 0; i < N_RUNGS; i += 5) {
        const tx = scaleX0 + i * (RUNG_SPAN / (N_RUNGS - 1));
        text(hContent, tx, scaleY + 18, String(i + 1).padStart(2, '0'), { anchor: 'middle', fill: 'var(--g4)', size: 10, weight: 500 });
      }
      text(hContent, scaleX0 + RUNG_SPAN, scaleY + 18, '26', { anchor: 'middle', fill: 'var(--g4)', size: 10, weight: 500 });

      /* Integrity Test notched bracket (sweeps left-to-right across hero in 6 s) */
      P.scanBracket = g(hContent);
      const sbX = scaleX0;
      el('line', { x1: sbX, y1: heroY + 6, x2: sbX, y2: scaleY - 1, stroke: 'var(--c4)', 'stroke-width': W_DETAIL, opacity: 0.85 }, P.scanBracket);
      el('path', { d: `M${sbX - 18} ${heroY + 18}V${heroY + 6}H${sbX + 18}V${heroY + 18}`, fill: 'none', stroke: 'var(--c4)', 'stroke-width': W_STRUCT }, P.scanBracket);
      el('path', { d: `M${sbX - 18} ${scaleY - 13}V${scaleY - 1}H${sbX + 18}V${scaleY - 13}`, fill: 'none', stroke: 'var(--c4)', 'stroke-width': W_STRUCT }, P.scanBracket);
      el('rect', { x: sbX - 4, y: heroY + HERO_H / 2 - 4, width: 8, height: 8, fill: 'var(--c5)' }, P.scanBracket);
      P.scanBracket.style.opacity = '0';

      /* ==================== PANEL 2: CODON FIELD — BASE-PAIR STREAM ==================== */
      P.streamPanel = panel(layer, SX, SY, SW, SH, {
        title: 'BASE-PAIR STREAM', tag: '9-CH CODON FIELD', corner: 'tr', tone: 'dim', bar: 20, stem: 10,
      });
      const sIn = P.streamPanel;
      const sClipId = 'gnStreamClip';
      const sClip = el('clipPath', { id: sClipId }, defs);
      el('rect', { x: sIn.x + 4, y: sIn.y + 1, width: sIn.w - 8, height: sIn.h - 2 }, sClip);
      const sWrap = g(sIn.g, { 'clip-path': `url(#${sClipId})` });

      /* Nine rows of 28..40 bar segments each (widths 14..120, height 9); rows 1, 4, 7 have codon labels */
      P.codonRows = [];
      P.codonSegs = [];
      const rowPeriods = [13, 21, 17, 29, 11, 34, 19, 39, 25];
      const rowSteps = [14, 20, 16, 24, 12, 22, 18, 24, 15];

      for (let r = 0; r < 9; r++) {
        const ry = STREAM_ROW_Y[r];
        const slideG = g(sWrap);
        const loopG = g(slideG);
        const hasLabels = LABELED_ROWS.has(r);

        /* Generate a seamless periodic tile (~430..530 px, 8..10 varied segments of widths 14..120)
           and repeat 4x so total segments per row = 32..40 and translateX by +-pitch wraps seamlessly. */
        const tileSegs = [];
        let tileW = 0;
        const targetTile = R.range(435, 525);
        while (tileW < targetTile && tileSegs.length < 10) {
          const w = R.chance(0.16) ? R.int(72, 118) : R.chance(0.45) ? R.int(34, 68) : R.int(14, 32);
          const gap = R.int(3, 6);
          const cls = pickSegClass(R);
          const cod = randomCodon(R);
          tileSegs.push({ x: tileW, w, cls, cod });
          tileW += w + gap;
        }

        const dir = r % 2 === 0 ? -1 : 1; // alternating leftward / rightward drift
        const rowSegs = [];
        for (let rep = 0; rep < 4; rep++) {
          const ox = sIn.x + 4 + rep * tileW;
          for (let j = 0; j < tileSegs.length; j++) {
            const sd = tileSegs[j];
            const sx = ox + sd.x;
            const rect = el('rect', { x: sx, y: ry, width: sd.w, height: 9, class: sd.cls }, loopG);
            const segObj = { rect, x: sx - sIn.x, w: sd.w, cls: sd.cls, row: r, label: null };
            if (hasLabels && sd.w >= 26) {
              segObj.label = text(loopG, sx + sd.w / 2, ry + 19.5, sd.cod, {
                anchor: 'middle', size: 11, weight: 500, fill: 'var(--g4)', ls: '.04em',
              });
            }
            rowSegs.push(segObj);
            P.codonSegs.push(segObj);
          }
        }

        P.codonRows.push({
          slideG, loopG, pitch: tileW, dir, period: rowPeriods[r], steps: rowSteps[r], segs: rowSegs,
        });
      }

      /* Crossing hairline strands (2.4 px, cyan + one orange) between codon rows */
      P.crossingG = g(sWrap, { class: 'gn-bond-el' });
      P.crossingStrands = [];
      const strandSpecs = [
        { cls: 'gn-strand-c3', dot: 'gn-strand-dot',   d: `M${sIn.x + 88} 631H${sIn.x + 210}L${sIn.x + 234} 667H${sIn.x + 370}L${sIn.x + 392} 703H${sIn.x + 478}`, p: [88, 631, 478, 703] },
        { cls: 'gn-strand-c4', dot: 'gn-strand-dot',   d: `M${sIn.x + 310} 679H${sIn.x + 455}L${sIn.x + 485} 727H${sIn.x + 640}L${sIn.x + 662} 667H${sIn.x + 760}`, p: [310, 679, 760, 667] },
        { cls: 'gn-strand-c2', dot: 'gn-strand-dot',   d: `M${sIn.x + 540} 631H${sIn.x + 668}L${sIn.x + 694} 679H${sIn.x + 840}`, p: [540, 631, 840, 679] },
        { cls: 'gn-strand-o3', dot: 'gn-strand-dot-o', d: `M${sIn.x + 690} 715H${sIn.x + 820}L${sIn.x + 848} 667H${sIn.x + 988}L${sIn.x + 1012} 727H${sIn.x + 1110}`, p: [690, 715, 1110, 727] },
        { cls: 'gn-strand-c3', dot: 'gn-strand-dot',   d: `M${sIn.x + 880} 631H${sIn.x + 995}L${sIn.x + 1020} 679H${sIn.x + 1170}L${sIn.x + 1192} 750H${sIn.x + 1280}`, p: [880, 631, 1280, 750] },
        { cls: 'gn-strand-c4', dot: 'gn-strand-dot',   d: `M${sIn.x + 140} 715H${sIn.x + 265}L${sIn.x + 288} 750H${sIn.x + 430}`, p: [140, 715, 430, 750] },
        { cls: 'gn-strand-c2', dot: 'gn-strand-dot',   d: `M${sIn.x + 1040} 655H${sIn.x + 1150}L${sIn.x + 1176} 703H${sIn.x + 1310}`, p: [1040, 655, 1310, 703] },
      ];
      strandSpecs.forEach((sp) => {
        const sg = g(P.crossingG);
        const path = el('path', { d: sp.d, class: sp.cls, 'stroke-linecap': 'square', 'stroke-linejoin': 'miter' }, sg);
        el('circle', { cx: sIn.x + sp.p[0], cy: sp.p[1], r: 2.6, class: sp.dot }, sg);
        el('circle', { cx: sIn.x + sp.p[2], cy: sp.p[3], r: 2.6, class: sp.dot }, sg);
        P.crossingStrands.push({ g: sg, path, period: R.range(4.2, 8.8) });
      });

      /* Periodic vertical sweeping bracket across the codon field */
      P.codonBracket = g(sWrap);
      const cbX = sIn.x + 8;
      el('rect', { x: cbX, y: sIn.y + 3, width: 22, height: sIn.h - 6, fill: 'var(--c4)', opacity: 0.1 }, P.codonBracket);
      el('line', { x1: cbX + 11, y1: sIn.y + 3, x2: cbX + 11, y2: sIn.y + sIn.h - 3, stroke: 'var(--c4)', 'stroke-width': W_DETAIL }, P.codonBracket);
      el('path', { d: `M${cbX} ${sIn.y + 12}V${sIn.y + 3}H${cbX + 22}V${sIn.y + 12}`, fill: 'none', stroke: 'var(--c4)', 'stroke-width': W_STRUCT }, P.codonBracket);
      el('path', { d: `M${cbX} ${sIn.y + sIn.h - 12}V${sIn.y + sIn.h - 3}H${cbX + 22}V${sIn.y + sIn.h - 12}`, fill: 'none', stroke: 'var(--c4)', 'stroke-width': W_STRUCT }, P.codonBracket);
      P.codonBracket.style.opacity = '0';
      P.codonSweepW = sIn.w - 38;

      /* ==================== PANEL 3: BOTTOM LEFT — CODON MATRIX (8x8) ==================== */
      P.matrixPanel = panel(layer, MX, MY, MW, MH, {
        title: 'CODON MATRIX', tag: '64-STATE 8X8', corner: 'tl', tone: 'cyan', bar: 20, stem: 10,
      });
      const mIn = P.matrixPanel;
      const gx0 = mIn.x + 42, gy0 = mIn.y + 5, gpx = 51, gpy = 11.2, gcw = 47, gch = 9.4;

      for (let r = 0; r < 8; r++) {
        text(mIn.g, gx0 - 5, gy0 + r * gpy + 7.5, CODON_ROW_LAB[r], { anchor: 'end', fill: 'var(--g4)', size: 8.5, weight: 500 });
      }

      P.matrixCells = [];
      P.matrixCellNodes = [];
      const opSteps = [0.12, 0.42, 0.68, 1, 0.68, 0.42];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cx = gx0 + c * gpx, cy = gy0 + r * gpy;
          const cod = CODONS_8X8[r][c];
          const isStop = STOP_CODONS.has(cod);
          const isStart = cod === 'ATG';
          const cg = g(mIn.g);
          el('rect', { x: cx, y: cy, width: gcw, height: gch, fill: '#081018' }, cg);
          const baseFill = isStop ? 'var(--o2)' : isStart ? 'var(--c3)' : (r + c) % 3 === 0 ? 'var(--c2)' : 'var(--g3)';
          const fillR = el('rect', { x: cx + 1, y: cy + 1, width: gcw - 2, height: gch - 2, fill: baseFill }, cg);
          text(cg, cx + gcw / 2, cy + 7.8, cod, { anchor: 'middle', fill: 'var(--g6)', size: 8.5, weight: 600, ls: '.04em' });
          const per = R.range(7800, 31000);
          LCARS.amb.add(fillR, opSteps, [0.16, 0.18, 0.21, 0.19, 0.14, 0.12].map((f) => f * per), 'opacity');
          P.matrixCells.push({ g: cg, rect: fillR, cod, isStop, isStart, baseFill });
          P.matrixCellNodes.push(cg);
        }
      }

      /* Stepping scanning bracket on the 8x8 matrix */
      const brkH = 8 * gpy - 1.5;
      P.matrixScan = g(mIn.g);
      P.matrixScanTop = el('path', { d: `M${gx0 - 2} ${gy0 + 8}V${gy0 - 2}H${gx0 + gcw + 2}V${gy0 + 8}`, fill: 'none', stroke: 'var(--c4)', 'stroke-width': W_STRUCT }, P.matrixScan);
      P.matrixScanBot = el('path', { d: `M${gx0 - 2} ${gy0 + brkH - 8}V${gy0 + brkH + 2}H${gx0 + gcw + 2}V${gy0 + brkH - 8}`, fill: 'none', stroke: 'var(--c4)', 'stroke-width': W_STRUCT }, P.matrixScan);
      el('line', { x1: gx0 - 2, y1: gy0 + 8, x2: gx0 - 2, y2: gy0 + brkH - 8, stroke: 'var(--c3)', 'stroke-width': W_TICK, opacity: 0.55 }, P.matrixScan);
      el('line', { x1: gx0 + gcw + 2, y1: gy0 + 8, x2: gx0 + gcw + 2, y2: gy0 + brkH - 8, stroke: 'var(--c3)', 'stroke-width': W_TICK, opacity: 0.55 }, P.matrixScan);
      P.matrixPitch = gpx;

      /* Right info & quantization strip inside CODON MATRIX */
      const mrx = mIn.x + 462;
      el('line', { x1: mrx - 8, y1: mIn.y + 6, x2: mrx - 8, y2: mIn.y + mIn.h - 6, stroke: 'var(--g2)', 'stroke-width': W_TICK }, mIn.g);
      text(mIn.g, mrx, mIn.y + 15, 'SCAN COLUMN', { fill: 'var(--g4)', size: 10, weight: 600, ls: '.06em' });
      P.matrixColTxt = text(mIn.g, mrx + 162, mIn.y + 16, 'COL 01', { anchor: 'end', fill: 'var(--c4)', size: 13, weight: 600 });
      P.matrixSpanTxt = text(mIn.g, mrx, mIn.y + 30, 'AAA • CAA • GAA • TAA', { fill: 'var(--g5)', size: 10, weight: 500, ls: '.03em' });
      [1, 0.65, 0.4, 0.12].forEach((op, i) => {
        const lx = mrx + i * 41, ly = mIn.y + 42;
        el('rect', { x: lx, y: ly, width: 14, height: 8, fill: '#081018' }, mIn.g);
        el('rect', { x: lx + 1, y: ly + 1, width: 12, height: 6, fill: 'var(--c3)', opacity: op }, mIn.g);
        text(mIn.g, lx + 17, ly + 7.5, op.toFixed(1), { fill: 'var(--g4)', size: 9, weight: 500 });
      });
      for (let i = 0; i < 20; i++) {
        el('line', { x1: mrx + i * 8.4, y1: mIn.y + 60, x2: mrx + i * 8.4, y2: mIn.y + (i % 5 === 0 ? 69 : 65), stroke: i % 5 === 0 ? 'var(--g4)' : 'var(--g2)', 'stroke-width': W_TICK }, mIn.g);
      }
      const mLights = lights(mIn.g, mrx + 4, mIn.y + 84, 10, { fill: 'var(--c4)', pitch: 15.5, r: 2.8 });
      LCARS.core.ambient.lights([...mLights.children], [11, 33]);

      /* ==================== PANEL 4: BOTTOM RIGHT — PROTEIN CARD ==================== */
      P.cardPanel = panel(layer, PX, PY, PW, PH, {
        title: 'PROTEIN CARD', tag: 'SYNTHESIS PROFILE', corner: 'tr', tone: 'gray', bar: 20, stem: 10,
      });
      const cIn = P.cardPanel;
      const c1x = cIn.x + 12;

      /* Col 1: Sequence name (size 30), metadata, LENGTH & MASS */
      P.cardNameG = g(cIn.g);
      P.seqName = text(P.cardNameG, c1x, cIn.y + 34, 'GAMMA-7491', { fill: 'var(--c4)', size: 30, weight: 400, ls: '.02em' });
      P.seqName.fitWidth = 244;
      LCARS.fit(P.seqName);
      P.seqMeta = text(P.cardNameG, c1x, cIn.y + 50, 'ISO-04B  •  FOLD IV-B  •  CLASS IV', { fill: 'var(--g4)', size: 11, weight: 500, ls: '.03em' });
      el('line', { x1: c1x, y1: cIn.y + 57, x2: c1x + 244, y2: cIn.y + 57, stroke: 'var(--g2)', 'stroke-width': W_TICK }, P.cardNameG);

      P.cardSpecG = g(cIn.g);
      text(P.cardSpecG, c1x, cIn.y + 71, 'LENGTH', { fill: 'var(--g4)', size: 10, weight: 600, ls: '.06em' });
      P.valLen = text(P.cardSpecG, c1x, cIn.y + 90, '-- BP', { fill: 'var(--g6)', size: 18, weight: 500 });
      text(P.cardSpecG, c1x + 124, cIn.y + 71, 'MASS', { fill: 'var(--g4)', size: 10, weight: 600, ls: '.06em' });
      P.valMass = text(P.cardSpecG, c1x + 124, cIn.y + 90, '-- KDA', { fill: 'var(--c4)', size: 18, weight: 500 });

      /* Col 2: Graduated integrity gauge + cycling status + result line */
      const c2x = cIn.x + 278, gw = 262;
      el('line', { x1: c2x - 10, y1: cIn.y + 8, x2: c2x - 10, y2: cIn.y + cIn.h - 8, stroke: 'var(--g2)', 'stroke-width': W_TICK }, cIn.g);

      P.cardGaugeG = g(cIn.g);
      text(P.cardGaugeG, c2x, cIn.y + 15, 'STRUCTURAL INTEGRITY', { fill: 'var(--g4)', size: 10.5, weight: 600, ls: '.06em' });
      P.valInt = text(P.cardGaugeG, c2x + gw, cIn.y + 16, '94.2 %', { anchor: 'end', fill: 'var(--c5)', size: 16, weight: 500 });

      const gy = cIn.y + 29;
      for (let i = 0; i <= 25; i++) {
        const tx = c2x + (i / 25) * gw;
        const maj = i % 5 === 0;
        el('line', { x1: tx, y1: gy - (maj ? 8 : 4.5), x2: tx, y2: gy - 1, stroke: maj ? 'var(--g4)' : 'var(--g2)', 'stroke-width': maj ? W_DETAIL : W_TICK }, P.cardGaugeG);
        if (maj) {
          const anchor = i === 0 ? 'start' : i === 25 ? 'end' : 'middle';
          text(P.cardGaugeG, tx, gy + 18, String(i * 4).padStart(2, '0'), { anchor, fill: 'var(--g4)', size: 8.5, weight: 500 });
        }
      }
      el('rect', { x: c2x, y: gy, width: gw, height: 8, fill: 'var(--g1)' }, P.cardGaugeG);
      P.gaugeFill = el('rect', { x: c2x, y: gy + 1.5, width: 10, height: 5, fill: 'var(--c3)' }, P.cardGaugeG);
      for (let i = 1; i < 20; i++) {
        el('line', { x1: c2x + (i / 20) * gw, y1: gy, x2: c2x + (i / 20) * gw, y2: gy + 8, stroke: '#04080e', 'stroke-width': W_TICK }, P.cardGaugeG);
      }
      /* 80% threshold hairline */
      el('line', { x1: c2x + gw * 0.8, y1: gy - 4, x2: c2x + gw * 0.8, y2: gy + 11, stroke: 'var(--o3)', 'stroke-width': W_DETAIL }, P.cardGaugeG);
      P.gaugeNeedle = g(P.cardGaugeG);
      el('line', { x1: 0, y1: gy - 3, x2: 0, y2: gy + 10, stroke: 'var(--g6)', 'stroke-width': W_DETAIL }, P.gaugeNeedle);
      el('polygon', { points: `0,${gy - 4} -3.5,${gy - 8.5} 3.5,${gy - 8.5}`, fill: 'var(--c5)' }, P.gaugeNeedle);
      P.gaugeBounds = { x: c2x, w: gw };

      /* Cycling status strip */
      P.cardStatusG = g(cIn.g);
      const sty = cIn.y + 54;
      P.statusBg = el('rect', { x: c2x, y: sty, width: gw, height: 22, fill: '#070e17' }, P.cardStatusG);
      el('rect', { x: c2x, y: sty, width: 52, height: 22, fill: 'var(--g3)' }, P.cardStatusG);
      text(P.cardStatusG, c2x + 46, sty + 15, 'STATUS', { anchor: 'end', fill: '#000', size: 11, weight: 600 });
      P.statusPip = el('rect', { x: c2x + 58, y: sty + 6, width: 6, height: 10, fill: 'var(--c3)' }, P.cardStatusG);
      P.statusTxt = text(P.cardStatusG, c2x + 70, sty + 16, 'STABLE', { fill: 'var(--c4)', size: 14, weight: 500, ls: '.04em' });
      P.statusSeq = text(P.cardStatusG, c2x + gw - 6, sty + 14.5, '03/03', { anchor: 'end', fill: 'var(--g4)', size: 10, weight: 500 });

      P.testResult = text(P.cardStatusG, c2x, cIn.y + 91, 'DIAGNOSTIC: STANDBY — READY', { fill: 'var(--c3)', size: 10.5, weight: 500, ls: '.04em' });
      P.testResult.fitWidth = gw;
      LCARS.fit(P.testResult);

      /* Col 3: Three compact molecular bond glyphs */
      const c3x = cIn.x + 556;
      el('line', { x1: c3x - 8, y1: cIn.y + 8, x2: c3x - 8, y2: cIn.y + cIn.h - 8, stroke: 'var(--g2)', 'stroke-width': W_TICK }, cIn.g);
      P.miniBonds = buildMiniBonds(cIn.g, c3x, cIn.y + 6);
      LCARS.core.ambient.blink(P.miniBonds.blinks, [1.8, 4.9]);

      /* Wire controls (click + keyboard Enter/Space parity) */
      const act = (id, b) => {
        if (!id || !id.startsWith('gn:')) return;
        if (b) LCARS.flick(b);
        const cmd = id.slice(3);
        if (cmd === 'new') this.newSequence();
        else if (cmd === 'spin') this.cycleSpin();
        else if (cmd === 'freeze') this.setFrozen(!this.frozen);
        else if (cmd === 'bonds') this.toggleBonds();
        else if (cmd === 'test') this.runIntegrityTest();
      };
      layer.addEventListener('click', (e) => {
        const b = e.target.closest('.btn');
        if (b) act(b.getAttribute('data-id'), b);
      });
      layer.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const b = e.target.closest('.btn');
        if (b) { e.preventDefault(); act(b.getAttribute('data-id'), b); }
      });

      this.built = true;
      this.seedSequence(false);
      this.syncControls();
      this.applyAlert();
    },

    /* Generate a cohesive fictional sequence and paint rung letters, colours & card data */
    seedSequence(advance) {
      const { R, rng } = LCARS;
      if (advance) this.seqIdx = (this.seqIdx + 1 + R.int(0, SEQUENCES.length - 2)) % SEQUENCES.length;
      const base = SEQUENCES[this.seqIdx];
      const r = rng(R.int(1000, 999999));

      const len = r.int(base.len[0], base.len[1]);
      const mass = r.range(base.mass[0], base.mass[1]);
      const integrity = r.range(base.integrity[0], base.integrity[1]);

      /* One concentrated variant cluster (3-4 rungs) keeps orange restrained and purposeful */
      const vCenter = r.int(5, N_RUNGS - 7);
      const variants = new Set([vCenter, vCenter + 1, vCenter + 3]);
      if (r.chance(0.55)) variants.add((vCenter + r.int(6, 11)) % N_RUNGS);

      this.rungData = [];
      let gcCount = 0;
      for (let i = 0; i < N_RUNGS; i++) {
        const pair = r.pick(BASE_PAIRS);
        const isGC = pair[0] === 'G' || pair[0] === 'C';
        if (isGC) gcCount++;
        this.rungData.push({
          a: pair[0], b: pair[1], isGC,
          variant: variants.has(i),
          delta: r.range(0.1, 0.9).toFixed(1),
        });
      }

      const gcPct = Math.round((gcCount / N_RUNGS) * 100);
      this.seq = {
        ...base, len, mass, integrity, gcPct, atPct: 100 - gcPct,
        variants: [...variants].sort((a, b) => a - b),
      };

      this.paintSequence();
    },

    paintSequence() {
      const P = this.parts, s = this.seq;
      if (!P || !s) return;

      /* Paint 26 rungs, base letters, ring inner accents, and scale variant ticks */
      this.rungData.forEach((rg, i) => {
        const rn = P.rungNodes[i];
        const ring = P.ringNodes[i];
        let clsA, clsB, ringCls;
        if (rg.variant) {
          clsA = 'gn-o3'; clsB = 'gn-c2'; ringCls = 'gn-ri-o3';
        } else if (rg.a === 'A') {
          clsA = 'gn-c4'; clsB = 'gn-g5'; ringCls = 'gn-ri-c4';
        } else if (rg.a === 'T') {
          clsA = 'gn-g5'; clsB = 'gn-c3'; ringCls = 'gn-ri-c3';
        } else if (rg.a === 'G') {
          clsA = 'gn-c3'; clsB = 'gn-g6'; ringCls = 'gn-ri-c3';
        } else {
          clsA = 'gn-g4'; clsB = 'gn-c2'; ringCls = 'gn-ri-c2';
        }
        rn.topHalf.setAttribute('class', clsA);
        rn.botHalf.setAttribute('class', clsB);
        ring.innerE.setAttribute('class', `gn-ring-in ${ringCls}`);

        P.topLetters[i].textContent = rg.a;
        P.botLetters[i].textContent = rg.b;
        P.topLetters[i].setAttribute('fill', rg.variant ? 'var(--o3)' : 'var(--g5)');
        P.botLetters[i].setAttribute('fill', rg.variant ? 'var(--o4)' : 'var(--g4)');

        if (P.scaleTicks[i]) {
          P.scaleTicks[i].setAttribute('stroke', rg.variant ? 'var(--o3)' : i % 5 === 0 ? 'var(--c3)' : 'var(--g4)');
        }
      });

      /* Controls column telemetry & variant loci */
      P.metrics.gc.textContent = `${s.gcPct}.0 %`;
      P.metrics.at.textContent = `${s.atPct}.0 %`;
      P.metrics.var.textContent = `${String(s.variants.length).padStart(2, '0')} LOCI`;
      P.metrics.omega.textContent = this.frozen ? '0.00 RAD/S' : SPIN_STEPS[this.spinIdx].omega;

      P.varCountTxt.textContent = `${String(s.variants.length).padStart(2, '0')} FLAG`;
      P.varRows.forEach((row, i) => {
        const idx = s.variants[i];
        if (idx != null) {
          const rg = this.rungData[idx];
          row.g.style.opacity = '1';
          row.loc.textContent = `BP-${String(idx + 1).padStart(2, '0')}`;
          row.bp.textContent = `${rg.a}-${rg.b}  Δ${rg.delta}`;
          row.tag.textContent = 'VAR';
          row.pip.setAttribute('fill', 'var(--o3)');
        } else {
          row.g.style.opacity = '0.32';
          row.loc.textContent = 'BP---';
          row.bp.textContent = 'NOMINAL';
          row.tag.textContent = '--';
          row.pip.setAttribute('fill', 'var(--g3)');
        }
      });

      /* Protein card readouts */
      P.seqName.textContent = s.name;
      LCARS.fit(P.seqName);
      P.seqMeta.textContent = `${s.iso}  •  ${s.fold}  •  ${s.cls}`;
      P.valLen.textContent = `${s.len.toLocaleString('en-US')} BP`;
      P.valMass.textContent = `${s.mass.toFixed(2)} KDA`;
      P.valInt.textContent = `${s.integrity.toFixed(1)} %`;
      this.setGauge(s.integrity, false);

      P.miniBonds.angleNodes.forEach((n, idx) => { n.textContent = s.angles[idx]; });

      if (!this.testing) {
        P.testResult.textContent = this.alerting
          ? 'ISOLATION PROTOCOL // CONTAMINATION ACTIVE'
          : `PROFILE LOADED // ${s.variants.length} VARIANT LOCI INDEXED`;
        P.testResult.setAttribute('fill', this.alerting ? 'var(--o2)' : 'var(--c3)');
        LCARS.fit(P.testResult);
      }
    },

    setGauge(pct, instant) {
      const P = this.parts;
      if (!P || !P.gaugeFill) return;
      const c = Math.max(0, Math.min(100, pct));
      const { x, w } = P.gaugeBounds;
      const bw = (w * c) / 100;
      P.gaugeFill.style.transition = instant ? 'none' : 'width .35s ease';
      P.gaugeFill.setAttribute('width', bw.toFixed(1));
      P.gaugeFill.style.width = `${bw.toFixed(1)}px`;
      P.gaugeFill.setAttribute('fill', this.alerting ? 'var(--o2)' : c < 80 ? 'var(--o3)' : 'var(--c3)');
      P.gaugeNeedle.style.transition = instant ? 'none' : 'transform .35s ease';
      P.gaugeNeedle.style.transform = `translate(${(x + bw).toFixed(1)}px, 0px)`;
    },

    stepMatrixBracket() {
      const P = this.parts;
      if (!P || !P.matrixScan) return;
      P.matrixScan.style.transition = 'none';
      P.matrixScan.style.transform = `translateX(${(this.matrixCol * P.matrixPitch).toFixed(1)}px)`;
      P.matrixColTxt.textContent = `COL ${String(this.matrixCol + 1).padStart(2, '0')}`;
      P.matrixSpanTxt.textContent = `${CODONS_8X8[0][this.matrixCol]} • ${CODONS_8X8[2][this.matrixCol]} • ${CODONS_8X8[4][this.matrixCol]} • ${CODONS_8X8[6][this.matrixCol]}`;
      this.matrixCol += this.matrixDir;
      if (this.matrixCol >= 7) { this.matrixCol = 7; this.matrixDir = -1; }
      else if (this.matrixCol <= 0) { this.matrixCol = 0; this.matrixDir = 1; }
    },

    applyStatus() {
      const P = this.parts;
      if (!P || !P.statusTxt) return;
      if (this.alerting) {
        P.statusTxt.textContent = 'ISOLATION';
        P.statusTxt.setAttribute('fill', 'var(--o2)');
        P.statusPip.setAttribute('fill', 'var(--o2)');
        P.statusSeq.textContent = 'ALT';
        return;
      }
      if (this.testing) {
        P.statusTxt.textContent = 'INTEGRITY SCAN';
        P.statusTxt.setAttribute('fill', 'var(--c5)');
        P.statusPip.setAttribute('fill', 'var(--c4)');
        P.statusSeq.textContent = 'RUN';
        return;
      }
      const st = STATUSES[this.statusIdx % STATUSES.length];
      const col = st === 'CODON REBUILDING' ? 'var(--o4)' : st === 'VERIFYING' ? 'var(--c3)' : 'var(--c4)';
      P.statusTxt.textContent = st;
      P.statusTxt.setAttribute('fill', col);
      P.statusPip.setAttribute('fill', col);
      P.statusSeq.textContent = `${String((this.statusIdx % 3) + 1).padStart(2, '0')}/03`;
    },

    syncControls() {
      const P = this.parts;
      if (!P || !P.btns) return;
      const sp = SPIN_STEPS[this.spinIdx];

      P.btns.spin.label.textContent = `SPIN RATE ${sp.label}`;
      LCARS.fit(P.btns.spin.label);
      P.spinPips.forEach((pip, k) => pip.setAttribute('fill', k <= this.spinIdx ? (this.alerting ? 'var(--o3)' : 'var(--c4)') : 'var(--g2)'));
      if (P.metrics && P.metrics.omega) P.metrics.omega.textContent = this.frozen ? '0.00 RAD/S' : sp.omega;

      P.btns.freeze.rect.setAttribute('fill', this.frozen ? 'var(--c3)' : 'var(--g3)');
      P.btns.freeze.setAttribute('aria-pressed', String(this.frozen));
      P.btnBars.freeze.setAttribute('fill', this.frozen ? 'var(--o3)' : 'var(--g4)');

      P.btns.bonds.rect.setAttribute('fill', this.showBonds ? 'var(--c2)' : 'var(--g3)');
      P.btns.bonds.label.setAttribute('fill', this.showBonds ? 'var(--c5)' : '#000');
      P.btns.bonds.setAttribute('aria-pressed', String(this.showBonds));
      P.btnBars.bonds.setAttribute('fill', this.showBonds ? 'var(--c4)' : 'var(--g3)');
      if (this.layerEl) this.layerEl.classList.toggle('gn-no-bonds', !this.showBonds);
      if (P.hero && P.hero.svg) P.hero.svg.classList.toggle('gn-no-bonds', !this.showBonds);
      if (P.prof && P.prof.svg) P.prof.svg.classList.toggle('gn-no-bonds', !this.showBonds);

      P.btns.test.classList.toggle('gn-btn-on', this.testing);
      P.btnBars.test.setAttribute('fill', this.testing ? 'var(--c4)' : 'var(--c2)');

      if (P.heroModeTag) {
        P.heroModeTag.textContent = this.alerting ? 'ISOLATED' : this.frozen ? 'FROZEN' : `SPIN ${sp.label}`;
        P.heroModeTag.setAttribute('fill', this.alerting ? 'var(--o3)' : this.frozen ? 'var(--o4)' : 'var(--c3)');
      }
    },

    /* Controls: NEW SEQUENCE — re-rolls sequence and replays rung ignition in ~2.2 s */
    newSequence() {
      if (!this.built) return;
      const P = this.parts, M = LCARS.motion;
      this.seqSc.clear();
      this.cancelTest();
      this.seedSequence(true);

      const allHelix = [...P.rungs, ...P.rings];
      M.ghost(allHelix, { opacity: 0.16 });
      this.seqSc.after(120, () => {
        M.powerOn(P.rungs, { step: [46, 78], order: 'sequence', ghost: false, sc: this.seqSc });
      });
      this.seqSc.after(260, () => {
        M.powerOn(P.rings, { step: [46, 78], order: 'sequence', ghost: false, sc: this.seqSc });
      });

      LCARS.core.flick(P.seqName, 3);
      LCARS.core.flick(P.valLen, 1);
      LCARS.core.flick(P.valMass, 1);
      LCARS.core.flick(P.valInt, 1);
    },

    /* Controls: SPIN RATE 1X/2X/3X — updates playback rate of every spin animation */
    cycleSpin() {
      if (!this.built) return;
      this.spinIdx = (this.spinIdx + 1) % SPIN_STEPS.length;
      const mult = SPIN_STEPS[this.spinIdx].mult;
      this.spinAnims.forEach((a) => setRate(a, mult));
      this.syncControls();
    },

    /* Controls: FREEZE — pauses or plays all spin, sway and codon row animations */
    setFrozen(on) {
      if (!this.built) return;
      this.freezeSc.clear();
      this.frozen = !!on;
      setPlayState(this.spinAnims, this.frozen);
      setPlayState(this.swayAnims, this.frozen);
      setPlayState(this.codonRowAnims, this.frozen);
      if (this.sweepAnim) setPlayState([this.sweepAnim], this.frozen);
      this.syncControls();
    },

    freezeTemp(ms) {
      if (!this.built) return;
      this.freezeSc.clear();
      this.setFrozen(true);
      this.freezeSc.after(ms, () => this.setFrozen(false));
    },

    /* Controls: BONDS — toggles centre hairlines and crossing strands */
    toggleBonds() {
      if (!this.built) return;
      this.showBonds = !this.showBonds;
      this.syncControls();
    },

    cancelTest() {
      if (this.testSc) this.testSc.clear();
      if (this.testAnim) { try { this.testAnim.cancel(); } catch (e) { /* gone */ } this.testAnim = null; }
      this.testing = false;
      if (this.parts && this.parts.scanBracket) {
        this.parts.scanBracket.style.opacity = '0';
        this.parts.scanBracket.style.transform = '';
      }
      this.syncControls();
      this.applyStatus();
    },

    /* Controls: INTEGRITY TEST — 6 s WAAPI bracket sweep along strip, rungs flare by x, gauge fills */
    runIntegrityTest() {
      if (!this.built || !this.seq) return;
      const P = this.parts, s = this.seq, M = LCARS.motion;
      this.cancelTest();
      this.testing = true;
      this.syncControls();
      this.applyStatus();

      const dur = 6000;
      P.scanBracket.style.transition = 'none';
      P.scanBracket.style.opacity = '1';
      P.scanBracket.style.transform = 'translateX(0px)';

      if (!LCARS.REDUCED && typeof P.scanBracket.animate === 'function') {
        this.testAnim = M.own(
          P.scanBracket.animate(
            [{ transform: 'translateX(0px)' }, { transform: `translateX(${RUNG_SPAN}px)` }],
            { duration: dur, easing: 'linear', fill: 'forwards' }
          ),
          this.testSc
        );
      }

      /* Flare each rung and ring when the sweeping bracket passes its x coordinate */
      P.rungNodes.forEach((rn, i) => {
        const t = ((rn.x - RUNG_PAD) / RUNG_SPAN) * dur;
        this.testSc.after(t, () => {
          M.ignite(rn.g, { flare: 2.3, ms: 380, sc: this.testSc });
          M.ignite(P.ringNodes[i].g, { flare: 1.9, ms: 320, sc: this.testSc });
        });
      });

      /* Fill integrity gauge across 6 s in discrete 250 ms steps */
      this.setGauge(0, true);
      P.valInt.textContent = '00.0 %';
      P.testResult.textContent = 'INTEGRITY SWEEP IN PROGRESS...';
      P.testResult.setAttribute('fill', this.alerting ? 'var(--o3)' : 'var(--c4)');
      LCARS.fit(P.testResult);

      const steps = 24;
      for (let k = 1; k <= steps; k++) {
        this.testSc.after(k * 250, () => {
          const frac = k / steps;
          const pct = s.integrity * frac;
          const bp = Math.min(N_RUNGS, Math.max(1, Math.round(frac * N_RUNGS)));
          this.setGauge(pct, false);
          P.valInt.textContent = `${pct.toFixed(1)} %`;
          P.testResult.textContent = `SCANNING LOCUS BP-${String(bp).padStart(2, '0')} // ${Math.round(frac * 100)}%`;
          LCARS.fit(P.testResult);
        });
      }

      this.testSc.after(dur + 80, () => {
        this.testing = false;
        if (this.testAnim) { try { this.testAnim.cancel(); } catch (e) { /* gone */ } this.testAnim = null; }
        P.scanBracket.style.opacity = '0';
        P.scanBracket.style.transform = '';
        P.valInt.textContent = `${s.integrity.toFixed(1)} %`;
        this.setGauge(s.integrity, false);
        LCARS.core.flick(P.valInt, 2);
        LCARS.core.flick(P.testResult, 3);
        if (this.alerting) {
          P.testResult.textContent = 'RESULT: ISOLATION REQUIRED // CONTAMINATION';
          P.testResult.setAttribute('fill', 'var(--o2)');
        } else if (s.integrity < 86 || s.variants.length > 3) {
          P.testResult.textContent = `RESULT: ${s.variants.length} VARIANT LOCI FLAGGED // ${s.integrity.toFixed(1)}%`;
          P.testResult.setAttribute('fill', 'var(--o4)');
        } else {
          P.testResult.textContent = `RESULT: VERIFIED NOMINAL // ${s.integrity.toFixed(1)}%`;
          P.testResult.setAttribute('fill', 'var(--c4)');
        }
        LCARS.fit(P.testResult);
        this.syncControls();
        this.applyStatus();
      });
    },

    /* Periodic 5 s vertical bracket sweep over the codon field with segment flickers */
    runCodonSweep(sc) {
      const P = this.parts, M = LCARS.motion;
      if (!P || !P.codonBracket || this.frozen) return;
      if (this.sweepAnim) { try { this.sweepAnim.cancel(); } catch (e) { /* gone */ } this.sweepAnim = null; }
      const dur = 5000;
      P.codonBracket.style.transition = 'none';
      P.codonBracket.style.opacity = '1';
      if (!LCARS.REDUCED && typeof P.codonBracket.animate === 'function') {
        this.sweepAnim = M.own(
          P.codonBracket.animate(
            [{ transform: 'translateX(0px)' }, { transform: `translateX(${P.codonSweepW}px)` }],
            { duration: dur, easing: 'linear' }
          ),
          sc
        );
      }

      /* Flicker a subset of segments as the bracket crosses their x range */
      const { R } = LCARS;
      for (let k = 0; k < 22; k++) {
        const frac = (k + 0.5) / 22;
        const targetX = frac * P.codonSweepW;
        sc.after(frac * dur, () => {
          const hits = P.codonSegs.filter((s) => Math.abs(s.x - targetX) < 34);
          for (let h = 0; h < Math.min(4, hits.length); h++) {
            const seg = R.pick(hits);
            seg.rect.classList.add('gn-seg-flare');
            sc.after(260, () => seg.rect.classList.remove('gn-seg-flare'));
          }
        });
      }

      sc.after(dur, () => {
        P.codonBracket.style.opacity = '0';
        this.sweepAnim = null;
      });
    },

    /* Idempotent alert restyling (safe before enter finishes and if called repeatedly) */
    applyAlert() {
      if (!this.built) return;
      const P = this.parts, al = this.alerting;

      this.layerEl.classList.toggle('gn-alert', al);
      P.hero.svg.classList.toggle('gn-alert', al);
      P.prof.svg.classList.toggle('gn-alert', al);

      P.leftLive.textContent = al ? 'ISOLATED' : 'SEQ-LIVE';
      P.leftLive.setAttribute('fill', al ? 'var(--o2)' : 'var(--c3)');

      P.matrixScanTop.setAttribute('stroke', al ? 'var(--o3)' : 'var(--c4)');
      P.matrixScanBot.setAttribute('stroke', al ? 'var(--o3)' : 'var(--c4)');
      P.matrixCells.forEach((cell) => {
        cell.rect.setAttribute('fill', al ? (cell.isStop || cell.isStart ? 'var(--o3)' : 'var(--o1)') : cell.baseFill);
      });

      if (this.seq && !this.testing) {
        this.setGauge(this.seq.integrity, true);
        P.testResult.textContent = al
          ? 'ISOLATION PROTOCOL // CONTAMINATION ACTIVE'
          : `PROFILE LOADED // ${this.seq.variants.length} VARIANT LOCI INDEXED`;
        P.testResult.setAttribute('fill', al ? 'var(--o2)' : 'var(--c3)');
        LCARS.fit(P.testResult);
      }

      this.syncControls();
      this.applyStatus();
    },

    enter(ctx) {
      const { sc } = ctx, P = this.parts, core = LCARS.core, M = LCARS.motion, R = LCARS.R;
      const reduced = LCARS.REDUCED;

      /* Reset sub-scopes & cancel any prior animations so revisit replays the full opening */
      this.seqSc.clear();
      this.testSc.clear();
      this.freezeSc.clear();
      cancelList(this.spinAnims);
      cancelList(this.swayAnims);
      cancelList(this.codonRowAnims);
      if (this.sweepAnim) { try { this.sweepAnim.cancel(); } catch (e) { /* gone */ } this.sweepAnim = null; }
      if (this.testAnim) { try { this.testAnim.cancel(); } catch (e) { /* gone */ } this.testAnim = null; }
      this.testing = false;
      P.scanBracket.style.opacity = '0';
      P.scanBracket.style.transform = '';
      P.codonBracket.style.opacity = '0';

      sc.onClear(() => {
        this.seqSc.clear();
        this.testSc.clear();
        this.freezeSc.clear();
        cancelList(this.spinAnims);
        cancelList(this.swayAnims);
        cancelList(this.codonRowAnims);
        this.sweepAnim = null;
        this.testAnim = null;
      });

      /* Prepare initial opening states */
      core.prepare([P.heroPanel.g], { dy: -60 });
      core.prepare([P.streamPanel.g], { dx: -120 });
      core.prepare([P.matrixPanel.g], { dy: 60 });
      core.prepare([P.cardPanel.g], { dx: 120 });
      core.prepare(P.ctrlRows, { dx: -60 });

      P.hero.box.style.transform = reduced ? '' : poseStr({ rx: 64, rz: -24, s: 0.7 });
      P.prof.box.style.transform = reduced ? '' : poseStr({ rx: -60, rz: 16, s: 0.7 });

      const allHelix = [...P.rungs, ...P.rings];
      const allLetters = [...P.topLetters, ...P.botLetters];
      allHelix.forEach((n) => { n.style.transition = 'none'; n.style.opacity = '0'; n.style.filter = ''; });
      allLetters.forEach((n) => { n.style.transition = 'none'; n.style.opacity = '0'; n.style.filter = ''; });
      P.heroDrawPaths.forEach((p) => { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; });

      P.codonRows.forEach((row) => {
        row.slideG.style.transition = 'none';
        row.slideG.style.opacity = '0';
        row.slideG.style.filter = '';
        row.slideG.style.transform = '';
        row.loopG.style.transform = '';
      });
      P.crossingStrands.forEach((st) => {
        st.g.style.opacity = '0';
        st.path.style.strokeDasharray = '';
        st.path.style.strokeDashoffset = '';
      });

      P.matrixCellNodes.forEach((n) => { n.style.transition = 'none'; n.style.opacity = '0'; n.style.filter = ''; });
      P.matrixScan.style.opacity = '0';

      const cardSections = [P.cardNameG, P.cardSpecG, P.cardGaugeG, P.cardStatusG, ...P.miniBonds.groups];
      cardSections.forEach((n) => { n.style.transition = 'none'; n.style.opacity = '0'; n.style.filter = ''; });
      this.setGauge(0, true);

      /* ===== BEAT 1 (0 to 1 s): Panel frames slide in with uneven delays + controls column ===== */
      sc.after(0,   () => core.release(P.heroPanel.g));
      sc.after(140, () => core.release(P.streamPanel.g));
      sc.after(330, () => core.release(P.matrixPanel.g));
      sc.after(470, () => core.release(P.cardPanel.g));
      P.ctrlRows.forEach((rg, i) => sc.after(70 + i * 70, () => core.release(rg)));
      sc.after(220, () => M.draw(P.heroDrawPaths, { dur: [520, 900], stagger: [0, 320], order: 'sequence', sc }));

      /* ===== BEAT 2 (0.4 s): Ghost helix rungs, rings, letters and codon rows ===== */
      sc.after(400, () => {
        M.ghost(allHelix, { opacity: 0.16 });
        M.ghost(allLetters, { opacity: 0.18 });
        M.ghost(P.codonRows.map((r) => r.slideG), { opacity: 0.16 });
        M.ghost(P.matrixCellNodes, { opacity: 0.14 });
      });

      /* ===== BEAT 3 (0.9 s & 1.3 s): Rung & ring left-to-right ignition ===== */
      sc.after(900, () => {
        M.powerOn(P.rungs, { step: [60, 110], order: 'sequence', ghost: false, sc });
        P.topLetters.forEach((tl, i) => {
          sc.after(i * 68, () => {
            M.ignite(tl, { flare: 1.5, ms: 340, sc });
            M.ignite(P.botLetters[i], { flare: 1.4, ms: 340, sc });
          });
        });
      });
      sc.after(1300, () => {
        M.powerOn(P.rings, { step: [60, 110], order: 'sequence', ghost: false, sc });
      });

      /* ===== BEAT 4 (2.0 s -> 6.6 s): 3D tilt sweep + spinning rungs/rings decelerating ===== */
      sc.after(2000, () => {
        M.tilt(P.hero.box, { rx: 64, rz: -24, s: 0.7 }, {}, { ms: 4600, sc });
        M.tilt(P.prof.box, { rx: -60, rz: 16, s: 0.7 }, {}, { ms: 4600, sc });

        P.rungs.forEach((rg, i) => {
          const a = M.spin(rg, { axis: 'X', period: SPIN_PER, delay: -SPIN_PER * 1000 * (i / 13), sc });
          if (a) this.spinAnims.push(a);
        });
        P.rings.forEach((rg, i) => {
          const a = M.spin(rg, { axis: 'Y', period: SPIN_PER / 2, delay: -(SPIN_PER * 500) * (i / 13), sc });
          if (a) this.spinAnims.push(a);
        });

        const baseMult = () => SPIN_STEPS[this.spinIdx].mult;
        this.spinAnims.forEach((a) => setRate(a, 3.2 * baseMult()));
        if (this.frozen) setPlayState(this.spinAnims, true);

        for (let k = 1; k <= 10; k++) {
          sc.after(k * 460, () => {
            const mult = (3.2 - 2.2 * (k / 10)) * baseMult();
            this.spinAnims.forEach((a) => setRate(a, mult));
          });
        }
      });

      /* ===== IDLE HANDOVER (6.8 s): Seamless 3D sway + counter-sway ===== */
      sc.after(6800, () => {
        const s1 = M.sway(P.hero.box, { rz: 1.4, ry: 8, rx: 3, period: 14, delay: -7000, sc });
        const s2 = M.sway(P.prof.box, { rz: -1, ry: -6, rx: -2, period: 11, delay: -5500, sc });
        if (s1) this.swayAnims.push(s1);
        if (s2) this.swayAnims.push(s2);
        if (this.frozen) setPlayState(this.swayAnims, true);
      });

      /* ===== 1.5 to 5.0 s: Codon rows power on top-down, sliding from alternating sides ===== */
      const rowDelays = [1500, 1840, 2120, 2510, 2860, 3190, 3620, 4010, 4390];
      P.codonRows.forEach((row, idx) => {
        sc.after(rowDelays[idx], () => {
          M.ignite(row.slideG, { flare: 1.7, ms: 420, sc });
          const startX = idx % 2 === 0 ? -120 : 120;
          if (!reduced && typeof row.slideG.animate === 'function') {
            M.own(
              row.slideG.animate(
                [{ transform: `translateX(${startX}px)` }, { transform: 'translateX(0px)' }],
                { duration: 600, easing: 'ease-out' }
              ),
              sc
            );
          }
          /* Start stepped compositor translateX loop after the row lands */
          sc.after(620, () => {
            if (!reduced && typeof row.loopG.animate === 'function') {
              const fromX = row.dir < 0 ? 0 : -row.pitch;
              const toX = row.dir < 0 ? -row.pitch : 0;
              const anim = M.own(
                row.loopG.animate(
                  [{ transform: `translateX(${fromX.toFixed(1)}px)` }, { transform: `translateX(${toX.toFixed(1)}px)` }],
                  { duration: row.period * 1000, iterations: Infinity, easing: `steps(${row.steps})`, delay: -R.range(0, row.period * 1000) }
                ),
                sc
              );
              if (anim) {
                this.codonRowAnims.push(anim);
                if (this.frozen) anim.pause();
              }
            }
          });
        });
      });

      /* Crossing strands draw in and begin pulsing (periods 4..9 s) */
      sc.after(2600, () => {
        P.crossingStrands.forEach((st) => { st.g.style.opacity = '1'; });
        M.draw(P.crossingStrands.map((st) => st.path), { dur: [600, 1100], stagger: [0, 500], order: 'random', sc });
        sc.after(1200, () => {
          P.crossingStrands.forEach((st) => {
            M.pulse(st.g, { from: 0.2, to: 0.95, period: st.period, sc });
          });
        });
      });

      /* ===== 3.0 to 6.0 s: 8x8 codon matrix cells power on in random order ===== */
      sc.after(3000, () => {
        M.powerOn(P.matrixCellNodes, { step: [22, 62], order: 'random', ghost: false, sc });
      });
      sc.after(5800, () => {
        P.matrixScan.style.opacity = '1';
        this.stepMatrixBracket();
        sc.every(1150, () => this.stepMatrixBracket());
      });

      /* ===== 5.0 to 7.0 s: Protein card text fields, gauge & bond motifs fill in ===== */
      sc.after(5000, () => {
        M.ignite(P.cardNameG, { flare: 1.8, ms: 420, sc });
        core.flick(P.seqName, 3);
      });
      sc.after(5440, () => {
        M.ignite(P.cardSpecG, { flare: 1.6, ms: 380, sc });
        core.flick(P.valLen, 1);
      });
      sc.after(5860, () => {
        M.ignite(P.cardGaugeG, { flare: 1.6, ms: 380, sc });
        if (this.seq) this.setGauge(this.seq.integrity, false);
      });
      sc.after(6340, () => {
        P.miniBonds.groups.forEach((bg, i) => sc.after(i * 150, () => M.ignite(bg, { flare: 1.7, ms: 360, sc })));
      });
      sc.after(6760, () => {
        M.ignite(P.cardStatusG, { flare: 1.6, ms: 380, sc });
        this.applyStatus();
      });

      /* ===== IDLE LOOPS ===== */
      /* Status line starts cycling at 7.0 s */
      const scheduleStatus = (firstDelay) => {
        sc.after(firstDelay, () => {
          this.statusIdx = (this.statusIdx + 1) % STATUSES.length;
          this.applyStatus();
          if (!this.alerting && !this.testing) core.flick(P.statusTxt, 1);
          scheduleStatus(R.range(7000, 13000));
        });
      };
      scheduleStatus(7000);

      /* Random codon segment class swaps every 700..1800 ms */
      const scheduleSegSwap = () => {
        sc.after(R.range(700, 1800), () => {
          const count = R.int(4, 7);
          for (let k = 0; k < count; k++) {
            const seg = R.pick(P.codonSegs);
            const nextCls = pickSegClass(R);
            seg.cls = nextCls;
            seg.rect.setAttribute('class', nextCls);
          }
          scheduleSegSwap();
        });
      };
      sc.after(4600, scheduleSegSwap);

      /* Periodic vertical codon sweep bracket (every 24..36 s) */
      const scheduleSweep = (delay) => {
        sc.after(delay, () => {
          this.runCodonSweep(sc);
          scheduleSweep(R.range(24000, 36000));
        });
      };
      scheduleSweep(R.range(12000, 18000));

      /* Integrity gauge needle discrete jitter in idle */
      const scheduleJitter = () => {
        sc.after(R.range(1900, 3800), () => {
          if (this.seq && !this.testing) {
            const jittered = Math.max(0, Math.min(100, this.seq.integrity + R.range(-1.1, 1.1)));
            this.setGauge(jittered, false);
            P.valInt.textContent = `${jittered.toFixed(1)} %`;
          }
          scheduleJitter();
        });
      };
      sc.after(7600, scheduleJitter);

      /* Controls column micro-matrix */
      P.leftMx.reveal(sc);
      P.leftMx.run(sc);

      this.syncControls();
      this.applyAlert();

      return 8000;
    },

    exit() {
      if (this.seqSc) this.seqSc.clear();
      if (this.testSc) this.testSc.clear();
      if (this.freezeSc) this.freezeSc.clear();
      cancelList(this.spinAnims);
      cancelList(this.swayAnims);
      cancelList(this.codonRowAnims);
      if (this.sweepAnim) { try { this.sweepAnim.cancel(); } catch (e) { /* gone */ } this.sweepAnim = null; }
      if (this.testAnim) { try { this.testAnim.cancel(); } catch (e) { /* gone */ } this.testAnim = null; }
      this.testing = false;
    },

    alert(on) {
      this.alerting = !!on;
      this.applyAlert();
    },

    tasks: [
      { p: 0.22, run() { if (mod.built) mod.newSequence(); } },
      { p: 0.35, run() { if (mod.built) mod.cycleSpin(); } },
      { p: 0.20, run() { if (mod.built) mod.freezeTemp(8000); } },
      { p: 0.25, run() { if (mod.built && !mod.testing) mod.runIntegrityTest(); } },
    ],
  };

  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(mod);
})();
