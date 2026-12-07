/* Star Chart module (Map), v2: one continuous 3D chart.
   The galaxy is a particle model (bulge, bar, four arms and the Orion spur, star-forming knots,
   dust lanes, a diffuse disc) drawn with WebGL. Everything else (galactic grid, quadrant lines,
   degree ring, the Alpha/Beta region chart with its territories, systems, stations and every
   label) is drawn on a 2D canvas above it, projected through the same camera. The region chart
   lives inside the galaxy at Sol's position, so galaxy and region are one world and every view
   change is a camera move, never a cut:
     intro    a flat plane zooms in, the galaxy inflates into 3D, then the camera dives into the
              Alpha quadrant until the region chart is face-on at its working scale;
     galaxy   the camera pulls back out of the region and orbits the tilted disc while it turns;
     region   the dive again, from wherever the camera is.
   The renderer only draws while something moves; a still region view costs nothing per frame. */
(function () {
  'use strict';
  const { el, g, text, block, elbow, rrect } = LCARS;
  const core = LCARS.core;
  const RND = LCARS.R;
  const REDUCED = !!LCARS.REDUCED;

  /* ---------- screen geometry (stage units) ---------- */
  const VX = 236, VY = 172, VW = 1220, VH = 632;                 /* viewer */
  const VCX = VX + VW / 2, VCY = VY + VH / 2;
  const PX = 1470, PW = 326, BY = 812;                           /* right panel; strip under viewer */
  const CARD_W = 560, CARD_H = 196;

  /* ---------- world (1 unit = 1,000 light years; core at the origin, +y points coreward from Sol) ---------- */
  const NC = 23, NR = 10, SPLIT = 11, CELL = 0.9, TOPY = -22.49;
  const wx = (c) => (c - SPLIT) * CELL, wy = (r) => TOPY - r * CELL;
  const FOV = (50 * Math.PI) / 180, FPX = VH / 2 / Math.tan(FOV / 2);
  const PXU = 50.6 / CELL;                                       /* region view: one cell is 50.6 px */
  const D_REG = FPX / PXU;
  const REG = { x: wx(NC / 2) - 0.03, y: wy(NR / 2) + 8 / PXU }; /* region view target */
  const D_GAL = 104, D_FAR = 640;
  const pad = (n, l = 2) => String(Math.round(n)).padStart(l, '0');
  const colName = (c) => 'A' + String.fromCharCode(65 + c);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rad = (d) => (d * Math.PI) / 180;

  /* ---------- catalogue (original names and shapes) ---------- */
  const FAC = [
    { key: 'fed', name: 'United Federation of Planets', short: 'Federation', col: '#56708F', edge: '#AFC4E2', badge: 'ring', size: 17, lab: [6.0, 3.2], region: true,
      span: { 2: [4, 8], 3: [3, 9], 4: [3, 10], 5: [4, 9] } },
    { key: 'kli', name: 'Klingon Empire', short: 'Klingon', col: '#8E2426', edge: '#FF6353', badge: 'diamond', size: 17, lab: [15.6, 3.05], region: true,
      span: { 3: [13, 17], 4: [12, 17], 5: [12, 16] } },
    { key: 'rom', name: 'Romulan Star Empire', short: 'Romulan', col: '#2B7552', edge: '#6BE0A6', badge: 'chevron', size: 15, lab: [10.0, 1.2], region: true,
      span: { 0: [7, 12], 1: [8, 12], 2: [10, 12] } },
    { key: 'car', name: 'Cardassian Union', short: 'Cardassian', col: '#7F7030', edge: '#E0BE5A', badge: 'star', size: 16, lab: [2.4, 8.7], region: true,
      span: { 6: [0, 5], 7: [0, 5], 8: [0, 4] } },
    { key: 'fer', name: 'Ferengi Alliance', short: 'Ferengi', col: '#6E4A2C', edge: '#D0904F', badge: 'tri', size: 12, lab: [1.8, 1.45], region: true,
      span: { 0: [0, 3], 1: [0, 3], 2: [1, 2] } },
    { key: 'tho', name: 'Tholian Assembly', short: 'Tholian', col: '#5E3F8E', edge: '#B08CF0', badge: 'hex', size: 13, lab: [19.0, 7.45], region: true,
      span: { 6: [18, 19], 7: [18, 20], 8: [18, 20] } },
    { key: 'bre', name: 'Breen Confederacy', short: 'Breen', col: '#1D3D78', edge: '#5C8FE0', badge: 'bars', size: 13, lab: [14.4, 8.35], region: true,
      span: { 8: [13, 15], 9: [13, 16] } },
    { key: 'dom', name: 'Dominion', short: 'Dominion', col: '#A8702A', edge: '#F0B45A', badge: 'bars', region: false, at: [-19, 33], r: 9 },
    { key: 'bor', name: 'Borg Collective', short: 'Borg', col: '#2A8A80', edge: '#6EE0D0', badge: 'dot', region: false, at: [22, 35], r: 10 },
  ];
  const FAC_BY = {};
  FAC.forEach((f, i) => { FAC_BY[f.key] = f; f.idx = i; });
  const NEUTRAL = [[5, 1], [6, 1], [7, 1]];
  const BADLANDS = [[6, 6], [7, 6], [6, 7], [7, 7]];
  const cellsOf = (f) => {
    const out = [];
    Object.keys(f.span).forEach((r) => { const [c0, c1] = f.span[r]; for (let c = c0; c <= c1; c++) out.push([c, +r]); });
    return out;
  };
  const has = (f, c, r) => { const s = f.span[r]; return !!s && c >= s[0] && c <= s[1]; };
  /* border segments in grid units: [c0, r0, c1, r1] */
  const borderSegs = (f) => {
    const out = [];
    cellsOf(f).forEach(([c, r]) => {
      if (!has(f, c, r - 1)) out.push([c, r, c + 1, r]);
      if (!has(f, c, r + 1)) out.push([c, r + 1, c + 1, r + 1]);
      if (!has(f, c - 1, r)) out.push([c, r, c, r + 1]);
      if (!has(f, c + 1, r)) out.push([c + 1, r, c + 1, r + 1]);
    });
    return out;
  };

  /* name, column, row (grid units), faction key, class, population */
  const SYS_DEF = [
    ['Sol', 6.5, 3.9, 'fed', 'G2 V', '9.1 B'], ['Vulcan', 4.5, 2.2, 'fed', 'M-class', '6.2 B'],
    ['Andoria', 3.5, 4.4, 'fed', 'M-class', '1.1 B'], ['Tellar', 7.6, 2.1, 'fed', 'K-class', '0.9 B'],
    ['Betazed', 8.6, 4.3, 'fed', 'M-class', '2.7 B'], ['Risa', 9.5, 3.4, 'fed', 'M-class', '0.4 B'],
    ['Bajor', 4.6, 5.4, 'fed', 'M-class', '4.3 B'], ['Deep Space 9', 5.7, 5.5, 'fed', 'Station', '12 K'],
    ['Wolf 359', 7.3, 4.6, 'fed', 'M-class', 'None'], ['Khitomer', 9.7, 4.6, 'fed', 'K-class', '1.4 B'],
    ["Qo'noS", 14.4, 4.4, 'kli', 'M-class', '4.7 B'], ['Boreth', 13.3, 3.5, 'kli', 'K-class', '0.2 B'],
    ["Ty'Gokor", 16.3, 4.5, 'kli', 'Asteroid', '40 K'], ['Rura Penthe', 15.5, 5.6, 'kli', 'Class-L', '2 K'],
    ['Romulus', 10.4, 0.6, 'rom', 'M-class', '0.9 B'], ['Remus', 9.0, 1.5, 'rom', 'K-class', '0.6 B'],
    ['Ki Baratan', 11.6, 1.9, 'rom', 'G-class', '0.1 B'], ['Tzenkethi', 7.6, 0.5, 'rom', 'Class-L', '18 M'],
    ['Cardassia Prime', 2.4, 6.5, 'car', 'M-class', '3.9 B'], ['Gallitep', 1.5, 7.6, 'car', 'K-class', '1.2 B'],
    ['Lakarian', 4.3, 8.4, 'car', 'Class-L', 'None'],
    ['Ferenginar', 2.5, 2.3, 'fer', 'M-class', '2.1 B'], ['Krankor', 0.8, 0.7, 'fer', 'K-class', '40 M'],
    ['Tholia', 18.3, 6.2, 'tho', 'Class-N', '60 K'], ['Holberg', 19.6, 8.5, 'tho', 'Class-N', 'None'],
    ['Breen Prime', 13.4, 9.2, 'bre', 'M-class', '1.6 B'], ['Kronel', 15.6, 9.4, 'bre', 'Class-L', 'None'],
    ['Organia', 12.5, 6.8, null, 'M-class', '4 M'], ['Talos', 13.8, 1.8, null, 'M-class', '5 K'],
    ['Ceti Alpha V', 11.6, 3.4, null, 'Class-L', 'None'], ['Ardana', 17.2, 8.6, null, 'M-class', '1 M'],
    ['Rigel', 21.4, 2.5, null, 'K-class', '9 M'], ['Vega', 19.8, 2.2, null, 'A-class', 'None'],
    ['Sirius', 21.6, 8.4, null, 'A1 V', 'None'], ['Deneva', 0.7, 3.5, null, 'M-class', '3 B'],
    ['Janus', 9.6, 6.2, null, 'Class-Q', 'None'], ['Gamma Trianguli', 21.0, 5.3, null, 'G-class', 'None'],
    ['Epsilon Indi', 15.7, 7.1, null, 'K-class', 'None'], ['Tau Ceti', 16.7, 1.2, null, 'G8 V', 'None'],
    ['Kalandra', 3.3, 9.2, null, 'Class-M', 'None'],
  ];
  const SB_POS = [[2.9, 3.3], [5.6, 0.4], [9.1, 2.5], [10.8, 3.3], [12.4, 4.8], [12.9, 0.9], [16.8, 3.3], [16.2, 6.6], [8.6, 7.4], [4.1, 7.4], [12.1, 8.2], [20.4, 4.3]];
  const SYS = SYS_DEF.map(([n, c, r, f, cls, pop], i) => {
    const near = SB_POS.findIndex((b) => Math.hypot(b[0] - c, b[1] - r) < 1.6);
    return { i, n, c, r, f, cls, pop, x: wx(c), y: wy(r), popT: ((i * 0.6180339887) % 1) * 0.78,
      sec: `${colName(Math.floor(c))}-${pad(Math.floor(r) + 1)}`,
      coord: `${Math.round(c * 100)} / ${Math.round(r * 100)}`, sb: near < 0 ? 'None' : `Orbit SB ${near + 1}` };
  });
  const SOL = SYS[0];
  /* a second tier of names, placed where they do not collide with the named systems or each other */
  const MINOR = (() => {
    const names = ['Altair', 'Procyon', 'Deneb', 'Arcturus', 'Aldebaran', 'Capella', 'Pollux', 'Regulus', 'Antares', 'Canopus', 'Achernar', 'Fomalhaut', 'Mizar', 'Alcor',
      'Denobula', 'Trill', 'Benzar', 'Bolarus', 'Coridan', 'Axanar', 'Ekos', 'Elas', 'Troyius', 'Gideon', 'Halka', 'Haven', 'Kaelon', 'Lysia', 'Malcor', 'Mintaka',
      'Nimbus III', 'Pacifica', 'Sarpeidon', 'Tagra', 'Tarsus IV', 'Turkana', 'Xepolite', 'Zeta Gelis', 'Galorndon Core', 'Nelvana', 'Archer IV', 'Benecia', 'Celtris',
      'Cestus', 'Draylax', 'Eminiar', 'Gault', 'Hekaras', 'Iconia', 'Kressari', 'Ligon', 'Mab-Bu', 'Nausicaa', 'Ophiucus', 'Pelia', 'Quadra Sigma', 'Rakhar', 'Septimus',
      'Tellun', 'Tagus', 'Unroth', 'Valt', 'Yadalla', 'Zibal', 'Argus Array', 'Dorvan', 'Elba II', 'Gemaris', 'Harlak', 'Jouret', 'Kaldra', 'Lappa', 'Melona', 'Norpin',
      'Omega', 'Parada', 'Qualor', 'Rutia', 'Sauria', 'Thalos', 'Vandor', 'Yridia'];
    const rnd = LCARS.rng(0x5EED), placed = SYS.map((q) => [q.c, q.r, (q.n.length * 0.17) + 0.4]), out = [];
    names.forEach((n) => {
      const w = n.length * 0.13 + 0.25;
      for (let k = 0; k < 80; k++) {
        const c = 0.3 + rnd() * (NC - 0.6 - w), r = 0.35 + rnd() * (NR - 0.7);
        if (placed.some(([pc, pr, pw]) => Math.abs(pr - r) < 0.42 && c < pc + pw && pc < c + w + 0.15)) continue;
        placed.push([c, r, w]); out.push({ n, x: wx(c), y: wy(r), sz: rnd() < 0.3 ? 13 : 12, popT: rnd() * 0.82 }); break;
      }
    });
    out.sort((a, b) => a.sz - b.sz);
    return out;
  })();
  const BOOK = ['Sol', 'Vulcan', 'Bajor', 'Deep Space 9', "Qo'noS", 'Khitomer', 'Romulus', 'Cardassia Prime', 'Ferenginar', 'Tholia', 'Breen Prime', 'Organia']
    .map((nm) => SYS.findIndex((s) => s.n === nm));
  const LOAD_MSG = ['Opening sector index', 'Reading territory charts', 'Resolving 41 named systems', 'Indexing starbases', 'Merging galaxy survey', 'Placing arm catalogue', 'Chart ready'];
  const FACTS = [':: The Milky Way galaxy • 100,000 light-years across', ':: Thickness: about 1,000 light-years at the spiral arms',
    ':: Sol: about 26,000 light-years from the galactic centre, in the Orion Spur', ':: Estimated 100 to 400 billion stars',
    ':: Central black hole: about 4 million solar masses', ':: One galactic year: about 230 million years'];
  const TOGGLES = { lab: 'Labels', sys: 'Systems', sta: 'Stations', grid: 'Grid', col: 'Colours' };
  /* faction centroids in world units (glows and galaxy labels) */
  FAC.forEach((f) => {
    if (f.region) { const cs = cellsOf(f); f.at = [cs.reduce((a, [c]) => a + wx(c + 0.5), 0) / cs.length, cs.reduce((a, [, r]) => a + wy(r + 0.5), 0) / cs.length]; f.r = Math.sqrt(cs.length) * CELL * 0.75; }
  });

  /* ---------- easing ---------- */
  const EASE = {
    io: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    sine: (p) => -(Math.cos(Math.PI * p) - 1) / 2,
    out: (p) => 1 - Math.pow(1 - p, 3),
    in: (p) => p * p * p,
    lin: (p) => p,
  };

  /* ---------- state ---------- */
  const S = {
    active: false, busy: false, ready: false, loading: false, alert: false, blink: false,
    mode: 'region', sel: 0, page: 0, hl: -1, sc: null, is3d: true, modeT: 0, dimT: 0, idle: false,
    idleT0: 0, introT0: 0, scanT0: 0, blinkSys: [0, 10, 14],
    lay: { lab: true, sys: true, sta: true, grid: true, col: true },
    fac: Object.fromEntries(FAC.map((f) => [f.key, true])),
    hits: [], dirty: true,
  };
  let U = null;

  /* Pose: every value the picture depends on. Transitions tween these; nothing else moves. */
  const P = {
    tx: 0, ty: 0, ld: Math.log(D_FAR), tilt: 0, head: 0, spin: -40, galSpin: 0, flat: 0,
    gal: 0, dust: 1, grid: 0, gridR: 0, sweep: -1, reg: 0, rev: 0, revMs: 2500, borderRev: 1,
    gridDraw: 1, starPop: 1, labG: 0, labR: 0, labPhase: 1, loc: 0, glow: 0, sol: 0,
    cage: 0, beam: 1, worm: 0, locA: 0, idleAmp: 0, diveGrid: 0, divePhase: 0,
  };
  let TW = [];
  const now = () => performance.now();
  /* A sequence replaces every pending tween on the keys it names; each tween starts from the value
     the key has when the tween begins, so a sequence can begin from any pose without a jump. */
  function seq(list, t0 = now()) {
    const keys = new Set(list.map((x) => x[0]));
    TW = TW.filter((x) => !keys.has(x.k));
    list.forEach(([k, to, dur, delay = 0, ease = EASE.io]) => TW.push({ k, to, dur: Math.max(1, dur), t0: t0 + delay, ease, from: null }));
    TW.sort((a, b) => a.t0 - b.t0);
    wake();
  }
  function stepTweens(t) {
    if (!TW.length) return false;
    for (let i = 0; i < TW.length; i++) {
      const w = TW[i];
      if (t < w.t0) continue;
      if (w.from === null) w.from = P[w.k];
      const p = clamp((t - w.t0) / w.dur, 0, 1);
      P[w.k] = w.from + (w.to - w.from) * w.ease(p);
      if (p >= 1) w.done = true;
    }
    TW = TW.filter((w) => !w.done);
    return true;
  }
  const busyUntil = () => TW.reduce((m, w) => Math.max(m, w.t0 + w.dur), 0);
  /* the nearest whole turn, so the galaxy comes back to chart orientation the short way */
  const homeSpin = () => Math.round(P.spin / 360) * 360;

  /* ---------- small matrix kit (column-major, like GL) ---------- */
  const M4 = {
    persp(f, a, n, fa) { const t = 1 / Math.tan(f / 2), nf = 1 / (n - fa); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) * nf, -1, 0, 0, 2 * fa * n * nf, 0]; },
    look(e, c, u) {
      let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
      let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
    },
    mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
    rotZ(d) { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  };
  /* camera from the pose: target, distance, tilt away from top-down, heading about the target */
  const CAM = { vp: null, mvp: null, galMvp: null, eye: [0, 0, 1], D: D_FAR, tilt: 0, head: 0 };
  function camera(tNow = now()) {
    const a = REDUCED ? 0 : P.idleAmp;
    const ti = (tNow - S.idleT0) / 1000;
    const tiltMul = !S.is3d && S.mode === 'galaxy' ? 0.25 : 1;
    const dTilt = a * tiltMul * ((0.05 * 180) / Math.PI) * Math.sin((6.2831853 * ti) / 25);
    const dHead = a * 9 * Math.sin((6.2831853 * ti) / 11);
    const yScale = S.mode === 'galaxy' ? 3.2 : 0.45;
    const dTy = a * yScale * Math.sin((6.2831853 * ti) / 47);
    const dLd = a * 0.048 * Math.cos((6.2831853 * ti) / 47);
    const D = Math.exp(P.ld + dLd), tilt = P.tilt + dTilt, head = P.head + dHead;
    const th = rad(tilt), ps = rad(head), cs = Math.cos(ps), sn = Math.sin(ps);
    const tx = P.tx, ty = P.ty + dTy;
    const ox = 0, oy = -Math.sin(th) * D, oz = Math.cos(th) * D, ux = 0, uy = Math.cos(th), uz = Math.sin(th);
    const eye = [tx + ox * cs - oy * sn, ty + ox * sn + oy * cs, oz];
    const up = [ux * cs - uy * sn, ux * sn + uy * cs, uz];
    CAM.eye = eye; CAM.D = D; CAM.tilt = tilt; CAM.head = head;
    CAM.vp = M4.mul(M4.persp(FOV, VW / VH, Math.max(0.05, D * 0.01), D * 12 + 900), M4.look(eye, [tx, ty, 0], up));
    CAM.mvp = M4.mul(CAM.vp, M4.rotZ(P.spin));
    CAM.galMvp = M4.mul(CAM.vp, M4.rotZ(P.spin + P.galSpin));
    CAM.sky = M4.mul(M4.persp(FOV, VW / VH, 1, 5000), M4.look([0, 0, 0], [eye[0] - tx, eye[1] - ty, eye[2]].map((v) => -v), up));
  }
  /* world point (in galaxy coordinates) to viewer pixels; null behind the camera */
  function proj(x, y, z = 0) {
    const m = CAM.mvp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w < 0.02) return null;
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * VW, (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * VH, w];
  }

  /* ---------- the galaxy model ---------- */
  function gauss(rnd) { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v); }
  const hex3 = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  function buildGalaxy() {
    const rnd = LCARS.rng(0x6A1B), P3 = [], C4 = [], SZ = [], DP = [], DC = [], DS = [];
    const put = (x, y, z, col, a, s) => { P3.push(x, y, z); C4.push(col[0], col[1], col[2], a); SZ.push(s); };
    const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const WARM = hex3('#FFD49A'), GOLD = hex3('#FFB86A'), WHITE = hex3('#EEF2FF'), BLUE = hex3('#9DC2FF'), CYAN = hex3('#7FD8FF'), PINK = hex3('#FF6F9C'), PALE = hex3('#B8C4EC');
    const BAR = rad(27);
    /* four arms on logarithmic spirals, phased so Sol sits between two of them */
    const PITCH = rad(12.5), R0 = 4.6, k = 1 / Math.tan(PITCH);
    const solR = Math.hypot(SOL.x, SOL.y), solA = Math.atan2(SOL.y, SOL.x);
    const armAt = (a, r) => a * Math.PI / 2 + Math.log(r / R0) * k;
    const PH = solA - armAt(0, solR) + Math.PI / 4;
    const arm = (a, r) => PH + armAt(a, r);
    /* bulge: a warm, slightly flattened cloud along the bar */
    for (let i = 0; i < 9000; i++) {
      const r = Math.abs(gauss(rnd)) * 2.6, th = rnd() * 6.2832, x0 = Math.cos(th) * r * 1.35, y0 = Math.sin(th) * r * 0.85;
      const x = x0 * Math.cos(BAR) - y0 * Math.sin(BAR), y = x0 * Math.sin(BAR) + y0 * Math.cos(BAR), z = gauss(rnd) * (0.9 + 1.2 * Math.exp(-r));
      put(x, y, z, mix(WARM, WHITE, rnd() * 0.3), 0.16 + rnd() * 0.24, 0.18 + rnd() * 0.16);
    }
    /* bar */
    for (let i = 0; i < 5000; i++) {
      const t = gauss(rnd) * 4.2, w = gauss(rnd) * 0.9;
      put(t * Math.cos(BAR) - w * Math.sin(BAR), t * Math.sin(BAR) + w * Math.cos(BAR), gauss(rnd) * 0.45, mix(GOLD, WARM, rnd()), 0.3 + rnd() * 0.35, 0.18 + rnd() * 0.12);
    }
    /* arms: young blue stars, scatter growing outward; dust lanes on the inner edge; pink knots */
    const armW = [1, 0.62, 1, 0.62];
    for (let a = 0; a < 4; a++) {
      const n = 15000 * armW[a];
      for (let i = 0; i < n; i++) {
        const r = R0 + Math.pow(rnd(), 0.82) * 46, th = arm(a, r) + gauss(rnd) * (0.06 + 0.9 / r), sp = 0.55 + r * 0.035;
        const rr = r + gauss(rnd) * sp, x = Math.cos(th) * rr, y = Math.sin(th) * rr, z = gauss(rnd) * (0.18 + 0.25 * (1 - r / 60));
        const c = rnd() < 0.18 ? CYAN : rnd() < 0.55 ? BLUE : WHITE;
        put(x, y, z, c, (0.5 + rnd() * 0.5) * (1.15 - r / 75), 0.17 + rnd() * 0.2);
      }
      for (let i = 0; i < n * 0.45; i++) {
        const r = R0 + 1 + Math.pow(rnd(), 0.9) * 40, th = arm(a, r) - 0.09 - (0.5 / r) + gauss(rnd) * 0.03, rr = r + gauss(rnd) * 0.35;
        DP.push(Math.cos(th) * rr, Math.sin(th) * rr, gauss(rnd) * 0.12); DC.push(0, 0, 0, 0.16 + rnd() * 0.2); DS.push(0.7 + rnd() * 0.8);
      }
      for (let kn = 0; kn < 16 * armW[a]; kn++) {
        const r = R0 + 3 + rnd() * 40, th = arm(a, r) + gauss(rnd) * 0.03, cx = Math.cos(th) * r, cy = Math.sin(th) * r;
        for (let i = 0; i < 46; i++) put(cx + gauss(rnd) * 0.35, cy + gauss(rnd) * 0.35, gauss(rnd) * 0.1, rnd() < 0.7 ? PINK : WHITE, 0.4 + rnd() * 0.6, 0.14 + rnd() * 0.16);
      }
    }
    /* nebular light: large, faint sprites that give the arms and bulge their glow */
    const N3 = [], NC4 = [], NS = [], neb = (x, y, z, c, a, s) => { N3.push(x, y, z); NC4.push(c[0], c[1], c[2], a); NS.push(s); };
    const NBLUE = hex3('#4F7DFF'), NPINK = hex3('#FF5C8A'), NWARM = hex3('#FFB070');
    for (let a = 0; a < 4; a++) for (let i = 0; i < 900 * armW[a]; i++) {
      const r = R0 + Math.pow(rnd(), 0.85) * 44, th = arm(a, r) + gauss(rnd) * (0.04 + 0.5 / r), rr = r + gauss(rnd) * (0.5 + r * 0.02);
      neb(Math.cos(th) * rr, Math.sin(th) * rr, gauss(rnd) * 0.2, rnd() < 0.16 ? NPINK : NBLUE, (0.05 + rnd() * 0.07) * (1.2 - r / 70), 1.6 + rnd() * 2.4);
    }
    for (let i = 0; i < 420; i++) { const r = Math.abs(gauss(rnd)) * 3.4, th = rnd() * 6.2832; neb(Math.cos(th + BAR) * r * 1.3, Math.sin(th + BAR) * r * 0.8, gauss(rnd) * 0.8, NWARM, 0.022 + rnd() * 0.03, 2.5 + rnd() * 4); }
    for (let i = 0; i < 700; i++) { const r = -Math.log(1 - rnd() * 0.97) * 13, th = rnd() * 6.2832; if (r < 52) neb(Math.cos(th) * r, Math.sin(th) * r, 0, mix(NBLUE, NWARM, Math.exp(-r / 9)), 0.02 + rnd() * 0.025, 4 + rnd() * 4); }
    /* the Orion spur: a short minor arm through Sol's neighbourhood */
    for (let i = 0; i < 1300; i++) {
      const t = rnd() * 2 - 1, r = solR + t * 6, th = solA + t * 0.3 + gauss(rnd) * 0.05, rr = r + gauss(rnd) * 1.6;
      put(Math.cos(th) * rr, Math.sin(th) * rr, gauss(rnd) * 0.2, rnd() < 0.5 ? BLUE : WHITE, 0.15 + rnd() * 0.3, 0.13 + rnd() * 0.12);
    }
    /* diffuse disc */
    for (let i = 0; i < 24000; i++) {
      const r = -Math.log(1 - rnd() * 0.985) * 11, th = rnd() * 6.2832;
      if (r > 56) continue;
      put(Math.cos(th) * r, Math.sin(th) * r, gauss(rnd) * (0.35 + 0.4 * Math.exp(-r / 8)), mix(PALE, WARM, Math.exp(-r / 7)), (0.22 + rnd() * 0.35) * (1 - 0.6 * Math.exp(-r / 4)), 0.14 + rnd() * 0.14);
    }
    /* globular clusters in the halo */
    for (let i = 0; i < 160; i++) {
      const r = 8 + rnd() * 40, th = rnd() * 6.2832, ph = Math.acos(rnd() * 2 - 1);
      put(Math.cos(th) * Math.sin(ph) * r, Math.sin(th) * Math.sin(ph) * r, Math.cos(ph) * r * 0.6, WARM, 0.8, 0.4);
    }
    /* stars around the region chart, close enough to show parallax as the camera dives */
    const L3 = [], LC = [], LS = [];
    for (let i = 0; i < 7000; i++) {
      const x = REG.x + (rnd() - 0.5) * 30, y = REG.y + (rnd() - 0.5) * 17, z = (rnd() - 0.5) * 3.4;
      const c = rnd() < 0.6 ? WHITE : rnd() < 0.5 ? CYAN : hex3('#FCC59D');
      L3.push(x, y, z); LC.push(c[0], c[1], c[2], 0.35 + rnd() * 0.65); LS.push(rnd() < 0.07 ? 0.07 + rnd() * 0.07 : 0.018 + rnd() * 0.03);
    }
    /* sky: far stars on a sphere around the camera */
    const K3 = [], KC = [], KS = [];
    for (let i = 0; i < 2600; i++) {
      const th = rnd() * 6.2832, ph = Math.acos(rnd() * 2 - 1), R = 1000;
      K3.push(Math.cos(th) * Math.sin(ph) * R, Math.sin(th) * Math.sin(ph) * R, Math.cos(ph) * R);
      const c = rnd() < 0.7 ? WHITE : rnd() < 0.5 ? BLUE : hex3('#FCC59D'); KC.push(c[0], c[1], c[2], 0.2 + rnd() * 0.55); KS.push(1.2 + rnd() * 2.2);
    }
    /* faction influence glows */
    const G3 = [], GC = [], GS = [];
    FAC.forEach((f) => { const c = hex3(f.edge); G3.push(f.at[0], f.at[1], 0); GC.push(c[0], c[1], c[2], f.region ? 0.3 : 0.42); GS.push(f.r * 2.6); });
    /* sparkle: a random quarter of the stars, drawn over the baked disc for depth up close */
    const X3 = [], XC = [], XS = [];
    for (let i = 0; i < SZ.length; i++) if (rnd() < 0.25) { X3.push(P3[i * 3], P3[i * 3 + 1], P3[i * 3 + 2]); XC.push(C4[i * 4], C4[i * 4 + 1], C4[i * 4 + 2], C4[i * 4 + 3]); XS.push(SZ[i]); }
    return { spark: [X3, XC, XS], neb: [N3, NC4, NS], stars: [P3, C4, SZ], dust: [DP, DC, DS], local: [L3, LC, LS], sky: [K3, KC, KS], glow: [G3, GC, GS] };
  }

  /* ---------- WebGL renderer for the particles ---------- */
  const VS = `attribute vec3 aP; attribute vec4 aC; attribute float aS;
uniform mat4 uM; uniform float uFlat, uPx, uMax, uMin, uScr, uTime, uTwk; varying vec4 vC;
void main(){ vec4 p = uM * vec4(aP.xy, aP.z * uFlat, 1.0); gl_Position = p;
  float s = uScr > 0.5 ? aS * uMin : aS * uPx / max(p.w, 0.001); float a = aC.a;
  if (uTwk > 0.001) {
    float h = fract(sin(dot(aP, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float layer = floor(h * 3.0);
    float freq = layer < 0.5 ? 2.6 : (layer < 1.5 ? 1.45 : 0.72);
    float tw = sin(uTime * freq + h * 62.8318);
    a *= 1.0 + uTwk * 0.45 * tw;
    s *= 1.0 + uTwk * 0.18 * tw;
  }
  if (s > uMax) { a *= (uMax / s) * (uMax / s); s = uMax; }
  if (s < uMin) { a *= (s / uMin); s = uMin; }
  gl_PointSize = s; vC = vec4(aC.rgb, max(0.0, a)); }`;
  const FS = `precision mediump float; varying vec4 vC; uniform float uB, uDark, uSoft;
void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard;
  float f = exp(-r * uSoft) * (1.0 - r); float a = vC.a * f * uB;
  gl_FragColor = uDark > 0.5 ? vec4(0.0, 0.0, 0.0, a) : vec4(vC.rgb * a, a); }`;
  /* The disc is a texture: the particle model rendered once, top-down, into a 2048 square, then
     drawn as three stacked layers in 3D. That gives a smooth, photographic galaxy with real
     thickness when seen edge-on; a lighter particle pass on top keeps sparkle and depth up close. */
  const TEX_R = 58;
  const VS2 = `attribute vec2 aQ; uniform mat4 uM; uniform float uZ; varying vec2 vUV;
void main(){ vUV = aQ * 0.5 + 0.5; gl_Position = uM * vec4(aQ * ${TEX_R.toFixed(1)}, uZ, 1.0); }`;
  const FS2 = `precision mediump float; uniform sampler2D uT; uniform float uA; varying vec2 vUV;
void main(){
  /* sharp detail, plus two blurred mip levels for the photographic softness, then a soft
     shoulder so the bright core rolls off instead of clipping */
  vec3 c = texture2D(uT, vUV).rgb * 0.5 + texture2D(uT, vUV, 2.2).rgb * 0.75 + texture2D(uT, vUV, 4.6).rgb * 0.7;
  c = vec3(1.0) - exp(-c * 1.6);
  float e = smoothstep(0.5, 0.47, length(vUV - 0.5));
  gl_FragColor = vec4(c * uA * e, 1.0); }`;
  function bakeDisc(R) {
    const { gl } = R, N = 2048;
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, N, N); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const k = 1 / TEX_R, ortho = [k, 0, 0, 0, 0, k, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], px = (N / (2 * TEX_R)) * 1.25;
    gl.useProgram(R.pr); gl.enable(gl.BLEND);
    const pass = (name, o) => pointsDraw(R, name, Object.assign({ m: ortho, flat: 0, px, scr: false }, o));
    pass('neb', { b: 0.62, max: 400, min: 1, soft: 2.2 });
    pass('stars', { b: 0.3, max: 30, min: 1.2, soft: 3 });
    pass('dust', { b: 1.25, dark: true, max: 90, min: 2, soft: 1.5 });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    /* the textured quad program */
    const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const p2 = gl.createProgram(); gl.attachShader(p2, sh(gl.VERTEX_SHADER, VS2)); gl.attachShader(p2, sh(gl.FRAGMENT_SHADER, FS2)); gl.linkProgram(p2);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    R.disc = { tex, p2, qb, aQ: gl.getAttribLocation(p2, 'aQ'), uM: gl.getUniformLocation(p2, 'uM'), uZ: gl.getUniformLocation(p2, 'uZ'), uA: gl.getUniformLocation(p2, 'uA'), uT: gl.getUniformLocation(p2, 'uT') };
  }
  function pointsDraw(R, name, o) {
    const { gl, loc, sets } = R, s = sets[name];
    if (!s || o.b <= 0.003) return;
    gl.useProgram(R.pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.b[0]); gl.enableVertexAttribArray(loc.aP); gl.vertexAttribPointer(loc.aP, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.b[1]); gl.enableVertexAttribArray(loc.aC); gl.vertexAttribPointer(loc.aC, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.b[2]); gl.enableVertexAttribArray(loc.aS); gl.vertexAttribPointer(loc.aS, 1, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.uM, false, o.m); gl.uniform1f(loc.uFlat, o.flat ?? 1); gl.uniform1f(loc.uPx, o.px);
    gl.uniform1f(loc.uMax, o.max); gl.uniform1f(loc.uMin, o.min); gl.uniform1f(loc.uScr, o.scr ? 1 : 0);
    gl.uniform1f(loc.uTime, o.time || 0); gl.uniform1f(loc.uTwk, o.twk || 0);
    gl.uniform1f(loc.uB, o.b); gl.uniform1f(loc.uDark, o.dark ? 1 : 0); gl.uniform1f(loc.uSoft, o.soft || 3.2);
    if (o.dark) gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, s.n);
    gl.disableVertexAttribArray(loc.aC); gl.disableVertexAttribArray(loc.aS);
  }
  function glInit(cv) {
    const gl = cv.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    const loc = { aP: gl.getAttribLocation(pr, 'aP'), aC: gl.getAttribLocation(pr, 'aC'), aS: gl.getAttribLocation(pr, 'aS') };
    ['uM', 'uFlat', 'uPx', 'uMax', 'uMin', 'uScr', 'uTime', 'uTwk', 'uB', 'uDark', 'uSoft'].forEach((n) => (loc[n] = gl.getUniformLocation(pr, n)));
    const M = buildGalaxy(), sets = {};
    for (const k in M) {
      const [p, c, s] = M[k], b = [p, c, s].map((arr) => { const o = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, o); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return o; });
      sets[k] = { b, n: s.length };
    }
    const R = { gl, pr, loc, sets, count: Object.values(sets).reduce((a, s) => a + s.n, 0) };
    try { bakeDisc(R); } catch (e) { R.disc = null; }
    return R;
  }
  function glDraw(R, k, tNow = now()) {
    const { gl } = R;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, U.gl.width, U.gl.height);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    const near = clamp((CAM.D - D_REG) / 40, 0, 1);                  /* 0 inside the region view, 1 out at galaxy scale */
    const tSec = tNow / 1000, twk = REDUCED ? 0 : 1;
    const pd = (name, o) => pointsDraw(R, name, Object.assign({ px: FPX * k, max: 7 * k, min: 1.1 * k, time: tSec }, o, { max: (o.max || 7) * k, min: (o.min || 1.1) * k }));
    pd('sky', { m: CAM.sky, b: 0.9, scr: true, min: 1, max: 4, twk });
    pd('glow', { m: CAM.mvp, flat: 0, b: P.glow * 0.5, max: 900, min: 2, soft: 2.2 });
    const G = P.gal * (S.alert ? 0.8 : 1);
    if (R.disc && G > 0.003) {
      const d = R.disc;
      gl.useProgram(d.p2); gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, d.qb); gl.enableVertexAttribArray(d.aQ); gl.vertexAttribPointer(d.aQ, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, d.tex); gl.uniform1i(d.uT, 0);
      gl.uniformMatrix4fv(d.uM, false, CAM.galMvp);
      [[-0.45, 0.26], [0, 0.62], [0.45, 0.26]].forEach(([z, a]) => { gl.uniform1f(d.uZ, z * P.flat); gl.uniform1f(d.uA, a * G); gl.drawArrays(gl.TRIANGLES, 0, 6); });
      gl.disableVertexAttribArray(d.aQ);
      pd('spark', { m: CAM.galMvp, flat: P.flat, b: G * 0.55, max: lerp(2.2, 3.4, near), min: 1.1, twk });
    } else {
      pd('neb', { m: CAM.galMvp, flat: P.flat, b: G, max: lerp(60, 220, near), min: 1.5, soft: 2.4 });
      pd('stars', { m: CAM.galMvp, flat: P.flat, b: G, max: lerp(3.2, 7, near), min: 1.15, twk });
      pd('dust', { m: CAM.galMvp, flat: P.flat, b: G * P.dust * 1.15, dark: true, max: 26, min: 1.6, soft: 1.6 });
    }
    pd('local', { m: CAM.mvp, flat: 1, b: P.loc, max: 5.5, min: 1.1, soft: 2.6, twk });
  }

  /* ---------- the HUD layer: grid, region chart, markers and labels ---------- */
  let FAM = 'Antonio, "Arial Narrow", sans-serif';
  const COL = {};
  function readColours() {
    const cs = getComputedStyle(document.documentElement), v = (n, d) => cs.getPropertyValue(n).trim() || d;
    Object.assign(COL, { c1: v('--c1', '#1E4E6E'), c2: v('--c2', '#2A6A90'), c3: v('--c3', '#4FB4E8'), c4: v('--c4', '#93E1FF'), c5: v('--c5', '#C9F2FF'),
      g3: v('--g3', '#7A8296'), g4: v('--g4', '#9AA1B4'), g5: v('--g5', '#BEC3D2'), g6: v('--g6', '#DFE1E8'), o2: v('--o2', '#E7442A'), o3: v('--o3', '#FF7B4A'), o4: v('--o4', '#FFA27A'), o5: v('--o5', '#FFC6A8') });
  }
  const font = (c, size, w = 500, ls = 0) => { c.font = `${w} ${size}px ${FAM}`; try { c.letterSpacing = ls + 'px'; } catch (e) { /* older engines */ } };
  function badge2d(c, type, x, y, s, col) {
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.6; c.beginPath();
    if (type === 'ring') { c.arc(x, y, s, 0, 6.2832); c.stroke(); return; }
    if (type === 'diamond') { c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath(); c.fill(); return; }
    if (type === 'chevron') { c.moveTo(x - s, y - s * 0.4); c.lineTo(x, y + s * 0.6); c.lineTo(x + s, y - s * 0.4); c.stroke(); return; }
    if (type === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? s * 0.45 : s; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); return; }
    if (type === 'tri') { c.moveTo(x, y - s); c.lineTo(x + s, y + s * 0.8); c.lineTo(x - s, y + s * 0.8); c.closePath(); c.fill(); return; }
    if (type === 'hex') { for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; c.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } c.closePath(); c.stroke(); return; }
    if (type === 'bars') { for (let i = -1; i <= 1; i++) c.rect(x - s, y + i * s * 0.62 - 1, s * 2, 2); c.fill(); return; }
    c.arc(x, y, s * 0.6, 0, 6.2832); c.fill();
  }
  /* a world-space polyline; segments behind the camera are dropped */
  function wline(c, pts, close) {
    let pen = false;
    for (let i = 0; i < pts.length + (close ? 1 : 0); i++) {
      const q = pts[i % pts.length], p = proj(q[0], q[1], q[2] || 0);
      if (!p) { pen = false; continue; }
      if (!pen) { c.moveTo(p[0], p[1]); pen = true; } else c.lineTo(p[0], p[1]);
    }
  }
  const circle = (r, n = 96, a0 = 0, a1 = 360) => Array.from({ length: n + 1 }, (_, i) => { const a = rad(a0 + ((a1 - a0) * i) / n); return [Math.cos(a) * r, Math.sin(a) * r]; });
  const cellQuad = (c, r) => [[wx(c), wy(r)], [wx(c + 1), wy(r)], [wx(c + 1), wy(r + 1)], [wx(c), wy(r + 1)]];
  /* column reveal: a column opens after delay = sqrt(column) x 130 ms, 160 ms each */
  const revAt = (c) => clamp((P.revMs - Math.sqrt(c) * 130) / 160, 0, 1);
  /* Labels that change size every frame (sized by distance) are drawn from sprites: each text is
     rendered once into a small canvas and scaled with drawImage. Drawing text at a new size every
     frame defeats the glyph cache and costs several milliseconds per frame. */
  const SPR = new Map();
  try { document.fonts && document.fonts.addEventListener('loadingdone', () => SPR.clear()); document.fonts && document.fonts.ready.then(() => SPR.clear()); } catch (e) { /* older engines */ }
  function sprite(c, x, y, str, size, col, a, w = 400, lsk = 0, align = 'center', outline = false) {
    const base = size * (U.k || 1) > 46 ? 128 : 56, key = `${str}|${w}|${lsk}|${col}|${base}|${outline}`;
    let cv = SPR.get(key);
    if (!cv) {
      cv = document.createElement('canvas'); const t = cv.getContext('2d');
      font(t, base, w, base * lsk); const tw = Math.ceil(t.measureText(str).width) + 8;
      cv.width = tw; cv.height = Math.ceil(base * 1.3);
      const t2 = cv.getContext('2d'); font(t2, base, w, base * lsk); t2.textBaseline = 'middle'; t2.textAlign = 'left';
      if (outline) { t2.strokeStyle = 'rgba(0,0,0,.7)'; t2.lineWidth = base * 0.14; t2.lineJoin = 'round'; t2.strokeText(str, 4, cv.height / 2); }
      t2.fillStyle = col; t2.fillText(str, 4, cv.height / 2);
      SPR.set(key, cv); if (SPR.size > 600) SPR.delete(SPR.keys().next().value);
    }
    const sc = size / base, W = cv.width * sc, H = cv.height * sc;
    c.globalAlpha = a; c.drawImage(cv, align === 'right' ? x - W : align === 'left' ? x : x - W / 2, y - H / 2, W, H);
  }
  function label(c, x, y, str, o) {
    font(c, o.size, o.w || 500, o.ls || 0);
    c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
    if (o.back) { const w = c.measureText(str).width; c.globalAlpha = o.a * 0.6; c.fillStyle = '#000'; c.fillRect(o.align === 'left' ? x - 4 : x - w / 2 - 4, y - o.size * 0.62, w + 8, o.size * 1.18); }
    c.globalAlpha = o.a; c.fillStyle = o.col; c.fillText(str, x, y);
  }

  const CREAM = '#FFE6C6';
  /* Territory cages: polar cells (a ring section between two radii and two bearings) raised into
     wireframe blocks, above and below the plane, each to its own height. */
  const polar = (d, r, z = 0) => [Math.sin(rad(d)) * r, Math.cos(rad(d)) * r, z];
  const CAGES = (() => {
    const rnd = LCARS.rng(0xCA6E), out = [];
    const fan = (d0, d1, dd, r0, r1, dr, pOf, col, ht) => {
      for (let d = d0; d < d1; d += dd) for (let r = r0; r < r1; r += dr) {
        if (rnd() > pOf(d + dd / 2, r + dr / 2)) continue;
        out.push({ d0: d, d1: d + dd, r0: r, r1: r + dr, zt: ht[0] + rnd() * ht[1], zb: -(ht[2] + rnd() * ht[3]), col });
      }
    };
    const solD = (Math.atan2(SOL.x, SOL.y) * 180) / Math.PI + 360;
    fan(126, 246, 6, 16, 52, 4.5, (d, r) => 0.95 - Math.abs(d - solD) / 75 - (r < 22 ? 0.35 : 0), 'fed', [0.4, 2.8, 0.3, 2.2]);
    for (let d = 140; d < 236; d += 16) if (rnd() < 0.6) out.push({ d0: d, d1: d + 14 + rnd() * 6, r0: 50, r1: 57 + rnd() * 3, zt: 1 + rnd() * 2.5, zb: -(1 + rnd() * 4), col: 'fed' });
    fan(22, 76, 6.5, 24, 51, 5, (d, r) => 0.7 - (r > 46 ? 0.25 : 0), 'bor', [2, 6, 0.4, 1.2]);
    fan(305, 325, 5, 39, 47, 4, () => 1, 'dom', [0.8, 1.2, 0.3, 0.6]);
    return out;
  })();
  const CAGE_COL = { fed: '#8FD8FF', bor: '#86E89A', dom: '#D2C6FF' };
  function galaxyChart(c, tNow) {
    const A = P.grid, gr = P.gridR, F = P.flat;
    /* polar chart in the plane */
    c.lineWidth = 1; c.strokeStyle = '#DCE6FF';
    for (let r = 20; r <= 40; r += 10) { const t = clamp(gr * 4 - r / 20 + 0.6, 0, 1); if (t <= 0) continue; c.globalAlpha = A * 0.26 * t; c.beginPath(); wline(c, circle(r, 120, 90, 90 - 360 * t)); c.stroke(); }
    c.globalAlpha = A * 0.24; c.beginPath();
    for (let d = 0; d < 360; d += 30) if (d % 90) { const r1 = lerp(16, 50, clamp(gr * 1.75, 0, 1)); wline(c, [polar(d, 16), polar(d, r1)]); }
    c.stroke();
    /* territory cages */
    if (P.cage > 0.01 && S.lay.grid) {
      const arc = (d0, d1, r, z) => { const n = Math.max(2, Math.round((d1 - d0) / 3)); const pts = []; for (let i = 0; i <= n; i++) pts.push(polar(lerp(d0, d1, i / n), r, z)); return pts; };
      ['fed', 'bor', 'dom'].forEach((key) => {
        if (!S.fac[key]) return;
        c.strokeStyle = S.alert && key === 'fed' ? '#FF7A5A' : CAGE_COL[key]; c.lineWidth = 1.05; c.globalAlpha = P.cage * (key === 'fed' ? 0.5 : 0.62); c.beginPath();
        CAGES.forEach((q) => {
          if (q.col !== key) return;
          const zt = q.zt * F, zb = q.zb * F;
          [zt, zb].forEach((z) => { wline(c, arc(q.d0, q.d1, q.r0, z)); wline(c, arc(q.d0, q.d1, q.r1, z)); wline(c, [polar(q.d0, q.r0, z), polar(q.d0, q.r1, z)]); wline(c, [polar(q.d1, q.r0, z), polar(q.d1, q.r1, z)]); });
          if (F > 0.05) [[q.d0, q.r0], [q.d1, q.r0], [q.d0, q.r1], [q.d1, q.r1]].forEach(([d, r]) => wline(c, [polar(d, r, zb), polar(d, r, zt)]));
        });
        c.stroke();
      });
    }
    /* cream rings and the quadrant beams. The glow is a wide faint stroke under each line; a canvas
       shadow blur would cost several milliseconds a frame. */
    const cream = S.alert ? '#FFB49A' : CREAM, rimT = clamp(gr * 1.15, 0, 1), bl = clamp(gr * 1.5, 0, 1);
    const glowLine = (draw, w, a) => { c.strokeStyle = cream; [[w * 4.5, a * 0.1], [w * 2.2, a * 0.22], [w, a]].forEach(([lw, al]) => { c.lineWidth = lw; c.globalAlpha = al; c.beginPath(); draw(); c.stroke(); }); };
    glowLine(() => wline(c, circle(50, 180, 90, 90 - 360 * rimT)), 3.2, A * 0.95);
    glowLine(() => { wline(c, circle(14.4, 90, 90, 90 + 360 * rimT)); }, 2, A * 0.9);
    c.globalAlpha = A * 0.8; c.lineWidth = 1.1; c.beginPath(); wline(c, circle(15.4, 90, 90, 90 + 360 * rimT)); c.stroke();
    glowLine(() => { for (let d = 0; d < 360; d += 90) wline(c, [polar(d, 15.8), polar(d, lerp(15.8, 50, bl))]); }, 2.5, A * 0.9 * P.beam);
    /* tapered ends beyond the rim */
    if (bl >= 1) for (let i = 0; i < 7; i++) {
      const r0 = 50 + i * 2.1; c.strokeStyle = cream; c.globalAlpha = A * P.beam * 0.75 * (1 - i / 7); c.lineWidth = 2.6 + i * 0.7; c.beginPath();
      for (let d = 0; d < 360; d += 90) wline(c, [polar(d, r0), polar(d, r0 + 2.1)]);
      c.stroke();
    }
    /* rim scale: ticks every 10 degrees, numbers every 20, sized by distance */
    c.globalAlpha = A * 0.7; c.strokeStyle = '#B9C1D2'; c.lineWidth = 1; c.beginPath();
    for (let d = 0; d < 360 * rimT; d += 10) wline(c, [polar(d, 51.2), polar(d, d % 30 ? 52.4 : 53.6)]);
    c.stroke();
    if (S.lay.lab && P.labG > 0.01) for (let d = 0; d < 360; d += 20) {
      const p = proj(...polar(d, 56.5)); if (!p) continue;
      const sz = clamp((1.9 * FPX) / p[2], 8, 72); if (sz < 8.5) continue;
      sprite(c, p[0], p[1], String(d), sz, '#A3ABBC', A * P.labG * 0.95, 400);
    }
  }
  function drawDiveGrid(c, tNow) {
    const a = P.diveGrid;
    if (a <= 0.005) return;
    const ph = P.divePhase, red = S.alert;
    const hx = VW * 0.5, hy = VH * 0.35;
    c.save();
    /* horizon line */
    c.strokeStyle = red ? COL.o3 : COL.c4;
    c.lineWidth = 1.6; c.globalAlpha = a * 0.55;
    c.beginPath(); c.moveTo(0, hy); c.lineTo(VW, hy); c.stroke();
    /* perspective rails fanning from horizon toward viewer */
    c.strokeStyle = red ? COL.o2 : COL.c3;
    c.lineWidth = 1.1; c.globalAlpha = a * 0.42;
    c.beginPath();
    for (let i = -10; i <= 10; i++) {
      c.moveTo(hx + i * 16, hy); c.lineTo(hx + i * (VW * 0.115), VH + 24);
      c.moveTo(hx + i * 16, hy); c.lineTo(hx + i * (VW * 0.095), -24);
    }
    c.stroke();
    /* transverse grid lines rushing from horizon toward viewer */
    const N = 14, speed = 10;
    for (let i = 0; i < N; i++) {
      const u = ((i / N) + ph * (speed / N)) % 1;
      const z = u * u * u;
      const yBot = hy + (VH - hy + 24) * z, yTop = hy - (hy + 24) * z;
      c.strokeStyle = u > 0.72 ? (red ? COL.o4 : COL.c4) : (red ? COL.o2 : COL.c2);
      c.lineWidth = 0.9 + 1.6 * u;
      c.globalAlpha = a * Math.sin(u * Math.PI) * (0.28 + 0.65 * u);
      c.beginPath();
      c.moveTo(0, yBot); c.lineTo(VW, yBot);
      c.moveTo(0, yTop); c.lineTo(VW, yTop);
      c.stroke();
    }
    /* rushing starfield streaks */
    c.strokeStyle = red ? COL.o4 : COL.c5; c.lineWidth = 1.4;
    for (let i = 0; i < 36; i++) {
      const ang = (i * 2.399963) % 6.2832;
      const u = ((i * 0.371) + ph * 2.9) % 1;
      const r0 = 24 + u * u * 720, r1 = r0 + 18 + u * 66;
      c.globalAlpha = a * Math.sin(u * Math.PI) * 0.72;
      c.beginPath();
      c.moveTo(hx + Math.cos(ang) * r0, hy + Math.sin(ang) * r0 * 0.56);
      c.lineTo(hx + Math.cos(ang) * r1, hy + Math.sin(ang) * r1 * 0.56);
      c.stroke();
    }
    c.restore();
  }
  function hudDraw(k, tNow = now()) {
    const c = U.hudC;
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, VW, VH);
    c.lineCap = 'butt'; c.lineJoin = 'round';
    const red = S.alert;
    const D = CAM.D || Math.exp(P.ld), scale = FPX / D;                         /* px per unit at the target */

    /* --- galaxy chart: polar grid, cream rings and quadrant beams, rim scale, territory cages --- */
    if (P.grid > 0.01) galaxyChart(c, tNow);

    /* --- perspective starfield grid during the dive --- */
    if (P.diveGrid > 0.005) drawDiveGrid(c, tNow);

    /* --- region chart: territories, hatching, grid, borders --- */
    const RA = P.reg;
    if (RA > 0.01) {
      if (S.lay.col) FAC.forEach((f) => {
        if (!f.region || !S.fac[f.key]) return;
        const hl = S.hl < 0 ? 1 : f.idx === S.hl ? 1.7 : 0.3;
        c.fillStyle = red ? '#7A1A10' : f.col;
        f.cellsW.forEach((cell) => {
          const a = revAt(cell.c); if (a <= 0) return;
          const flare = P.revMs < 2000 ? clamp(1 - Math.abs(P.revMs - (Math.sqrt(cell.c) * 130 + 160)) / 240, 0, 1) : 0;
          const shm = REDUCED ? 1 : 0.86 + 0.14 * Math.sin(tNow * 0.0024 + cell.c * 0.65 + cell.r * 0.9);
          c.globalAlpha = clamp(RA * a * 0.44 * cell.a * hl * shm * (1 + 0.55 * flare), 0, 0.95);
          c.beginPath(); wline(c, cellQuad(cell.c, cell.r), true); c.fill();
        });
      });
      /* hatching: neutral zone and the Badlands, as world-space stripes clipped to their cells */
      [[NEUTRAL, '#7F93AE'], [BADLANDS, '#B8703A']].forEach(([cells, col]) => {
        const a = Math.min(...cells.map(([cc]) => revAt(cc))) * clamp(P.borderRev * 1.4, 0, 1); if (a <= 0) return;
        c.save(); c.beginPath(); cells.forEach(([cc, r]) => wline(c, cellQuad(cc, r), true)); c.clip();
        c.globalAlpha = RA * a * 0.75; c.strokeStyle = col; c.lineWidth = 1.6 * clamp(scale / PXU, 0.3, 1.2); c.beginPath();
        const c0 = Math.min(...cells.map((q) => q[0])), c1 = Math.max(...cells.map((q) => q[0])) + 1, r0 = Math.min(...cells.map((q) => q[1])), r1 = Math.max(...cells.map((q) => q[1])) + 1;
        const x0 = wx(c0), x1 = wx(c1), y0 = wy(r1), y1 = wy(r0), st = 0.11;
        for (let s = x0 - (y1 - y0); s < x1; s += st) wline(c, [[s, y0], [s + (y1 - y0), y1]]);
        c.stroke(); c.restore();
        c.globalAlpha = RA * a * 0.8; c.strokeStyle = col; c.lineWidth = 1; c.setLineDash([4, 3]); c.beginPath(); cells.forEach(([cc, r]) => wline(c, cellQuad(cc, r), true)); c.stroke(); c.setLineDash([]);
      });
      if (S.lay.grid && P.gridDraw > 0.005) {
        const gd = P.gridDraw;
        c.globalAlpha = RA * 0.45 * clamp(gd * 2, 0, 1); c.strokeStyle = COL.c2; c.lineWidth = 1; c.beginPath();
        if (gd >= 0.999) {
          for (let cc = 0; cc <= NC; cc++) wline(c, [[wx(cc), wy(0)], [wx(cc), wy(NR)]]);
          for (let r = 0; r <= NR; r++) wline(c, [[wx(0), wy(r)], [wx(NC), wy(r)]]);
        } else {
          for (let cc = 0; cc <= NC; cc++) {
            const p = clamp((gd - (cc / NC) * 0.45) / 0.45, 0, 1);
            if (p > 0) wline(c, [[wx(cc), wy(0)], [wx(cc), lerp(wy(0), wy(NR), p)]]);
          }
          for (let r = 0; r <= NR; r++) {
            const p = clamp((gd - 0.12 - (r / NR) * 0.43) / 0.45, 0, 1);
            if (p > 0) wline(c, [[wx(0), wy(r)], [lerp(wx(0), wx(NC), p), wy(r)]]);
          }
        }
        c.stroke();
        /* the meridian: a pale band with a bright core line */
        const mp = clamp((gd - 0.25) / 0.65, 0, 1);
        if (mp > 0) {
          const ym = lerp(wy(0), wy(NR), mp);
          const mPulse = REDUCED ? 1 : 0.85 + 0.15 * Math.sin(tNow * 0.0028);
          c.globalAlpha = RA * 0.09 * mp * mPulse; c.fillStyle = '#DCE6FF'; c.beginPath(); wline(c, [[wx(SPLIT) - 0.22, wy(0)], [wx(SPLIT) + 0.22, wy(0)], [wx(SPLIT) + 0.22, ym], [wx(SPLIT) - 0.22, ym]], true); c.fill();
          c.globalAlpha = RA * 0.5 * mp * mPulse; c.strokeStyle = red ? COL.o2 : '#DCE6FF'; c.lineWidth = 1.4; c.beginPath(); wline(c, [[wx(SPLIT), wy(0)], [wx(SPLIT), ym]]); c.stroke();
        }
      }
      if (P.borderRev > 0.005) FAC.forEach((f) => {
        if (!f.region || !S.fac[f.key]) return;
        const col = red ? '#FF4B1F' : f.edge;
        c.strokeStyle = col; c.lineWidth = 1.3; c.lineCap = 'square'; c.beginPath();
        f.segs.forEach(([c0, r0, c1, r1], si) => {
          const a = revAt(Math.min(c0, c1)); if (a <= 0.5) return;
          if (P.borderRev >= 0.999) { wline(c, [[wx(c0), wy(r0)], [wx(c1), wy(r1)]]); return; }
          const t0 = (Math.min(c0, c1) / NC) * 0.72 + (si / Math.max(1, f.segs.length)) * 0.14;
          const sp = clamp((P.borderRev - t0) / 0.16, 0, 1);
          if (sp > 0) wline(c, [[wx(c0), wy(r0)], [lerp(wx(c0), wx(c1), sp), lerp(wy(r0), wy(r1), sp)]]);
        });
        c.globalAlpha = RA * 0.55; c.stroke();
        /* travelling shimmer along territory edges */
        if (!REDUCED && P.borderRev > 0.4) {
          c.lineWidth = 2.4; c.setLineDash([14, 24]); c.lineDashOffset = -(tNow * 0.032 + f.idx * 19);
          c.globalAlpha = RA * P.borderRev * (0.28 + 0.2 * Math.sin(tNow * 0.0042 + f.idx * 1.9));
          c.stroke();
          c.setLineDash([]); c.lineDashOffset = 0;
        }
        c.lineCap = 'butt';
      });
    }

    /* --- labels and markers in the region (they settle in as the camera arrives) --- */
    const LR = P.labR * RA, LP = P.labPhase;
    S.hits = [];
    if (LR > 0.01) {
      if (S.lay.grid) {
        for (let cc = 0; cc < NC; cc++) {
          const la = LR * clamp((LP - (cc / NC) * 0.18) / 0.12, 0, 1); if (la <= 0.01) continue;
          const p = proj(wx(cc + 0.5), wy(0) + 0.17); if (p) label(c, p[0], p[1], colName(cc), { size: 14, col: COL.g5, a: la });
        }
        for (let r = 0; r < NR; r++) {
          const la = LR * clamp((LP - (r / NR) * 0.18) / 0.12, 0, 1); if (la <= 0.01) continue;
          const p = proj(wx(0) - 0.2, wy(r + 0.5)); if (p) label(c, p[0], p[1], pad(r + 1), { size: 15, col: COL.g5, a: la, align: 'right' });
        }
      }
      if (S.lay.lab) {
        FAC.forEach((f) => {
          if (!f.region || !S.fac[f.key]) return;
          const la = LR * clamp((LP - (0.08 + f.idx * 0.055)) / 0.12, 0, 1); if (la <= 0.01) return;
          const p = proj(wx(f.lab[0]), wy(f.lab[1])); if (!p) return;
          const str = f.name.toUpperCase(); font(c, f.size, 500, f.size * 0.14); const w = c.measureText(str).width;
          label(c, p[0], p[1], str, { size: f.size, col: red ? '#FF6B4A' : f.edge, a: la, ls: f.size * 0.14 });
          c.globalAlpha = la; badge2d(c, f.badge, p[0] - w / 2 - 14, p[1], f.size * 0.42, red ? '#FF6B4A' : f.edge);
        });
        const za = LR * clamp((LP - 0.26) / 0.14, 0, 1);
        if (za > 0.01) {
          let p = proj(wx(6.5), wy(1.5)); if (p) label(c, p[0], p[1], 'NEUTRAL ZONE', { size: 12, col: COL.g6, a: za, ls: 1.7 });
          p = proj(wx(7), wy(7)); if (p) label(c, p[0], p[1], 'THE BADLANDS', { size: 12, col: COL.o5, a: za, ls: 1.7 });
        }
      }
      if (S.lay.sta) {
        c.lineWidth = 1.6;
        SB_POS.forEach(([cc, r], i) => {
          const la = LR * clamp((LP - (0.28 + (i / SB_POS.length) * 0.22)) / 0.12, 0, 1); if (la <= 0.01) return;
          const p = proj(wx(cc), wy(r)); if (!p) return;
          c.globalAlpha = la; c.strokeStyle = COL.c4; c.beginPath(); c.moveTo(p[0], p[1] - 6); c.lineTo(p[0] + 5.2, p[1] + 3.5); c.lineTo(p[0] - 5.2, p[1] + 3.5); c.closePath(); c.stroke();
          label(c, p[0] + 8, p[1], `SB ${i + 1}`, { size: 12, col: COL.c4, a: la, align: 'left' });
        });
        const wa = LR * clamp((LP - 0.48) / 0.14, 0, 1);
        const p = wa > 0.01 && proj(wx(6.6), wy(5.9));
        if (p) {
          const sp = (tNow / 1000) % 6.2832;
          c.globalAlpha = wa; c.strokeStyle = COL.c5; c.setLineDash([3, 3]); c.lineDashOffset = -sp * 4; c.beginPath(); c.arc(p[0], p[1], 8, 0, 6.2832); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
          c.fillStyle = COL.c5; c.beginPath(); c.arc(p[0], p[1], 2.4, 0, 6.2832); c.fill();
          label(c, p[0] + 12, p[1], 'BAJORAN WORMHOLE', { size: 12, col: COL.c5, a: wa, align: 'left' });
        }
      }
    }
    /* minor stars & names: dots pop in during 9.5-11 s, twinkle in 3 layers; names settle last */
    if (RA > 0.01 && S.lay.sys && P.starPop > 0.005) {
      let lastSz = 0;
      c.textAlign = 'left'; c.textBaseline = 'middle';
      MINOR.forEach((m, mi) => {
        const sp = clamp((P.starPop - m.popT) / 0.16, 0, 1); if (sp <= 0.01) return;
        const p = proj(m.x, m.y); if (!p) return;
        const tw = REDUCED ? 1 : 0.65 + 0.35 * Math.sin(tNow * (mi % 3 === 0 ? 0.0054 : mi % 3 === 1 ? 0.003 : 0.0016) + mi * 2.3);
        c.globalAlpha = RA * sp * 0.72 * tw; c.fillStyle = COL.g5; c.beginPath(); c.arc(p[0], p[1], 1.7 * (0.85 + 0.25 * tw), 0, 6.2832); c.fill();
        if (sp < 0.99) { c.globalAlpha = RA * sp * (1 - sp) * 2.2; c.strokeStyle = COL.c4; c.lineWidth = 1; c.beginPath(); c.arc(p[0], p[1], 2 + (1 - sp) * 7, 0, 6.2832); c.stroke(); }
        if (LR > 0.01 && S.lay.lab) {
          const la = LR * clamp((LP - (0.6 + m.popT * 0.32)) / 0.12, 0, 1);
          if (la > 0.01) {
            if (m.sz !== lastSz) { font(c, m.sz, 500, 0); lastSz = m.sz; }
            c.globalAlpha = la * 0.78; c.fillStyle = COL.g4; c.fillText(m.n, p[0] + 6, p[1]);
          }
        }
      });
    }
    /* systems: dots pop in during 9.5-11 s and twinkle in 3 layers; names settle in 13-15 s */
    if (RA > 0.01 && S.lay.sys && P.starPop > 0.005) {
      SYS.forEach((s) => {
        const sp = clamp((P.starPop - s.popT) / 0.18, 0, 1);
        const a = sp * RA; if (a <= 0.02) return;
        const p = proj(s.x, s.y); if (!p) return;
        const col = s.f ? (red ? '#FF6B4A' : FAC_BY[s.f].edge) : COL.g6;
        const sz = clamp(scale / PXU, 0.25, 1);
        const tw = REDUCED ? 1 : 0.74 + 0.26 * Math.sin(tNow * (s.i % 3 === 0 ? 0.0051 : s.i % 3 === 1 ? 0.0029 : 0.0017) + s.i * 1.9);
        c.globalAlpha = a * 0.24 * tw; c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], (8.5 + 2.2 * tw) * sz, 0, 6.2832); c.fill();
        c.globalAlpha = a * (0.85 + 0.15 * tw); c.beginPath(); c.arc(p[0], p[1], 3.4 * Math.max(sz, 0.5) * (0.92 + 0.14 * tw), 0, 6.2832); c.fill();
        if (sp < 0.99) {
          c.globalAlpha = RA * sp * (1 - sp) * 2.6; c.strokeStyle = col; c.lineWidth = 1.4;
          c.beginPath(); c.arc(p[0], p[1], 4 + (1 - sp) * 12, 0, 6.2832); c.stroke();
        }
        if (LR > 0.01) {
          const la = LR * clamp((LP - (0.44 + (s.c / NC) * 0.34)) / 0.14, 0, 1);
          if (la > 0.01) {
            c.globalAlpha = la * 0.8; c.strokeStyle = COL.g5; c.lineWidth = 1; c.beginPath();
            for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.moveTo(p[0] + sx * 6, p[1] + sy * 3); c.lineTo(p[0] + sx * 6, p[1] + sy * 6); c.lineTo(p[0] + sx * 3, p[1] + sy * 6); }
            c.stroke();
            const blink = S.blink && S.mode === 'region' && (s.i === S.sel || S.blinkSys.includes(s.i));
            if (S.lay.lab) label(c, p[0] + 12, p[1], s.n, { size: s.f ? 17 : 15, col: s.f ? COL.g6 : COL.g5, a: la * (blink ? 0.22 : 1), align: 'left', ls: 0.2 });
            S.hits.push({ i: s.i, x: p[0], y: p[1] });
          }
        }
      });
      /* reticle on the selection */
      const ra = LR * clamp((LP - 0.8) / 0.2, 0, 1);
      const s = SYS[S.sel], p = ra > 0.01 && proj(s.x, s.y);
      if (p) {
        const lk = lerp(1.9, 1, ra);
        c.globalAlpha = ra; c.strokeStyle = COL.o3; c.lineWidth = 2.4; c.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.moveTo(p[0] + sx * 24 * lk, p[1] + sy * 14 * lk); c.lineTo(p[0] + sx * 24 * lk, p[1] + sy * 24 * lk); c.lineTo(p[0] + sx * 14 * lk, p[1] + sy * 24 * lk); }
        c.stroke(); c.lineWidth = 1.2; c.setLineDash([3, 5]); c.lineDashOffset = REDUCED ? 0 : -(tNow * 0.014);
        c.beginPath(); c.arc(p[0], p[1], 14 * lk, 0, 6.2832); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
      }
    }

    /* --- periodic scan ring expanding from Sol every 12 s --- */
    if (S.scanT0 > 0) {
      const age = (tNow - S.scanT0) / 1000, dur = 4.0;
      if (age >= 0 && age <= dur) {
        const p = age / dur, ep = EASE.out(p);
        const r = lerp(0.25, S.mode === 'galaxy' ? 54 : 16.5, ep);
        const env = Math.min(1, p * 5) * Math.pow(1 - p, 1.35);
        const col = red ? COL.o3 : COL.c4;
        const ringPts = (rr) => Array.from({ length: 97 }, (_, i) => { const ang = (i / 96) * 6.2832; return [SOL.x + Math.cos(ang) * rr, SOL.y + Math.sin(ang) * rr]; });
        c.strokeStyle = col;
        c.lineWidth = 2.4; c.globalAlpha = env * 0.85; c.beginPath(); wline(c, ringPts(r)); c.stroke();
        if (r > 0.7) {
          c.lineWidth = 6.5; c.globalAlpha = env * 0.18; c.beginPath(); wline(c, ringPts(r * 0.96)); c.stroke();
          c.lineWidth = 1.1; c.globalAlpha = env * 0.45; c.beginPath(); wline(c, ringPts(r * 0.86)); c.stroke();
        }
      }
    }

    /* --- galaxy labels: sized by distance, like objects in the scene --- */
    const LG = P.labG;
    if (LG > 0.01 && S.lay.lab) {
      const blinkA = (i) => { const b = U.blinks[i]; if (!b) return 1; const t = tNow - b.t0; if (t > b.dur * b.n * 2) { U.blinks[i] = null; return 1; } return Math.floor(t / b.dur) % 2 ? 1 : 0.13; };
      U.galLabels.forEach((L, i) => {
        if (L.fac && !S.fac[L.fac]) return;
        const introA = U.galLabT ? clamp((tNow - (S.introT0 + U.galLabT[i])) / 180, 0, 1) : 1;
        if (introA <= 0.01) return;
        const p = proj(L.x, L.y, (L.z || 0) * P.flat); if (!p) return;
        const sz = clamp((L.ws * FPX) / p[2], L.min || 8, L.max || 90);
        if (sz < 7.5) return;
        const D0 = CAM.D || Math.exp(P.ld), fade = L.near ? clamp((D0 - 16) / 10, 0, 1) : 1;
        const a = LG * introA * fade * blinkA(i) * (L.a || 1); if (a <= 0.01) return;
        sprite(c, p[0], p[1], L.t, sz, L.col(), clamp(a, 0, 1), L.w || 400, L.lsk || 0, 'center', !!L.outline);
      });
    }
    /* wormhole: an arc rising out of the plane from Federation space to the Gamma quadrant */
    if (P.worm > 0.01) {
      const A = [SYS[7].x, SYS[7].y], B = [-19.5, 31.5], N = 48, pts = [];
      for (let i = 0; i <= N; i++) { const t = i / N; pts.push([lerp(A[0], B[0], t), lerp(A[1], B[1], t), Math.sin(Math.PI * t) * 15 * P.flat]); }
      c.save(); c.globalAlpha = P.worm; c.strokeStyle = '#A795FF'; c.lineWidth = 2.2; c.shadowColor = '#8C7BFF'; c.shadowBlur = 10;
      c.beginPath(); wline(c, pts.slice(0, Math.round(N * clamp(P.worm * 1.2, 0, 1)) + 1)); c.stroke(); c.restore();
      c.globalAlpha = P.worm * 0.7; c.strokeStyle = COL.g6; c.lineWidth = 1.2; c.setLineDash([2, 5]); c.beginPath(); wline(c, [A, B]); c.stroke(); c.setLineDash([]);
    }
    /* Sol: a small reticle, and the locator leader to the corner */
    if (P.sol > 0.01) {
      const p = proj(SOL.x, SOL.y);
      if (p) {
        const a = P.sol, r = 7 + Math.sin(tNow / 380) * 1.5;
        c.globalAlpha = a; c.strokeStyle = COL.o3; c.lineWidth = 1.5; c.beginPath(); c.arc(p[0], p[1], r, 0, 6.2832); c.stroke();
        c.fillStyle = COL.o3; c.beginPath(); c.arc(p[0], p[1], 2, 0, 6.2832); c.fill();
        if (P.locA > 0.01) {
          const y = VH - 66, x1 = clamp(p[0] + (y - p[1]) * 0.42, p[0], VW - 260), a2 = P.locA * a;
          c.globalAlpha = a2; c.strokeStyle = '#E8452C'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(p[0], p[1]); if (y > p[1]) c.lineTo(x1, y); else c.lineTo(p[0], y); c.lineTo(VW - 34, y); c.stroke();
          label(c, VW - 38, y - 18, 'YOU ARE HERE', { size: 27, col: '#FF5A3A', a: a2, align: 'right', w: 400 });
        }
      }
    }
    c.globalAlpha = 1;
  }

  /* ---------- frame loop ---------- */
  let RAF = 0, lastT = 0;
  function wake() { S.dirty = true; if (!RAF && S.active) RAF = requestAnimationFrame(frame); }
  function frame(t) {
    RAF = 0;
    if (!S.active || !U) return;
    const dt = Math.min(0.1, lastT ? (t - lastT) / 1000 : 0); lastT = t;
    const moving = stepTweens(t);
    if (S.idle && !REDUCED) idleStep(t, dt);
    const blinking = U.blinks.some(Boolean);
    const scanning = S.scanT0 > 0 && t - S.scanT0 < 4100;
    if (moving || S.idle || S.dirty || blinking || scanning) {
      S.dirty = false;
      render(t);
    }
    if (moving || S.idle || blinking || scanning || TW.length) RAF = requestAnimationFrame(frame);
    else lastT = 0;
  }
  function render(tNow = now()) {
    camera(tNow);
    const k = U.k;
    if (U.R) glDraw(U.R, k, tNow);
    hudDraw(k, tNow);
  }
  /* backing store at the real screen resolution of the viewer, capped at 2x */
  function resize() {
    if (!U) return;
    const bb = U.fo.getBoundingClientRect(), k = clamp((bb.width / VW) * (window.devicePixelRatio || 1), 0.5, 2);
    if (Math.abs(k - (U.k || 0)) < 0.01 && U.gl.width) return;
    U.k = k;
    [U.gl, U.hud].forEach((cv) => { cv.width = Math.round(VW * k); cv.height = Math.round(VH * k); });
    S.dirty = true; wake();
  }

  /* ---------- idle motion in galaxy view ---------- */
  /* A slow cinematic loop between three kinds of shot while the disc keeps turning: the map
     (nearly face-on, far), the oblique view, and the flyover (almost edge-on, close, the near
     rim sliding past the camera). Distance and tilt move together, so the picture alternates
     between reading as a chart and reading as a place. */
  const SHOTS = [
    { tilt: [3, 14], d: [118, 142], head: 28, fwd: [0, 4] },
    { tilt: [50, 63], d: [86, 104], head: 38, fwd: [2, 8] },
    { tilt: [75, 82], d: [42, 56], head: 60, fwd: [20, 27] },
    { tilt: [50, 63], d: [86, 104], head: 38, fwd: [2, 8] },
  ];
  const LEG = { next: 0, i: 0 };
  function shot(t, i, dur) {
    const S0 = SHOTS[i], tilt = RND.range(...S0.tilt), head = RND.range(-S0.head, S0.head), f = RND.range(...S0.fwd);
    const ps = rad(head), tx = Math.sin(ps) * f, ty = -Math.cos(ps) * f;
    seq([['tilt', tilt, dur, 0, EASE.sine], ['head', head, dur, 0, EASE.sine], ['ld', Math.log(RND.range(...S0.d)), dur, 0, EASE.sine], ['tx', tx, dur, 0, EASE.sine], ['ty', ty, dur, 0, EASE.sine]], t);
  }
  function idleStep(t, dt) {
    if (S.mode === 'region') {
      P.galSpin += dt * 0.65;
      return;
    }
    P.spin += dt * (S.is3d ? 1.4 : 0.7);
    if (!S.is3d) return;
    if (t > LEG.next && !TW.some((w) => w.k === 'tilt')) {
      LEG.i = (LEG.i + 1) % SHOTS.length;
      const dur = RND.range(11000, 16000);
      shot(t, LEG.i, dur);
      LEG.next = t + dur + RND.range(500, 3000);
    }
  }
  function idle(on, first = 0, snap = false) {
    S.idle = on;
    if (on && !REDUCED) {
      LEG.i = first; LEG.next = now() + 400;
      S.idleT0 = now();
      seq([['idleAmp', 1, 1200, 0, EASE.sine]]);
      wake();
    } else if (snap) {
      P.idleAmp = 0;
    } else if (P.idleAmp > 0.01) {
      seq([['idleAmp', 0, 500, 0, EASE.out]]);
    }
  }

  /* ---------- the moves ---------- */
  /* The dive: from wherever the camera is into the region view. Galaxy labels go first, the
     camera swings top-down and heads for the region while it closes in, the disc settles to chart
     orientation, the territory chart opens column by column, the names arrive last. */
  function dive(sc, t0, done) {
    idle(false); U.galFacts.style.opacity = '0'; U.galLabT = null;
    const sp = homeSpin(), D = 8200;
    Object.assign(P, { gridDraw: 1, starPop: 1, diveGrid: 0, divePhase: 0, revMs: 0, borderRev: 0, labPhase: 0 });
    seq([
      /* the disc tilts and recedes */
      ['tilt', 56, 2300, 0, EASE.io], ['head', 0, 2600, 0, EASE.io], ['ld', Math.log(150), 2300, 0, EASE.io], ['tx', 0, 2000, 0, EASE.io], ['ty', 0, 2000, 0, EASE.io],
      ['spin', sp, 5200, 0, EASE.io], ['galSpin', 0, 1200, 0, EASE.io], ['labG', 0, 900, 1300, EASE.out], ['locA', 0, 500, 0], ['worm', 0, 600, 0], ['sol', 0, 600, 1800],
      /* then plunges into the disc, toward Sol, coming out top-down over the region */
      ['tx', REG.x, 4600, 2200, EASE.io], ['ty', REG.y, 4600, 2200, EASE.io], ['ld', Math.log(D_REG), 4700, 2300, EASE.io],
      ['tilt', 0, 3800, 3000, EASE.io],
      ['cage', 0, 1300, 3300, EASE.io], ['grid', 0, 1300, 3400, EASE.io], ['glow', 0, 1500, 3200, EASE.io],
      ['gal', 0.16, 2600, 4200, EASE.io], ['loc', 1, 2200, 4600, EASE.io], ['flat', 1, 800, 0],
      /* the chart opens column by column; names last */
      ['reg', 1, 1200, 5600, EASE.io], ['rev', 1, 1800, 6100, EASE.lin], ['revMs', 2500, 2100, 6100, EASE.lin],
      ['borderRev', 1, 1200, 6400, EASE.io], ['labR', 1, 600, 7200, EASE.out], ['labPhase', 1, 1000, 7200, EASE.lin],
    ], t0);
    sc.after(D + 400 + Math.max(0, t0 - now()), () => { P.spin = 0; P.galSpin = 0; done && done(); });
  }
  function regionUi(on) {
    U.quadBars.style.opacity = on ? '' : '0';
    U.galFacts.style.opacity = on ? '0' : '';
  }
  function introSeq(sc) {
    S.busy = true; S.ready = false; S.mode = 'region'; regionUi(false);
    const t0 = now();
    S.introT0 = t0;
    Object.assign(P, {
      tx: 0, ty: 0, ld: Math.log(124), tilt: 63.2, head: -12, spin: -48, galSpin: 0, flat: 0.1,
      gal: 0.02, dust: 1, grid: 0, gridR: 0, sweep: -1, reg: 0, rev: 0, revMs: 0, borderRev: 0,
      gridDraw: 0, starPop: 0, labG: 0, labR: 0, labPhase: 0, loc: 0, glow: 0, sol: 0,
      cage: 0, beam: 1, worm: 0, locA: 0, idleAmp: 0, diveGrid: 0, divePhase: 0,
    });
    /* staggered reveal times (ms from t0) for galaxy labels during the 4.5-7 s pull-back */
    U.galLabT = U.galLabels.map((_, i) => {
      if (i === 0) return 4520;
      if (i <= 4) return [4740, 4920, 5170, 5330][i - 1]; /* ALPHA, BETA, GAMMA, DELTA: 180, 250, 160 ms apart */
      if (i <= 16) return 5480 + (i - 5) * 68;
      return 5620 + ((i * 37) % 19) * 48;
    });
    seq([
      /* 0 to 1.5 s: faint tilted disc (aspect ~0.45, alpha ~0.2) with radial sector lines drawing in */
      ['gal', 0.22, 1300, 100, EASE.out], ['grid', 0.85, 900, 120, EASE.out], ['gridR', 0.55, 1350, 150, EASE.out],
      ['tilt', 74, 1450, 50, EASE.sine], ['spin', -36, 1500, 0, EASE.lin],
      /* 1.5 to 4.5 s: disc brightens with a flare and inflates; tilts nearly edge-on toward face-on while turning */
      ['gal', 1.75, 650, 1500, EASE.out], ['gal', 1.0, 1600, 2150, EASE.io],
      ['flat', 1.0, 2400, 1600, EASE.io], ['grid', 1.0, 900, 1500, EASE.out], ['gridR', 1.0, 1600, 1500, EASE.out],
      ['tilt', 18, 3000, 1500, EASE.io], ['head', 4, 3000, 1500, EASE.io], ['ld', Math.log(92), 2600, 1500, EASE.io],
      ['spin', -12, 3000, 1500, EASE.lin], ['cage', 1.0, 1700, 2400, EASE.io], ['glow', 0.9, 1600, 2600, EASE.io],
      /* 4.5 to 7 s: camera pull-back shrinks disc and slides it up-left as quadrant labels appear one by one */
      ['ld', Math.log(168), 2400, 4500, EASE.io], ['tx', 24, 2400, 4500, EASE.io], ['ty', -15, 2400, 4500, EASE.io],
      ['tilt', 10, 2300, 4500, EASE.io], ['head', 0, 2200, 4500, EASE.io], ['spin', 0, 2400, 4500, EASE.io],
      ['labG', 1.0, 300, 4500, EASE.out], ['sol', 1.0, 700, 5600, EASE.out], ['locA', 1.0, 600, 6000, EASE.out],
      /* 7 to 9.5 s: camera dives with a perspective starfield grid rushing past from the horizon (2.5 s) */
      ['labG', 0, 450, 7000, EASE.out], ['locA', 0, 350, 7000, EASE.out], ['sol', 0, 450, 7200, EASE.out],
      ['cage', 0, 900, 7000, EASE.io], ['grid', 0, 900, 7100, EASE.io], ['glow', 0, 1000, 7000, EASE.io],
      ['gal', 0.16, 2100, 7300, EASE.io], ['loc', 1.0, 1400, 7500, EASE.io],
      ['tx', REG.x, 2500, 7000, EASE.io], ['ty', REG.y, 2500, 7000, EASE.io], ['ld', Math.log(D_REG), 2500, 7000, EASE.io],
      ['tilt', 68, 1050, 7000, EASE.out], ['tilt', 0, 1450, 8050, EASE.io],
      ['diveGrid', 1.0, 350, 7000, EASE.out], ['diveGrid', 0, 450, 9050, EASE.in], ['divePhase', 1.0, 2500, 7000, EASE.lin],
      /* 9.5 to 11 s: flat region grid resolves (hairlines draw, stars pop in) */
      ['reg', 1.0, 250, 9500, EASE.out], ['gridDraw', 1.0, 1150, 9500, EASE.io], ['starPop', 1.0, 1250, 9750, EASE.lin],
      /* 11 to 13.5 s: territory cells fill column by column (delay = sqrt(c) x 130 ms, 160 ms each), borders trace */
      ['rev', 1.0, 2500, 11000, EASE.lin], ['revMs', 2500, 2500, 11000, EASE.lin], ['borderRev', 1.0, 1900, 11500, EASE.io],
      /* 12.2 to 14.9 s: labels, starbases, system names and selection reticle settle */
      ['labR', 1.0, 250, 12200, EASE.out], ['labPhase', 1.0, 2700, 12200, EASE.lin],
    ], t0);
    sc.after(4550, () => U.capFlash('Quadrant Index :: Locking'));
    sc.after(7000, () => U.capFlash('Course :: Alpha Quadrant'));
    sc.after(7600, () => { U.galLabT = null; });
    sc.after(9550, () => U.capFlash('Sector Grid :: Resolving'));
    sc.after(10400, () => { U.quadBars.style.opacity = ''; LCARS.motion.ignite(U.quadBars, { flare: 1.7, ms: 420, sc }); });
    sc.after(11050, () => U.capFlash('Territory Charts :: Loading'));
    sc.after(13800, () => { core.flick(U.name, 3); U.rows.forEach((r, k) => sc.after(70 * k, () => core.flick(r, 1))); });
    sc.after(15000, () => { P.spin = 0; finishRegion(); });
  }
  function finishRegion() {
    S.mode = 'region'; S.busy = false; S.ready = true; S.modeT = now();
    regionUi(true); mod.caption(); mod.readout(); mod.facs();
    U.mode.label.textContent = 'To Galaxy';
    idle(true);
  }
  /* Out of the region: the flat chart tilts into a field of stars, the camera rises out of the disc
     and pulls back to the whole galaxy face-on, then the idle loop takes over. */
  function toGalaxy(sc) {
    idle(false); U.galLabT = null;
    S.mode = 'galaxy'; regionUi(false); mod.caption(); mod.readout(); mod.facs();
    U.mode.label.textContent = 'To Region';
    const D = 5600;
    S.worm = RND.chance(0.45);
    const gsHome = Math.round(P.galSpin / 360) * 360;
    seq([
      ['labR', 0, 500, 0, EASE.out], ['tilt', 70, 1500, 0, EASE.io], ['ld', Math.log(20), 1500, 0, EASE.io], ['head', -12, 1500, 0, EASE.io],
      ['reg', 0.45, 1600, 600], ['rev', 1, 10], ['loc', 0, 1800, 1800], ['galSpin', gsHome, 1400, 0, EASE.io],
      ['tx', 0, 4000, 1100, EASE.io], ['ty', 0, 4000, 1100, EASE.io], ['ld', Math.log(136), 4200, 1300, EASE.io], ['tilt', S.is3d ? 6 : 0, 3800, 1600, EASE.io], ['head', 0, 3800, 1600, EASE.io],
      ['flat', S.is3d ? 1 : 0.15, 2000, 2400], ['spin', P.spin - 30, D, 0, EASE.io],
      ['gal', 1, 2200, 900, EASE.io], ['dust', 1, 1200, 900], ['cage', 1, 1500, 2300, EASE.io], ['grid', 1, 1200, 2600, EASE.io], ['gridR', 1, 10], ['beam', 1, 10],
      ['glow', 0.9, 1500, 3000], ['labG', 1, 1100, 3600, EASE.out], ['sol', 1, 800, 4000, EASE.out], ['locA', 1, 700, 4500, EASE.out], ['worm', S.worm ? 1 : 0, 1600, 4600],
    ]);
    sc.after(D + 100, () => { P.galSpin = 0; S.busy = false; S.ready = true; S.modeT = now(); idle(true, 0); });
  }
  function toRegion(sc) {
    U.mode.label.textContent = 'To Galaxy';
    seq([['rev', 0, 10], ['revMs', 0, 10], ['labR', 0, 10]]);
    dive(sc, now(), () => finishRegion());
  }

  /* ---------- module ---------- */
  const mod = {
    id: 'map', label: 'Mod: Map', title: 'Star Chart • Map', frame: 'standard',

    build(layer) {
      U = { blinks: [] };
      readColours();
      try { FAM = getComputedStyle(document.querySelector('.lcars-stage') || document.body).fontFamily || FAM; } catch (e) { /* default */ }
      /* region cells with their own flicker level */
      FAC.forEach((f) => { if (!f.region) return; f.cellsW = cellsOf(f).map(([cc, r]) => ({ c: cc, r, a: RND.range(0.35, 1) })); f.segs = borderSegs(f); });

      /* ===== viewer: frame, the two canvases in a foreignObject ===== */
      const clipD = rrect(VX, VY, VW, VH, 0, 0, 38, 0);
      el('path', { d: clipD, fill: '#000' }, layer);
      const fo = (U.fo = el('foreignObject', { x: VX, y: VY, width: VW, height: VH }, layer));
      fo.style.transition = 'none';
      const box = document.createElement('div');
      box.style.cssText = `position:relative;width:${VW}px;height:${VH}px;overflow:hidden;border-bottom-right-radius:38px;transition:none;`;
      fo.appendChild(box);
      const mk = () => { const cv = document.createElement('canvas'); cv.style.cssText = `position:absolute;left:0;top:0;width:${VW}px;height:${VH}px;transition:none;`; box.appendChild(cv); return cv; };
      U.gl = mk(); U.hud = mk();
      U.hudC = U.hud.getContext('2d');
      U.hud.style.cursor = 'default';
      try { U.R = glInit(U.gl); } catch (e) { U.R = null; }
      if (!U.R) U.gl.style.background = '#000';

      /* galaxy labels: world anchors, drawn upright, sized by distance (ws = height in world units) */
      const GL = (U.galLabels = []);
      const add = (x, y, t, o) => GL.push(Object.assign({ x, y, t, ws: 1.3, col: () => COL.g6 }, o));
      add(0, 0, 'GALACTIC CORE', { z: 1.2, ws: 2.6, lsk: 0.04, w: 400, col: () => '#E8ECF6', outline: true });
      [['ALPHA', 225], ['BETA', 135], ['GAMMA', 315], ['DELTA', 45]].forEach(([t, d]) => { const q = polar(d, 68); add(q[0], q[1], t, { ws: 4.6, max: 140, w: 300, col: () => '#A7ADBB', a: 0.95 }); });
      const solR = Math.hypot(SOL.x, SOL.y), solA = Math.atan2(SOL.y, SOL.x), k = 1 / Math.tan(rad(12.5));
      const PH = solA - Math.log(solR / 4.6) * k + Math.PI / 4;
      ['Scutum-Centaurus Arm', 'Norma Arm', 'Perseus Arm', 'Sagittarius Arm'].forEach((t, a) => {
        const r = [36, 30, 33, 24][a], th = PH + (a * Math.PI) / 2 + Math.log(r / 4.6) * k;
        add(Math.cos(th) * r, Math.sin(th) * r, t, { ws: 1.55, w: 400, col: () => '#E4E8F2' });
      });
      add(SOL.x - 6, SOL.y - 9, 'Outer Arm', { ws: 1.55, w: 400, col: () => '#E4E8F2' });
      add(SOL.x - 2.2, SOL.y + 3.4, 'ORION SPUR', { ws: 0.9, lsk: 0.1, w: 300, col: () => COL.g5, near: true });
      /* who lives where: near Sol the powers of the region, far away the other quadrants' peoples */
      [['UFP', 'fed', 1.8, 0, -1.6], ['KLINGON', 'kli', 1, 2.4, -0.2], ['ROMULAN', 'rom', 1, 1.4, 1.5], ['CARDASSIAN', 'car', 0.9, -2.8, -2.2]].forEach(([t, f, ws, dx, dy]) =>
        add(SOL.x + dx, SOL.y + dy, t, { ws, fac: f, outline: true, w: t === 'UFP' ? 500 : 400, col: () => (S.alert ? '#FF6B4A' : t === 'UFP' ? '#E6EEFF' : FAC_BY[f].edge), near: true }));
      add(-17, 29, 'DOMINION SPACE', { ws: 1.15, lsk: 0.06, fac: 'dom', col: () => '#D9CEFF' });
      add(29, 32, 'BORG SPACE', { ws: 1.25, lsk: 0.06, fac: 'bor', col: () => '#9CF0A6' });
      [['KRENIM', 13, 38], ['HIROGEN', 20, 25], ['KAZON', 35, 12], ['VIDIIAN', 27, 9], ['TALAXIAN', 31, 18], ['T-ROGORAN', -31, 22], ['SKRREEA', -24, 18], ['HURQ', -36, 8], ['DOSI', -12, 40]].forEach(([t, x, y]) => add(x, y, t, { ws: 0.95, lsk: 0.06, col: () => COL.g5 }));
      /* survey codes: the console's own bookkeeping, scattered over the disc */
      const rc = LCARS.rng(0xC0DE);
      for (let i = 0; i < 26; i++) {
        const d = rc() * 360, r = 18 + rc() * 34, red = rc() < 0.18, L3 = () => String.fromCharCode(65 + Math.floor(rc() * 26));
        const t = rc() < 0.5 ? `${L3()}${L3()}${L3()}/${Math.floor(rc() * 9000 + 1000)}` : `${L3()}${L3()}-${Math.floor(rc() * 90000 + 10000)}`;
        const q = polar(d, r);
        add(q[0], q[1], t, { ws: 0.75, w: 400, col: red ? () => '#E5533A' : () => '#8D96AA', a: 0.85 });
      }

      /* ===== viewer frame, quadrant bars, HUD texts ===== */
      const frame = (U.frame = g(layer));
      el('path', { d: clipD, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 2 }, frame);
      el('rect', { x: VX + 98, y: VY - 2, width: 160, height: 5, fill: 'var(--g3)' }, frame);
      const brackets = (U.brackets = g(layer));
      U.bracketPath = el('path', { d: `M${VX} ${VY + 34}V${VY}H${VX + 90}M${VX + VW} ${VY + 34}V${VY}H${VX + VW - 90}M${VX} ${VY + VH - 34}V${VY + VH}H${VX + 60}`, stroke: 'var(--o2)', 'stroke-width': 4, fill: 'none' }, brackets);
      /* quadrant bars, aligned to where the meridian lands in the region view */
      const mx = VCX + (wx(SPLIT) - REG.x) * PXU;
      const qb = (U.quadBars = g(layer, { style: 'pointer-events:none' }));
      block(qb, VX + 12, VY + 10, mx - 110 - (VX + 12), 28, { fill: 'var(--c1)', label: 'Alpha Quadrant', align: 'start', size: 19, color: 'var(--c5)', inset: 14 });
      block(qb, mx + 110, VY + 10, VX + VW - 12 - (mx + 110), 28, { fill: 'var(--c1)', label: 'Beta Quadrant', align: 'end', size: 19, color: 'var(--c5)', inset: 14 });
      el('line', { x1: mx - 110, y1: VY + 24, x2: mx + 110, y2: VY + 24, stroke: 'var(--c4)', 'stroke-width': 2, 'stroke-dasharray': '6 5' }, qb);
      U.quadDiamond = el('path', { d: `M${mx} ${VY + 14}L${mx + 7} ${VY + 24}L${mx} ${VY + 34}L${mx - 7} ${VY + 24}Z`, fill: 'var(--o3)' }, qb);
      qb.style.opacity = '0';
      const gf = (U.galFacts = g(layer, { style: 'pointer-events:none' }));
      U.fact = text(gf, VX + VW - 18, VY + VH - 16, FACTS[0], { anchor: 'end', size: 17, fill: 'var(--g5)', ls: '.06em' });
      gf.style.opacity = '0';
      U.hudL = text(layer, VX + 14, VY + VH - 14, '', { size: 14, fill: 'var(--g5)', ls: '.08em' });
      U.hudR = text(layer, VX + 14, VY + 56, '', { size: 14, fill: 'var(--c4)', ls: '.08em' });

      /* scale bar and caption under the viewer */
      const scaleG = (U.scaleG = g(layer));
      el('rect', { x: VX + VW - 72, y: BY + 12, width: 60, height: 3, fill: 'var(--g5)' }, scaleG);
      el('path', { d: `M${VX + VW - 72} ${BY + 6}v12M${VX + VW - 12} ${BY + 6}v12`, stroke: 'var(--g5)', 'stroke-width': 1.5, fill: 'none' }, scaleG);
      U.zoomPip = el('rect', { x: VX + VW - 70, y: BY + 8, width: 10, height: 11, fill: 'var(--c4)' }, scaleG);
      U.scaleTxt = text(scaleG, VX + VW - 82, BY + 21, '10 LY', { anchor: 'end', size: 15, fill: 'var(--g5)' });
      U.caption = text(layer, 944, BY + 21, '', { size: 19, fill: 'var(--o4)', weight: 400, ls: '.08em' });
      U.capFlash = (t) => { U.caption.textContent = t; core.flick(U.caption, 2); };

      /* bookmarks */
      const pickerG = (U.pickerG = g(layer));
      U.bkBtn = [0, 1, 2, 3].map((k2) => block(pickerG, VX + k2 * 146, BY, 140, 31, { fill: 'var(--g2)', label: '', size: 15, align: 'start', inset: 8, btn: true, id: 'map:b:' + k2, color: 'var(--g6)' }));
      U.pg = block(pickerG, 818, BY, 112, 31, { fill: 'var(--c1)', label: 'Page 1/3', size: 15, btn: true, id: 'map:pg', color: 'var(--c4)', dot: true });

      /* ===== right panel ===== */
      const rp = (U.rp = g(layer));
      U.hdrRead = block(rp, PX, VY, PW, 28, { fill: 'var(--c3)', label: 'System Readout', align: 'start', size: 18, inset: 8, color: '#000' });
      U.hdrCode = text(rp, PX + PW - 8, VY + 20, '', { anchor: 'end', size: 15, fill: '#000', weight: 600 });
      U.name = text(rp, PX + 6, VY + 66, '', { size: 38, fill: 'var(--o4)', weight: 300 });
      U.cls = text(rp, PX + 6, VY + 90, '', { size: 16, fill: 'var(--g5)', ls: '.08em' });
      const RKEYS = ['Coordinates', 'Sector', 'Class', 'Population', 'Faction', 'Starbase'];
      U.rows = RKEYS.map((k2, i) => {
        const y = VY + 124 + i * 24;
        el('rect', { x: PX + 6, y: y + 7, width: PW - 12, height: 1, fill: 'var(--g2)' }, rp);
        text(rp, PX + 6, y, k2, { size: 16, fill: 'var(--g4)' });
        return text(rp, PX + PW - 8, y, '', { anchor: 'end', size: 18, fill: 'var(--c4)', weight: 500 });
      });
      const LY0 = VY + 264;
      block(rp, PX, LY0, PW, 24, { fill: 'var(--o2)', label: 'Faction Legend', align: 'start', size: 16, inset: 8, color: '#000' });
      FAC.forEach((f, i) => {
        const y = LY0 + 30 + i * 20;
        const G = (f.legG = block(rp, PX, y, PW, 17, { fill: 'var(--g2)', label: f.name, align: 'start', size: 13, inset: 22, btn: true, id: 'map:f:' + f.key, color: 'var(--g6)' }));
        el('rect', { x: PX + 6, y: y + 4, width: 9, height: 9, fill: f.col, stroke: f.edge, 'stroke-width': 1 }, G);
        f.legStatus = text(G, PX + PW - 8, y + 12.5, 'ON', { anchor: 'end', size: 12, fill: '#000', weight: 600 });
      });
      U.mode = block(rp, PX, 656, 160, 28, { fill: 'var(--c3)', label: 'To Galaxy', size: 17, btn: true, id: 'map:mode', color: '#000', dot: true });
      U.v3d = block(rp, PX + 166, 656, 160, 28, { fill: 'var(--c3)', label: '3D•On', size: 17, btn: true, id: 'map:3d', color: '#000', dot: true });
      U.tg = {};
      [['lab', 'Labels'], ['sys', 'Systems'], ['sta', 'Stations'], ['grid', 'Grid'], ['col', 'Colours'], ['reset', 'Reset']].forEach(([k2, lb], i) => {
        U.tg[k2] = block(rp, PX + (i % 2) * 166, 688 + Math.floor(i / 2) * 33, 160, 28, { fill: 'var(--g4)', label: k2 === 'reset' ? 'Reset' : lb + '•On', size: 15, btn: true, id: 'map:t:' + k2, color: '#000', dot: true });
      });

      /* ===== loading card ===== */
      U.card = g(layer);
      const cx0 = VCX - CARD_W / 2, cy0 = VCY - CARD_H / 2;
      el('path', { d: elbow({ x: cx0, y: cy0, w: CARD_W, h: CARD_H, bar: 12, stem: 34, R: 26, r: 12, corner: 'tl' }), fill: 'var(--g3)' }, U.card);
      block(U.card, cx0 + CARD_W - 196, cy0 + 16, 180, 24, { fill: 'var(--g2)', label: 'Survey 0417-M', size: 15, color: 'var(--g5)' });
      text(U.card, cx0 + 46, cy0 + 44, 'Star Database', { size: 22, fill: 'var(--g5)', weight: 300, ls: '.2em' });
      text(U.card, cx0 + 46, cy0 + 96, 'Loading Star Chart', { size: 48, fill: 'var(--o3)', weight: 300 });
      U.cardNums = [];
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) U.cardNums.push(text(U.card, cx0 + 46 + c * 100, cy0 + 126 + r * 20, '', { size: 16, fill: c % 2 ? 'var(--c4)' : 'var(--g5)', weight: 500 }));
      el('rect', { x: cx0 + 46, y: cy0 + 160, width: 440, height: 10, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1.5 }, U.card);
      U.cardFill = el('rect', { x: cx0 + 46, y: cy0 + 160, width: 0, height: 10, fill: 'var(--c3)' }, U.card);
      U.cardFill.style.transition = 'width .35s ease-out';
      U.cardMsg = text(U.card, cx0 + 46, cy0 + 186, '', { size: 17, fill: 'var(--c4)', weight: 500 });
      U.cardPct = text(U.card, cx0 + CARD_W - 40, cy0 + 186, '0%', { size: 17, fill: 'var(--g6)', anchor: 'end', weight: 500 });
      const cardBars = Array.from({ length: 7 }, (_, i) => el('rect', { x: cx0 + CARD_W - 124 + i * 11, y: cy0 + 120, width: 6, height: 22, fill: i < 3 ? 'var(--o2)' : 'var(--g5)' }, U.card));
      core.ambient.blink(cardBars, [0.5, 1.4]);
      U.card.style.display = 'none';

      const lt = LCARS.lights(layer, 1384, BY + 40, 4, { fill: 'var(--g6)', pitch: 13 });
      core.ambient.lights([...lt.children]);
      U.flicks = [...U.bkBtn, U.pg, U.mode, U.v3d, ...Object.values(U.tg)];

      /* ===== events ===== */
      const act = (id) => {
        if (!id) return;
        if (id === 'map:mode') mod.setMode(S.mode === 'region' ? 'galaxy' : 'region');
        else if (id === 'map:3d') mod.setView(!S.is3d);
        else if (id === 'map:pg') mod.page(S.page + 1);
        else if (id.startsWith('map:b:')) mod.pick(BOOK[S.page * 4 + +id.slice(6)]);
        else if (id.startsWith('map:f:')) mod.fac(id.slice(6));
        else if (id === 'map:t:reset') mod.reset();
        else if (id.startsWith('map:t:')) mod.lay(id.slice(6));
      };
      layer.addEventListener('click', (e) => { const b = e.target.closest('.btn'); if (b && layer.contains(b)) act(b.getAttribute('data-id')); });
      layer.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const b = e.target.closest('.btn'); if (b && layer.contains(b)) { e.preventDefault(); act(b.getAttribute('data-id')); }
      });
      /* systems are picked on the chart itself: nearest projected system within reach */
      const hitAt = (e) => {
        if (S.mode !== 'region' || !S.ready) return null;
        const bb = U.hud.getBoundingClientRect(), x = ((e.clientX - bb.left) / bb.width) * VW, y = ((e.clientY - bb.top) / bb.height) * VH;
        let best = null, bd = 16;
        S.hits.forEach((h) => { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } });
        return best;
      };
      U.hud.addEventListener('pointermove', (e) => { U.hud.style.cursor = hitAt(e) ? 'pointer' : 'default'; });
      U.hud.addEventListener('click', (e) => { const h = hitAt(e); if (h) { LCARS.sfx && LCARS.sfx.play && LCARS.sfx.play('press'); mod.pick(h.i); } });
      addEventListener('resize', resize);

      mod.lays(); mod.books(); mod.facs(); mod.caption();
      mod.select(0, true);
    },

    /* ---------- lifecycle ---------- */
    enter(ctx, { boot } = {}) {
      const sc = (S.sc = ctx.sc);
      const t = now();
      cancelAnimationFrame(RAF); RAF = 0; lastT = 0;
      S.active = true; S.busy = true; S.ready = false; S.loading = false; S.mode = 'region'; S.modeT = t; S.dimT = t;
      S.scanT0 = 0; S.blink = false;
      TW = []; U.blinks = []; U.galLabT = null; idle(false, 0, true); readColours();
      U.card.style.display = 'none'; U.card.style.opacity = '0';
      U.mode.label.textContent = 'To Galaxy';
      U.v3d.label.textContent = S.is3d ? '3D•On' : '3D•Off';
      U.bracketPath.style.strokeDasharray = ''; U.bracketPath.style.strokeDashoffset = ''; U.bracketPath.removeAttribute('pathLength');
      U.zoomPip.style.transform = '';
      regionUi(false);
      mod.caption(); mod.readout(); mod.books(); mod.lays(); mod.facs(); mod.select(S.sel, true);

      if (REDUCED) {
        [U.frame, U.brackets, U.pickerG, U.rp, U.scaleG, U.caption, U.hudL, U.hudR].forEach(core.release);
        Object.assign(P, {
          tx: REG.x, ty: REG.y, ld: Math.log(D_REG), tilt: 0, head: 0, spin: 0, galSpin: 0, flat: 1,
          gal: 0.16, dust: 1, grid: 0, gridR: 0, sweep: -1, reg: 1, rev: 1, revMs: 2500, borderRev: 1,
          gridDraw: 1, starPop: 1, labG: 0, labR: 1, labPhase: 1, loc: 1, glow: 0, sol: 0,
          cage: 0, beam: 1, worm: 0, locA: 0, idleAmp: 0, diveGrid: 0, divePhase: 0,
        });
        finishRegion();
        resize(); render(t);
        return 0;
      }

      /* reset SVG chrome to opening pose so every visit replays the full entrance */
      core.prepare([U.frame], { dx: -80, dy: -36 });
      core.prepare([U.brackets], { dy: -46 });
      core.prepare([U.pickerG], { dy: 68 });
      core.prepare([U.rp], { dx: 180 });
      core.prepare([U.scaleG], { dy: 48 });
      core.prepare([U.caption, U.hudL, U.hudR]);

      /* 0 to 1.5 s: frame, brackets, region picker and right panel slide in */
      sc.after(boot ? 80 : 40, () => core.release(U.frame));
      sc.after(210, () => { core.release(U.brackets); LCARS.motion.draw([U.bracketPath], { dur: [700, 950], stagger: [0, 80], sc }); });
      sc.after(370, () => core.release(U.pickerG));
      sc.after(560, () => core.release(U.rp));
      sc.after(770, () => core.release(U.scaleG));
      sc.after(940, () => { core.release(U.caption); core.release(U.hudL); U.capFlash('Galaxy Survey :: Rendering'); });
      sc.after(1520, () => {
        core.release(U.hudR);
        LCARS.motion.ignite(U.frame, { flare: 1.9, ms: 460, sc });
        LCARS.motion.scan(U.zoomPip, { dx: 46, period: 11, sc });
      });
      sc.after(2060, () => LCARS.motion.ignite(U.hdrRead, { flare: 1.8, ms: 420, sc }));

      /* 0 to 15 s continuous camera & chart opening */
      introSeq(sc);
      resize(); wake();

      /* labels blinking at ~1 Hz on the shared LCARS ambient clock */
      const ambNodes = [U.hdrCode, U.quadDiamond, FAC[0].legStatus, FAC[1].legStatus, FAC[2].legStatus];
      ambNodes.forEach((n, i) => {
        const d = 920 + i * 75;
        LCARS.amb.add(n, [1, 0.25], [0.55 * d, 0.45 * d]);
      });
      sc.onClear(() => ambNodes.forEach((n) => { LCARS.amb.remove(n); if (n) { n.style.opacity = ''; n.style.transition = ''; } }));

      /* periodic scan ring expanding from Sol every 12 s */
      const fireScan = () => { if (S.active && S.ready) { S.scanT0 = now(); wake(); } };
      sc.after(15500, () => { fireScan(); sc.every(12000, fireScan); });

      /* ambient: ~1 Hz label blink, region cell flicker, readout flickers, galaxy label blinks */
      sc.every(500, () => {
        S.blink = !S.blink;
        if (S.active) mod.hud();
        if (S.mode === 'region' && P.labR > 0.5) S.dirty = true;
        if (S.blink && S.mode === 'region' && P.reg > 0.5 && RND.chance(0.65)) {
          const fs = FAC.filter((f) => f.region);
          for (let i = RND.int(1, 4); i > 0; i--) { const f = RND.pick(fs), cell = RND.pick(f.cellsW); cell.a = RND.range(0.35, 1); }
        }
        wake();
      });
      sc.every(3700, () => {
        if (S.mode === 'region' && S.ready) S.blinkSys = [S.sel, RND.int(0, SYS.length - 1), RND.int(0, SYS.length - 1)];
      });
      sc.every(2300, () => { if (S.ready) core.flick(RND.pick(U.rows), 1); });
      sc.every(1300, () => { if (S.ready) core.flick(RND.pick(U.flicks), 1); });
      sc.every(4200, () => {
        if (S.mode !== 'galaxy' || P.labG < 0.5) return;
        const t0 = now();
        for (let i = RND.int(4, 9); i > 0; i--) U.blinks[RND.int(0, U.galLabels.length - 1)] = { t0, dur: RND.int(350, 560), n: RND.int(2, 5) };
        wake();
      });
      let fi = 0;
      sc.every(9000, () => { if (S.mode === 'galaxy') { fi = (fi + 1) % FACTS.length; U.fact.textContent = FACTS[fi]; core.flick(U.fact, 2); } });

      return 15000;
    },
    exit() { S.active = false; S.busy = false; S.ready = false; S.scanT0 = 0; idle(false, 0, true); TW = []; cancelAnimationFrame(RAF); RAF = 0; lastT = 0; },

    alert(on) {
      S.alert = on;
      if (!U) return;
      readColours(); mod.caption(); wake();
    },

    hud() {
      const D = CAM.D || Math.exp(P.ld);
      U.hudL.textContent = S.mode === 'region' && S.ready ? 'Sector grid AA-AW • 01-10 • 230 charted' : `Range ${Math.round(D * 1000).toLocaleString('en-US')} ly • tilt ${pad(Math.abs(CAM.tilt))}° • heading ${pad((((CAM.head + P.spin) % 360) + 360) % 360, 3)}`;
      U.hudR.textContent = U.R ? `${(U.R.count / 1000).toFixed(0)}K stellar objects rendered` : 'Particle renderer unavailable';
      U.hudR.style.opacity = S.mode === 'galaxy' || S.busy ? '' : '0';
    },

    /* ---------- state changes ---------- */
    select(i, quiet) {
      S.sel = i;
      mod.readout(); mod.books(); S.dirty = true; wake();
      if (!quiet) { core.flick(U.name, 3); U.rows.forEach((t, k) => setTimeout(() => core.flick(t, 1), 60 * k)); }
    },
    pick(i) {
      if (i == null) return;
      mod.select(i, false);
      if (S.mode !== 'region') mod.setMode('region');
    },
    page(p) { S.page = ((p % 3) + 3) % 3; mod.books(); },
    books() {
      U.bkBtn.forEach((b, k) => {
        const idx = BOOK[S.page * 4 + k], on = idx === S.sel;
        b.label.textContent = SYS[idx].n;
        b.rect.setAttribute('fill', on ? 'var(--c3)' : 'var(--g2)');
        b.label.setAttribute('fill', on ? '#000' : 'var(--g6)');
      });
      U.pg.label.textContent = `Page ${S.page + 1}/3`;
    },
    readout() {
      const gal = S.mode === 'galaxy', s = SYS[S.sel];
      U.hdrRead.label.textContent = gal ? 'Galaxy Readout' : 'System Readout';
      if (gal) {
        U.name.textContent = 'Milky Way'; U.hdrCode.textContent = 'GG-42456'; U.cls.textContent = 'SBbc • Barred Spiral';
        ['0.0 / 0.0', 'Alpha-Beta Rim', 'Barred spiral', '100-400 B', 'Multiple', 'Not charted'].forEach((v, k) => (U.rows[k].textContent = v));
      } else {
        U.name.textContent = s.n; U.hdrCode.textContent = s.sec; U.cls.textContent = `Class ${s.cls} • ${s.sec}`;
        [s.coord, s.sec, s.cls, s.pop, s.f ? FAC_BY[s.f].short : 'Unaligned', s.sb].forEach((v, k) => (U.rows[k].textContent = v));
      }
    },
    caption() {
      const reg = S.mode === 'region';
      U.caption.textContent = S.alert ? 'Condition Red' : reg ? 'Region View :: Alpha • Beta Quads' : 'Galaxy View :: Four Quadrants';
      U.caption.setAttribute('fill', S.alert ? 'var(--o2)' : 'var(--o4)');
      U.scaleTxt.textContent = reg ? '1,000 LY' : '10,000 LY';
      mod.hud();
    },
    facs() {
      FAC.forEach((f) => {
        const on = S.fac[f.key];
        f.legStatus.textContent = !on ? 'OFF' : f.region || S.mode === 'galaxy' ? 'ON' : 'GALAXY';
        f.legG.style.opacity = !f.region && S.mode === 'region' && on ? '0.6' : '';
      });
      S.dirty = true; wake();
    },
    fac(key) { S.fac[key] = !S.fac[key]; mod.facs(); core.flick(FAC_BY[key].legG, 1); },
    lays() {
      Object.keys(TOGGLES).forEach((k) => {
        const on = S.lay[k];
        U.tg[k].label.textContent = `${TOGGLES[k]}${on ? '•On' : '•Off'}`;
        U.tg[k].rect.setAttribute('fill', on ? 'var(--g4)' : 'var(--g2)');
        U.tg[k].label.setAttribute('fill', on ? '#000' : 'var(--g5)');
      });
      S.dirty = true; wake();
    },
    lay(k) { S.lay[k] = !S.lay[k]; mod.lays(); core.flick(U.tg[k], 1); },
    reset() {
      Object.keys(S.fac).forEach((k) => (S.fac[k] = true));
      Object.keys(S.lay).forEach((k) => (S.lay[k] = true));
      S.hl = -1; S.page = 0;
      mod.facs(); mod.lays(); mod.books();
      mod.select(0, false);
      if (S.mode !== 'region') mod.setMode('region');
    },
    highlight(k) {
      S.hl = S.hl === k ? -1 : k;
      if (S.hl >= 0) core.flick(FAC[S.hl].legG, 1);
      S.dirty = true; wake();
    },
    setMode(next) {
      if (!S.active || !S.ready || S.busy || S.mode === next || !S.sc) return;
      S.busy = true; S.ready = false; S.modeT = now();
      const t = [...document.querySelectorAll('svg text')].find((x) => x.textContent === mod.title);
      if (t) core.flick(t, 3);
      if (next === 'galaxy') toGalaxy(S.sc); else toRegion(S.sc);
    },
    /* 3D on or off in galaxy view. Off: the camera settles top-down and the disc presses flat. */
    setView(on) {
      if (!S.active || S.is3d === on) return;
      S.is3d = on; S.dimT = now();
      U.v3d.label.textContent = on ? '3D•On' : '3D•Off';
      core.flick(U.v3d, 1);
      if (S.mode !== 'galaxy' || S.busy) return;
      if (on) { seq([['flat', 1, 1800, 0], ['tilt', 52, 2600, 0, EASE.io], ['head', -12, 2600, 0, EASE.io]]); idle(true); }
      else { seq([['tilt', 0, 1500, 0, EASE.io], ['head', 0, 1500, 0, EASE.io], ['flat', 0.2, 1400, 0], ['ld', Math.log(D_GAL), 1500, 0, EASE.io]]); idle(true); }
    },
  };

  /* ---------- autopilot sub-actions ---------- */
  function drift() {
    if (!S.active || !S.ready) return;
    const t = now(), inMode = (t - S.modeT) / 1000, inDim = (t - S.dimT) / 1000;
    if (S.mode === 'region') {
      if (inMode >= 13 && RND.chance(inMode < 39 ? 0.3 : 0.6)) mod.setMode('galaxy');
    } else if (inMode >= 39 && RND.chance(0.3)) mod.setMode('region');
    else if (S.is3d && inDim >= 31 && RND.chance(0.3)) mod.setView(false);
    else if (!S.is3d && inDim >= 15 && RND.chance(0.75)) mod.setView(true);
  }
  mod.tasks = [
    { p: 0.35, run() { if (S.active && S.ready && S.mode === 'region') mod.pick(RND.int(0, SYS.length - 1)); } },
    { p: 0.25, run() { if (S.active && S.ready) mod.page(S.page + 1); } },
    { p: 0.2, run() { if (S.active && S.ready && S.mode === 'region') mod.highlight(RND.int(0, 6)); } },
    { p: 0.2, run() { if (S.active && S.ready && S.mode === 'galaxy') { S.worm = !S.worm; seq([['worm', S.worm ? 1 : 0, 1600, 0]]); } } },
    { p: 1, run() { drift(); } },
  ];

  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(mod);
})();
