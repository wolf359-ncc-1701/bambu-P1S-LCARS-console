/* Classified Data module: compartmented archive decryption terminal.
   Hero: CIPHER LATTICE dial (5 concentric rotating rings, sweep arm, convergence arc,
   large centre probability readout) with spin-up opening and ring-lock sequences.
   Left: 9 archive compartments with animated rect-built locks.
   Right top: 12x18 hex cipher matrix with sweeping scan bracket and 40-segment key-space gauge.
   Right bottom: ~100 s multi-step LCARS panel sequence (Category, Clearance, Spine,
   24-step In Progress, glitching Complete, top-sliding Result footer).
   Bottom centre: LCARS Alert Condition Black block with 5-segment chasing indicator and spectral entropy chart. */
(function () {
  'use strict';

  const HEX = '0123456789ABCDEF';
  const COMPARTMENTS = [
    {
      code: 'CMP-01', name: 'OMEGA-7 TELEMETRY', level: 'OMEGA-4', auth: 'AUTH-9418-OM',
      cat: 'DEEP-SPACE TELEMETRY', domain: 'SECTOR 009 · RELAY 07', cipher: 'QL-4096 · PHASE A',
      probTarget: 99.984, result: '4.82 TB TELEMETRY ROUTED TO SECURE BUFFER',
      lines: [
        'ARCHIVE·OMEGA-7·TELEMETRY·STREAM',
        'ORIGIN··SUBSPACE·ARRAY··NODE-07A',
        'CARRIER·BAND··844.20·GHZ·LOCKED·',
        'SIGNAL··POLARITY··NOMINAL·PHASE·',
        'RESIDUAL·DRIFT··0.0014·RAD/SEC··',
        'KEYFRAME·INDEX··4410-892-DELTA··',
        'CHECKSUM·BLOCK··VERIFIED·CRC-64·',
        'ACCESS··GRANTED·LEVEL·OMEGA-4···',
      ],
    },
    {
      code: 'CMP-02', name: 'SUBSPACE RELAY KEYS', level: 'SIGMA-3', auth: 'AUTH-4120-SG',
      cat: 'CRYPTOGRAPHIC ROUTING', domain: 'CORE NET · TRUNK 14', cipher: 'ELLIPTIC-9 · ROT 4',
      probTarget: 99.971, result: '256 RELAY EPHEMERAL KEYS SYNCHRONIZED',
      lines: [
        'KEYRING·SUBSPACE·TRUNK·ROTATION·',
        'PRIMARY·SEED··7A4E-90C1-F28B-04·',
        'BEACON··HANDSHAKE··VALID·2048B··',
        'RELAY-14·LATENCY··0.008·MS·SYNC·',
        'CIPHER··EPOCH··STARDATE·48312.4·',
        'REVOCATION·LIST··ZERO·CONFLICTS·',
        'LATTICE·PARITY··ALL·CHANNELS·OK·',
        'DISPATCH·QUEUE··READY·FOR·LOAD··',
      ],
    },
    {
      code: 'CMP-03', name: 'CHRONOMETRIC LOGS', level: 'DELTA-5', auth: 'AUTH-7703-DL',
      cat: 'TEMPORAL ANOMALY RECORD', domain: 'SCIENCE · VAULT 03', cipher: 'T-LOCK · 8192-BIT',
      probTarget: 99.992, result: 'CHRONOMETRIC VARIANCE LOG DECLASSIFIED',
      lines: [
        'TEMPORAL·VARIANCE·SURVEY··LOG-03',
        'BASELINE·CLOCK··ATOMIC·REF·001··',
        'DEVIATION·PEAK··+0.00042·SECONDS',
        'SPATIAL·SHEAR··LOCALIZED·4.2·KM·',
        'TACHYON·FLUX··DECAYING·EXPONENT·',
        'CONTAINMENT··STABLE·NO·CASCADE··',
        'AUDIT···SIGNATURE··CONFIRMED····',
        'ARCHIVE·SEAL··RELEASED·DELTA-5··',
      ],
    },
    {
      code: 'CMP-04', name: 'SECTOR 001 CIPHERS', level: 'SIGMA-4', auth: 'AUTH-2285-SG',
      cat: 'PERIMETER DEFENSE CODES', domain: 'TACTICAL · GRID 01', cipher: 'POLY-AES · Q-SYNC',
      probTarget: 99.968, result: 'PERIMETER TRANSPONDER TABLE UNLOCKED',
      lines: [
        'SECTOR··001·TRANSPONDER·CIPHERS·',
        'BEACON··CHALLENGE··PAIR··ACTIVE·',
        'ORBITAL·RELAY··GRID-01·TO·19····',
        'IFF·····TABLE··REVISION·084-C···',
        'SHIELD··HARMONIC·OFFSET··+14.8··',
        'VERIFY··WINDOW··3600·SEC·CYCLE··',
        'TAMPER··REGISTER··CLEAN·ZEROED··',
        'RELEASE·STATUS··SIGMA-4·CLEARED·',
      ],
    },
    {
      code: 'CMP-05', name: 'BORDER SENSOR GRID', level: 'OMEGA-3', auth: 'AUTH-6591-OM',
      cat: 'LONG-RANGE RECON ARRAY', domain: 'OUTPOST · NET 11', cipher: 'LATTICE-12 · HASH',
      probTarget: 99.977, result: 'OUTPOST SENSOR MATRIX INDEX DECRYPTED',
      lines: [
        'BORDER··SENSOR·NETWORK·TELEMETRY',
        'STATIONS·ONLINE··18·OF·18·UNITS·',
        'SUBSPACE·SWEEP··RANGE·14.6·LY···',
        'GRAVIMETRIC·PING··ZERO·CONTACTS·',
        'CLOAK···SIGNATURE·FILTER··ARMED·',
        'BUFFER··CAPACITY··94.2·PERCENT··',
        'UPLINK··INTEGRITY··100.0·PCT····',
        'COMP-05·DECRYPT··COMPLETE·NOMIN·',
      ],
    },
    {
      code: 'CMP-06', name: 'LONG-RANGE BEACONS', level: 'GAMMA-2', auth: 'AUTH-3184-GM',
      cat: 'NAVIGATION TELEMETRY', domain: 'ASTRO · ARRAY 06', cipher: 'PULSE-512 · FOLD',
      probTarget: 99.963, result: '42 NAVIGATION BEACON EPHEMERIDES LOADED',
      lines: [
        'BEACON··EPHEMERIS·TABLE·SECTOR-6',
        'PULSAR··REFERENCE··PSR-J1944+12·',
        'DRIFT···CORRECTION··-0.012·ARC··',
        'SIGNAL··MARGIN··+28.4·DB·NOMINAL',
        'BACKUP··ROUTE··VIA·RELAY·KESTREL',
        'CLOCK···LOCK··PRECISION·1E-12···',
        'PACKET··LOSS··0.000·PERCENT·····',
        'ARCHIVE·EXTRACT··GAMMA-2·VALID··',
      ],
    },
    {
      code: 'CMP-07', name: 'WARP FIELD MODELS', level: 'DELTA-3', auth: 'AUTH-5079-DL',
      cat: 'PROPULSION RESEARCH', domain: 'PROPULSION · CORE 07', cipher: 'SYMM-2048 · K-EX',
      probTarget: 99.989, result: 'SUBSPACE COIL HARMONIC SET VERIFIED',
      lines: [
        'WARP····FIELD·GEOMETRY·COEFF-07·',
        'COIL····BALANCE··0.9994·SYMMETRY',
        'PLASMA··INJECTOR·RATIO··1:1.002·',
        'FACTOR··9.6·ENVELOPE··STABILIZED',
        'THERMAL·MARGIN··+18.4·PERCENT···',
        'DILITHIUM·MATRIX··RESONANCE·LOW·',
        'DIAGNOSTIC·PASS··ALL·NODES·GREEN',
        'RECORD··DECRYPTED·DELTA-3·OK····',
      ],
    },
    {
      code: 'CMP-08', name: 'DEEP SPACE ARCHIVE', level: 'SIGMA-2', auth: 'AUTH-8842-SG',
      cat: 'SURVEY CARTOGRAPHY', domain: 'EXPLORATION · NODE 08', cipher: 'QUAD-1024 · X-OR',
      probTarget: 99.954, result: 'SURVEY CATALOG 88-K MOUNTED READ-ONLY',
      lines: [
        'SURVEY··CATALOG··QUADRANT·BETA··',
        'SYSTEMS·INDEXED··14,820·ENTRIES·',
        'NEBULA··DENSITY··CLASS-M·MAPPED·',
        'ANOMALY·FLAGS··03·ACTIVE·REVIEW·',
        'PROBE···RETURNS··98.6·PCT·INTACT',
        'STELLAR·DRIFT··EPOCH·CORRECTED··',
        'STORAGE·CHECKSUM··MATCH·VERIFIED',
        'ACCESS··READY··SIGMA-2·CONFIRMED',
      ],
    },
    {
      code: 'CMP-09', name: 'COMMAND DIRECTIVES', level: 'OMEGA-5', auth: 'AUTH-0109-OM',
      cat: 'STANDING ORDERS VAULT', domain: 'COMMAND · SEAL 09', cipher: 'OMEGA-X · 8192-Q',
      probTarget: 99.996, result: 'SEALED DIRECTIVE PACKET READY FOR REVIEW',
      lines: [
        'COMMAND·DIRECTIVE··EYES-ONLY·09·',
        'ISSUER··SECTOR·COMMAND·HEADQTRS·',
        'VERIFY··DUAL-KEY·BIOMETRIC·LOCK·',
        'CONTINGENCY·PLAN··PROTOCOL·47-B·',
        'ROUTING·PRIORITY··FLASH·OVERRIDE',
        'EXPIRY··STARDATE·49100.0·REKEY··',
        'CIPHER··SEAL··INTACT·UNBROKEN···',
        'CLEARANCE·OMEGA-5·AUTHENTICATED·',
      ],
    },
  ];

  const ROWS = 12;
  const COLS = 14;
  const KEY_SEGS = 40;
  const PROG_STEPS = 24;
  const SPEC_BARS = 24;

  /* Ring specifications from centre outward */
  const RING_SPECS = [
    { r: 78,  inner: 72,  outer: 85,  count: 12, period: 12, dir: 1,  sw: 2.2, col: 'var(--c3)', glyphCol: 'var(--c4)' },
    { r: 104, inner: 97,  outer: 112, count: 16, period: 17, dir: -1, sw: 1.5, col: 'var(--g4)', glyphCol: 'var(--g5)' },
    { r: 132, inner: 124, outer: 141, count: 18, period: 23, dir: 1,  sw: 2.6, col: 'var(--c3)', glyphCol: 'var(--c4)' },
    { r: 162, inner: 154, outer: 171, count: 20, period: 31, dir: -1, sw: 1.5, col: 'var(--g4)', glyphCol: 'var(--g5)' },
    { r: 192, inner: 184, outer: 201, count: 24, period: 43, dir: 1,  sw: 2.4, col: 'var(--g5)', glyphCol: 'var(--c3)' },
  ];

  /* Layout geometry (inside stage content area x 231..1800, y 130..900; left strip y 168..858) */
  const LX = 231, LW = 182;
  const HX = 440, HY = 150, HW = 570, HH = 490;
  const DIAL_CX = 732, DIAL_CY = 410;
  const AX = 440, AY = 660, AW = 570, AH = 230;
  const MX = 1030, MY = 150, MW = 760, MH = 320;
  const GX = 1078, GY = 197, CPITCH = 43.2, RPITCH = 19.2;
  const KX = 1696, KW = 78;
  const IX = 1030, IY = 490, IW = 760, IH = 400;

  const state = {
    built: false,
    active: false,
    ctx: null,
    compIdx: 0,
    seqGen: 0,
    alertHoldGen: 0,
    alerting: false,
    blackArmed: false,
    wavePausedUntil: 0,
    ringsLocked: false,
    dialStarted: false,
    resolvedCols: 0,
    scanCol: 0,
    progressStep: 0,
    keyLevel: 0,
    prob: 0,
    phase: 'idle',
    locks: [],
    ambNodes: [],
    panelRules: [],
    ringAnims: [],
    sweepAnim: null,
    convAnim: null,
    blackSegAnims: [],
    specData: [],
    targetGrid: [],
    cellState: [],
    parts: {},
  };

  function randHex(R) {
    return HEX[R.int(0, 15)] + HEX[R.int(0, 15)];
  }

  function circlePath(r) {
    return `M 0 ${-r} A ${r} ${r} 0 1 1 0 ${r} A ${r} ${r} 0 1 1 0 ${-r}`;
  }

  function arcPath(r, a0Deg, a1Deg) {
    const a0 = (a0Deg * Math.PI) / 180;
    const a1 = (a1Deg * Math.PI) / 180;
    const x0 = (r * Math.cos(a0)).toFixed(2);
    const y0 = (r * Math.sin(a0)).toFixed(2);
    const x1 = (r * Math.cos(a1)).toFixed(2);
    const y1 = (r * Math.sin(a1)).toFixed(2);
    const large = Math.abs(a1Deg - a0Deg) > 180 ? 1 : 0;
    const sweep = a1Deg > a0Deg ? 1 : 0;
    return `M ${x0} ${y0} A ${r} ${r} 0 ${large} ${sweep} ${x1} ${y1}`;
  }

  function setAnimRate(anim, rate) {
    if (!anim) return;
    try {
      if (typeof anim.updatePlaybackRate === 'function') anim.updatePlaybackRate(rate);
      else anim.playbackRate = rate;
    } catch (e) { /* cancelled */ }
  }

  function buildTargetGrid(comp, idx) {
    const r = LCARS.rng(7103 + idx * 997);
    const grid = [];
    const row0 = ['4C', '43', '41', '52', '53', '0' + (idx + 1)];
    while (row0.length < COLS) row0.push(randHex(r));
    grid.push(row0);
    const row1 = ['01', '--', 'CM', 'P-', '0' + (idx + 1), '--'];
    for (let c = 6; c < COLS; c++) row1.push(c % 3 === 0 ? '--' : randHex(r));
    grid.push(row1);
    for (let i = 0; i < 8; i++) {
      const line = (comp.lines[i] || '').padEnd((COLS - 2) * 2, '·');
      const row = ['0' + (i + 2).toString(16).toUpperCase(), '--'];
      for (let c = 0; c < COLS - 2; c++) row.push(line.slice(c * 2, c * 2 + 2));
      grid.push(row);
    }
    const row10 = ['0A', '--', 'CR', 'C6', '4·', 'OK'];
    while (row10.length < COLS) row10.push(randHex(r));
    grid.push(row10);
    const row11 = ['0B', 'FF', 'E0', '0' + (idx + 1)];
    while (row11.length < COLS) row11.push(randHex(r));
    grid.push(row11);
    return grid;
  }

  function fitText(t, maxW, str) {
    if (!t) return;
    if (str != null) t.textContent = str;
    t.fitWidth = maxW;
    LCARS.fit(t);
  }

  /* Extract references inside LCARS.panel so tone/alert restyling is clean and flat */
  function capturePanelParts(pan) {
    const F = pan.g.children[1];
    const elbowPath = F && F.children[0];
    const closeRule = F && F.children[1];
    const endCap = F && F.children[4];
    const texts = [...pan.g.querySelectorAll(':scope > text')];
    return { g: pan.g, elbowPath, closeRule, endCap, titleEl: texts[0] || null, tagEl: texts[1] || null };
  }

  function setPanelTone(pp, tone) {
    if (!pp || !pp.elbowPath) return;
    const fill = { gray: 'var(--g3)', cyan: 'var(--c2)', hot: 'var(--o3)', dim: 'var(--g2)' }[tone] || 'var(--g3)';
    const ink = tone === 'dim' ? 'var(--g5)' : '#000';
    pp.elbowPath.setAttribute('fill', fill);
    if (pp.endCap) pp.endCap.setAttribute('fill', fill);
    if (pp.titleEl) pp.titleEl.setAttribute('fill', ink);
    if (pp.tagEl) pp.tagEl.setAttribute('fill', ink);
    if (pp.closeRule) pp.closeRule.setAttribute('stroke', tone === 'hot' ? 'var(--o2)' : (state.alerting ? 'var(--o2)' : 'var(--g3)'));
  }

  /* Rect-only lock icon with three states: locked, opening, open */
  function buildLock(parent, x, y) {
    const { el, g } = LCARS;
    const G = g(parent, { class: 'cl-lock' });
    const shackle = g(G);
    const sL = el('rect', { x: x + 2.5, y: y + 1, width: 2.3, height: 8, fill: 'var(--g4)' }, shackle);
    const sT = el('rect', { x: x + 2.5, y: y + 1, width: 10, height: 2.3, fill: 'var(--g4)' }, shackle);
    const sR = el('rect', { x: x + 10.2, y: y + 1, width: 2.3, height: 8, fill: 'var(--g4)' }, shackle);
    const body = el('rect', { x, y: y + 8, width: 15, height: 11.5, fill: 'var(--g1)', stroke: 'var(--g4)', 'stroke-width': 1.1 }, G);
    const sliver = el('rect', { x: x + 1.4, y: y + 9.4, width: 2, height: 8.8, fill: 'var(--g4)' }, G);
    const keyTop = el('rect', { x: x + 6.2, y: y + 11, width: 2.8, height: 2.8, fill: '#000' }, G);
    const keySlot = el('rect', { x: x + 7, y: y + 13.8, width: 1.4, height: 3.2, fill: '#000' }, G);
    return { G, shackle, sL, sT, sR, body, sliver, keyTop, keySlot, status: 'locked' };
  }

  function setLockState(lock, status) {
    if (!lock) return;
    lock.status = status;
    const sFill = status === 'open' ? 'var(--c4)' : status === 'opening' ? 'var(--c3)' : 'var(--g4)';
    [lock.sL, lock.sT, lock.sR].forEach((r) => r.setAttribute('fill', sFill));
    if (status === 'open') {
      lock.shackle.style.transform = 'translate(2.5px, -4px)';
      lock.sR.setAttribute('height', '5.5');
      lock.body.setAttribute('fill', 'var(--c0)');
      lock.body.setAttribute('stroke', 'var(--c4)');
      lock.sliver.setAttribute('fill', 'var(--c4)');
      lock.keyTop.setAttribute('fill', 'var(--c4)');
      lock.keySlot.setAttribute('fill', 'var(--c3)');
    } else if (status === 'opening') {
      lock.shackle.style.transform = 'translate(0px, -2.5px)';
      lock.sR.setAttribute('height', '7');
      lock.body.setAttribute('fill', 'var(--c0)');
      lock.body.setAttribute('stroke', 'var(--c3)');
      lock.sliver.setAttribute('fill', 'var(--c3)');
      lock.keyTop.setAttribute('fill', 'var(--c4)');
      lock.keySlot.setAttribute('fill', 'var(--c3)');
    } else {
      lock.shackle.style.transform = 'translate(0px, 0px)';
      lock.sR.setAttribute('height', '8');
      lock.body.setAttribute('fill', 'var(--g1)');
      lock.body.setAttribute('stroke', 'var(--g4)');
      lock.sliver.setAttribute('fill', 'var(--g4)');
      lock.keyTop.setAttribute('fill', '#000');
      lock.keySlot.setAttribute('fill', '#000');
    }
  }

  function setKeySpace(level) {
    const P = state.parts;
    if (!P.keySegs) return;
    const clamped = Math.max(0, Math.min(1, level));
    state.keyLevel = clamped;
    const lit = Math.round(clamped * KEY_SEGS);
    const done = state.phase === 'complete';
    for (let i = 0; i < KEY_SEGS; i++) {
      const seg = P.keySegs[i];
      if (i < lit) {
        const isHead = !done && i >= Math.max(0, lit - 2);
        seg.setAttribute('fill', isHead ? 'var(--c4)' : i > lit - 6 ? 'var(--c3)' : i % 5 === 0 ? 'var(--c3)' : 'var(--c2)');
      } else {
        seg.setAttribute('fill', 'var(--g2)');
      }
    }
    const pct = Math.round(clamped * 100) + '%';
    P.keyPct.textContent = pct;
    if (P.heroKeyTxt) P.heroKeyTxt.textContent = 'KEY SPACE ' + pct;
  }

  function setProbability(val, skipArc) {
    const P = state.parts;
    if (!P.probVal) return;
    state.prob = Math.max(0, Math.min(100, val));
    P.probVal.textContent = state.prob >= 99.95 ? '99.9%' : state.prob.toFixed(1).padStart(4, '0') + '%';
    P.probFine.textContent = state.prob.toFixed(3).padStart(6, '0') + ' %';
    const col = state.alerting ? 'var(--o3)' : 'var(--c4)';
    P.probVal.setAttribute('fill', col);
    if (!skipArc && P.convArc && !state.convAnim) {
      const off = Math.max(0, 100 - state.prob);
      P.convArc.style.strokeDashoffset = off.toFixed(2);
      P.convArc.setAttribute('stroke', state.alerting ? 'var(--o2)' : 'var(--c3)');
    }
  }

  function setRingLockPips(lockedCount) {
    const P = state.parts;
    if (!P.ringPips) return;
    P.ringPips.forEach((pip, i) => {
      const locked = i < lockedCount;
      pip.setAttribute('fill', locked ? 'var(--c4)' : (state.alerting ? 'var(--o2)' : 'var(--c2)'));
    });
    if (P.heroSyncTxt) {
      P.heroSyncTxt.textContent = lockedCount >= 5 ? 'ALL RINGS LOCKED' : lockedCount > 0 ? `LOCKING ${lockedCount} OF 5` : 'SYNC NOMINAL';
      P.heroSyncTxt.setAttribute('fill', lockedCount >= 5 ? 'var(--c4)' : 'var(--c3)');
    }
  }

  /* Lock rings one after another with 300 ms stagger, then release */
  function lockRingsSequence(gen) {
    const sc = state.ctx && state.ctx.sc;
    const M = LCARS.motion;
    const P = state.parts;
    if (!sc || !P.rings) return;
    state.ringsLocked = true;
    P.rings.forEach((ring, i) => {
      sc.after(i * 300, () => {
        if (gen !== state.seqGen || !state.active) return;
        setAnimRate(state.ringAnims[i], 0);
        setRingLockPips(i + 1);
        M.ignite(ring.g, { flare: 2.1, ms: 460, sc });
      });
    });
    /* Hold locked briefly, then release one after another */
    sc.after(5200, () => {
      if (gen !== state.seqGen || !state.active) return;
      releaseRingsSequence(gen);
    });
  }

  function releaseRingsSequence(gen) {
    const sc = state.ctx && state.ctx.sc;
    const P = state.parts;
    if (!sc || !P.rings) return;
    state.ringsLocked = false;
    P.rings.forEach((ring, i) => {
      sc.after(i * 220, () => {
        if (gen !== state.seqGen || !state.active) return;
        if (performance.now() >= state.wavePausedUntil) setAnimRate(state.ringAnims[i], 1);
        if (i === P.rings.length - 1) setRingLockPips(0);
      });
    });
  }

  function moveScanBracket(col) {
    const P = state.parts;
    if (!P.scanBracket) return;
    state.scanCol = ((col % COLS) + COLS) % COLS;
    const dx = state.scanCol * CPITCH;
    P.scanBracket.style.transform = `translateX(${dx.toFixed(1)}px)`;
    P.scanColTxt.textContent = 'C' + String(state.scanCol).padStart(2, '0');
    const ptr = 'FRAME ' + (state.scanCol * 16 + state.compIdx).toString(16).toUpperCase().padStart(3, '0');
    P.wavePtrTxt.textContent = ptr;
    if (P.heroPtrTxt) P.heroPtrTxt.textContent = ptr;
  }

  function paintCell(r, c, txt, mode) {
    const cell = state.parts.cells[r][c];
    cell.t.textContent = txt;
    state.cellState[r][c] = mode;
    if (mode === 'resolved') {
      const isHdr = r <= 1 || r >= 10 || c <= 1;
      cell.t.setAttribute('fill', isHdr ? 'var(--c3)' : 'var(--c4)');
      cell.bg.setAttribute('fill', isHdr ? 'var(--c0)' : 'var(--c0)');
      cell.bg.style.opacity = isHdr ? '0.32' : '0.45';
      cell.bar.setAttribute('fill', isHdr ? 'var(--c2)' : 'var(--c3)');
      cell.bar.style.opacity = isHdr ? '0.55' : '0.85';
    } else if (mode === 'front') {
      cell.t.setAttribute('fill', 'var(--c4)');
      cell.bg.setAttribute('fill', 'var(--c1)');
      cell.bg.style.opacity = '0.48';
      cell.bar.setAttribute('fill', 'var(--c4)');
      cell.bar.style.opacity = '1';
    } else {
      cell.t.setAttribute('fill', c % 3 === 0 ? 'var(--g5)' : 'var(--g4)');
      cell.bg.setAttribute('fill', 'var(--g1)');
      cell.bg.style.opacity = '0.28';
      cell.bar.setAttribute('fill', 'var(--g2)');
      cell.bar.style.opacity = '0.35';
    }
  }

  function resolveUpToCol(targetCol) {
    const R = LCARS.R;
    state.resolvedCols = Math.max(0, Math.min(COLS, targetCol));
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (c < state.resolvedCols) {
          paintCell(r, c, state.targetGrid[r][c], 'resolved');
        } else if (c === state.resolvedCols && state.resolvedCols < COLS) {
          paintCell(r, c, randHex(R), 'front');
        } else if (state.cellState[r][c] !== 'noise') {
          paintCell(r, c, randHex(R), 'noise');
        }
      }
    }
    const ent = Math.max(1.08, 7.96 - (state.resolvedCols / COLS) * 6.84);
    const entStr = 'ENTROPY ' + ent.toFixed(2) + ' BIT';
    state.parts.entropyTxt.textContent = entStr;
    if (state.parts.heroEntTxt) state.parts.heroEntTxt.textContent = entStr;
    state.parts.colPips.forEach((p, idx) => {
      p.setAttribute('fill', idx < state.resolvedCols ? 'var(--c3)' : idx === state.resolvedCols ? 'var(--c4)' : 'var(--g3)');
    });
    moveScanBracket(Math.min(COLS - 1, state.resolvedCols));
  }

  function rescrambleMatrix() {
    if (!state.built) return;
    const R = LCARS.R;
    const keep = state.phase === 'complete' ? 0 : Math.max(0, state.resolvedCols - R.int(3, 6));
    state.resolvedCols = keep;
    for (let r = 0; r < ROWS; r++) {
      for (let c = keep; c < COLS; c++) {
        paintCell(r, c, randHex(R), c === keep ? 'front' : 'noise');
      }
    }
    state.parts.colPips.forEach((p, idx) => {
      p.setAttribute('fill', idx < keep ? 'var(--c3)' : idx === keep ? 'var(--c4)' : 'var(--g3)');
    });
    moveScanBracket(Math.min(COLS - 1, keep));
    if (state.phase === 'complete') {
      setProbability(Math.max(22.5, state.prob - R.range(18, 34)));
      setKeySpace(Math.max(0.25, state.keyLevel - R.range(0.18, 0.35)));
      const ctx = state.ctx;
      if (ctx && ctx.sc && state.active) {
        const gen = state.seqGen;
        const steps = [];
        for (let c = 1; c <= COLS; c++) {
          steps.push([R.int(160, 320), () => {
            if (gen !== state.seqGen || !state.active) return;
            if (performance.now() < state.wavePausedUntil) return;
            resolveUpToCol(c);
            setProbability(24 + (c / COLS) * (COMPARTMENTS[state.compIdx].probTarget - 24));
            setKeySpace(0.3 + (c / COLS) * 0.7);
          }]);
        }
        ctx.sc.chain(steps);
      }
    }
    LCARS.core.flick(state.parts.heroVaultName, 1);
  }

  function setBlackAlert(armed, flickIt) {
    const P = state.parts;
    if (!P.alertPanelParts) return;
    state.blackArmed = !!armed;
    setPanelTone(P.alertPanelParts, armed ? 'hot' : 'dim');
    P.blackState.textContent = armed ? 'ARMED' : 'STANDBY';
    P.blackState.setAttribute('fill', armed ? 'var(--o2)' : 'var(--g5)');
    P.blackLbl.setAttribute('fill', armed ? 'var(--o4)' : 'var(--g4)');
    P.blackRule.setAttribute('stroke', armed ? 'var(--o2)' : 'var(--g2)');
    P.blackModeTag.textContent = armed ? 'LOCKOUT ACTIVE' : 'AUTO-MONITOR';
    P.blackModeTag.setAttribute('fill', armed ? 'var(--o3)' : 'var(--g4)');
    P.blackSegs.forEach((seg, i) => {
      seg.setAttribute('fill', armed ? (i % 2 === 0 ? 'var(--o1)' : 'var(--o3)') : (i % 2 === 0 ? 'var(--c2)' : 'var(--g3)'));
    });
    P.blackBtn.setAttribute('aria-pressed', String(armed));
    if (flickIt !== false) LCARS.core.flick(P.blackState, 2);
  }

  function toggleBlackAlert() {
    if (!state.built) return;
    setBlackAlert(!state.blackArmed, true);
  }

  function flashRandomLock() {
    if (!state.built || !state.locks.length) return;
    const idx = LCARS.R.int(0, state.locks.length - 1);
    const lock = state.locks[idx];
    const prev = lock.status;
    LCARS.core.flick(lock.G, 3);
    if (prev === 'locked') {
      setLockState(lock, 'opening');
      const sc = state.ctx && state.ctx.sc;
      if (sc) sc.after(900, () => {
        if (state.active && idx !== state.compIdx && lock.status === 'opening') setLockState(lock, 'locked');
      });
    }
  }

  function setProgressStep(step, complete) {
    const P = state.parts;
    state.progressStep = step;
    for (let i = 0; i < PROG_STEPS; i++) {
      const seg = P.progSegs[i];
      if (complete) {
        seg.setAttribute('fill', i % 4 === 3 ? 'var(--c4)' : 'var(--c3)');
      } else if (i < step) {
        seg.setAttribute('fill', 'var(--o4)');
      } else {
        seg.setAttribute('fill', 'var(--g2)');
      }
    }
    P.progStepTxt.textContent = 'STEP ' + String(step).padStart(2, '0') + ' OF ' + PROG_STEPS;
    P.progCycleTxt.textContent = 'CYCLES ' + String(step * 412 + state.compIdx * 37).padStart(5, '0');
  }

  function resetRightPanels() {
    const P = state.parts, core = LCARS.core;
    LCARS.amb.remove(P.inProgLabel, 'opacity');
    P.inProgLabel.style.opacity = '';
    P.inProgLabel.textContent = 'IN PROGRESS';
    P.inProgLabel.setAttribute('fill', 'var(--o4)');
    setProgressStep(0, false);

    core.prepare([P.catPanel, P.clrPanel, P.progPanel, P.compPanel], { dx: 34 });
    core.prepare([P.sideSpine], { dy: -26 });
    core.prepare([P.footerSlide], { dy: -64 });
  }

  function updateCompartmentCards(activeIdx) {
    state.parts.cards.forEach((card, i) => {
      const on = i === activeIdx;
      card.setAttribute('aria-pressed', String(on));
      card.bg.setAttribute('fill', on ? 'var(--c0)' : 'transparent');
      card.bg.style.opacity = on ? '0.45' : '1';
      card.topRule.setAttribute('fill', on ? (state.alerting ? 'var(--o2)' : 'var(--c3)') : (state.alerting ? 'var(--o2)' : 'var(--g2)'));
      card.accent.setAttribute('fill', on ? (state.alerting ? 'var(--o3)' : 'var(--c4)') : (state.locks[i].status === 'open' ? 'var(--c3)' : 'var(--g3)'));
      card.nameTxt.setAttribute('fill', on ? 'var(--c4)' : 'var(--g5)');
      card.stub.setAttribute('stroke', on ? (state.alerting ? 'var(--o3)' : 'var(--c3)') : (state.locks[i].status === 'open' ? 'var(--c2)' : 'var(--g2)'));
    });
  }

  function drawSpectralChart() {
    const P = state.parts;
    if (!P.specBars || !state.specData.length) return;
    const pts = [];
    const baseY = 816;
    for (let i = 0; i < SPEC_BARS; i++) {
      const h = state.specData[i];
      const bar = P.specBars[i];
      bar.setAttribute('y', String(baseY - h));
      bar.setAttribute('height', String(h));
      bar.setAttribute('fill', state.alerting ? (i > 18 ? 'var(--o2)' : 'var(--o3)') : (h > 54 ? 'var(--c3)' : 'var(--c2)'));
      pts.push(`${(774.5 + i * 8.8).toFixed(1)},${(baseY - h - 2).toFixed(1)}`);
    }
    P.specLine.setAttribute('points', pts.join(' '));
    P.specLine.setAttribute('stroke', state.alerting ? 'var(--o3)' : 'var(--c3)');
  }

  function stepSpectralChart() {
    const R = LCARS.R;
    const scale = state.phase === 'complete' ? 0.45 : 1 - (state.resolvedCols / COLS) * 0.42;
    const prev = state.specData.length ? state.specData[state.specData.length - 1] : 42;
    const next = Math.round(Math.max(10, Math.min(86, prev * 0.45 + R.range(12, 86) * 0.55 * scale + (R.chance(0.18) ? 16 : 0))));
    state.specData.shift();
    state.specData.push(next);
    drawSpectralChart();
  }

  /* Run the ~100-second scripted decryption timeline for compartment idx via ctx.sc.chain */
  function startCompartment(idx, opts) {
    if (!state.built || !state.active || !state.ctx || !state.ctx.sc) return;
    const sc = state.ctx.sc;
    const core = LCARS.core;
    const R = LCARS.R;
    const P = state.parts;
    const fromOpening = !!(opts && opts.fromOpening);

    const gen = ++state.seqGen;
    state.compIdx = ((idx % COMPARTMENTS.length) + COMPARTMENTS.length) % COMPARTMENTS.length;
    const comp = COMPARTMENTS[state.compIdx];
    state.phase = 'decrypting';
    state.targetGrid = buildTargetGrid(comp, state.compIdx);

    if (state.ringsLocked) releaseRingsSequence(gen);

    /* Update locks: previous active lock settles, current opens */
    state.locks.forEach((lk, i) => {
      if (i === state.compIdx) setLockState(lk, 'opening');
      else if (lk.status === 'opening') setLockState(lk, 'locked');
    });
    updateCompartmentCards(state.compIdx);

    /* Populate headers and panel data */
    fitText(P.heroVaultName, 155, comp.name);
    if (!fromOpening) core.flick(P.heroVaultName, 3);
    fitText(P.heroVaultMeta, 138, `NODE ${comp.code} · ${comp.cipher}`);
    if (P.heroPanelParts.tagEl) P.heroPanelParts.tagEl.textContent = `NODE ${comp.code}`;
    if (P.matrixPanelParts.tagEl) P.matrixPanelParts.tagEl.textContent = `${comp.code} · 12X14 LATTICE`;

    fitText(P.catVal1, 215, comp.cat);
    fitText(P.catVal2, 215, comp.domain);
    fitText(P.catVal3, 215, `${comp.code} · ${comp.cipher}`);
    if (P.catNode) fitText(P.catNode, 215, `NODE ${comp.code} · ACTIVE`);

    fitText(P.clrVal1, 200, comp.level);
    fitText(P.clrVal2, 210, comp.auth);
    fitText(P.clrVal3, 220, 'BIOMETRIC HASH PENDING');
    if (P.clrBufState) fitText(P.clrBufState, 210, 'SECURE STANDBY');
    const rankNum = parseInt(comp.level.slice(-1), 10) || 4;
    P.clrRankPips.forEach((pip, k) => {
      pip.setAttribute('fill', k < rankNum * 2 ? (k >= 6 ? 'var(--c4)' : 'var(--c3)') : 'var(--g2)');
    });

    fitText(P.compCrc, 336, `CRC-64 ${randHex(R)}${randHex(R)}-${randHex(R)}${randHex(R)} · VERIFIED`);
    fitText(P.footerResult, 336, comp.result);
    fitText(P.footerCode, 336, `NODE ${comp.code} · ${comp.level} · VERIFIED`);

    /* Scramble matrix & reset gauges + right stack (skip immediate grid overwrite during opening rolling wave) */
    if (!fromOpening) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) paintCell(r, c, randHex(R), c === 0 ? 'front' : 'noise');
      }
      state.resolvedCols = 0;
      moveScanBracket(0);
      setKeySpace(0.06);
      setProbability(4.12);
    } else {
      setKeySpace(0.08);
    }
    resetRightPanels();

    /* Uneven ~100-second timeline.
       When triggered from enter() opening (t=3.0 s), the first four info panels arrive during 3.6..7.8 s
       so the opening shows the full info stack coming online, then steps 2..24 run across ~76 s. */
    const dCat  = fromOpening ? 750  : 2400;
    const dW1   = fromOpening ? 1150 : 5400;
    const dClr  = fromOpening ? 800  : 6200;
    const dW2   = fromOpening ? 600  : 4600;
    const dSpn  = fromOpening ? 650  : 5400;
    const dProg = fromOpening ? 850  : 3600;

    const stepDelays = fromOpening
      ? [2400, 3400, 2700, 3900, 2200, 3600, 2900, 4100, 2500, 3300, 2300, 3800, 2800, 3500, 2100, 3400, 3100, 3900, 2600, 3200, 2700, 3700, 2900]
      : [1800, 2600, 1900, 3100, 1500, 2900, 2100, 3500, 1700, 2700, 1600, 3200, 2200, 2800, 1400, 2600, 2400, 3300, 1800, 2500, 1900, 3000, 2100];

    const timeline = [
      /* Panel 1 — INFO CATEGORY */
      [dCat, () => {
        if (gen !== state.seqGen || !state.active) return;
        core.release(P.catPanel);
        core.flick(P.catPanelParts.titleEl, 2);
        setKeySpace(0.14);
        if (!fromOpening) setProbability(11.4);
      }],
      /* Wave 1 */
      [dW1, () => {
        if (gen !== state.seqGen || !state.active) return;
        if (!fromOpening) {
          resolveUpToCol(2);
          setProbability(18.6);
        }
        setKeySpace(0.20);
      }],
      /* Panel 2 — INFO CLEARANCE */
      [dClr, () => {
        if (gen !== state.seqGen || !state.active) return;
        core.release(P.clrPanel);
        core.flick(P.clrPanelParts.titleEl, 2);
        fitText(P.clrVal3, 220, 'BIOMETRIC HASH VERIFIED');
        setKeySpace(0.26);
        if (!fromOpening) setProbability(26.2);
      }],
      /* Wave 2 */
      [dW2, () => {
        if (gen !== state.seqGen || !state.active) return;
        resolveUpToCol(4);
        setKeySpace(0.31);
        setProbability(33.4);
      }],
      /* Step 3 — Left side spine */
      [dSpn, () => {
        if (gen !== state.seqGen || !state.active) return;
        core.release(P.sideSpine);
        core.flick(P.sideSpine, 1);
        setKeySpace(0.36);
        setProbability(38.8);
      }],
      /* Panel 4 — IN PROGRESS with blinking label + step 1/24 */
      [dProg, () => {
        if (gen !== state.seqGen || !state.active) return;
        core.release(P.progPanel);
        core.ambient.blink([P.inProgLabel], [1.1, 1.5]);
        setProgressStep(1, false);
        setKeySpace(0.40);
        setProbability(42.5);
      }],
    ];

    /* Steps 2..24 */
    for (let s = 2; s <= PROG_STEPS; s++) {
      const d = stepDelays[s - 2];
      timeline.push([d, () => {
        if (gen !== state.seqGen || !state.active) return;
        setProgressStep(s, false);
        const frac = s / PROG_STEPS;
        const targetCol = Math.min(COLS - 1, 4 + Math.floor(frac * (COLS - 4)));
        if (performance.now() >= state.wavePausedUntil && targetCol > state.resolvedCols) {
          resolveUpToCol(targetCol);
        }
        setKeySpace(0.38 + frac * 0.59);
        const pVal = 40 + (comp.probTarget - 40) * (1 - Math.pow(1 - frac, 1.65));
        setProbability(pVal);
      }]);
    }

    /* Panel 5 — COMPLETE (rings lock sequentially, bar turns cyan, 14-step glitch, lock opens) */
    timeline.push([3800, () => {
      if (gen !== state.seqGen || !state.active) return;
      state.phase = 'complete';
      resolveUpToCol(COLS);
      setKeySpace(1);
      setProbability(comp.probTarget);
      setProgressStep(PROG_STEPS, true);

      LCARS.amb.remove(P.inProgLabel, 'opacity');
      P.inProgLabel.style.opacity = '1';
      P.inProgLabel.textContent = 'KEYSTREAM LOCKED';
      P.inProgLabel.setAttribute('fill', 'var(--c3)');

      setLockState(state.locks[state.compIdx], 'open');
      P.cards[state.compIdx].accent.setAttribute('fill', 'var(--c4)');
      P.cards[state.compIdx].stub.setAttribute('stroke', 'var(--c3)');

      core.release(P.compPanel);
      core.flick(P.compLabel, 3);
      P.compDots.forEach((dot) => dot.setAttribute('fill', 'var(--c4)'));
      if (P.clrBufState) fitText(P.clrBufState, 210, 'ROUTED TO BUFFER');

      /* Rings lock one after another when compartment opens, then release */
      lockRingsSequence(gen);
    }]);

    /* Second 14-step glitch pulse on COMPLETE */
    timeline.push([1400, () => {
      if (gen !== state.seqGen || !state.active) return;
      core.flick(P.compLabel, 3);
    }]);

    /* Panel 6 — Footer slides in from top with result line */
    timeline.push([9400, () => {
      if (gen !== state.seqGen || !state.active) return;
      core.release(P.footerSlide);
      core.flick(P.footerResult, 1);
      /* Idle 20-40 s with ambient flicker, then start next compartment */
      sc.after(R.range(20000, 40000), () => {
        if (gen !== state.seqGen || !state.active) return;
        startCompartment((state.compIdx + 1) % COMPARTMENTS.length);
      });
    }]);

    sc.chain(timeline);
  }

  /* Opening matrix decryption wave (3.0 s to 8.0 s): row-by-row ghost -> random flip -> hex settle */
  function runOpeningMatrixWave(sc, gen) {
    const M = LCARS.motion;
    const R = LCARS.R;
    const P = state.parts;

    /* Prepare target grid for initial compartment */
    const comp = COMPARTMENTS[state.compIdx];
    state.targetGrid = buildTargetGrid(comp, state.compIdx);

    for (let r = 0; r < ROWS; r++) {
      const rowStart = r * 150;
      const rowG = P.rowGroups[r];

      /* Release ghosted row into rolling left-to-right 600 ms wave (7 batches of 2 columns, 85 ms each) */
      sc.after(rowStart, () => {
        if (gen !== state.seqGen || !state.active) return;
        rowG.style.opacity = '';
        rowG.style.filter = '';
        for (let b = 0; b < 7; b++) {
          const c0 = b * 2;
          sc.after(b * 85, () => {
            if (gen !== state.seqGen || !state.active) return;
            for (let c = c0; c < Math.min(COLS, c0 + 2); c++) {
              paintCell(r, c, randHex(R), 'front');
            }
          });
          sc.after(b * 85 + 80, () => {
            if (gen !== state.seqGen || !state.active) return;
            for (let c = c0; c < Math.min(COLS, c0 + 2); c++) {
              const mode = c < 3 ? 'resolved' : 'noise';
              const val = mode === 'resolved' ? state.targetGrid[r][c] : randHex(R);
              paintCell(r, c, val, mode);
            }
          });
        }
        sc.after(600, () => {
          if (gen !== state.seqGen || !state.active) return;
          M.ignite(rowG, { flare: 1.85, ms: 420, sc });
        });
      });
    }
  }

  function applyAlertStyle(on) {
    if (!state.built) return;
    const P = state.parts;
    const ruleCol = on ? 'var(--o2)' : 'var(--g3)';
    state.panelRules.forEach((n) => n.setAttribute('stroke', ruleCol));
    if (P.heroAzimuth) P.heroAzimuth.setAttribute('stroke', on ? 'var(--o2)' : 'var(--g3)');
    if (P.centerRing) P.centerRing.setAttribute('stroke', on ? 'var(--o2)' : 'var(--c3)');
    if (P.convArc) P.convArc.setAttribute('stroke', on ? 'var(--o2)' : 'var(--c4)');
    if (P.sideSpineRail) P.sideSpineRail.setAttribute('fill', on ? 'var(--o2)' : 'var(--c2)');
    if (P.cards) {
      P.cards.forEach((card, i) => {
        const sel = i === state.compIdx;
        card.topRule.setAttribute('fill', on ? 'var(--o2)' : (sel ? 'var(--c3)' : 'var(--g2)'));
      });
    }
    setProbability(state.prob, true);
    drawSpectralChart();
  }

  function startBlackChasers(sc) {
    const M = LCARS.motion;
    const P = state.parts;
    state.blackSegAnims.forEach((a) => { try { a && a.cancel(); } catch (e) { /* gone */ } });
    state.blackSegAnims = P.blackSegs.map((seg, i) =>
      M.pulse(seg, { from: 0.22, to: 1, period: 1.8, ease: 'steps(4)', delay: -i * 340, sc })
    );
  }

  function registerAmbient() {
    const P = state.parts;
    const core = LCARS.core;
    clearAmbient();

    const lightGroups = [P.leftLights, P.catLights, P.blackLights, P.footerLights];
    const allDots = lightGroups.flatMap((grp) => (grp ? [...grp.children] : []));
    core.ambient.lights(allDots, [13, 42]);
    state.ambNodes.push(...allDots);

    if (P.keySlivers) {
      core.ambient.lights(P.keySlivers, [4.7, 17]);
      state.ambNodes.push(...P.keySlivers);
    }
    if (P.dashBars) {
      core.ambient.dashbar(P.dashBars, [7, 29]);
      state.ambNodes.push(...P.dashBars);
    }
  }

  function clearAmbient() {
    state.ambNodes.forEach((n) => {
      LCARS.amb.remove(n, 'opacity');
      LCARS.amb.remove(n, 'transform');
    });
    state.ambNodes = [];
    if (state.parts.inProgLabel) LCARS.amb.remove(state.parts.inProgLabel, 'opacity');
  }

  const mod = {
    id: 'classified',
    label: 'Classified',
    title: 'Classified Data',
    frame: 'standard',

    build(layer) {
      const { el, g, block, panel, pill, text, lights, rrect, sector, polar, R } = LCARS;
      const P = state.parts;
      state.locks = [];
      state.panelRules = [];

      /* ================================================================
         1. LEFT STRIP: OPEN COLUMN COMPARTMENTS (x 231..413, y 170..854)
         ================================================================ */
      P.leftHeader = g(layer);
      pill(P.leftHeader, LX, 170, 142, 22, { label: 'COMPARTMENTS', fill: 'var(--g2)', color: 'var(--g5)', size: 13.5, align: 'middle' });
      text(P.leftHeader, LX + LW - 2, 186, '09', { anchor: 'end', fill: 'var(--c3)', size: 13.5, weight: 600 });
      el('line', { x1: LX, y1: 197, x2: LX + LW, y2: 197, stroke: 'var(--g3)', 'stroke-width': 1.0 }, P.leftHeader);
      el('line', { x1: LX + 1, y1: 197, x2: LX + 1, y2: 778, stroke: 'var(--g3)', 'stroke-width': 1.2 }, P.leftHeader);

      /* Vertical bus rail in gutter toward hero dial */
      P.busRail = g(layer);
      el('line', { x1: 425, y1: 226, x2: 425, y2: 752, stroke: 'var(--g2)', 'stroke-width': 2.0 }, P.busRail);
      el('line', { x1: 425, y1: 410, x2: 438, y2: 410, stroke: 'var(--c2)', 'stroke-width': 2.4 }, P.busRail);

      /* 9 open compartment rows (y: 202..778, pitch 64) */
      P.cards = [];
      COMPARTMENTS.forEach((comp, i) => {
        const y = 202 + i * 64;
        const card = g(layer, {
          class: 'blk btn',
          'data-id': 'cl:comp:' + i,
          role: 'button',
          tabindex: '0',
          'aria-label': `${comp.code} ${comp.name}, clearance ${comp.level}`,
        });
        const bg = el('rect', { x: LX + 4, y: y + 2, width: LW - 4, height: 52, fill: 'transparent' }, card);
        const topRule = el('rect', { x: LX + 8, y: y + 58, width: LW - 8, height: 0.9, fill: 'var(--g2)', opacity: i < COMPARTMENTS.length - 1 ? 0.65 : 0 }, card);
        const accent = el('rect', { x: LX, y: y + 6, width: 3.5, height: 44, fill: 'var(--g3)' }, card);

        const lock = buildLock(card, LX + 10, y + 18);
        state.locks.push(lock);

        text(card, LX + 31, y + 20, comp.code, { fill: 'var(--g4)', size: 12.5, weight: 500, ls: '.04em' });
        const lvlTxt = text(card, LX + LW - 4, y + 20, comp.level, { anchor: 'end', fill: 'var(--c3)', size: 12.5, weight: 600, ls: '.03em' });
        fitText(lvlTxt, 74, comp.level);

        const nameTxt = text(card, LX + 31, y + 43, comp.name, { fill: 'var(--g5)', size: 15, weight: 600, ls: '.02em' });
        fitText(nameTxt, 146, comp.name);

        const stub = el('line', { x1: LX + LW + 2, y1: y + 28, x2: 425, y2: y + 28, stroke: 'var(--g2)', 'stroke-width': 1.2 }, card);

        card.bg = bg;
        card.topRule = topRule;
        card.accent = accent;
        card.nameTxt = nameTxt;
        card.stub = stub;
        P.cards.push(card);
      });

      /* Left footer controls (y 786..852, strictly <= 858) */
      P.leftFooter = g(layer);
      el('rect', { x: LX, y: 786, width: LW, height: 1, fill: 'var(--g3)' }, P.leftFooter);
      P.leftLights = lights(P.leftFooter, LX + 4, 801, 12, { fill: 'var(--g5)', pitch: 14, r: 2.6 });
      P.btnNext = block(P.leftFooter, LX, 816, 88, 36, {
        label: 'NEXT', size: 15, btn: true, id: 'cl:next', fill: 'var(--c1)', color: 'var(--c4)', dot: 'var(--c3)',
      });
      P.btnScramble = block(P.leftFooter, LX + 94, 816, 88, 36, {
        label: 'SCRAMBLE', size: 15, btn: true, id: 'cl:scramble', fill: 'var(--g3)', color: '#000', dot: true,
      });

      /* ================================================================
         2. HERO: CIPHER LATTICE DIAL (x 440..1010, y 150..640)
         ================================================================ */
      P.heroWrap = g(layer);
      const heroPan = panel(P.heroWrap, HX, HY, HW, HH, {
        title: 'CIPHER LATTICE', tag: 'NODE CMP-01', corner: 'tl', tone: 'gray', bar: 28, stem: 12, R: 24, r: 10,
      });
      P.heroPanelParts = capturePanelParts(heroPan);
      if (P.heroPanelParts.closeRule) state.panelRules.push(P.heroPanelParts.closeRule);

      const hContent = g(heroPan.g);
      const dialOrigin = g(hContent, { transform: `translate(${DIAL_CX} ${DIAL_CY})` });

      /* Static precision reticle & azimuth frame */
      const reticle = g(dialOrigin);
      el('line', { x1: -222, y1: 0, x2: -68, y2: 0, stroke: 'var(--g2)', 'stroke-width': 0.8 }, reticle);
      el('line', { x1: 68, y1: 0, x2: 222, y2: 0, stroke: 'var(--g2)', 'stroke-width': 0.8 }, reticle);
      el('line', { x1: 0, y1: -222, x2: 0, y2: -68, stroke: 'var(--g2)', 'stroke-width': 0.8 }, reticle);
      el('line', { x1: 0, y1: 68, x2: 0, y2: 222, stroke: 'var(--g2)', 'stroke-width': 0.8 }, reticle);
      [-45, 45, 135, 225].forEach((deg) => {
        const rad = (deg * Math.PI) / 180;
        const [x0, y0] = polar(0, 0, 70, rad);
        const [x1, y1] = polar(0, 0, 212, rad);
        el('line', { x1: x0.toFixed(1), y1: y0.toFixed(1), x2: x1.toFixed(1), y2: y1.toFixed(1), stroke: 'var(--g1)', 'stroke-width': 0.8 }, reticle);
      });

      /* Outer fixed azimuth calibration ring (r = 214, diameter 428; ticks to 220 -> diameter 440) */
      P.heroAzimuth = el('circle', { r: 214, fill: 'none', stroke: 'var(--g3)', 'stroke-width': 1.2 }, reticle);
      for (let i = 0; i < 72; i++) {
        const deg = i * 5;
        const rad = ((deg - 90) * Math.PI) / 180;
        const maj = i % 6 === 0;
        const mid = i % 3 === 0;
        const r0 = 214;
        const r1 = maj ? 221 : mid ? 218.5 : 216.8;
        const [x0, y0] = polar(0, 0, r0, rad);
        const [x1, y1] = polar(0, 0, r1, rad);
        el('line', {
          x1: x0.toFixed(1), y1: y0.toFixed(1), x2: x1.toFixed(1), y2: y1.toFixed(1),
          stroke: maj ? 'var(--c3)' : 'var(--g3)', 'stroke-width': maj ? 1.4 : 0.8,
        }, reticle);
        if (maj && deg % 90 !== 0) {
          const [lx, ly] = polar(0, 0, 228, rad);
          text(reticle, lx.toFixed(1), (ly + 3).toFixed(1), String(deg).padStart(3, '0'), {
            anchor: 'middle', fill: 'var(--g4)', size: 9, weight: 500,
          });
        }
      }
      /* Four cardinal index chevrons */
      [0, 90, 180, 270].forEach((deg) => {
        const cg = g(reticle, { transform: `rotate(${deg})` });
        el('polygon', { points: '-4,-222 4,-222 0,-215', fill: deg === 0 ? 'var(--c4)' : 'var(--c3)' }, cg);
      });

      /* Five concentric rotating rings */
      const ringRng = LCARS.rng(314159);
      P.rings = RING_SPECS.map((spec, idx) => {
        const rg = g(dialOrigin, { class: `cl-ring cl-ring-${idx}` });
        /* Invisible symmetric bounding circle keeps fill-box dead-centred at (0,0) */
        el('circle', { r: spec.outer + 6, fill: 'none' }, rg);

        const drawPaths = [];
        /* Main ring stroke-drawn path */
        const mainP = el('path', {
          d: circlePath(spec.r), fill: 'none', stroke: spec.col, 'stroke-width': spec.sw, opacity: 0.9,
        }, rg);
        drawPaths.push(mainP);

        /* Inner/outer structural datum arcs for visual weight hierarchy */
        const segCount = idx % 2 === 0 ? 3 : 4;
        const span = 360 / segCount;
        for (let s = 0; s < segCount; s++) {
          const a0 = s * span + 10;
          const a1 = s * span + span - 24;
          const ap = el('path', {
            d: arcPath(idx % 2 === 0 ? spec.inner : spec.outer - 1, a0, a1),
            fill: 'none', stroke: idx === 2 || idx === 4 ? 'var(--c2)' : 'var(--g3)', 'stroke-width': idx % 2 === 0 ? 1.0 : 1.6,
          }, rg);
          drawPaths.push(ap);
        }

        /* Tick marks & hex glyphs grouped clockwise around the ring for rolling powerOn */
        const nodes = [];
        for (let k = 0; k < spec.count; k++) {
          const deg = (k * 360) / spec.count;
          const ng = g(rg, { transform: `rotate(${deg.toFixed(2)})` });
          const isMaj = k % 2 === 0;
          /* Primary tick */
          el('line', {
            x1: 0, y1: -spec.inner, x2: 0, y2: -(spec.r + (isMaj ? 6.5 : 3.5)),
            stroke: isMaj ? spec.glyphCol : 'var(--g3)', 'stroke-width': isMaj ? 1.3 : 0.8,
          }, ng);
          /* Sub-ticks between major stations */
          const subDeg = 360 / spec.count / 3;
          for (let st = 1; st <= 2; st++) {
            const sg = g(ng, { transform: `rotate(${(subDeg * st).toFixed(2)})` });
            el('line', { x1: 0, y1: -(spec.r - 2.5), x2: 0, y2: -(spec.r + 2.2), stroke: 'var(--g3)', 'stroke-width': 0.7 }, sg);
          }
          /* Hex glyph */
          const showGlyph = idx >= 1 || isMaj;
          if (showGlyph) {
            const hexStr = idx === 4 && k % 3 === 0 ? String(k * 15).padStart(3, '0') : randHex(ringRng);
            text(ng, 0, -(spec.r + 8.5), hexStr, {
              anchor: 'middle', fill: isMaj ? spec.glyphCol : 'var(--g4)', size: idx === 0 ? 8.2 : idx < 3 ? 8.8 : 9.4, weight: 500, ls: '.04em',
            });
          }
          if (isMaj && (idx === 2 || idx === 4)) {
            el('rect', { x: -2.2, y: -(spec.inner + 1.5), width: 4.4, height: 2.2, fill: 'var(--c3)' }, ng);
          }
          nodes.push(ng);
        }

        return { g: rg, spec, drawPaths, nodes };
      });

      /* Convergence Arc (r = 206, between ring 5 and fixed azimuth ring) */
      el('path', {
        d: circlePath(206), fill: 'none', stroke: 'var(--c1)', 'stroke-width': 3.2, 'stroke-dasharray': '3 3', opacity: 0.75,
      }, dialOrigin);
      P.convArc = el('path', {
        d: circlePath(206), fill: 'none', stroke: 'var(--c3)', 'stroke-width': 4.0,
        pathLength: '100', 'stroke-dasharray': '100 100', 'stroke-dashoffset': '100', 'stroke-linecap': 'butt',
      }, dialOrigin);
      LCARS.motion.glow(P.convArc, 'var(--c3)', 4);

      /* Sweeping scan arm (period 6 s in idle) */
      P.sweepArm = g(dialOrigin, { 'pointer-events': 'none' });
      el('circle', { r: 205, fill: 'none' }, P.sweepArm);
      el('path', { d: sector(0, 0, 66, 203, -0.34, 0), fill: 'var(--c3)', opacity: 0.14 }, P.sweepArm);
      el('line', { x1: 66, y1: 0, x2: 205, y2: 0, stroke: 'var(--c3)', 'stroke-width': 1.8, opacity: 0.9 }, P.sweepArm);
      el('rect', { x: 128, y: -3, width: 8, height: 6, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 1.1 }, P.sweepArm);
      el('polygon', { points: '205,0 198,-3.5 198,3.5', fill: 'var(--c4)' }, P.sweepArm);
      LCARS.motion.glow(P.sweepArm, 'var(--c3)', 3);

      /* Centre convergence hub & large 40-unit probability readout */
      P.centerHub = g(dialOrigin);
      el('circle', { r: 64, fill: '#030810' }, P.centerHub);
      P.centerRing = el('circle', { r: 64, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 2.0 }, P.centerHub);
      el('circle', { r: 58, fill: 'none', stroke: 'var(--g2)', 'stroke-width': 0.8, 'stroke-dasharray': '4 3' }, P.centerHub);
      text(P.centerHub, 0, -30, 'CONVERGENCE', { anchor: 'middle', fill: 'var(--g4)', size: 12, weight: 600, ls: '.07em' });
      P.probVal = text(P.centerHub, 0, 13, '04.1%', { anchor: 'middle', fill: 'var(--c4)', size: 40, weight: 400, ls: '.01em' });
      P.probFine = text(P.centerHub, 0, 32, '04.120 %', { anchor: 'middle', fill: 'var(--c3)', size: 13, weight: 500, ls: '.04em' });
      el('line', { x1: -28, y1: 40, x2: 28, y2: 40, stroke: 'var(--g3)', 'stroke-width': 0.8 }, P.centerHub);
      text(P.centerHub, 0, 52, 'PROBABILITY', { anchor: 'middle', fill: 'var(--g4)', size: 10.5, weight: 500, ls: '.06em' });

      /* Corner micro-telemetry & radial leaders inside Hero panel */
      const corners = g(hContent);
      /* Top-left: active compartment name + cipher */
      P.heroVaultName = text(corners, 466, 206, COMPARTMENTS[0].name, { fill: 'var(--c4)', size: 18, weight: 400, ls: '.02em' });
      fitText(P.heroVaultName, 155, COMPARTMENTS[0].name);
      P.heroVaultMeta = text(corners, 466, 224, 'NODE CMP-01 · QL-4096 · PHASE A', { fill: 'var(--g4)', size: 12.5, weight: 500, ls: '.03em' });
      fitText(P.heroVaultMeta, 138, 'NODE CMP-01 · QL-4096 · PHASE A');
      el('polyline', { points: '466,232 534,232 574,264', fill: 'none', stroke: 'var(--c2)', 'stroke-width': 1.0 }, corners);
      el('circle', { cx: 574, cy: 264, r: 2.2, fill: 'var(--c4)' }, corners);

      /* Top-right: 5 ring lock pips */
      text(corners, 998, 204, 'RING LOCK MATRIX', { anchor: 'end', fill: 'var(--g4)', size: 12.5, weight: 600, ls: '.05em' });
      P.ringPips = [];
      for (let i = 0; i < 5; i++) {
        const px = 900 + i * 20;
        P.ringPips.push(el('rect', { x: px, y: 211, width: 16, height: 7, fill: 'var(--c2)' }, corners));
        text(corners, px + 8, 229, 'R' + (i + 1), { anchor: 'middle', fill: 'var(--g4)', size: 10, weight: 500 });
      }
      P.heroSyncTxt = text(corners, 998, 245, 'SYNC NOMINAL', { anchor: 'end', fill: 'var(--c3)', size: 12.5, weight: 500, ls: '.04em' });
      fitText(P.heroSyncTxt, 112, 'SYNC NOMINAL');
      el('polyline', { points: '998,252 924,252 890,280', fill: 'none', stroke: 'var(--g3)', 'stroke-width': 1.0 }, corners);
      el('circle', { cx: 890, cy: 280, r: 2.2, fill: 'var(--c3)' }, corners);

      /* Bottom-left: entropy & frame pointer */
      el('polyline', { points: '466,579 532,579 576,554', fill: 'none', stroke: 'var(--g3)', 'stroke-width': 1.0 }, corners);
      el('circle', { cx: 576, cy: 554, r: 2.2, fill: 'var(--g4)' }, corners);
      P.heroEntTxt = text(corners, 466, 599, 'ENTROPY 7.96 BIT', { fill: 'var(--g5)', size: 13, weight: 500, ls: '.03em' });
      P.heroPtrTxt = text(corners, 466, 617, 'FRAME 000', { fill: 'var(--c3)', size: 12.5, weight: 500, ls: '.03em' });
      for (let t = 0; t <= 12; t++) {
        el('rect', { x: 466 + t * 9, y: 624, width: 0.8, height: t % 4 === 0 ? 5 : 2.5, fill: 'var(--g3)' }, corners);
      }

      /* Bottom-right: key-ex seed & key space */
      el('polyline', { points: '998,579 934,579 888,554', fill: 'none', stroke: 'var(--c2)', 'stroke-width': 1.0 }, corners);
      el('circle', { cx: 888, cy: 554, r: 2.2, fill: 'var(--c4)' }, corners);
      P.heroKeyTxt = text(corners, 998, 599, 'KEY SPACE 5%', { anchor: 'end', fill: 'var(--c4)', size: 13, weight: 500, ls: '.03em' });
      P.heroSeedTxt = text(corners, 998, 617, 'SEED 8F2A-4C', { anchor: 'end', fill: 'var(--g4)', size: 12.5, weight: 500, ls: '.03em' });
      for (let t = 0; t <= 12; t++) {
        el('rect', { x: 890 + t * 9, y: 624, width: 0.8, height: t % 4 === 0 ? 5 : 2.5, fill: 'var(--g3)' }, corners);
      }

      /* Dial hold badge (visible during 3 s red-alert pause) */
      P.holdBadge = g(hContent, { opacity: 0 });
      el('rect', { x: DIAL_CX - 66, y: 184, width: 132, height: 19, fill: 'var(--o1)' }, P.holdBadge);
      text(P.holdBadge, DIAL_CX, 198, 'DIAL HOLD · 3.0S', { anchor: 'middle', fill: '#000', size: 12.5, weight: 600, ls: '.05em' });

      /* ================================================================
         3. ALERT CONDITION BLACK + SPECTRAL ENTROPY (x 440..1010, y 660..890)
         ================================================================ */
      P.alertWrap = g(layer);
      const alertPan = panel(P.alertWrap, AX, AY, AW, AH, {
        title: 'SECURITY SUBSYSTEM', tag: 'PROTOCOL 47-B', corner: 'tr', tone: 'dim', bar: 22, stem: 10, R: 22, r: 10,
      });
      P.alertPanelParts = capturePanelParts(alertPan);
      if (P.alertPanelParts.closeRule) state.panelRules.push(P.alertPanelParts.closeRule);

      /* Left side: interactive LCARS Alert Condition Black block */
      P.blackBtn = g(alertPan.g, {
        class: 'blk btn',
        'data-id': 'cl:black',
        role: 'button',
        tabindex: '0',
        'aria-label': 'Alert Condition Black standby or armed toggle',
        'aria-pressed': 'false',
      });
      /* Invisible hit target for clean click/focus ergonomics */
      el('rect', { x: 448, y: 692, width: 310, height: 188, fill: '#04080e', opacity: 0.01 }, P.blackBtn);

      /* Segmented bar of 5 chasing LCARS indicators */
      P.blackSegs = [];
      for (let i = 0; i < 5; i++) {
        const sx = 456 + i * 60;
        const sy = 700;
        const sw = 54;
        const sh = 28;
        const d = rrect(sx, sy, sw, sh, i === 0 ? 11 : 0, i === 4 ? 11 : 0, i === 4 ? 11 : 0, i === 0 ? 11 : 0);
        const seg = el('path', { d, fill: i % 2 === 0 ? 'var(--c2)' : 'var(--g3)' }, P.blackBtn);
        P.blackSegs.push(seg);
        text(P.blackBtn, sx + sw / 2, sy + 19, '0' + (i + 1), { anchor: 'middle', fill: '#000', size: 13, weight: 600 });
      }

      /* Condensed label + large state word */
      P.blackLbl = text(P.blackBtn, 456, 754, 'ALERT CONDITION BLACK', { fill: 'var(--g4)', size: 19, weight: 600, ls: '.08em' });
      P.blackState = text(P.blackBtn, 456, 804, 'STANDBY', { fill: 'var(--g5)', size: 42, weight: 600, ls: '.06em' });
      P.blackModeTag = text(P.blackBtn, 750, 796, 'AUTO-MONITOR', { anchor: 'end', fill: 'var(--g4)', size: 12.5, weight: 600, ls: '.05em' });

      P.blackRule = el('line', { x1: 456, y1: 818, x2: 750, y2: 818, stroke: 'var(--g2)', 'stroke-width': 1.4 }, P.blackBtn);
      for (let t = 0; t <= 15; t++) {
        el('rect', { x: 456 + t * 19.6, y: 819, width: 0.8, height: t % 5 === 0 ? 5 : 2.5, fill: 'var(--g3)' }, P.blackBtn);
      }
      text(P.blackBtn, 456, 844, 'COUNTER-INTRUSION · VAULT ISOLATION', { fill: 'var(--g4)', size: 12.5, weight: 500, ls: '.04em' });
      P.blackLights = lights(P.blackBtn, 458, 864, 16, { fill: 'var(--g5)', pitch: 15, r: 2.5 });

      /* Vertical hairline divider */
      el('line', { x1: 762, y1: 696, x2: 762, y2: 874, stroke: 'var(--g2)', 'stroke-width': 1.0 }, alertPan.g);

      /* Right side: Scrolling Spectral Entropy Chart (no bordered box) */
      text(alertPan.g, 772, 709, 'SPECTRAL ENTROPY', { fill: 'var(--g5)', size: 13, weight: 600, ls: '.05em' });
      text(alertPan.g, 986, 709, 'SIGMA 0.004', { anchor: 'end', fill: 'var(--c3)', size: 12.5, weight: 500 });
      for (let gr = 0; gr < 4; gr++) {
        const gy = 724 + gr * 23;
        el('line', { x1: 772, y1: gy, x2: 986, y2: gy, stroke: 'var(--g1)', 'stroke-width': 0.8 }, alertPan.g);
      }
      P.specBars = [];
      state.specData = [];
      for (let i = 0; i < SPEC_BARS; i++) {
        const h = R.int(16, 76);
        state.specData.push(h);
        P.specBars.push(el('rect', {
          x: 772 + i * 8.8, y: 816 - h, width: 5, height: h,
          fill: h > 54 ? 'var(--c3)' : 'var(--c2)', opacity: 0.85,
        }, alertPan.g));
      }
      P.specLine = el('polyline', { points: '', fill: 'none', stroke: 'var(--c3)', 'stroke-width': 1.3, opacity: 0.85 }, alertPan.g);
      drawSpectralChart();

      el('line', { x1: 772, y1: 819, x2: 986, y2: 819, stroke: 'var(--g3)', 'stroke-width': 0.8 }, alertPan.g);
      for (let t = 0; t <= 12; t++) {
        el('rect', { x: 772 + t * 17.8, y: 820, width: 0.8, height: t % 3 === 0 ? 5 : 2.5, fill: 'var(--g4)' }, alertPan.g);
      }
      text(alertPan.g, 772, 843, 'LATTICE RESIDUAL', { fill: 'var(--g4)', size: 12.5, weight: 500, ls: '.03em' });
      text(alertPan.g, 986, 843, '4096-BIT', { anchor: 'end', fill: 'var(--g5)', size: 12.5, weight: 500 });

      P.dashBars = [];
      [['BUF', 854, 'var(--c3)'], ['PAR', 868, 'var(--c4)']].forEach(([lbl, dy, col]) => {
        text(alertPan.g, 772, dy + 6, lbl, { fill: 'var(--g4)', size: 12, weight: 500 });
        el('rect', { x: 804, y: dy, width: 182, height: 5, fill: 'var(--g1)' }, alertPan.g);
        P.dashBars.push(el('rect', { x: 804, y: dy, width: 182, height: 5, fill: col }, alertPan.g));
      });

      /* ================================================================
         4. MATRIX PANEL + KEY-SPACE GAUGE (x 1030..1790, y 150..470)
         ================================================================ */
      P.matrixWrap = g(layer);
      const matrixPan = panel(P.matrixWrap, MX, MY, MW, MH, {
        title: 'CIPHER MATRIX', tag: 'CMP-01 · 12X14 LATTICE', corner: 'tr', tone: 'cyan', bar: 22, stem: 10, R: 22, r: 10,
      });
      P.matrixPanelParts = capturePanelParts(matrixPan);
      if (P.matrixPanelParts.closeRule) state.panelRules.push(P.matrixPanelParts.closeRule);

      /* Column ruler (14 cols) */
      for (let c = 0; c < COLS; c++) {
        const cx = GX + c * CPITCH + 19;
        const maj = c % 2 === 0;
        el('rect', { x: cx - 0.4, y: 192, width: 0.8, height: maj ? 4.5 : 2.8, fill: maj ? 'var(--c3)' : 'var(--g3)' }, matrixPan.g);
        text(matrixPan.g, cx, 189, c.toString(16).toUpperCase().padStart(2, '0'), {
          anchor: 'middle', fill: maj ? 'var(--g5)' : 'var(--g4)', size: 11, weight: 500,
        });
      }

      /* Row ruler (12 rows) */
      for (let r = 0; r < ROWS; r++) {
        const ry = GY + r * RPITCH + 8.5;
        el('rect', { x: 1068, y: ry - 0.4, width: 5, height: 0.8, fill: r % 3 === 0 ? 'var(--c3)' : 'var(--g3)' }, matrixPan.g);
        text(matrixPan.g, 1064, ry + 3.5, 'R' + String(r).padStart(2, '0'), {
          anchor: 'end', fill: r % 3 === 0 ? 'var(--g5)' : 'var(--g4)', size: 11, weight: 500,
        });
      }

      /* 12 x 14 hex matrix cells grouped by row for rolling-wave reveal */
      P.matrixGrid = g(matrixPan.g);
      P.cells = [];
      P.rowGroups = [];
      state.cellState = [];
      for (let r = 0; r < ROWS; r++) {
        const rowG = g(P.matrixGrid);
        const rowArr = [];
        const stRow = [];
        for (let c = 0; c < COLS; c++) {
          const x = GX + c * CPITCH;
          const y = GY + r * RPITCH;
          const bg = el('rect', { x, y, width: 38, height: 17, fill: 'var(--g1)', opacity: 0.28 }, rowG);
          const bar = el('rect', { x: x + 2, y: y + 15.2, width: 34, height: 1.4, fill: 'var(--g2)', opacity: 0.35 }, rowG);
          const t = text(rowG, x + 19, y + 13, randHex(R), {
            anchor: 'middle', fill: 'var(--g4)', size: 14, weight: 500, ls: '.03em',
          });
          rowArr.push({ bg, bar, t });
          stRow.push('noise');
        }
        P.rowGroups.push(rowG);
        P.cells.push(rowArr);
        state.cellState.push(stRow);
      }

      /* Sweeping scan bracket with visible leading edge */
      P.scanBracket = g(matrixPan.g);
      const sbX = GX - 3;
      const sbY = GY - 3;
      const sbW = 44;
      const sbH = ROWS * RPITCH + 3;
      el('rect', { x: sbX, y: sbY, width: sbW, height: sbH, fill: 'var(--c2)', opacity: 0.09 }, P.scanBracket);
      el('line', { x1: sbX + sbW, y1: sbY, x2: sbX + sbW, y2: sbY + sbH, stroke: 'var(--c4)', 'stroke-width': 1.8, opacity: 0.9 }, P.scanBracket);
      el('path', {
        d: `M${sbX + 10} ${sbY}H${sbX}V${sbY + 14}M${sbX + sbW - 10} ${sbY}H${sbX + sbW}V${sbY + 14}M${sbX + 10} ${sbY + sbH}H${sbX}V${sbY + sbH - 14}M${sbX + sbW - 10} ${sbY + sbH}H${sbX + sbW}V${sbY + sbH - 14}`,
        fill: 'none', stroke: 'var(--c3)', 'stroke-width': 2.0,
      }, P.scanBracket);
      el('polygon', { points: `${sbX + sbW / 2 - 3.5},${sbY - 4} ${sbX + sbW / 2 + 3.5},${sbY - 4} ${sbX + sbW / 2},${sbY}`, fill: 'var(--c3)' }, P.scanBracket);
      el('rect', { x: sbX + 7, y: sbY + sbH + 2, width: 30, height: 13, fill: 'var(--c3)' }, P.scanBracket);
      P.scanColTxt = text(P.scanBracket, sbX + 22, sbY + sbH + 12, 'C00', { anchor: 'middle', fill: '#000', size: 11, weight: 600 });

      /* Matrix bottom telemetry strip */
      el('line', { x1: 1038, y1: 446, x2: 1684, y2: 446, stroke: 'var(--g2)', 'stroke-width': 0.8 }, matrixPan.g);
      P.colPips = [];
      for (let c = 0; c < COLS; c++) {
        P.colPips.push(el('circle', { cx: 1230 + c * 20, cy: 459, r: 2.3, fill: 'var(--g3)' }, matrixPan.g));
      }
      P.wavePtrTxt = text(matrixPan.g, 1040, 463, 'FRAME 000', { fill: 'var(--c3)', size: 12.5, weight: 500, ls: '.04em' });
      P.entropyTxt = text(matrixPan.g, 1682, 463, 'ENTROPY 7.96 BIT', { anchor: 'end', fill: 'var(--g4)', size: 12.5, weight: 500, ls: '.04em' });

      /* Key-Space Gauge beside matrix (inside Matrix panel, x 1696..1774, y 180..462) */
      el('line', { x1: KX - 6, y1: 182, x2: KX - 6, y2: 462, stroke: 'var(--g2)', 'stroke-width': 1.0 }, matrixPan.g);
      text(matrixPan.g, KX + KW / 2, 190, 'KEY SPACE', { anchor: 'middle', fill: 'var(--g5)', size: 12, weight: 600, ls: '.04em' });
      P.keyPct = text(matrixPan.g, KX + KW / 2, 206, '5%', { anchor: 'middle', fill: 'var(--c4)', size: 14.5, weight: 600 });
      el('line', { x1: KX + 2, y1: 212, x2: KX + KW - 4, y2: 212, stroke: 'var(--g2)', 'stroke-width': 0.8 }, matrixPan.g);

      P.keySegs = [];
      const segTop = 217;
      const segPitch = 5.45;
      for (let i = 0; i < KEY_SEGS; i++) {
        const sy = segTop + (KEY_SEGS - 1 - i) * segPitch;
        P.keySegs.push(el('rect', { x: KX + 4, y: sy, width: 22, height: 3.9, fill: 'var(--g2)' }, matrixPan.g));
      }
      for (let i = 0; i <= 40; i += 2) {
        const ty = segTop + (40 - i) * segPitch;
        const maj = i % 10 === 0;
        el('rect', { x: KX + 30, y: ty, width: maj ? 9 : 4.5, height: 0.8, fill: maj ? 'var(--g5)' : 'var(--g3)' }, matrixPan.g);
        if (maj) {
          text(matrixPan.g, KX + 42, ty + 3.5, String(Math.round(i * 2.5)).padStart(2, '0'), { fill: 'var(--g4)', size: 10, weight: 500 });
        }
      }
      P.keySlivers = [];
      for (let i = 0; i < 12; i++) {
        P.keySlivers.push(el('rect', {
          x: KX + KW - 6, y: segTop + 8 + i * 18, width: 2.4, height: 9,
          fill: i % 5 === 0 ? 'var(--c4)' : 'var(--c3)',
        }, matrixPan.g));
      }
      P.keyHexTxt = text(matrixPan.g, KX + KW / 2, 461, 'KEY 8F2A', { anchor: 'middle', fill: 'var(--c3)', size: 12, weight: 500 });

      /* ================================================================
         5. UNIFIED BRACKETED STATUS BLOCK (x 1030..1790, y 490..890)
         ================================================================ */
      P.infoWrap = g(layer);
      const statusPan = panel(P.infoWrap, IX, IY, IW, IH, {
        title: 'DECRYPTION STATUS', tag: '24-STAGE PIPELINE', corner: 'tl', tone: 'gray', bar: 24, stem: 12, R: 22, r: 10,
      });
      P.statusPanelParts = capturePanelParts(statusPan);
      if (P.statusPanelParts.closeRule) state.panelRules.push(P.statusPanelParts.closeRule);

      /* Step 3: Internal left index spine (x 1052..1062, y 526..878) */
      P.sideSpine = g(statusPan.g);
      P.sideSpineRail = el('rect', { x: 1052, y: 526, width: 4, height: 352, fill: 'var(--c2)' }, P.sideSpine);
      el('rect', { x: 1052, y: 526, width: 10, height: 3.5, fill: 'var(--c4)' }, P.sideSpine);
      el('rect', { x: 1052, y: 874.5, width: 10, height: 3.5, fill: 'var(--c4)' }, P.sideSpine);
      for (let i = 0; i < 17; i++) {
        el('rect', { x: 1057, y: 540 + i * 20, width: i % 4 === 0 ? 5.5 : 3, height: 0.8, fill: 'var(--g4)' }, P.sideSpine);
      }
      [574, 682, 778].forEach((cy) => {
        el('line', { x1: 1056, y1: cy, x2: 1068, y2: cy, stroke: 'var(--c3)', 'stroke-width': 1.4 }, P.sideSpine);
      });

      /* Section 1: DECRYPTION SEQUENCE / IN PROGRESS (y 526..622) */
      P.progPanel = g(statusPan.g);
      P.inProgLabel = text(P.progPanel, 1074, 547, 'IN PROGRESS', { fill: 'var(--o4)', size: 22, weight: 600, ls: '.06em' });
      P.progStepTxt = text(P.progPanel, 1774, 546, 'STEP 00 OF 24', { anchor: 'end', fill: 'var(--g5)', size: 15, weight: 600 });

      P.progSegs = [];
      for (let i = 0; i < PROG_STEPS; i++) {
        P.progSegs.push(el('rect', {
          x: 1074 + i * 29.35, y: 556, width: 24.5, height: 24, fill: 'var(--g2)',
        }, P.progPanel));
      }
      el('line', { x1: 1074, y1: 586, x2: 1774, y2: 586, stroke: 'var(--g2)', 'stroke-width': 0.8 }, P.progPanel);
      for (let i = 0; i <= 24; i++) {
        const tx = 1074 + i * 29.15;
        const maj = i % 6 === 0;
        el('rect', { x: tx, y: 586, width: 0.8, height: maj ? 6 : 3, fill: maj ? 'var(--g5)' : 'var(--g3)' }, P.progPanel);
        if (maj) {
          text(P.progPanel, i === 24 ? tx - 2 : tx, 603, String(Math.round((i / 24) * 100)).padStart(2, '0'), {
            anchor: i === 24 ? 'end' : i === 0 ? 'start' : 'middle', fill: 'var(--g4)', size: 11, weight: 500,
          });
        }
      }
      P.progCycleTxt = text(P.progPanel, 1074, 620, 'CYCLES 00000', { fill: 'var(--g4)', size: 13, weight: 500 });
      text(P.progPanel, 1774, 620, 'KEYSTREAM CONVERGENCE', { anchor: 'end', fill: 'var(--g4)', size: 13, weight: 500 });

      /* 14-unit gutter */
      el('line', { x1: 1074, y1: 629, x2: 1774, y2: 629, stroke: 'var(--g2)', 'stroke-width': 0.9 }, statusPan.g);

      /* Section 2: INFO CATEGORY (y 636..718, open columns + pill header) */
      P.catPanel = g(statusPan.g);
      const catPill = pill(P.catPanel, 1074, 636, 134, 21, { label: 'INFO CATEGORY', fill: 'var(--g2)', color: 'var(--g5)', size: 13, align: 'middle' });
      P.catPanelParts = { titleEl: catPill.label };
      el('line', { x1: 1216, y1: 646.5, x2: 1656, y2: 646.5, stroke: 'var(--g2)', 'stroke-width': 0.9 }, P.catPanel);
      P.catLights = lights(P.catPanel, 1666, 646.5, 8, { fill: 'var(--g5)', pitch: 12, r: 2.2 });
      el('line', { x1: 1424, y1: 662, x2: 1424, y2: 714, stroke: 'var(--g2)', 'stroke-width': 0.9 }, P.catPanel);

      text(P.catPanel, 1074, 681, 'CLASSIFICATION', { fill: 'var(--g4)', size: 13, weight: 500 });
      P.catVal1 = text(P.catPanel, 1412, 681, '', { anchor: 'end', fill: 'var(--c4)', size: 14.5, weight: 500 });
      text(P.catPanel, 1074, 707, 'ORIGIN DOMAIN', { fill: 'var(--g4)', size: 13, weight: 500 });
      P.catVal2 = text(P.catPanel, 1412, 707, '', { anchor: 'end', fill: 'var(--g5)', size: 14, weight: 500 });

      text(P.catPanel, 1438, 681, 'ARCHIVE CIPHER', { fill: 'var(--g4)', size: 13, weight: 500 });
      P.catVal3 = text(P.catPanel, 1774, 681, '', { anchor: 'end', fill: 'var(--g5)', size: 14, weight: 500 });
      text(P.catPanel, 1438, 707, 'ARCHIVE NODE', { fill: 'var(--g4)', size: 13, weight: 500 });
      P.catNode = text(P.catPanel, 1774, 707, 'NODE CMP-01 · ACTIVE', { anchor: 'end', fill: 'var(--c3)', size: 14, weight: 500 });

      /* 14-unit gutter */
      el('line', { x1: 1074, y1: 725, x2: 1774, y2: 725, stroke: 'var(--g2)', 'stroke-width': 0.9 }, statusPan.g);

      /* Section 3: INFO CLEARANCE (y 732..814, open columns + pill header) */
      P.clrPanel = g(statusPan.g);
      const clrPill = pill(P.clrPanel, 1074, 732, 138, 21, { label: 'INFO CLEARANCE', fill: 'var(--c1)', color: 'var(--c4)', size: 13, align: 'middle' });
      P.clrPanelParts = { titleEl: clrPill.label };
      el('line', { x1: 1220, y1: 742.5, x2: 1492, y2: 742.5, stroke: 'var(--c1)', 'stroke-width': 0.9 }, P.clrPanel);
      P.clrRankPips = [];
      for (let k = 0; k < 10; k++) {
        P.clrRankPips.push(el('rect', { x: 1502 + k * 27.6, y: 739, width: 22, height: 7, fill: 'var(--g2)' }, P.clrPanel));
      }
      el('line', { x1: 1424, y1: 758, x2: 1424, y2: 810, stroke: 'var(--g2)', 'stroke-width': 0.9 }, P.clrPanel);

      text(P.clrPanel, 1074, 777, 'CLEARANCE LEVEL', { fill: 'var(--g4)', size: 13, weight: 500 });
      P.clrVal1 = text(P.clrPanel, 1412, 777, '', { anchor: 'end', fill: 'var(--c4)', size: 15, weight: 600 });
      text(P.clrPanel, 1074, 803, 'VERIFICATION', { fill: 'var(--g4)', size: 13, weight: 500 });
      P.clrVal3 = text(P.clrPanel, 1412, 803, '', { anchor: 'end', fill: 'var(--g5)', size: 13.5, weight: 500 });

      text(P.clrPanel, 1438, 777, 'AUTHORIZATION', { fill: 'var(--g4)', size: 13, weight: 500 });
      P.clrVal2 = text(P.clrPanel, 1774, 777, '', { anchor: 'end', fill: 'var(--c4)', size: 14, weight: 500 });
      text(P.clrPanel, 1438, 803, 'BUFFER ROUTING', { fill: 'var(--g4)', size: 13, weight: 500 });
      P.clrBufState = text(P.clrPanel, 1774, 803, 'SECURE STANDBY', { anchor: 'end', fill: 'var(--g5)', size: 13.5, weight: 500 });

      /* 14-unit gutter */
      el('line', { x1: 1074, y1: 821, x2: 1774, y2: 821, stroke: 'var(--g2)', 'stroke-width': 0.9 }, statusPan.g);

      /* Section 4: ARCHIVE STATUS & OUTPUT BAND (y 828..880, populated in standby + overlaid on complete) */
      el('line', { x1: 1424, y1: 830, x2: 1424, y2: 876, stroke: 'var(--g2)', 'stroke-width': 0.9 }, statusPan.g);
      text(statusPan.g, 1074, 847, 'ARCHIVE LOCK STATUS', { fill: 'var(--g4)', size: 12.5, weight: 500, ls: '.04em' });
      text(statusPan.g, 1074, 870, 'AWAITING KEYSTREAM CONVERGENCE', { fill: 'var(--g5)', size: 14, weight: 500, ls: '.02em' });
      text(statusPan.g, 1438, 847, 'OUTPUT STREAM', { fill: 'var(--g4)', size: 12.5, weight: 500, ls: '.04em' });
      text(statusPan.g, 1438, 870, 'SECURE BUFFER READY FOR HANDOFF', { fill: 'var(--c3)', size: 14, weight: 500, ls: '.02em' });
      P.footerLights = lights(statusPan.g, 1618, 842, 10, { fill: 'var(--g5)', pitch: 14, r: 2.2 });

      /* Complete overlay (left half of bottom band) */
      P.compPanel = g(statusPan.g);
      el('rect', { x: 1070, y: 826, width: 348, height: 54, fill: '#04080e' }, P.compPanel);
      P.compLabel = text(P.compPanel, 1074, 853, 'COMPLETE', { fill: 'var(--c4)', size: 22, weight: 600, ls: '.07em' });
      P.compDots = [];
      for (let d = 0; d < 8; d++) {
        P.compDots.push(el('rect', { x: 1320 + d * 11.5, y: 838, width: 7.5, height: 12, fill: 'var(--g2)' }, P.compPanel));
      }
      P.compCrc = text(P.compPanel, 1074, 873, 'CRC-64 PENDING', { fill: 'var(--c3)', size: 13, weight: 500, ls: '.03em' });

      /* Clipped footer viewport sliding in from top (right half of bottom band) */
      const fClip = el('clipPath', { id: 'clFooterClip' }, layer);
      el('rect', { x: 1432, y: 826, width: 348, height: 56 }, fClip);
      P.footerWrap = g(statusPan.g, { 'clip-path': 'url(#clFooterClip)' });
      P.footerSlide = g(P.footerWrap);
      el('rect', { x: 1432, y: 826, width: 348, height: 54, fill: '#04080e' }, P.footerSlide);
      P.footerResult = text(P.footerSlide, 1438, 850, '', { fill: 'var(--g5)', size: 14.5, weight: 500, ls: '.02em' });
      P.footerCode = text(P.footerSlide, 1438, 872, '', { fill: 'var(--c3)', size: 13, weight: 500, ls: '.04em' });

      /* Wire module-local interactive buttons (keyboard + pointer parity, fleet.js idiom) */
      const handleBtn = (id) => {
        if (!id || !id.startsWith('cl:')) return;
        const parts = id.split(':');
        if (parts[1] === 'comp') startCompartment(Number(parts[2]));
        else if (parts[1] === 'next') startCompartment((state.compIdx + 1) % COMPARTMENTS.length);
        else if (parts[1] === 'scramble') rescrambleMatrix();
        else if (parts[1] === 'black') toggleBlackAlert();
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

      state.built = true;
    },

    enter(ctx) {
      const { sc } = ctx;
      const core = LCARS.core;
      const M = LCARS.motion;
      const R = LCARS.R;
      const P = state.parts;

      state.ctx = ctx;
      state.active = true;
      const gen = ++state.seqGen;
      state.wavePausedUntil = 0;
      state.ringsLocked = false;
      state.dialStarted = false;
      state.ringAnims = [];
      state.sweepAnim = null;
      state.convAnim = null;
      P.holdBadge.style.opacity = '0';
      setRingLockPips(0);

      /* ================================================================
         RESET ALL NODES TO OPENING STATE (supports re-entry cleanly)
         ================================================================ */
      core.prepare([P.heroWrap], { dx: -140 });
      core.prepare([P.matrixWrap], { dx: 120 });
      core.prepare([P.infoWrap], { dx: 90 });
      core.prepare([P.alertWrap], { dy: 60 });
      core.prepare([P.leftHeader, P.busRail, P.leftFooter], { dx: -50 });
      core.prepare(P.cards, { dx: -64 });
      resetRightPanels();

      /* Dial reset: hide stroke-draw paths, ghost ring tick/glyph groups, hide sweep & centre hub */
      P.rings.forEach((ring) => {
        ring.g.style.transform = '';
        ring.g.style.opacity = '';
        ring.g.style.filter = '';
        ring.drawPaths.forEach((p) => {
          p.style.opacity = '0';
          p.style.strokeDasharray = '';
          p.style.strokeDashoffset = '';
        });
        M.ghost(ring.nodes, { opacity: 0.16 });
      });
      P.sweepArm.style.opacity = '0';
      P.sweepArm.style.transform = '';
      P.centerHub.style.opacity = '0';
      P.convArc.style.strokeDashoffset = '100';
      setProbability(0, true);

      /* Matrix reset: ghost all rows, hide scan bracket until wave begins */
      P.rowGroups.forEach((rg) => M.ghost(rg, { opacity: 0.16 }));
      P.scanBracket.style.opacity = '0';
      moveScanBracket(0);

      /* ================================================================
         BEAT 1 (0 to 1.2 s): FRAMES & COMPARTMENTS SLIDE IN
         ================================================================ */
      sc.after(0,   () => { core.release(P.heroWrap); core.release(P.leftHeader); core.release(P.busRail); });
      sc.after(160, () => core.release(P.matrixWrap));
      sc.after(350, () => core.release(P.infoWrap));
      sc.after(520, () => { core.release(P.alertWrap); core.release(P.leftFooter); });
      P.cards.forEach((card, i) => {
        sc.after(90 + i * 70, () => core.release(card));
      });

      /* ================================================================
         BEAT 2 (0.3 to 2.6 s): DIAL DRAWS FROM CENTRE OUTWARD
         ================================================================ */
      const ringDrawStarts = [300, 650, 1000, 1350, 1700];
      const ringDrawDurs = [[700, 820], [760, 900], [820, 960], [880, 1020], [940, 1100]];
      const ringWaveStarts = [540, 900, 1260, 1620, 1980];

      P.rings.forEach((ring, i) => {
        sc.after(ringDrawStarts[i], () => {
          if (gen !== state.seqGen || !state.active) return;
          ring.drawPaths.forEach((p) => { p.style.opacity = ''; });
          M.draw(ring.drawPaths, { dur: ringDrawDurs[i], stagger: [0, 90], order: 'sequence', sc });
        });
        sc.after(ringWaveStarts[i], () => {
          if (gen !== state.seqGen || !state.active) return;
          M.powerOn(ring.nodes, { order: 'sequence', step: [18, 40], ghost: false, flare: 1.9, ms: 380, sc });
        });
      });

      /* End of dial draw: centre readout & sweep arm ignite */
      sc.after(2320, () => {
        if (gen !== state.seqGen || !state.active) return;
        P.centerHub.style.opacity = '';
        M.ignite(P.centerHub, { flare: 2.2, ms: 500, sc });
      });
      sc.after(2480, () => {
        if (gen !== state.seqGen || !state.active) return;
        P.sweepArm.style.opacity = '';
        M.ignite(P.sweepArm, { flare: 2.0, ms: 460, sc });
      });

      /* ================================================================
         BEAT 3 (2.4 to 6.6 s): SET PIECE — SPIN-UP & CONVERGENCE ARC
         ================================================================ */
      sc.after(2400, () => {
        if (gen !== state.seqGen || !state.active) return;
        state.dialStarted = true;

        /* Start all five rings at playbackRate = 6, alternate directions */
        state.ringAnims = P.rings.map((ring) => {
          const from = ring.spec.dir > 0 ? 0 : 360;
          const to = ring.spec.dir > 0 ? 360 : 0;
          const a = M.spin(ring.g, { axis: 'Z', period: ring.spec.period, from, to, delay: 0, sc });
          setAnimRate(a, performance.now() < state.wavePausedUntil ? 0 : 6);
          return a;
        });

        /* Sweep arm steady 6 s compositor spin */
        state.sweepAnim = M.spin(P.sweepArm, { axis: 'Z', period: 6, from: 0, to: 360, delay: 0, sc });
        if (performance.now() < state.wavePausedUntil) setAnimRate(state.sweepAnim, 0);

        /* Ten updatePlaybackRate steps decaying 6 -> 1 over 4 s */
        const rates = [5.25, 4.55, 3.9, 3.3, 2.75, 2.25, 1.82, 1.46, 1.18, 1.0];
        rates.forEach((rate, stepIdx) => {
          sc.after((stepIdx + 1) * 400, () => {
            if (gen !== state.seqGen || !state.active) return;
            const paused = performance.now() < state.wavePausedUntil || state.ringsLocked;
            if (!paused) {
              state.ringAnims.forEach((a) => setAnimRate(a, rate));
            }
            if (stepIdx === rates.length - 1) {
              /* Each ring flares distinctly as it settles into idle speed */
              P.rings.forEach((ring, ri) => {
                sc.after(ri * 130, () => {
                  if (gen !== state.seqGen || !state.active) return;
                  M.ignite(ring.g, { flare: 2.0, ms: 440, sc });
                });
              });
            }
          });
        });

        /* Convergence arc closes from 0 to opening value over 3 s */
        const targetOpenPct = 36;
        const targetOff = 100 - targetOpenPct;
        if (!LCARS.REDUCED && P.convArc.animate) {
          const ca = M.own(
            P.convArc.animate(
              [{ strokeDashoffset: 100 }, { strokeDashoffset: targetOff }],
              { duration: 3000, easing: 'cubic-bezier(.25,.1,.25,1)', fill: 'forwards' }
            ),
            sc
          );
          state.convAnim = ca;
          ca.addEventListener('finish', () => {
            state.convAnim = null;
            P.convArc.style.strokeDashoffset = targetOff.toFixed(2);
          });
        } else {
          P.convArc.style.strokeDashoffset = targetOff.toFixed(2);
        }

        /* Step centre probability readout upward along with the 3 s arc close */
        for (let k = 1; k <= 10; k++) {
          sc.after(k * 290, () => {
            if (gen !== state.seqGen || !state.active) return;
            setProbability((targetOpenPct * k) / 10, true);
          });
        }

        /* Start Alert Condition Black chasing indicators & ambient lights */
        startBlackChasers(sc);
        registerAmbient();
      });

      /* ================================================================
         BEAT 4 (3.0 to 8.2 s): MATRIX ROLLING WAVE & INFO STACK ARRIVAL
         ================================================================ */
      sc.after(3000, () => {
        if (gen !== state.seqGen || !state.active) return;
        P.scanBracket.style.opacity = '';
        M.ignite(P.scanBracket, { flare: 1.9, ms: 380, sc });
        runOpeningMatrixWave(sc, gen);
        startCompartment(state.compIdx, { fromOpening: true });
      });

      /* ================================================================
         IDLE LOOPS (never still, unrelated periods)
         ================================================================ */

      /* 1. Highlighted matrix column sweeps across by 1 step every 700 ms */
      sc.every(700, () => {
        if (!state.active || !state.dialStarted || performance.now() < state.wavePausedUntil) return;
        moveScanBracket((state.scanCol + 1) % COLS);
      });

      /* 2. Random matrix cells re-decrypt on discrete clock (430 ms) */
      sc.every(430, () => {
        if (!state.active || !state.dialStarted || performance.now() < state.wavePausedUntil) return;
        const count = state.phase === 'complete' ? 4 : 10;
        for (let k = 0; k < count; k++) {
          const r = R.int(0, ROWS - 1);
          const c = state.phase === 'complete'
            ? R.int(0, COLS - 1)
            : R.int(Math.min(COLS - 1, state.resolvedCols), COLS - 1);
          if (state.cellState[r][c] === 'resolved') {
            if (R.chance(0.35)) {
              /* Brief re-decryption flash on a settled cell */
              paintCell(r, c, randHex(R), 'front');
              sc.after(240, () => {
                if (state.active && state.targetGrid[r] && state.targetGrid[r][c] != null && c < state.resolvedCols) {
                  paintCell(r, c, state.targetGrid[r][c], 'resolved');
                }
              });
            } else {
              P.cells[r][c].bar.style.opacity = String(R.pick([0.35, 0.7, 1]));
            }
          } else {
            paintCell(r, c, randHex(R), c === state.resolvedCols ? 'front' : 'noise');
          }
        }
      });

      /* 3. Spectral entropy chart scrolls left in discrete steps (890 ms) */
      sc.every(890, () => {
        if (!state.active) return;
        stepSpectralChart();
      });

      /* 4. Key-space hex slice & subtle micro-jitter (1310 ms) */
      sc.every(1310, () => {
        if (!state.active) return;
        const hx = randHex(R) + randHex(R);
        P.keyHexTxt.textContent = 'KEY ' + hx;
        P.heroSeedTxt.textContent = `SEED ${hx}-${randHex(R)}`;
        if (state.phase === 'decrypting' && state.dialStarted) {
          setKeySpace(Math.max(0.06, Math.min(0.98, state.keyLevel + R.range(-0.012, 0.02))));
        }
      });

      /* 5. Probability micro-convergence jitter (2270 ms) */
      sc.every(2270, () => {
        if (!state.active || state.phase !== 'decrypting' || state.convAnim) return;
        setProbability(Math.min(99.95, Math.max(4, state.prob + R.range(-0.14, 0.28))));
      });

      /* 6. Alert Condition Black auto-toggles STANDBY <-> ARMED every 20 to 40 s */
      const scheduleBlackFlip = () => {
        sc.after(R.range(20000, 40000), () => {
          if (gen !== state.seqGen || !state.active) return;
          if (!state.alerting) setBlackAlert(!state.blackArmed, true);
          scheduleBlackFlip();
        });
      };
      scheduleBlackFlip();

      /* Apply live alert state if already active */
      if (ctx.alert || state.alerting) {
        applyAlertStyle(true);
        setBlackAlert(true, false);
      } else {
        applyAlertStyle(false);
        setBlackAlert(state.blackArmed, false);
      }

      return 9000;
    },

    exit() {
      state.active = false;
      state.ctx = null;
      state.seqGen++;
      state.ringAnims = [];
      state.sweepAnim = null;
      state.convAnim = null;
      state.blackSegAnims = [];
      clearAmbient();
      if (state.parts.rings) {
        state.parts.rings.forEach((ring) => {
          ring.nodes.forEach((n) => { n.style.opacity = ''; n.style.filter = ''; });
        });
      }
      if (state.parts.rowGroups) {
        state.parts.rowGroups.forEach((rg) => { rg.style.opacity = ''; rg.style.filter = ''; });
      }
    },

    alert(on, ctx) {
      state.alerting = !!on;
      if (!state.built) return;
      applyAlertStyle(state.alerting);
      setBlackAlert(state.alerting, true);

      const sc = (ctx && ctx.sc) || (state.ctx && state.ctx.sc);
      const holdGen = ++state.alertHoldGen;

      if (state.alerting) {
        state.wavePausedUntil = performance.now() + 3000;
        if (state.parts.holdBadge) state.parts.holdBadge.style.opacity = '1';
        /* Pause the dial rings and sweep arm for 3 s */
        state.ringAnims.forEach((a) => setAnimRate(a, 0));
        setAnimRate(state.sweepAnim, 0);

        if (sc) {
          sc.after(3000, () => {
            if (holdGen !== state.alertHoldGen || !state.active) return;
            if (state.parts.holdBadge) state.parts.holdBadge.style.opacity = '0';
            if (!state.ringsLocked) {
              state.ringAnims.forEach((a) => setAnimRate(a, 1));
            }
            setAnimRate(state.sweepAnim, 1);
          });
        }
      } else {
        state.wavePausedUntil = 0;
        if (state.parts.holdBadge) state.parts.holdBadge.style.opacity = '0';
        if (!state.ringsLocked) {
          state.ringAnims.forEach((a) => setAnimRate(a, 1));
        }
        setAnimRate(state.sweepAnim, 1);
      }
    },

    tasks: [
      { p: 0.30, run() { if (state.built && state.active) startCompartment((state.compIdx + 1) % COMPARTMENTS.length); } },
      { p: 0.35, run() { if (state.built && state.active) rescrambleMatrix(); } },
      { p: 0.25, run() { if (state.built && state.active) toggleBlackAlert(); } },
      { p: 0.30, run() { if (state.built && state.active) flashRandomLock(); } },
    ],
  };

  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(mod);
})();
