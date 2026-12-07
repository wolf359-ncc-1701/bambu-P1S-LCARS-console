/* Blueprint module: full-room starship architectural blueprint viewer.
   Displays three original fictional vessels (Halberd, Corsair, Lantern) in plan and profile
   projections with coordinate grid, dimension lines, section cuts, callout leaders, compass,
   graphic scale bar, revision title block, scheme switching, and part-by-part path reveal. */
(function () {
  'use strict';

  /* Blueprint sheet & inner grid geometry.
     Left column x 231..404 stays strictly inside y 168..850 (avoiding shell elbow y 60..160
     and build label y 856..890). Blueprint sheet starts at x 420 (> 413) to x 1796, y 142..894. */
  const SX = 420, SY = 142, SW = 1376, SH = 752;
  const GX = 448, GY = 170, GW = 1320, GH = 696;
  const PLAN_CX = 1316, PLAN_CY = 414;
  const PROF_CX = 894, PROF_CY = 736;
  const DIV_Y = 614;

  const SCHEMES = [
    { key: 'cyan',     label: 'CYAN CAD',     chip: '#37A6D1' },
    { key: 'amber',    label: 'AMBER DRAFT',  chip: '#EE8A3A' },
    { key: 'phosphor', label: 'PHOSPHOR GRN', chip: '#35E070' },
    { key: 'violet',   label: 'VIOLET UV',    chip: '#9F74F5' },
    { key: 'ice',      label: 'ICE BLUE',     chip: '#9CC8E8' },
  ];

  const FX_MODES = ['sweep', 'flicker', 'pulse'];
  const FX_LABELS = { sweep: 'SCAN SWEEP', flicker: 'SCAN FLICKER', pulse: 'GRID PULSE', std: 'STANDARD' };

  const CONFIG = {
    vessels: [
      {
        code: 'halberd', name: 'Halberd', reg: 'NCC-78412', cls: 'Halberd', role: 'LANCE CRUISER',
        len: 648.4, beam: 224.0, height: 98.6, decks: 22, crew: 612, sd: '54218.6', scale: '1:850',
        seed: 41, psx: 0.54, psy: 0.42, pnac: 1.08, sfx: 0.41, sfy: 0.44,
        planBox: [-1230, 415, -278, 278],
        profBox: [140, 1815, 176, 434],
        secA: 1222, secB: 980,
        callouts: [
          { n: '01', label: 'LANCE PROW ARRAY',   bx: 1626, by: 268, tx: 1532, ty: 414 },
          { n: '02', label: 'PRIMARY BRIDGE',     bx: 1626, by: 414, tx: 1316, ty: 414 },
          { n: '03', label: 'VENTRAL RING FRAME', bx: 1626, by: 560, tx: 1106, ty: 486 },
          { n: '04', label: 'WARP CORE SPINE',    bx: 868,  by: 586, tx: 1020, ty: 414 },
          { n: '05', label: 'PYLON CONDUIT',      bx: 472,  by: 548, tx: 1004, ty: 486 },
          { n: '06', label: 'PORT COIL BANK',     bx: 472,  by: 282, tx: 842,  ty: 312 },
        ],
        revs: [
          ['R1', '53904.1', 'LANCE KEEL',   'K. VOS'],
          ['R2', '54112.8', 'VENTRAL RING', 'T. SATO'],
          ['R3', '54218.6', 'FINAL CERT',   'M. RENN'],
        ],
      },
      {
        code: 'corsair', name: 'Corsair', reg: 'NCC-69304', cls: 'Corsair', role: 'RECON ESCORT',
        len: 412.8, beam: 286.4, height: 74.2, decks: 14, crew: 248, sd: '51892.4', scale: '1:600',
        seed: 73, psx: 0.47, psy: 0.45, pnac: 0.72, sfx: 0.39, sfy: 0.46,
        planBox: [-980, 365, -365, 365],
        profBox: [140, 1790, 174, 428],
        secA: 1246, secB: 1038,
        callouts: [
          { n: '01', label: 'CRESCENT BOW EDGE',  bx: 1626, by: 268, tx: 1480, ty: 382 },
          { n: '02', label: 'COMMAND CITADEL',    bx: 1626, by: 414, tx: 1316, ty: 414 },
          { n: '03', label: 'SWEPT WING FAIRING', bx: 1626, by: 560, tx: 1242, ty: 562 },
          { n: '04', label: 'COMPACT CORE AXIS',  bx: 868,  by: 586, tx: 1066, ty: 414 },
          { n: '05', label: 'POD STRUT MOUNT',    bx: 472,  by: 548, tx: 1048, ty: 492 },
          { n: '06', label: 'TWIN POD NACELLE',   bx: 472,  by: 282, tx: 950,  ty: 304 },
        ],
        revs: [
          ['R1', '51402.0', 'CRESCENT HULL', 'D. HALE'],
          ['R2', '51715.3', 'POD NACELLES',  'R. CHO'],
          ['R3', '51892.4', 'TRIAL PASS',    'A. KOV'],
        ],
      },
      {
        code: 'lantern', name: 'Lantern', reg: 'NCC-83150', cls: 'Lantern', role: 'DEEP SURVEY',
        len: 584.0, beam: 196.2, height: 132.0, decks: 19, crew: 385, sd: '56741.9', scale: '1:750',
        seed: 109, psx: 0.52, psy: 0.38, pnac: 0.92, sfx: 0.41, sfy: 0.42,
        planBox: [-1125, 395, -350, 350],
        profBox: [140, 1795, 162, 442],
        secA: 1244, secB: 1042,
        callouts: [
          { n: '01', label: 'SPINDLE PROW ARRAY', bx: 1626, by: 268, tx: 1518, ty: 414 },
          { n: '02', label: 'SURVEY BRIDGE',      bx: 1626, by: 414, tx: 1316, ty: 414 },
          { n: '03', label: 'ROTATING MID RING',  bx: 1626, by: 560, tx: 1046, ty: 500 },
          { n: '04', label: 'RING BEARING RACE',  bx: 868,  by: 586, tx: 1046, ty: 414 },
          { n: '05', label: 'AFT REACTOR SPINE',  bx: 472,  by: 548, tx: 944,  ty: 434 },
          { n: '06', label: 'FIELD NACELLE',      bx: 472,  by: 282, tx: 888,  ty: 322 },
        ],
        revs: [
          ['R1', '56110.5', 'SPINDLE KEEL', 'E. NOUR'],
          ['R2', '56488.2', 'MID RING DRV', 'S. TAK'],
          ['R3', '56741.9', 'COMMISSION',   'L. BREN'],
        ],
      },
    ],
  };

  const CSS = `
  .bp-sheet {
    --bp-bg: #030912; --bp-grid: #173a54; --bp-grid-hi: #27638a;
    --bp-line: #67CAF0; --bp-bright: #93E1FF; --bp-dim: #2A7193;
    --bp-mid: #37A6D1; --bp-solid: #67CAF0; --bp-lamp: #DFE1E8;
    --bp-f0: #0f2c44; --bp-f1: #173d5c; --bp-f2: #24577d; --bp-f3: #143552; --bp-f4: #0b2136;
    --bp-hot: #E7442A; --bp-hot2: #FF6753; --bp-text: #93E1FF; --bp-sub: #7A869E;
    --bp-glow: rgba(103, 202, 240, .75);
    --cy: var(--bp-line); --cy2: var(--bp-dim); --cy3: var(--bp-mid); --cy4: var(--bp-bright);
    --b1: var(--bp-f0); --b3: var(--bp-f2); --v1: var(--bp-f1); --tl2: var(--bp-f3); --dk: #030810;
  }
  .bp-sheet[data-scheme="amber"] {
    --bp-bg: #0b0602; --bp-grid: #42260b; --bp-grid-hi: #7a4514;
    --bp-line: #F5A855; --bp-bright: #FFE0B0; --bp-dim: #A65A1C;
    --bp-mid: #DB7E2E; --bp-solid: #F5A855; --bp-lamp: #FAE3C7;
    --bp-f0: #331905; --bp-f1: #4a2409; --bp-f2: #693510; --bp-f3: #3c1e07; --bp-f4: #241103;
    --bp-hot: #EF1D10; --bp-hot2: #FF6753; --bp-text: #FFE0B0; --bp-sub: #B0865D;
    --bp-glow: rgba(245, 168, 85, .75);
  }
  .bp-sheet[data-scheme="phosphor"] {
    --bp-bg: #020a05; --bp-grid: #114226; --bp-grid-hi: #217845;
    --bp-line: #5CE892; --bp-bright: #B8FFD2; --bp-dim: #218F4D;
    --bp-mid: #32BD68; --bp-solid: #5CE892; --bp-lamp: #D2F2DC;
    --bp-f0: #082e17; --bp-f1: #0e4524; --bp-f2: #176135; --bp-f3: #0b381d; --bp-f4: #051f10;
    --bp-hot: #E7442A; --bp-hot2: #FF977B; --bp-text: #B8FFD2; --bp-sub: #5E9975;
    --bp-glow: rgba(92, 232, 146, .75);
  }
  .bp-sheet[data-scheme="violet"] {
    --bp-bg: #07040f; --bp-grid: #301d57; --bp-grid-hi: #553496;
    --bp-line: #B592FF; --bp-bright: #DFCEFF; --bp-dim: #6C47BA;
    --bp-mid: #8B63E0; --bp-solid: #B592FF; --bp-lamp: #E2DCF0;
    --bp-f0: #1e113b; --bp-f1: #2e1957; --bp-f2: #42267a; --bp-f3: #241445; --bp-f4: #140b29;
    --bp-hot: #E7442A; --bp-hot2: #FF6753; --bp-text: #DFCEFF; --bp-sub: #8E7EB5;
    --bp-glow: rgba(181, 146, 255, .75);
  }
  .bp-sheet[data-scheme="ice"] {
    --bp-bg: #050910; --bp-grid: #22354a; --bp-grid-hi: #3f6085;
    --bp-line: #B8D9F2; --bp-bright: #DFEEFA; --bp-dim: #5A7D9E;
    --bp-mid: #7FA8CC; --bp-solid: #B8D9F2; --bp-lamp: #DFE6ED;
    --bp-f0: #142333; --bp-f1: #1e344a; --bp-f2: #2b4866; --bp-f3: #182b3d; --bp-f4: #0d1824;
    --bp-hot: #E7442A; --bp-hot2: #FF6753; --bp-text: #DFEEFA; --bp-sub: #8395AB;
    --bp-glow: rgba(184, 217, 242, .75);
  }
  .bp-sheet[data-alert] {
    --bp-line: #FF593D; --bp-bright: #FFA08A; --bp-dim: #A62615;
    --bp-mid: #E7442A; --bp-solid: #FF6753; --bp-text: #FF977B;
    --bp-f0: #2e0b07; --bp-f1: #45120b; --bp-f2: #611b11; --bp-f3: #380e08; --bp-f4: #1c0603;
    --bp-glow: rgba(255, 70, 42, .8);
  }
  .bp-sheet[data-alert] .bp-grid-layer { opacity: .28; }
  .bp-blur-on .bp-vessel-wrap { filter: drop-shadow(0 0 4.5px var(--bp-glow)); }
  .lcars-stage .bp-draw-el { transition: stroke-dashoffset var(--bp-dur, .58s) cubic-bezier(.25,.05,.2,1), opacity .4s ease, transform .6s ease; }
  .bp-grid-pulse { animation: bpGridPulse 1.4s ease-out 1; }
  @keyframes bpGridPulse { 0% { opacity: .55; } 30% { opacity: 1; } 100% { opacity: .78; } }
  .bp-flicker-fx { animation: bpScanFlick 1.2s steps(1) 1; }
  @keyframes bpScanFlick { 0%,100% { opacity: 0; } 12%,28% { opacity: .35; } 34%,44% { opacity: .1; } 52%,68% { opacity: .42; } 76%,86% { opacity: .16; } }
  .bp-sweep-bar { transition: transform 1.25s cubic-bezier(.4,0,.2,1), opacity .25s ease !important; }
  @media (prefers-reduced-motion: reduce) {
    .bp-sheet *, .lcars-stage .bp-draw-el, .bp-sweep-bar { transition: none !important; animation: none !important; }
  }`;

  const PLAN_PALETTE = {
    line: 'var(--bp-line)', bright: 'var(--bp-bright)', dim: 'var(--bp-dim)',
    f: ['var(--bp-f0)', 'var(--bp-f1)', 'var(--bp-f2)', 'var(--bp-f3)', 'var(--bp-f4)'],
    solid: 'var(--bp-solid)', mid: 'var(--bp-mid)',
    hot: 'var(--bp-hot)', hot2: 'var(--bp-hot2)',
    lamp: 'var(--bp-lamp)', halo: 'var(--o1)',
  };

  const PROF_PALETTE = {
    line: 'var(--bp-line)', bright: 'var(--bp-bright)', dim: 'var(--bp-dim)',
    f: ['var(--bp-f0)', 'var(--bp-f2)', 'var(--bp-f1)'],
    accent: 'var(--bp-f3)', solid: 'var(--bp-mid)', dark: 'var(--dk)',
  };

  function shuffle(arr, R) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = R.int(0, i);
      const t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }

  function arrowHead(parent, x, y, deg, size, fill) {
    const { el } = LCARS;
    const pts = `0,0 ${-size},${-size * 0.42} ${-size * 0.78},0 ${-size},${size * 0.42}`;
    return el('polygon', { points: pts, fill: fill || 'var(--bp-line)', transform: `translate(${x} ${y}) rotate(${deg})` }, parent);
  }

  function dimLineH(parent, x0, x1, y, refY0, refY1, label, opts = {}) {
    const { el, g, text } = LCARS;
    const G = g(parent, { class: 'bp-dim' });
    const col = opts.stroke || 'var(--bp-dim)', txtCol = opts.textColor || 'var(--bp-bright)';
    const gap = 8;
    const y0s = refY0 < y ? refY0 + gap : refY0 - gap;
    const y1s = refY1 < y ? refY1 + gap : refY1 - gap;
    const ext = refY0 < y ? 6 : -6;
    el('line', { x1: x0, y1: y0s, x2: x0, y2: y + ext, stroke: col, 'stroke-width': 0.85, opacity: 0.78 }, G);
    el('line', { x1: x1, y1: y1s, x2: x1, y2: y + ext, stroke: col, 'stroke-width': 0.85, opacity: 0.78 }, G);
    const mid = (x0 + x1) / 2, hw = Math.min(62, Math.max(36, label.length * 4.4));
    el('line', { x1: x0 + 6, y1: y, x2: mid - hw, y2: y, stroke: col, 'stroke-width': 1.15 }, G);
    el('line', { x1: mid + hw, y1: y, x2: x1 - 6, y2: y, stroke: col, 'stroke-width': 1.15 }, G);
    arrowHead(G, x0, y, 180, 7.5, 'var(--bp-line)');
    arrowHead(G, x1, y, 0, 7.5, 'var(--bp-line)');
    text(G, mid, y + 4.5, label, { anchor: 'middle', fill: txtCol, size: opts.size || 13, weight: 500, ls: '.07em' });
    return G;
  }

  function dimLineV(parent, x, y0, y1, refX0, refX1, label, opts = {}) {
    const { el, g, text } = LCARS;
    const G = g(parent, { class: 'bp-dim' });
    const col = opts.stroke || 'var(--bp-dim)', txtCol = opts.textColor || 'var(--bp-bright)';
    const gap = 8;
    const x0s = refX0 > x ? refX0 - gap : refX0 + gap;
    const x1s = refX1 > x ? refX1 - gap : refX1 + gap;
    const ext = refX0 > x ? -6 : 6;
    el('line', { x1: x0s, y1: y0, x2: x + ext, y2: y0, stroke: col, 'stroke-width': 0.85, opacity: 0.78 }, G);
    el('line', { x1: x1s, y1: y1, x2: x + ext, y2: y1, stroke: col, 'stroke-width': 0.85, opacity: 0.78 }, G);
    const mid = (y0 + y1) / 2, hh = 38;
    el('line', { x1: x, y1: y0 + 6, x2: x, y2: mid - hh, stroke: col, 'stroke-width': 1.15 }, G);
    el('line', { x1: x, y1: mid + hh, x2: x, y2: y1 - 6, stroke: col, 'stroke-width': 1.15 }, G);
    arrowHead(G, x, y0, -90, 7.5, 'var(--bp-line)');
    arrowHead(G, x, y1, 90, 7.5, 'var(--bp-line)');
    const tg = g(G, { transform: `translate(${x} ${mid}) rotate(-90)` });
    text(tg, 0, 4.5, label, { anchor: 'middle', fill: txtCol, size: opts.size || 13, weight: 500, ls: '.07em' });
    return G;
  }

  function sectionCut(parent, x, y0, y1, letter, dir) {
    const { el, g, text } = LCARS;
    const G = g(parent, { class: 'bp-seccut' });
    const col = 'var(--bp-hot2)';
    el('line', { x1: x, y1: y0 + 18, x2: x, y2: y1 - 18, stroke: col, 'stroke-width': 1.3, 'stroke-dasharray': '14 5 3 5', opacity: 0.88 }, G);
    [y0, y1].forEach((yy, idx) => {
      const sy = idx === 0 ? 1 : -1;
      el('path', { d: `M${x} ${yy + sy * 18}V${yy}H${x + dir * 20}`, fill: 'none', stroke: col, 'stroke-width': 2.6, 'stroke-linecap': 'square' }, G);
      arrowHead(G, x + dir * 24, yy, dir > 0 ? 0 : 180, 7.5, col);
      text(G, x - dir * 10, yy + (idx === 0 ? 5 : 4), letter, { anchor: 'middle', fill: col, size: 15, weight: 600 });
    });
    return G;
  }

  function drawVesselPlanExtra(parent, vCode, shipParts) {
    const { el, g, polar } = LCARS;
    const out = { ring: null };
    const st = (w, c = 'var(--bp-line)') => ({ fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });

    if (vCode === 'halberd') {
      const lance = g(shipParts.saucer, { 'data-bp-extra': 'lance' });
      el('path', { d: 'M324 -54L412 -14V14L324 54Z', fill: 'var(--bp-f1)', opacity: 0.85 }, lance);
      el('path', { d: 'M324 -54L412 -14V14L324 54', ...st(5.2) }, lance);
      el('path', { d: 'M338 -24H396M338 24H396M332 0H410', ...st(1.4, 'var(--bp-bright)') }, lance);
      el('rect', { x: 356, y: -9, width: 28, height: 18, fill: 'var(--bp-f2)', stroke: 'var(--bp-line)', 'stroke-width': 1.3 }, lance);

      const vring = g(shipParts.pylons, { 'data-bp-extra': 'vring' });
      el('ellipse', { cx: -510, cy: 0, rx: 148, ry: 178, fill: 'none', stroke: 'var(--bp-dim)', 'stroke-width': 12, opacity: 0.36 }, vring);
      el('ellipse', { cx: -510, cy: 0, rx: 156, ry: 186, ...st(2.6, 'var(--bp-line)') }, vring);
      el('ellipse', { cx: -510, cy: 0, rx: 138, ry: 168, ...st(1.3, 'var(--bp-bright)'), 'stroke-dasharray': '12 6' }, vring);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        el('line', {
          x1: -510 + 138 * Math.cos(a), y1: 168 * Math.sin(a),
          x2: -510 + 156 * Math.cos(a), y2: 186 * Math.sin(a),
          stroke: 'var(--bp-line)', 'stroke-width': i % 3 === 0 ? 1.6 : 0.8, opacity: 0.85,
        }, vring);
      }
      out.ring = vring;
    } else if (vCode === 'corsair') {
      const wings = g(shipParts.saucer, { 'data-bp-extra': 'crescent' });
      for (const s of [-1, 1]) {
        const d = `M185 ${s * 292}C40 ${s * 365} -160 ${s * 360} -310 ${s * 265}L-220 ${s * 218}C-115 ${s * 278} 25 ${s * 288} 150 ${s * 246}Z`;
        el('path', { d, fill: 'var(--bp-f2)', opacity: 0.68 }, wings);
        el('path', { d, ...st(4.8) }, wings);
        el('path', { d: `M130 ${s * 284}C10 ${s * 332} -135 ${s * 324} -252 ${s * 252}`, ...st(1.4, 'var(--bp-bright)') }, wings);
        for (let i = 0; i < 6; i++) {
          const x = 90 - i * 58;
          el('line', { x1: x, y1: s * (260 + i * 3), x2: x - 18, y2: s * (312 - i * 2), stroke: 'var(--bp-dim)', 'stroke-width': 1.1 }, wings);
        }
      }
      ['nacelleP', 'nacelleS'].forEach((k, idx) => {
        const y = idx === 0 ? -242 : 242;
        el('rect', { x: -955, y: y - 34, width: 220, height: 68, rx: 14, fill: 'none', stroke: 'var(--bp-bright)', 'stroke-width': 2.2, opacity: 0.88 }, shipParts[k]);
        el('line', { x1: -935, y1: y - 34, x2: -935, y2: y + 34, stroke: 'var(--bp-line)', 'stroke-width': 1.4 }, shipParts[k]);
        el('line', { x1: -755, y1: y - 34, x2: -755, y2: y + 34, stroke: 'var(--bp-line)', 'stroke-width': 1.4 }, shipParts[k]);
      });
    } else if (vCode === 'lantern') {
      const prow = g(shipParts.saucer, { 'data-bp-extra': 'spindle' });
      el('path', { d: 'M316 -76C360 -42 392 -18 394 0C392 18 360 42 316 76', ...st(4.8) }, prow);
      el('circle', { cx: 362, cy: 0, r: 10, fill: 'var(--bp-f2)', stroke: 'var(--bp-bright)', 'stroke-width': 1.8 }, prow);

      const mring = g(shipParts.pylons, { 'data-bp-extra': 'midring' });
      el('rect', { x: -552, y: -332, width: 64, height: 664, rx: 18, fill: 'var(--bp-f1)', opacity: 0.65 }, mring);
      el('rect', { x: -552, y: -332, width: 64, height: 664, rx: 18, ...st(4.2, 'var(--bp-line)') }, mring);
      el('line', { x1: -520, y1: -332, x2: -520, y2: 332, ...st(1.6, 'var(--bp-bright)'), 'stroke-dasharray': '10 6' }, mring);
      const ticks = g(mring, { class: 'bp-lantern-ticks' });
      for (let i = 0; i < 16; i++) {
        const yy = -300 + i * 40;
        el('rect', { x: -544, y: yy - 3, width: 48, height: 6, fill: i % 4 === 0 ? 'var(--bp-bright)' : 'var(--bp-dim)', opacity: i % 4 === 0 ? 0.92 : 0.45 }, ticks);
      }
      const [rx0, ry0] = polar(-520, 0, 56, 0);
      el('circle', { cx: -520, cy: 0, r: 56, fill: 'none', stroke: 'var(--bp-bright)', 'stroke-width': 2.2 }, mring);
      el('circle', { cx: rx0, cy: ry0, r: 4, fill: 'var(--bp-hot2)' }, mring);
      out.ring = ticks;
    }
    return out;
  }

  function drawVesselProfExtra(parent, vCode) {
    const { el, g } = LCARS;
    const G = g(parent, { 'data-bp-prof-extra': vCode });
    const st = (w, c = 'var(--bp-line)') => ({ fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'round' });

    if (vCode === 'halberd') {
      el('path', { d: 'M1745 292L1818 300L1745 308Z', fill: 'var(--bp-f2)', stroke: 'var(--bp-line)', 'stroke-width': 3 }, G);
      el('path', { d: 'M760 398H1160V428H760Z', fill: 'var(--bp-f1)', opacity: 0.78 }, G);
      el('path', { d: 'M760 398H1160V428H760Z', ...st(3.2) }, G);
      for (let x = 790; x <= 1130; x += 34) el('line', { x1: x, y1: 398, x2: x, y2: 428, stroke: 'var(--bp-bright)', 'stroke-width': 1.2 }, G);
    } else if (vCode === 'corsair') {
      el('path', { d: 'M980 198L1140 184L1380 232', ...st(3.4, 'var(--bp-bright)') }, G);
      [[198, 560], [404, 620]].forEach(([y, x1]) => {
        el('rect', { x: 250, y: y - 26, width: x1 - 310, height: 52, rx: 12, fill: 'none', stroke: 'var(--bp-bright)', 'stroke-width': 2.2 }, G);
      });
    } else if (vCode === 'lantern') {
      el('rect', { x: 924, y: 166, width: 72, height: 270, rx: 14, fill: 'var(--bp-f0)', opacity: 0.72 }, G);
      el('rect', { x: 924, y: 166, width: 72, height: 270, rx: 14, ...st(3.8) }, G);
      el('line', { x1: 960, y1: 166, x2: 960, y2: 436, ...st(1.5, 'var(--bp-bright)'), 'stroke-dasharray': '8 5' }, G);
      for (let y = 186; y <= 416; y += 26) el('line', { x1: 932, y1: y, x2: 988, y2: y, stroke: 'var(--bp-dim)', 'stroke-width': 1.2 }, G);
    }
    return G;
  }

  function preparePartReveal(partGroups, maxStrokePerPart, R) {
    const drawEls = [];
    const fillWrappers = [];

    const walk = (container) => {
      const children = [...container.children];
      let run = [], runKind = null;
      const flush = () => {
        if (!run.length) return;
        const wrap = LCARS.el('g', { 'data-bp-wrap': runKind });
        container.insertBefore(wrap, run[0]);
        run.forEach((n) => wrap.appendChild(n));
        fillWrappers.push(wrap);
        run = []; runKind = null;
      };

      for (const ch of children) {
        const tag = ch.tagName.toLowerCase();
        if (tag === 'defs' || tag === 'clippath' || tag === 'radialgradient' || tag === 'lineargradient') { flush(); continue; }
        if (ch.hasAttribute('data-part-halo')) { flush(); continue; }
        if (tag === 'g') {
          flush();
          if (ch.classList.contains('lights')) fillWrappers.push(ch);
          else walk(ch);
          continue;
        }
        const st = ch.getAttribute('stroke');
        const sw = parseFloat(ch.getAttribute('stroke-width') || '0');
        const hasStroke = st && st !== 'none';
        if (hasStroke && sw >= 1.55) {
          flush();
          drawEls.push({ el: ch, sw });
        } else {
          const kind = hasStroke ? 'detail' : 'fill';
          if (runKind && runKind !== kind) flush();
          runKind = kind;
          run.push(ch);
        }
      }
      flush();
    };

    partGroups.forEach((pg) => pg && walk(pg));

    drawEls.sort((a, b) => b.sw - a.sw);
    const active = drawEls.slice(0, maxStrokePerPart).map((d) => d.el);
    const overflow = drawEls.slice(maxStrokePerPart).map((d) => d.el);

    if (!LCARS.REDUCED) {
      overflow.forEach((n) => { n.setAttribute('data-init', ''); n.style.opacity = '0'; });
      active.forEach((n) => {
        n.setAttribute('pathLength', '1');
        n.setAttribute('data-init', '');
        n.classList.add('bp-draw-el');
        n.style.setProperty('--bp-dur', R.range(0.46, 0.68).toFixed(2) + 's');
        n.style.strokeDasharray = '1.03 1.03';
        n.style.strokeDashoffset = '1.03';
      });
      fillWrappers.forEach((w) => {
        w.setAttribute('data-init', '');
        w.style.opacity = '0';
      });
    }

    return { active, overflow, fillWrappers };
  }

  const GEOM_TAGS = new Set(['path', 'line', 'rect', 'circle', 'ellipse', 'polyline', 'polygon']);

  function classifyShipTiers(roots, maxT1, maxT2, maxT3) {
    const t1Cands = [], t2Cands = [], t3Cands = [];
    const fillWrappers = [], detailGroups = [];

    const walk = (container) => {
      const children = [...container.children];
      let run = [];
      const flush = () => {
        if (!run.length) return;
        const wrap = LCARS.el('g', { 'data-bp-wrap': 'fill' });
        container.insertBefore(wrap, run[0]);
        run.forEach((n) => wrap.appendChild(n));
        fillWrappers.push(wrap);
        run = [];
      };

      for (const ch of children) {
        const tag = ch.tagName.toLowerCase();
        if (tag === 'defs' || tag === 'clippath' || tag === 'radialgradient' || tag === 'lineargradient') { flush(); continue; }
        if (ch.hasAttribute('data-part-halo')) { flush(); continue; }
        if (tag === 'g') {
          flush();
          if (ch.classList.contains('lights')) detailGroups.push(ch);
          else walk(ch);
          continue;
        }
        if (!GEOM_TAGS.has(tag)) { flush(); detailGroups.push(ch); continue; }
        const st = ch.getAttribute('stroke');
        const sw = parseFloat(ch.getAttribute('stroke-width') || '0');
        const hasStroke = st && st !== 'none';
        if (hasStroke) {
          flush();
          if (sw >= 2.2) t1Cands.push({ el: ch, sw });
          else if (sw >= 1.1) t2Cands.push({ el: ch, sw });
          else t3Cands.push({ el: ch, sw });
        } else {
          run.push(ch);
        }
      }
      flush();
    };

    roots.forEach((r) => r && walk(r));

    t1Cands.sort((a, b) => b.sw - a.sw);
    t2Cands.sort((a, b) => b.sw - a.sw);
    t3Cands.sort((a, b) => b.sw - a.sw);

    const t1 = t1Cands.slice(0, maxT1).map((d) => d.el);
    const t2Pool = t1Cands.slice(maxT1).concat(t2Cands);
    const t2 = t2Pool.slice(0, maxT2).map((d) => d.el);
    const t3Pool = t2Pool.slice(maxT2).concat(t3Cands);
    const t3 = t3Pool.slice(0, maxT3).map((d) => d.el);
    const overflow = t3Pool.slice(maxT3).map((d) => d.el);

    return { t1, t2, t3, fillWrappers, detailGroups, overflow };
  }

  function stepIn(node, sc, ms = 210) {
    if (!node) return;
    node.removeAttribute('data-init');
    node.style.transition = 'none';
    node.style.opacity = '';
    if (!LCARS.REDUCED && typeof node.animate === 'function') {
      LCARS.motion.own(
        node.animate(
          [{ opacity: 0 }, { opacity: 0.35 }, { opacity: 0.72 }, { opacity: 1 }],
          { duration: ms, easing: 'steps(3, end)' }
        ),
        sc
      );
    }
  }

  function resetDrawNodes(nodes) {
    nodes.forEach((n) => {
      if (!n) return;
      n.style.strokeDasharray = '';
      n.style.strokeDashoffset = '';
      n.style.fillOpacity = '';
      n.style.opacity = '';
      n.style.filter = '';
      n.style.transition = '';
      n.removeAttribute('pathLength');
    });
  }

  function partFracX(node, gridNode, fallbackX) {
    try {
      const gr = gridNode.getBoundingClientRect();
      const nr = node.getBoundingClientRect();
      if (gr && gr.width > 10 && nr && (nr.width > 0 || nr.height > 0)) {
        const cx = nr.left + nr.width * 0.5;
        return Math.max(0, Math.min(1, (cx - gr.left) / gr.width));
      }
    } catch (e) { /* detached */ }
    return Math.max(0, Math.min(1, (fallbackX - (GX + 18)) / (GW - 36)));
  }

  const mod = {
    id: 'blueprint',
    label: 'Blueprints',
    title: 'Starship Blueprints',
    frame: 'standard',

    vesselIdx: 0,
    schemeIdx: 0,
    alerting: false,
    built: false,
    redrawCount: 0,
    ringTick: 0,
    opts: { blur: false, introLoop: true, rndFx: true, rndColor: true },

    build(layer) {
      const { el, g, block, text, lights, FMT, R, core } = LCARS;
      if (!document.getElementById('bp-css')) {
        const s = document.createElement('style');
        s.id = 'bp-css';
        s.textContent = CSS;
        document.head.appendChild(s);
      }

      const P = (this.parts = {});
      this.drawSc = core.scope();
      this.fxSc = core.scope();
      this.blurSc = core.scope();
      this.idleShipSc = core.scope();
      this.openGen = 0;
      this.openAnims = [];
      this.inIdle = false;
      this.revTick = 0;
      this.callPulseIdx = 0;

      /* ============================================================
         LEFT CONTROL COLUMN (x: 231..404, strictly y: 169..844)
         ============================================================ */
      const ctrl = (P.ctrl = g(layer));
      const CX = 231, CW = 173;

      text(ctrl, CX, 180, 'VESSEL CLASS', { fill: 'var(--g4)', size: 13, weight: 500, ls: '.09em' });
      el('rect', { x: CX, y: 185, width: CW, height: 1.5, fill: 'var(--g3)' }, ctrl);

      P.vesselBtns = CONFIG.vessels.map((v, i) => {
        const y = 192 + i * 36;
        const pip = el('rect', { x: CX, y, width: 6, height: 31, fill: 'var(--g3)' }, ctrl);
        const b = block(ctrl, CX + 9, y, CW - 9, 31, {
          label: v.name.toUpperCase(), size: 17, btn: true, id: `bp:vessel:${i}`,
          fill: 'var(--g3)', color: '#000', dot: true,
        });
        b.pip = pip;
        b.setAttribute('aria-label', `Select vessel ${v.name}, ${v.cls} class`);
        return b;
      });

      text(ctrl, CX, 314, 'RENDER MODES', { fill: 'var(--g4)', size: 13, weight: 500, ls: '.09em' });
      el('rect', { x: CX, y: 319, width: CW, height: 1.5, fill: 'var(--g3)' }, ctrl);

      const TOGGLES = [
        ['blur',      'BLUR.FX'],
        ['introLoop', 'INTRO.LOOP'],
        ['rndFx',     'RND.FX'],
        ['rndColor',  'RND.COLOR'],
      ];
      P.toggleBtns = {};
      TOGGLES.forEach(([key, label], i) => {
        const y = 326 + i * 35;
        const pip = el('rect', { x: CX, y, width: 6, height: 30, fill: 'var(--g2)' }, ctrl);
        const b = block(ctrl, CX + 9, y, CW - 9, 30, {
          label, size: 16, btn: true, id: `bp:toggle:${key}`,
          fill: 'var(--g3)', color: '#000',
        });
        b.pip = pip;
        b.setAttribute('aria-label', `Toggle ${label}`);
        P.toggleBtns[key] = b;
      });

      P.redrawBtn = block(ctrl, CX, 472, CW, 30, {
        label: 'REDRAW SHEET', size: 15, btn: true, id: 'bp:redraw',
        fill: 'var(--c2)', color: 'var(--c5)', dot: true,
      });

      text(ctrl, CX, 520, 'COLOURWAY', { fill: 'var(--g4)', size: 12, weight: 500, ls: '.08em' });
      P.schemeLabel = text(ctrl, CX + CW, 520, SCHEMES[0].label, { anchor: 'end', fill: 'var(--c4)', size: 12, weight: 500 });
      P.schemeBtns = SCHEMES.map((sc, i) => {
        const x = CX + i * 35.5;
        const b = block(ctrl, x, 528, 31, 20, {
          btn: true, id: `bp:scheme:${i}`, fill: sc.chip, rx: 2,
        });
        b.setAttribute('aria-label', `Colourway ${sc.label}`);
        return b;
      });

      const rd = (P.readout = g(ctrl));
      el('rect', { x: CX, y: 560, width: CW, height: 114, fill: '#060d16', stroke: 'var(--g3)', 'stroke-width': 1.2 }, rd);
      el('rect', { x: CX, y: 560, width: CW, height: 18, fill: 'var(--g2)' }, rd);
      text(rd, CX + 7, 573, 'CAD TELEMETRY', { fill: 'var(--g5)', size: 11, weight: 600, ls: '.08em' });

      const mkRead = (y, k, v) => {
        text(rd, CX + 7, y, k, { fill: 'var(--g4)', size: 11, weight: 400 });
        return text(rd, CX + CW - 7, y, v, { anchor: 'end', fill: 'var(--c4)', size: 13, weight: 500 });
      };
      P.rdScale = mkRead(594, 'SCALE', '1:850');
      P.rdCurX  = mkRead(612, 'CUR X', '412.4 M');
      P.rdCurY  = mkRead(630, 'CUR Y', '084.2 M');
      P.rdGrid  = mkRead(648, 'SECTOR', 'D-4');
      P.rdFx    = mkRead(666, 'FX MODE', 'SWEEP');

      P.bars = g(ctrl);
      P.barEls = [];
      for (let i = 0; i < 4; i++) {
        const y = 686 + i * 9;
        el('rect', { x: CX, y, width: CW, height: 3.5, fill: 'var(--g2)' }, P.bars);
        P.barEls.push(el('rect', { x: CX, y, width: CW, height: 3.5, fill: i === 2 ? 'var(--c4)' : 'var(--c3)' }, P.bars));
      }
      core.ambient.dashbar(P.barEls, [6, 24]);

      P.mx = core.matrix(ctrl, {
        x: CX, y: 738, rows: 6, cols: [0, 56, 120], pitch: 15, size: 11.5,
        gen: (c) => (c === 0 ? FMT.tag() : c === 1 ? FMT.pair() : FMT.dec()),
        color: (c) => (c === 2 ? 'var(--c4)' : 'var(--g5)'),
      });

      P.leftLights = lights(ctrl, CX + 6, 836, 12, { fill: 'var(--g6)', pitch: 13, r: 3 });
      core.ambient.lights([...P.leftLights.children], [13, 42]);

      /* ============================================================
         MAIN BLUEPRINT SHEET (x: 420..1796, y: 142..894)
         All colours derive from CSS variables on P.sheet[data-scheme]
         ============================================================ */
      const sheet = (P.sheet = g(layer, { class: 'bp-sheet', 'data-scheme': SCHEMES[0].key }));
      el('rect', { x: SX, y: SY, width: SW, height: SH, fill: 'var(--bp-bg)' }, sheet);

      const frame = (P.frame = g(sheet));
      el('rect', { x: SX, y: SY, width: SW, height: SH, fill: 'none', stroke: 'var(--bp-line)', 'stroke-width': 2.6 }, frame);
      el('rect', { x: SX + 5, y: SY + 5, width: SW - 10, height: SH - 10, fill: 'none', stroke: 'var(--bp-dim)', 'stroke-width': 0.8 }, frame);
      el('rect', { x: GX, y: GY, width: GW, height: GH, fill: 'none', stroke: 'var(--bp-line)', 'stroke-width': 1.5 }, frame);

      [[SX, SY, 1, 1], [SX + SW, SY, -1, 1], [SX, SY + SH, 1, -1], [SX + SW, SY + SH, -1, -1]].forEach(([x, y, sx, sy]) => {
        el('path', { d: `M${x} ${y + sy * 22}V${y}H${x + sx * 22}`, fill: 'none', stroke: 'var(--bp-bright)', 'stroke-width': 3 }, frame);
      });

      const grid = (P.grid = g(sheet, { class: 'bp-grid-layer' }));
      const colW = GW / 8, rowH = GH / 9;
      const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
      P.tickLabels = [];
      const vLineRecs = [], hLineRecs = [];

      for (let i = 1; i < 32; i++) {
        if (i % 4 === 0) continue;
        const x = GX + (GW * i) / 32;
        vLineRecs.push({ pos: x, el: el('line', { x1: x, y1: GY, x2: x, y2: GY + GH, stroke: 'var(--bp-grid)', 'stroke-width': 0.75, opacity: 0.52 }, grid) });
      }
      for (let j = 1; j < 27; j++) {
        if (j % 3 === 0) continue;
        const y = GY + (GH * j) / 27;
        hLineRecs.push({ pos: y, el: el('line', { x1: GX, y1: y, x2: GX + GW, y2: y, stroke: 'var(--bp-grid)', 'stroke-width': 0.75, opacity: 0.52 }, grid) });
      }

      for (let i = 0; i <= 8; i++) {
        const x = GX + i * colW;
        if (i > 0 && i < 8) {
          vLineRecs.push({ pos: x, el: el('line', { x1: x, y1: GY, x2: x, y2: GY + GH, stroke: 'var(--bp-grid-hi)', 'stroke-width': 0.95, opacity: 0.78 }, grid) });
          el('line', { x1: x, y1: SY + 5, x2: x, y2: GY, stroke: 'var(--bp-dim)', 'stroke-width': 1 }, frame);
          el('line', { x1: x, y1: GY + GH, x2: x, y2: SY + SH - 5, stroke: 'var(--bp-dim)', 'stroke-width': 1 }, frame);
        }
        if (i < 8) {
          const cx = x + colW / 2;
          const tTop = text(frame, cx, SY + 21, COLS[i], { anchor: 'middle', fill: 'var(--bp-text)', size: 13, weight: 500, ls: '.06em' });
          const tBot = text(frame, cx, GY + GH + 19, COLS[i], { anchor: 'middle', fill: 'var(--bp-text)', size: 13, weight: 500, ls: '.06em' });
          P.tickLabels.push(tTop, tBot);
        }
      }
      for (let j = 0; j <= 9; j++) {
        const y = GY + j * rowH;
        if (j > 0 && j < 9) {
          hLineRecs.push({ pos: y, el: el('line', { x1: GX, y1: y, x2: GX + GW, y2: y, stroke: 'var(--bp-grid-hi)', 'stroke-width': 0.95, opacity: 0.78 }, grid) });
          el('line', { x1: SX + 5, y1: y, x2: GX, y2: y, stroke: 'var(--bp-dim)', 'stroke-width': 1 }, frame);
          el('line', { x1: GX + GW, y1: y, x2: SX + SW - 5, y2: y, stroke: 'var(--bp-dim)', 'stroke-width': 1 }, frame);
        }
        if (j < 9) {
          const cy = y + rowH / 2 + 5;
          const tLeft = text(frame, SX + 16, cy, String(j + 1), { anchor: 'middle', fill: 'var(--bp-text)', size: 13, weight: 500 });
          const tRight = text(frame, GX + GW + 15, cy, String(j + 1), { anchor: 'middle', fill: 'var(--bp-text)', size: 13, weight: 500 });
          P.tickLabels.push(tLeft, tRight);
        }
      }

      P.gridVLines = vLineRecs.sort((a, b) => a.pos - b.pos).map((r) => r.el);
      P.gridHLines = hLineRecs.sort((a, b) => a.pos - b.pos).map((r) => r.el);
      const gridDetails = (P.gridDetails = g(grid));

      for (let i = 0; i <= 80; i++) {
        const x = GX + (GW * i) / 80, major = i % 10 === 0;
        el('line', { x1: x, y1: GY, x2: x, y2: GY + (major ? 7 : 3.5), stroke: 'var(--bp-dim)', 'stroke-width': major ? 1.1 : 0.7 }, gridDetails);
        el('line', { x1: x, y1: GY + GH, x2: x, y2: GY + GH - (major ? 7 : 3.5), stroke: 'var(--bp-dim)', 'stroke-width': major ? 1.1 : 0.7 }, gridDetails);
      }
      for (let j = 0; j <= 45; j++) {
        const y = GY + (GH * j) / 45, major = j % 5 === 0;
        el('line', { x1: GX, y1: y, x2: GX + (major ? 7 : 3.5), y2: y, stroke: 'var(--bp-dim)', 'stroke-width': major ? 1.1 : 0.7 }, gridDetails);
        el('line', { x1: GX + GW, y1: y, x2: GX + GW - (major ? 7 : 3.5), y2: y, stroke: 'var(--bp-dim)', 'stroke-width': major ? 1.1 : 0.7 }, gridDetails);
      }

      for (let i = 1; i < 8; i++) {
        for (let j = 1; j < 9; j++) {
          const x = GX + i * colW, y = GY + j * rowH;
          el('path', { d: `M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}`, stroke: 'var(--bp-line)', 'stroke-width': 0.85, opacity: 0.48 }, gridDetails);
        }
      }

      const divG = (P.divG = g(sheet));
      el('line', { x1: GX, y1: DIV_Y, x2: GX + GW, y2: DIV_Y, stroke: 'var(--bp-dim)', 'stroke-width': 1.4 }, divG);
      el('line', { x1: 1314, y1: DIV_Y, x2: 1314, y2: GY + GH, stroke: 'var(--bp-dim)', 'stroke-width': 1.2 }, divG);
      for (let x = GX + 24; x < GX + GW - 20; x += 28) {
        el('line', { x1: x, y1: DIV_Y - 3, x2: x, y2: DIV_Y + 3, stroke: 'var(--bp-dim)', 'stroke-width': 0.75, opacity: 0.7 }, divG);
      }

      const hdr = (P.hdr = g(sheet));
      P.planSub = text(hdr, 462, 194, 'FIG. 01 // DORSAL PLAN PROJECTION', { fill: 'var(--bp-sub)', size: 13, weight: 500, ls: '.09em' });
      P.vesselTitle = text(hdr, 462, 228, '', { fill: 'var(--bp-bright)', size: 32, weight: 400, ls: '.04em' });
      P.vesselMeta = text(hdr, 462, 246, '', { fill: 'var(--bp-line)', size: 13, weight: 500, ls: '.08em' });

      P.sheetCode = text(hdr, 1752, 194, 'SHEET 01 / 03  •  ORTHOGRAPHIC', { anchor: 'end', fill: 'var(--bp-sub)', size: 13, weight: 500, ls: '.08em' });
      P.sheetState = text(hdr, 1752, 212, 'COLOURWAY: CYAN CAD  •  FX: STANDARD', { anchor: 'end', fill: 'var(--bp-line)', size: 12, weight: 500, ls: '.07em' });
      text(hdr, 462, 636, 'FIG. 02 // PORT ELEVATION PROFILE (DATUM A-A)', { fill: 'var(--bp-sub)', size: 13, weight: 500, ls: '.09em' });

      const defs = el('defs', null, sheet);
      const cpPlan = el('clipPath', { id: 'bpPlanClip' }, defs);
      el('rect', { x: GX + 2, y: GY + 2, width: GW - 4, height: DIV_Y - GY - 4 }, cpPlan);
      const cpSheet = el('clipPath', { id: 'bpSheetClip' }, defs);
      el('rect', { x: GX + 1, y: GY + 1, width: GW - 2, height: GH - 2 }, cpSheet);

      const vesselWrap = (P.vesselWrap = g(sheet, { class: 'bp-vessel-wrap' }));
      P.planHolder = g(vesselWrap);
      P.profHolder = g(vesselWrap);
      P.annotLayer = g(sheet);

      /* Ambient thin vertical scan line across plan view (hidden during opening; full-sheet scan handles motion) */
      const scanWrap = g(sheet, { 'clip-path': 'url(#bpPlanClip)' });
      P.scanLine = g(scanWrap, { style: 'opacity:0' });
      el('rect', { x: GX + 10, y: GY + 4, width: 18, height: DIV_Y - GY - 8, fill: 'var(--bp-line)', opacity: 0.16 }, P.scanLine);
      el('line', { x1: GX + 19, y1: GY + 4, x2: GX + 19, y2: DIV_Y - 4, stroke: 'var(--bp-bright)', 'stroke-width': 1.6, opacity: 0.72 }, P.scanLine);
      el('polygon', { points: `${GX + 14},${GY + 4} ${GX + 24},${GY + 4} ${GX + 19},${GY + 11}`, fill: 'var(--bp-bright)', opacity: 0.9 }, P.scanLine);
      el('polygon', { points: `${GX + 14},${DIV_Y - 4} ${GX + 24},${DIV_Y - 4} ${GX + 19},${DIV_Y - 11}`, fill: 'var(--bp-bright)', opacity: 0.9 }, P.scanLine);

      const fxWrap = g(sheet, { 'clip-path': 'url(#bpSheetClip)', style: 'pointer-events:none' });
      P.setPieceScan = g(fxWrap, { style: 'opacity:0' });
      el('rect', { x: GX + 2, y: GY, width: 32, height: GH, fill: 'var(--bp-line)', opacity: 0.24 }, P.setPieceScan);
      el('line', { x1: GX + 18, y1: GY, x2: GX + 18, y2: GY + GH, stroke: 'var(--bp-bright)', 'stroke-width': 2.2, opacity: 0.95 }, P.setPieceScan);
      el('polygon', { points: `${GX + 13},${GY + 2} ${GX + 23},${GY + 2} ${GX + 18},${GY + 10}`, fill: 'var(--bp-bright)', opacity: 0.95 }, P.setPieceScan);
      el('polygon', { points: `${GX + 13},${GY + GH - 2} ${GX + 23},${GY + GH - 2} ${GX + 18},${GY + GH - 10}`, fill: 'var(--bp-bright)', opacity: 0.95 }, P.setPieceScan);

      P.sweepBar = g(fxWrap, { class: 'bp-sweep-bar', style: 'opacity:0' });
      el('rect', { x: GX - 36, y: GY, width: 32, height: GH, fill: 'var(--bp-line)', opacity: 0.18 }, P.sweepBar);
      el('line', { x1: GX - 4, y1: GY, x2: GX - 4, y2: GY + GH, stroke: 'var(--bp-bright)', 'stroke-width': 2.2, opacity: 0.9 }, P.sweepBar);

      P.scanFlicker = g(fxWrap, { style: 'opacity:0' });
      for (let y = GY + 6; y < GY + GH; y += 12) {
        el('line', { x1: GX, y1: y, x2: GX + GW, y2: y, stroke: 'var(--bp-bright)', 'stroke-width': 1, opacity: 0.35 }, P.scanFlicker);
      }

      /* ============================================================
         COMPASS ROSE & GRAPHIC SCALE BAR (x: 1322..1448, y: 628..856)
         ============================================================ */
      const comp = (P.compass = g(sheet));
      const ccx = 1385, ccy = 700, cr = 46;
      text(comp, ccx, 638, 'ORIENTATION', { anchor: 'middle', fill: 'var(--bp-sub)', size: 11, weight: 500, ls: '.09em' });
      el('circle', { cx: ccx, cy: ccy, r: cr, fill: 'none', stroke: 'var(--bp-dim)', 'stroke-width': 1.2 }, comp);
      el('circle', { cx: ccx, cy: ccy, r: cr - 10, fill: 'none', stroke: 'var(--bp-grid-hi)', 'stroke-width': 0.8 }, comp);
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2, maj = i % 9 === 0, med = i % 3 === 0;
        const r0 = maj ? cr - 11 : med ? cr - 7 : cr - 4;
        el('line', {
          x1: ccx + r0 * Math.cos(a), y1: ccy + r0 * Math.sin(a),
          x2: ccx + cr * Math.cos(a), y2: ccy + cr * Math.sin(a),
          stroke: maj ? 'var(--bp-bright)' : 'var(--bp-dim)', 'stroke-width': maj ? 1.4 : 0.75,
        }, comp);
      }
      el('line', { x1: ccx - cr + 12, y1: ccy, x2: ccx + cr - 12, y2: ccy, stroke: 'var(--bp-line)', 'stroke-width': 1 }, comp);
      el('line', { x1: ccx, y1: ccy - cr + 12, x2: ccx, y2: ccy + cr - 12, stroke: 'var(--bp-line)', 'stroke-width': 1 }, comp);
      arrowHead(comp, ccx + cr - 10, ccy, 0, 8, 'var(--bp-bright)');
      el('circle', { cx: ccx, cy: ccy, r: 3.2, fill: 'var(--bp-bg)', stroke: 'var(--bp-bright)', 'stroke-width': 1.3 }, comp);
      text(comp, ccx + cr + 6, ccy + 4, '+X', { fill: 'var(--bp-bright)', size: 10, weight: 600 });
      text(comp, ccx - cr - 6, ccy + 4, '-X', { anchor: 'end', fill: 'var(--bp-sub)', size: 10, weight: 500 });
      text(comp, ccx, ccy - cr - 5, 'PORT', { anchor: 'middle', fill: 'var(--bp-sub)', size: 10, weight: 500 });
      text(comp, ccx, ccy + cr + 12, 'STBD', { anchor: 'middle', fill: 'var(--bp-sub)', size: 10, weight: 500 });

      const sbx = 1326, sby = 794, sbw = 118;
      text(comp, sbx, sby - 8, 'GRAPHIC SCALE', { fill: 'var(--bp-sub)', size: 11, weight: 500, ls: '.07em' });
      P.scaleBarText = text(comp, sbx + sbw, sby - 8, '1:850', { anchor: 'end', fill: 'var(--bp-bright)', size: 11, weight: 600 });
      el('rect', { x: sbx, y: sby, width: sbw, height: 8, fill: 'none', stroke: 'var(--bp-line)', 'stroke-width': 1 }, comp);
      for (let k = 0; k < 4; k++) {
        el('rect', { x: sbx + k * (sbw / 4), y: sby + (k % 2 ? 4 : 0), width: sbw / 4, height: 4, fill: 'var(--bp-line)' }, comp);
      }
      ['0', '50', '100', '200 M'].forEach((t, k) => {
        const tx = sbx + (k === 3 ? sbw : (k * sbw) / 3.2);
        text(comp, tx, sby + 22, t, { anchor: k === 3 ? 'end' : k === 0 ? 'start' : 'middle', fill: 'var(--bp-text)', size: 10, weight: 400 });
      });
      text(comp, ccx, 846, 'METRIC // DATUM 0', { anchor: 'middle', fill: 'var(--bp-sub)', size: 10, weight: 400, ls: '.06em' });

      /* ============================================================
         ARCHITECTURAL TITLE BLOCK (x: 1456..1758, y: 626..856)
         ============================================================ */
      const tb = (P.titleBlock = g(sheet));
      const TX = 1456, TY = 626, TW = 302, TH = 230;
      el('rect', { x: TX, y: TY, width: TW, height: TH, fill: '#050d16', opacity: 0.92 }, tb);
      el('rect', { x: TX, y: TY, width: TW, height: TH, fill: 'none', stroke: 'var(--bp-line)', 'stroke-width': 2 }, tb);
      el('rect', { x: TX + 3, y: TY + 3, width: TW - 6, height: TH - 6, fill: 'none', stroke: 'var(--bp-dim)', 'stroke-width': 0.7 }, tb);

      [676, 708, 740, 772, 790].forEach((y, idx) => {
        el('line', { x1: TX, y1: y, x2: TX + TW, y2: y, stroke: idx === 0 || idx === 3 ? 'var(--bp-line)' : 'var(--bp-dim)', 'stroke-width': idx === 0 || idx === 3 ? 1.2 : 0.85 }, tb);
      });
      el('line', { x1: TX + 151, y1: 676, x2: TX + 151, y2: 772, stroke: 'var(--bp-dim)', 'stroke-width': 0.85 }, tb);

      const tbRowHdr = g(tb);
      P.tbName = text(tbRowHdr, TX + 10, 653, '', { fill: 'var(--bp-bright)', size: 22, weight: 500, ls: '.04em' });
      P.tbReg  = text(tbRowHdr, TX + 10, 669, '', { fill: 'var(--bp-line)', size: 12, weight: 500, ls: '.08em' });
      P.tbCode = text(tbRowHdr, TX + TW - 10, 646, 'DWG BP-01', { anchor: 'end', fill: 'var(--bp-sub)', size: 11, weight: 500 });
      P.tbRole = text(tbRowHdr, TX + TW - 10, 668, '', { anchor: 'end', fill: 'var(--bp-line)', size: 11, weight: 500, ls: '.05em' });

      const mkCell = (parent, x, y, lab) => {
        text(parent, x + 8, y + 12, lab, { fill: 'var(--bp-sub)', size: 10, weight: 500, ls: '.07em' });
        return text(parent, x + 143, y + 26, '', { anchor: 'end', fill: 'var(--bp-text)', size: 15, weight: 500 });
      };
      const tbRow0 = g(tb), tbRow1 = g(tb), tbRow2 = g(tb);
      P.tbClass  = mkCell(tbRow0, TX,       676, 'CLASS');
      P.tbLen    = mkCell(tbRow0, TX + 151, 676, 'LENGTH');
      P.tbDecks  = mkCell(tbRow1, TX,       708, 'DECKS');
      P.tbCrew   = mkCell(tbRow1, TX + 151, 708, 'CREW');
      P.tbLaunch = mkCell(tbRow2, TX,       740, 'LAUNCHED');
      P.tbBeamHt = mkCell(tbRow2, TX + 151, 740, 'BEAM / HT');

      const revCols = [TX + 18, TX + 54, TX + 132, TX + 244];
      const tbRevHdr = g(tb);
      ['REV', 'STARDATE', 'SECTION', 'AUTH'].forEach((h, i) => {
        text(tbRevHdr, revCols[i], 785, h, { fill: 'var(--bp-sub)', size: 10, weight: 600, ls: '.06em' });
      });
      P.revRows = [];
      P.revBlinkNodes = [];
      const tbRevRowGroups = [];
      for (let r = 0; r < 3; r++) {
        const y = 808 + r * 20;
        if (r > 0) el('line', { x1: TX + 6, y1: y - 14, x2: TX + TW - 6, y2: y - 14, stroke: 'var(--bp-grid-hi)', 'stroke-width': 0.6, opacity: 0.6 }, tb);
        const rg = g(tb);
        const pip = el('rect', { x: TX + 9, y: y - 8, width: 4.5, height: 4.5, fill: 'var(--bp-line)' }, rg);
        const cells = revCols.map((cx, ci) => text(rg, cx, y, '', { fill: ci === 0 ? 'var(--bp-bright)' : 'var(--bp-text)', size: 12, weight: ci === 0 ? 600 : 400 }));
        P.revRows.push(cells);
        P.revBlinkNodes.push(pip, cells[0], cells[1]);
        tbRevRowGroups.push(rg);
      }
      P.specRows = [tbRowHdr, tbRow0, tbRow1, tbRow2, tbRevHdr, ...tbRevRowGroups];

      const stamp = (P.alertStamp = g(tb, { transform: 'translate(1646 664) rotate(-9)', style: 'display:none' }));
      el('rect', { x: -94, y: -26, width: 188, height: 52, rx: 3, fill: '#120201', opacity: 0.94 }, stamp);
      el('rect', { x: -94, y: -26, width: 188, height: 52, rx: 3, fill: 'none', stroke: 'var(--o1)', 'stroke-width': 3 }, stamp);
      el('rect', { x: -89, y: -21, width: 178, height: 42, rx: 1.5, fill: 'none', stroke: 'var(--o3)', 'stroke-width': 1 }, stamp);
      text(stamp, 0, -1, 'ALERT', { anchor: 'middle', fill: 'var(--o1)', size: 24, weight: 700, ls: '.18em' });
      text(stamp, 0, 15, 'CONDITION RED // LOCK', { anchor: 'middle', fill: 'var(--o3)', size: 11, weight: 600, ls: '.12em' });

      P.tickLabels.forEach((t) => {
        const d = R.range(4700, 47000);
        LCARS.amb.add(t, [1, 0.32, 0.9, 0.48], [0.42 * d, 0.16 * d, 0.28 * d, 0.14 * d]);
      });
      P.revBlinkNodes.forEach((n) => {
        const d = R.range(5300, 31000);
        LCARS.amb.add(n, [1, 0.28, 1, 0.55], [0.48 * d, 0.15 * d, 0.25 * d, 0.12 * d]);
      });

      const handleBtn = (bid) => {
        if (!bid || !bid.startsWith('bp:')) return;
        const [, kind, arg] = bid.split(':');
        if (kind === 'vessel') this.selectVessel(+arg);
        else if (kind === 'toggle') this.toggleOpt(arg);
        else if (kind === 'scheme') this.setScheme(+arg);
        else if (kind === 'redraw') this.redraw({ manual: true });
      };
      layer.addEventListener('click', (e) => {
        const b = e.target.closest('.btn');
        if (b) { LCARS.flick(b); handleBtn(b.getAttribute('data-id')); }
      });
      layer.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const b = e.target.closest('.btn');
        if (b) { e.preventDefault(); LCARS.flick(b); handleBtn(b.getAttribute('data-id')); }
      });

      this.built = true;
      this.syncControls();
      this.applyScheme(this.schemeIdx);
      this.applyAlertState();
    },

    syncControls() {
      if (!this.built) return;
      const P = this.parts;
      P.vesselBtns.forEach((b, i) => {
        const on = i === this.vesselIdx;
        b.rect.setAttribute('fill', on ? 'var(--c3)' : 'var(--g3)');
        b.label.setAttribute('fill', '#000');
        b.pip.setAttribute('fill', on ? 'var(--c5)' : 'var(--g2)');
        b.setAttribute('aria-pressed', String(on));
      });
      Object.keys(P.toggleBtns).forEach((k) => {
        const b = P.toggleBtns[k], on = !!this.opts[k];
        b.rect.setAttribute('fill', on ? 'var(--c2)' : 'var(--g2)');
        b.label.setAttribute('fill', on ? 'var(--c5)' : 'var(--g4)');
        b.pip.setAttribute('fill', on ? 'var(--c4)' : 'var(--g1)');
        b.setAttribute('aria-pressed', String(on));
      });
      P.schemeBtns.forEach((b, i) => {
        const on = i === this.schemeIdx;
        b.rect.setAttribute('stroke', on ? 'var(--g6)' : 'none');
        b.rect.setAttribute('stroke-width', on ? 2 : 0);
        b.setAttribute('aria-pressed', String(on));
      });
      P.sheet.classList.toggle('bp-blur-on', !!this.opts.blur);
    },

    applyScheme(idx) {
      this.schemeIdx = ((idx % SCHEMES.length) + SCHEMES.length) % SCHEMES.length;
      if (!this.built) return;
      const sc = SCHEMES[this.schemeIdx];
      this.parts.sheet.setAttribute('data-scheme', sc.key);
      this.parts.schemeLabel.textContent = sc.label;
      this.updateSheetBanner();
      this.syncControls();
    },

    updateSheetBanner(fxMode) {
      if (!this.built) return;
      const sc = SCHEMES[this.schemeIdx];
      const fx = fxMode || this.lastFx || 'std';
      this.parts.sheetState.textContent = `COLOURWAY: ${sc.label}  •  FX: ${FX_LABELS[fx] || 'STANDARD'}`;
      this.parts.rdFx.textContent = (FX_LABELS[fx] || 'STANDARD').replace('SCAN ', '');
    },

    setScheme(idx) {
      this.applyScheme(idx);
      if (this.built) LCARS.core.flick(this.parts.sheetState, 1);
    },

    cycleScheme() {
      if (!this.built) return;
      const R = LCARS.R;
      let next = this.schemeIdx;
      while (next === this.schemeIdx) next = R.int(0, SCHEMES.length - 1);
      this.setScheme(next);
    },

    toggleOpt(key, forceVal) {
      if (!(key in this.opts)) return;
      this.opts[key] = typeof forceVal === 'boolean' ? forceVal : !this.opts[key];
      this.syncControls();
    },

    pulseBlur(ms = 20000) {
      if (!this.built) return;
      this.blurSc.clear();
      const target = !this.opts.blur;
      this.toggleOpt('blur', target);
      this.blurSc.after(ms, () => {
        if (this.built) this.toggleOpt('blur', !target);
      });
    },

    selectVessel(idx) {
      this.vesselIdx = ((idx % CONFIG.vessels.length) + CONFIG.vessels.length) % CONFIG.vessels.length;
      if (!this.built) return;
      this.syncControls();
      this.redraw({ cut: true });
    },

    nextVessel() {
      this.selectVessel((this.vesselIdx + 1) % CONFIG.vessels.length);
    },

    applyAlertState() {
      if (!this.built) return;
      const on = !!this.alerting;
      const P = this.parts;
      P.sheet.toggleAttribute('data-alert', on);
      P.alertStamp.style.display = on ? '' : 'none';
      if (this.planShip && this.planShip.halo) {
        this.planShip.halo.classList.toggle('hidden', !on);
      }
    },

    triggerFx(mode) {
      if (!this.built || LCARS.REDUCED) return;
      const P = this.parts;
      this.fxSc.clear();
      this.lastFx = mode;
      this.updateSheetBanner(mode);

      if (mode === 'sweep') {
        const bar = P.sweepBar;
        bar.style.transition = 'none';
        bar.style.transform = 'translateX(0px)';
        bar.style.opacity = '1';
        void bar.getBoundingClientRect();
        bar.style.transition = '';
        bar.style.transform = `translateX(${GW + 56}px)`;
        this.fxSc.after(1350, () => { bar.style.opacity = '0'; });
      } else if (mode === 'flicker') {
        P.scanFlicker.classList.remove('bp-flicker-fx');
        void P.scanFlicker.getBoundingClientRect();
        P.scanFlicker.classList.add('bp-flicker-fx');
        this.fxSc.after(1250, () => P.scanFlicker.classList.remove('bp-flicker-fx'));
      } else if (mode === 'pulse') {
        P.grid.classList.remove('bp-grid-pulse');
        void P.grid.getBoundingClientRect();
        P.grid.classList.add('bp-grid-pulse');
        this.fxSc.after(1450, () => P.grid.classList.remove('bp-grid-pulse'));
      }
    },

    clearOpenAnims() {
      if (this.openAnims) {
        this.openAnims.forEach((a) => { try { a.cancel(); } catch (e) { /* gone */ } });
        this.openAnims = [];
      }
    },

    startIdleShipPulses() {
      if (!this.built || LCARS.REDUCED || !this.planShip) return;
      this.idleShipSc.clear();
      const { motion } = LCARS;
      const parts = [
        [this.planShip.parts.saucer,    { from: 0.72, to: 1, period: 3.1, sc: this.idleShipSc }],
        [this.planShip.parts.secondary, { from: 0.70, to: 1, period: 3.9, sc: this.idleShipSc }],
        [this.planShip.parts.nacelleP,  { from: 0.68, to: 1, period: 2.7, sc: this.idleShipSc }],
        [this.planShip.parts.nacelleS,  { from: 0.68, to: 1, period: 3.5, sc: this.idleShipSc }],
        [this.parts.profHolder,         { from: 0.74, to: 1, period: 4.3, sc: this.idleShipSc }],
      ];
      parts.forEach(([node, opts]) => { if (node) motion.pulse(node, opts); });
    },

    buildScene(opts = {}) {
      const { el, g, text, core } = LCARS;
      const P = this.parts;
      const v = CONFIG.vessels[this.vesselIdx];

      P.planHolder.replaceChildren();
      P.profHolder.replaceChildren();
      P.annotLayer.replaceChildren();
      this.planShip = null;
      this.profShip = null;
      this.lanternTicks = null;
      this.calloutItems = [];
      this.revTick = 0;

      P.vesselTitle.textContent = `U.S.S. ${v.name.toUpperCase()}`;
      P.vesselMeta.textContent = `${v.cls.toUpperCase()} CLASS  •  ${v.reg}  •  ${v.role}`;
      P.sheetCode.textContent = `SHEET 0${this.vesselIdx + 1} / 03  •  DWG BP-${v.reg.slice(4)}`;
      P.tbName.textContent = `U.S.S. ${v.name.toUpperCase()}`;
      P.tbReg.textContent = v.reg;
      P.tbCode.textContent = `DWG BP-0${this.vesselIdx + 1}`;
      P.tbRole.textContent = v.role;
      P.tbClass.textContent = v.cls.toUpperCase();
      P.tbLen.textContent = `${v.len.toFixed(1)} M`;
      P.tbDecks.textContent = String(v.decks);
      P.tbCrew.textContent = String(v.crew);
      P.tbLaunch.textContent = `SD ${v.sd}`;
      P.tbBeamHt.textContent = `${Math.round(v.beam)} / ${Math.round(v.height)} M`;
      P.scaleBarText.textContent = v.scale;
      P.rdScale.textContent = v.scale;
      v.revs.forEach((row, r) => row.forEach((val, c) => { P.revRows[r][c].textContent = val; }));
      if (!opts.quiet) core.flick(P.vesselTitle, 3);

      const planG = g(P.planHolder, { transform: `translate(${PLAN_CX} ${PLAN_CY}) scale(${v.psx} ${v.psy})` });
      const planShip = (this.planShip = LCARS.ships.plan(planG, { seed: v.seed, palette: PLAN_PALETTE }));
      ['nacelleP', 'nacelleS'].forEach((k) => {
        planShip.parts[k].setAttribute('transform', `translate(-300 0) scale(${v.pnac} 1) translate(300 0)`);
      });
      const extraPlan = drawVesselPlanExtra(planG, v.code, planShip.parts);
      if (v.code === 'lantern') this.lanternTicks = extraPlan.ring;
      planShip.halo.classList.toggle('hidden', !this.alerting);

      const profG = g(P.profHolder, { transform: `translate(${PROF_CX} ${PROF_CY}) scale(${v.sfx} ${v.sfy}) translate(-965 -301)` });
      const profShip = (this.profShip = LCARS.ships.profile(profG, { seed: v.seed + 17, palette: PROF_PALETTE }));
      const profExtra = drawVesselProfExtra(profShip.root, v.code);

      const ann = P.annotLayer;
      const [bx0, bx1, by0, by1] = v.planBox;
      const px0 = PLAN_CX + bx0 * v.psx, px1 = PLAN_CX + bx1 * v.psx;
      const py0 = PLAN_CY + by0 * v.psy, py1 = PLAN_CY + by1 * v.psy;

      const planAxis = el('line', { x1: Math.max(GX + 34, px0 - 34), y1: PLAN_CY, x2: Math.min(GX + GW - 24, px1 + 34), y2: PLAN_CY, stroke: 'var(--bp-dim)', 'stroke-width': 0.85, 'stroke-dasharray': '16 6 3 6', opacity: 0.72 }, ann);

      const dimPlan = g(ann);
      dimLineH(dimPlan, px0, px1, 232, py0, py0, `LOA  ${v.len.toFixed(1)} M`);
      dimLineV(dimPlan, 620, py0, py1, px0, px0, `BEAM  ${v.beam.toFixed(1)} M`);

      const cuts = g(ann);
      sectionCut(cuts, v.secA, 250, 588, 'A', 1);
      sectionCut(cuts, v.secB, 250, 588, 'B', -1);

      const callG = g(ann);
      const calloutItems = [];
      v.callouts.forEach((c) => {
        const isRight = c.bx > PLAN_CX;
        const edgeX = isRight ? c.bx - 16 : c.bx + 122;
        const elbowX = isRight ? Math.max(c.tx + 22, edgeX - 24) : Math.min(c.tx - 22, edgeX + 24);
        const itemG = g(callG);
        const leader = el('polyline', {
          points: `${c.tx},${c.ty} ${elbowX},${c.by} ${edgeX},${c.by}`,
          fill: 'none', stroke: 'var(--bp-dim)', 'stroke-width': 1.1, opacity: 0.9,
        }, itemG);
        const dot = el('circle', { cx: c.tx, cy: c.ty, r: 3.2, fill: 'var(--bp-bright)' }, itemG);
        const labelG = g(itemG);
        el('circle', { cx: c.bx, cy: c.by, r: 11.5, fill: 'var(--bp-bg)', stroke: 'var(--bp-line)', 'stroke-width': 1.4 }, labelG);
        text(labelG, c.bx, c.by + 4.5, c.n, { anchor: 'middle', fill: 'var(--bp-bright)', size: 12, weight: 600 });
        text(labelG, c.bx + 16, c.by + 4, c.label, { fill: 'var(--bp-text)', size: 11, weight: 500, ls: '.04em' });
        calloutItems.push({ group: itemG, leader, dot, label: labelG, x: c.bx });
      });
      this.calloutItems = calloutItems;

      const dimProf = g(ann);
      const [sx0, sx1, sy0, sy1] = v.profBox;
      const fx0 = PROF_CX + (sx0 - 965) * v.sfx, fx1 = PROF_CX + (sx1 - 965) * v.sfx;
      const fy0 = PROF_CY + (sy0 - 301) * v.sfy, fy1 = PROF_CY + (sy1 - 301) * v.sfy;
      el('line', { x1: fx0 - 24, y1: PROF_CY, x2: fx1 + 24, y2: PROF_CY, stroke: 'var(--bp-dim)', 'stroke-width': 0.8, 'stroke-dasharray': '12 5 2 5', opacity: 0.65 }, dimProf);
      dimLineH(dimProf, fx0, fx1, 838, fy1, fy1, `LENGTH  ${v.len.toFixed(1)} M`);
      dimLineV(dimProf, 502, fy0, fy1, fx0, fx0, `HT  ${v.height.toFixed(1)} M`);

      for (let k = 0; k <= 4; k++) {
        const stX = fx0 + ((fx1 - fx0) * k) / 4;
        const staVal = Math.round((v.len * k) / 4);
        el('line', { x1: stX, y1: 814, x2: stX, y2: 822, stroke: 'var(--bp-dim)', 'stroke-width': 1 }, dimProf);
        text(dimProf, stX, 811, `STA ${String(staVal).padStart(3, '0')}`, { anchor: 'middle', fill: 'var(--bp-sub)', size: 9.5, weight: 400 });
      }
      el('path', { d: `M${fx1 + 10} ${fy0}H${fx1 + 18}V${fy1}H${fx1 + 10}`, fill: 'none', stroke: 'var(--bp-dim)', 'stroke-width': 1.1 }, dimProf);
      text(dimProf, fx1 + 24, PROF_CY + 4, `${v.decks} DK`, { fill: 'var(--bp-text)', size: 11.5, weight: 500 });

      return { v, planG, planShip, profG, profShip, profExtra, planAxis, dimPlan, dimProf, cuts, callG, calloutItems };
    },

    redraw(o = {}) {
      if (!this.built) return 0;
      const { R, core } = LCARS;
      const P = this.parts;

      this.openGen++;
      this.clearOpenAnims();
      this.drawSc.clear();
      this.idleShipSc.clear();
      this.redrawCount++;

      [P.planHolder, P.profHolder].forEach((h) => {
        h.style.transition = 'none';
        h.style.transform = '';
        h.style.opacity = '';
        h.style.filter = '';
      });

      if ((o.fromLoop || o.manual) && this.opts.rndColor) {
        let next = this.schemeIdx;
        while (next === this.schemeIdx) next = R.int(0, SCHEMES.length - 1);
        this.applyScheme(next);
      }

      const scene = this.buildScene();
      const { planShip, profShip, profExtra, dimPlan, dimProf, cuts, callG } = scene;

      if (LCARS.REDUCED) {
        this.lastFx = 'std';
        this.updateSheetBanner('std');
        return 0;
      }

      const hullOutline = [...planShip.root.children].find((n) => n.tagName.toLowerCase() === 'path' && n.getAttribute('stroke'));
      const partBuckets = {
        saucer:      [planShip.parts.saucer, planShip.parts.bridge, planShip.parts.phasers],
        nacelles:    [planShip.parts.nacelleP, planShip.parts.nacelleS],
        pylons:      [planShip.parts.pylons, planShip.parts.impulse],
        engineering: [planShip.parts.secondary, planShip.parts.warpCore, profShip.root, profExtra],
      };

      const prepared = {};
      Object.keys(partBuckets).forEach((k) => {
        prepared[k] = preparePartReveal(partBuckets[k], k === 'engineering' ? 30 : 24, R);
      });
      if (hullOutline) {
        hullOutline.setAttribute('pathLength', '1');
        hullOutline.setAttribute('data-init', '');
        hullOutline.classList.add('bp-draw-el');
        hullOutline.style.setProperty('--bp-dur', '0.72s');
        hullOutline.style.strokeDasharray = '1.03 1.03';
        hullOutline.style.strokeDashoffset = '1.03';
        prepared.engineering.active.unshift(hullOutline);
      }

      core.prepare([dimPlan, dimProf, cuts, callG]);

      const order = shuffle(['saucer', 'nacelles', 'pylons', 'engineering'], R);
      const waveGaps = [30, 280, 250, 300];
      const steps = [];

      order.forEach((partName, idx) => {
        const bag = prepared[partName];
        steps.push([waveGaps[idx], () => {
          bag.active.forEach((n) => n.removeAttribute('data-init'));
          void P.sheet.getBoundingClientRect();
          bag.active.forEach((n) => { n.style.strokeDashoffset = '0'; });
          this.drawSc.after(280, () => {
            bag.fillWrappers.forEach((w) => core.release(w));
            bag.overflow.forEach((n) => { n.removeAttribute('data-init'); n.style.opacity = ''; });
          });
        }]);
      });

      steps.push([220, () => { core.release(dimPlan); core.release(dimProf); }]);
      steps.push([190, () => core.release(cuts)]);
      steps.push([180, () => core.release(callG)]);

      if (this.opts.rndFx) {
        const fx = R.pick(FX_MODES);
        steps.push([100, () => this.triggerFx(fx)]);
      } else {
        this.lastFx = 'std';
        this.updateSheetBanner('std');
      }

      const total = this.drawSc.chain(steps);
      this.drawSc.after(total + 850, () => {
        Object.values(prepared).forEach((bag) => {
          bag.active.forEach((n) => {
            n.classList.remove('bp-draw-el');
            n.style.strokeDasharray = '';
            n.style.strokeDashoffset = '';
            n.style.removeProperty('--bp-dur');
            n.removeAttribute('pathLength');
          });
        });
        if (this.inIdle) this.startIdleShipPulses();
      });

      return total + 300;
    },

    enter(ctx) {
      const { sc } = ctx, P = this.parts, { core, motion, R } = LCARS;
      const myGen = ++this.openGen;
      this.inIdle = false;
      this.clearOpenAnims();
      this.drawSc.clear();
      this.fxSc.clear();
      this.blurSc.clear();
      this.idleShipSc.clear();
      this.syncControls();
      this.applyAlertState();

      sc.onClear(() => {
        this.inIdle = false;
        this.clearOpenAnims();
        this.drawSc.clear();
        this.fxSc.clear();
        this.blurSc.clear();
        this.idleShipSc.clear();
        resetDrawNodes([...P.gridVLines, ...P.gridHLines]);
        P.grid.style.opacity = '';
        P.setPieceScan.style.opacity = '0';
        P.setPieceScan.style.transform = '';
      });

      const sheetCX = GX + GW / 2;
      const sheetCY = GY + GH / 2;

      /* Reset all chrome and grid nodes cleanly so re-visits replay the full opening */
      resetDrawNodes([...P.gridVLines, ...P.gridHLines]);
      [P.grid, P.gridDetails, P.frame, P.divG, P.hdr, P.ctrl, P.compass, P.titleBlock, P.mx, P.bars, P.leftLights, P.planHolder, P.profHolder, ...P.specRows].forEach((n) => {
        if (!n) return;
        n.removeAttribute('data-init');
        n.style.transition = '';
        n.style.opacity = '';
        n.style.transform = '';
        n.style.filter = '';
      });
      P.scanLine.style.opacity = '0';
      P.setPieceScan.style.transition = 'none';
      P.setPieceScan.style.opacity = '0';
      P.setPieceScan.style.transform = '';
      P.sweepBar.style.opacity = '0';

      const scene = this.buildScene({ quiet: true });
      const { planShip, profShip, profExtra, planAxis, dimPlan, dimProf, cuts, calloutItems } = scene;

      const startIdleTimers = () => {
        if (this.openGen !== myGen) return;
        this.inIdle = true;

        /* Grid breathes (opacity .8 to 1, 9 s) */
        motion.pulse(P.grid, { from: 0.8, to: 1, period: 9, sc });

        /* Large ship parts breathe in opacity on different periods for >0.4% / 100ms */
        this.startIdleShipPulses();

        /* Faint scan line passes every 12 s (seamless continuation from right edge) */
        P.setPieceScan.style.transition = 'none';
        P.setPieceScan.style.opacity = '0.45';
        P.setPieceScan.style.transform = '';
        motion.scan(P.setPieceScan, { dx: GW - 36, period: 12, delay: -12000, sc });

        /* Callout leaders pulse one at a time */
        const pulseCallout = () => {
          if (this.calloutItems && this.calloutItems.length) {
            this.callPulseIdx = (this.callPulseIdx + 1) % this.calloutItems.length;
            const item = this.calloutItems[this.callPulseIdx];
            if (!LCARS.REDUCED && item.leader && typeof item.leader.animate === 'function') {
              motion.own(
                item.leader.animate(
                  [
                    { opacity: 0.85, filter: 'brightness(1)' },
                    { opacity: 1, filter: 'brightness(2.3)' },
                    { opacity: 0.85, filter: 'brightness(1)' },
                  ],
                  { duration: 1250, easing: 'ease-in-out' }
                ),
                sc
              );
              motion.ignite(item.dot, { flare: 2.2, ms: 600, sc });
            }
          }
          sc.after(R.range(2100, 3400), pulseCallout);
        };
        sc.after(R.range(800, 1600), pulseCallout);

        /* Title block revision counter ticks */
        const tickRev = () => {
          this.revTick = (this.revTick + 1) % 70;
          const v = CONFIG.vessels[this.vesselIdx];
          const revVal = (3 + this.revTick * 0.1).toFixed(1);
          const sdBase = parseFloat(v.sd) || 54218.6;
          P.revRows[2][0].textContent = `R${revVal}`;
          P.revRows[2][1].textContent = (sdBase + this.revTick * 0.1).toFixed(1);
          core.flick(P.revRows[2][0], 1);
          sc.after(R.range(3400, 5800), tickRev);
        };
        sc.after(R.range(2200, 3800), tickRev);

        /* Every 23 to 47 s (random), redraw part by part in a new colour scheme */
        const scheduleRedraw = () => {
          sc.after(R.range(23000, 47000), () => {
            if (this.opts.introLoop) this.redraw({ fromLoop: true });
            scheduleRedraw();
          });
        };
        scheduleRedraw();
      };

      /* Discrete telemetry & vessel micro-updates (active once idle begins) */
      P.mx.run(sc);
      const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
      sc.every(1050, () => {
        const v = CONFIG.vessels[this.vesselIdx];
        P.rdCurX.textContent = `${R.range(12, v.len).toFixed(1)} M`;
        P.rdCurY.textContent = `${R.range(-v.beam / 2, v.beam / 2).toFixed(1)} M`;
        if (R.chance(0.5)) P.rdGrid.textContent = `${R.pick(COLS)}-${R.int(1, 9)}`;
      });
      sc.every(230, () => {
        if (!this.planShip || !this.inIdle) return;
        this.cellPh = ((this.cellPh || 0) + 1) % this.planShip.cellCount;
        this.planShip.runCells(this.cellPh);
      });
      sc.every(680, () => {
        if (!this.planShip || !this.inIdle || !this.planShip.secs.length) return;
        for (let i = 0; i < 2; i++) {
          R.pick(this.planShip.secs).setAttribute('opacity', R.pick([0.25, 0.55, 0.78, 0.96]));
        }
      });
      sc.every(3790, () => {
        if (this.planShip && this.inIdle && R.chance(0.5)) this.planShip.setFault();
      });
      sc.every(1350, () => {
        if (!this.lanternTicks || !this.inIdle) return;
        this.ringTick = (this.ringTick + 1) % 16;
        const kids = this.lanternTicks.children;
        for (let i = 0; i < kids.length; i++) {
          const hot = (i + this.ringTick) % 4 === 0;
          kids[i].setAttribute('fill', hot ? 'var(--bp-bright)' : 'var(--bp-dim)');
          kids[i].setAttribute('opacity', hot ? 0.92 : 0.42);
        }
      });

      if (LCARS.REDUCED) {
        this.lastFx = 'std';
        this.updateSheetBanner('std');
        this.inIdle = true;
        return 12000;
      }

      /* ============================================================
         PREPARE INITIAL OPENING STATES
         ============================================================ */
      core.prepare([P.frame], { dy: -52 });
      core.prepare([P.divG]);
      core.prepare([P.gridDetails]);
      core.prepare([P.hdr], { dy: -42 });
      core.prepare([P.ctrl], { dx: -72 });
      core.prepare([P.compass], { dy: 56 });
      core.prepare([P.titleBlock], { dx: 96, dy: 54 });
      core.prepare(P.specRows);
      core.prepare([P.mx, P.bars, P.leftLights]);

      /* Hide grid lines until stroke-draw begins */
      [...P.gridVLines, ...P.gridHLines].forEach((ln) => {
        ln.style.transition = 'none';
        ln.style.opacity = '0';
      });

      /* Parts-sheet pose: scale .6 about sheet centre for plan & profile groups */
      const planFrom = { x: -115, y: -38, s: 0.6 };
      const profFrom = { x: 135, y: -72, s: 0.6 };
      const poseStr = (p) => `translate3d(${p.x}px, ${p.y}px, 0px) rotateX(0deg) rotateY(0deg) rotateZ(0deg) scale(${p.s})`;
      [
        [P.planHolder, planFrom],
        [P.profHolder, profFrom],
      ].forEach(([holder, from]) => {
        holder.style.transition = 'none';
        holder.style.transformBox = 'view-box';
        holder.style.transformOrigin = `${sheetCX}px ${sheetCY}px`;
        holder.style.transform = poseStr(from);
      });

      /* Classify ship plan & profile into 3 draw tiers: outline -> compartments -> fine detail */
      const planTiers = classifyShipTiers([planShip.root], 28, 34, 28);
      const profTiers = classifyShipTiers([profShip.root, profExtra], 20, 24, 20);
      const hideNodes = (arr) => arr.forEach((n) => {
        if (!n) return;
        n.style.transition = 'none';
        n.style.opacity = '0';
      });
      hideNodes([
        ...planTiers.t1, ...planTiers.t2, ...planTiers.t3,
        ...planTiers.fillWrappers, ...planTiers.detailGroups, ...planTiers.overflow,
        ...profTiers.t1, ...profTiers.t2, ...profTiers.t3,
        ...profTiers.fillWrappers, ...profTiers.detailGroups, ...profTiers.overflow,
      ]);

      /* Separate dimension lines, callout leaders, and labels */
      const dimLines = [
        planAxis,
        ...dimPlan.querySelectorAll('line, path'),
        ...dimProf.querySelectorAll('line, path'),
        ...cuts.querySelectorAll('line, path'),
      ];
      const dimLabels = [
        ...dimPlan.querySelectorAll('text, polygon'),
        ...dimProf.querySelectorAll('text, polygon'),
        ...cuts.querySelectorAll('text, polygon'),
      ];
      const callLeaders = calloutItems.map((c) => c.leader);
      const callDots = calloutItems.map((c) => c.dot);
      const callLabels = calloutItems.map((c) => c.label);
      hideNodes([...dimLines, ...dimLabels, ...callLeaders, ...callDots, ...callLabels]);

      /* ============================================================
         BEAT 1 (0 to 1.8 s): STRUCTURE — grid centre-outward, border,
         title block slide-in, spec rows type in with stepped opacity
         ============================================================ */
      sc.after(40, () => {
        if (this.openGen !== myGen) return;
        P.gridVLines.forEach((ln) => { ln.style.opacity = ''; });
        motion.draw(P.gridVLines, { dur: [440, 720], stagger: [50, 125], order: 'center', sc });
      });
      sc.after(160, () => {
        if (this.openGen !== myGen) return;
        P.gridHLines.forEach((ln) => { ln.style.opacity = ''; });
        motion.draw(P.gridHLines, { dur: [420, 700], stagger: [50, 120], order: 'center', sc });
      });
      sc.after(520, () => {
        if (this.openGen !== myGen) return;
        core.release(P.frame);
        core.release(P.divG);
        core.release(P.gridDetails);
      });
      sc.after(740, () => { if (this.openGen === myGen) core.release(P.hdr); });
      sc.after(830, () => { if (this.openGen === myGen) core.release(P.ctrl); });
      sc.after(940, () => { if (this.openGen === myGen) core.release(P.compass); });
      sc.after(1030, () => { if (this.openGen === myGen) core.release(P.titleBlock); });

      /* Spec rows type in with stepped opacity (1.22 to 1.82 s) */
      const specGaps = [1220, 1300, 1390, 1465, 1555, 1630, 1715, 1785];
      P.specRows.forEach((row, i) => {
        sc.after(specGaps[i] ?? (1220 + i * 80), () => {
          if (this.openGen !== myGen) return;
          stepIn(row, sc, 180);
        });
      });

      sc.after(1640, () => {
        if (this.openGen !== myGen) return;
        core.release(P.bars);
        core.release(P.mx);
        core.release(P.leftLights);
        P.mx.reveal(sc);
      });

      /* ============================================================
         BEAT 2 (1.5 to 6.0 s): SHIP DRAW PART BY PART (plan & profile
         simultaneously: hull outline -> compartments -> fine detail)
         ============================================================ */
      /* Tier 1: hull outlines (1.5 to 3.1 s) */
      sc.after(1500, () => {
        if (this.openGen !== myGen) return;
        planTiers.t1.forEach((n) => { n.style.opacity = ''; });
        motion.draw(planTiers.t1, { dur: [620, 1020], stagger: [65, 150], order: 'sequence', fill: true, sc });
      });
      sc.after(1590, () => {
        if (this.openGen !== myGen) return;
        profTiers.t1.forEach((n) => { n.style.opacity = ''; });
        motion.draw(profTiers.t1, { dur: [600, 980], stagger: [60, 145], order: 'sequence', fill: true, sc });
      });

      /* Tier 2: compartments stroke-draw + ghost -> ignite (2.75 to 4.6 s) */
      sc.after(2740, () => {
        if (this.openGen !== myGen) return;
        planTiers.t2.forEach((n) => { n.style.opacity = ''; });
        motion.draw(planTiers.t2, { dur: [520, 880], stagger: [75, 170], order: 'center', fill: true, sc });
      });
      sc.after(2840, () => {
        if (this.openGen !== myGen) return;
        profTiers.t2.forEach((n) => { n.style.opacity = ''; });
        motion.draw(profTiers.t2, { dur: [500, 860], stagger: [70, 160], order: 'center', fill: true, sc });
      });
      sc.after(3050, () => {
        if (this.openGen !== myGen) return;
        const fills = [...planTiers.fillWrappers, ...profTiers.fillWrappers];
        motion.ghost(fills, { opacity: 0.22 });
      });
      sc.after(3680, () => {
        if (this.openGen !== myGen) return;
        const fills = [...planTiers.fillWrappers, ...profTiers.fillWrappers];
        motion.powerOn(fills, { step: [45, 95], order: 'center', ghost: false, flare: 1.75, ms: 360, sc });
      });

      /* Tier 3: fine detail (4.15 to 5.85 s) */
      sc.after(4150, () => {
        if (this.openGen !== myGen) return;
        planTiers.t3.forEach((n) => { n.style.opacity = ''; });
        motion.draw(planTiers.t3, { dur: [440, 780], stagger: [60, 150], order: 'random', fill: true, sc });
      });
      sc.after(4270, () => {
        if (this.openGen !== myGen) return;
        profTiers.t3.forEach((n) => { n.style.opacity = ''; });
        motion.draw(profTiers.t3, { dur: [420, 740], stagger: [55, 140], order: 'random', fill: true, sc });
      });
      sc.after(4820, () => {
        if (this.openGen !== myGen) return;
        const rest = [...planTiers.detailGroups, ...profTiers.detailGroups, ...planTiers.overflow, ...profTiers.overflow];
        const delays = motion.stagger(rest.length, [18, 45], 'random');
        rest.forEach((n, i) => {
          sc.after(Math.min(900, delays[i] || 0), () => {
            if (this.openGen === myGen) stepIn(n, sc, 160);
          });
        });
      });

      /* 5.5 to 7.0 s: scale & slide parts-sheet groups to final composition via tilt (1.5 s, ease-in-out) */
      sc.after(5500, () => {
        if (this.openGen !== myGen) return;
        P.planHolder.style.transition = 'none';
        motion.tilt(P.planHolder, planFrom, { x: 0, y: 0, s: 1 }, { ms: 1500, ease: 'ease-in-out', sc });
      });
      sc.after(5570, () => {
        if (this.openGen !== myGen) return;
        P.profHolder.style.transition = 'none';
        motion.tilt(P.profHolder, profFrom, { x: 0, y: 0, s: 1 }, { ms: 1430, ease: 'ease-in-out', sc });
      });
      sc.after(7040, () => {
        if (this.openGen !== myGen) return;
        [P.planHolder, P.profHolder].forEach((h) => {
          h.style.transform = '';
          h.style.transition = '';
        });
      });

      /* ============================================================
         BEAT 3 (6.5 to 9.0 s): DIMENSION LINES & CALLOUT LEADERS
         draw from the part outward; labels power on with stepped opacity
         ============================================================ */
      sc.after(6500, () => {
        if (this.openGen !== myGen) return;
        dimLines.forEach((n) => { n.style.opacity = ''; });
        motion.draw(dimLines, { dur: [480, 820], stagger: [55, 130], order: 'center', sc });
      });
      sc.after(6920, () => {
        if (this.openGen !== myGen) return;
        callDots.forEach((d, i) => {
          sc.after(i * 65, () => { if (this.openGen === myGen) stepIn(d, sc, 140); });
        });
      });
      sc.after(7020, () => {
        if (this.openGen !== myGen) return;
        callLeaders.forEach((n) => { n.style.opacity = ''; });
        motion.draw(callLeaders, { dur: [520, 820], stagger: [75, 155], order: 'sequence', sc });
      });
      sc.after(7380, () => {
        if (this.openGen !== myGen) return;
        const dDelays = motion.stagger(dimLabels.length, [30, 85], 'center');
        dimLabels.forEach((n, i) => {
          sc.after(Math.min(1150, dDelays[i] || 0), () => {
            if (this.openGen === myGen) stepIn(n, sc, 180);
          });
        });
      });
      sc.after(7620, () => {
        if (this.openGen !== myGen) return;
        const cDelays = motion.stagger(callLabels.length, [110, 210], 'sequence');
        callLabels.forEach((n, i) => {
          sc.after(Math.min(1180, cDelays[i] || 0), () => {
            if (this.openGen === myGen) stepIn(n, sc, 210);
          });
        });
      });

      /* ============================================================
         BEAT 4 (8.65 to 12.15 s): SET PIECE — bright vertical scan line
         passes over whole drawing (scan, 3.5 s); every part flares
         (ignite, 300 ms) staggered by x position
         ============================================================ */
      sc.after(8650, () => {
        if (this.openGen !== myGen) return;
        P.setPieceScan.style.transition = 'none';
        P.setPieceScan.style.opacity = '1';
        P.setPieceScan.style.transform = '';
        const scanAnim = motion.scan(P.setPieceScan, { dx: GW - 36, period: 3.5, delay: 0, sc });
        if (scanAnim) this.openAnims.push(scanAnim);

        const flareTargets = [
          [planShip.parts.nacelleP,  830],
          [planShip.parts.nacelleS,  830],
          [planShip.parts.pylons,   1010],
          [planShip.parts.secondary, 1050],
          [planShip.parts.warpCore, 1085],
          [planShip.parts.impulse,  1145],
          [planShip.parts.bridge,   1316],
          [planShip.parts.saucer,   1345],
          [planShip.parts.phasers,  1390],
          [profShip.root,            894],
          [profExtra,                960],
          [P.compass,               1385],
          [P.titleBlock,            1607],
          ...calloutItems.map((c) => [c.group, c.x]),
        ];

        flareTargets.forEach(([node, fallbackX]) => {
          if (!node) return;
          const frac = partFracX(node, P.grid, fallbackX);
          const delay = Math.round(frac * 3350);
          sc.after(delay, () => {
            if (this.openGen === myGen) motion.ignite(node, { flare: 2.25, ms: 300, sc });
          });
        });

        sc.after(3500, () => {
          if (this.openGen !== myGen) return;
          if (scanAnim) { try { scanAnim.cancel(); } catch (e) { /* finished */ } }
          startIdleTimers();
        });
      });

      return 12150;
    },

    exit() {
      this.inIdle = false;
      this.clearOpenAnims();
      if (this.drawSc) this.drawSc.clear();
      if (this.fxSc) this.fxSc.clear();
      if (this.blurSc) this.blurSc.clear();
      if (this.idleShipSc) this.idleShipSc.clear();
    },

    alert(on) {
      this.alerting = !!on;
      this.applyAlertState();
    },

    tasks: [
      { p: 0.3, run() { mod.nextVessel(); } },
      { p: 0.4, run() { mod.cycleScheme(); } },
      { p: 0.3, run() { mod.redraw({ manual: true }); } },
      { p: 0.2, run() { mod.pulseBlur(20000); } },
    ],
  };

  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(mod);
})();
