/* Viewscreen scene: the star field, nebula pool and the HUD canvas (rulers, reticle, ref marks).
   Modules do not draw; they set a profile (how many nebulae, haze, held target, theme) and the
   frame loop eases towards it, so a module change restyles the picture instead of cutting it. */
(function () {
  'use strict';
  const { R } = LCARS;
  const VS = (window.VS = window.VS || {});
  const $ = (id) => document.getElementById(id);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  /* ---------- procedural sprites ---------- */
  function soft(size, stops) {
    const c = mk(size, size), x = c.getContext('2d'), h = size / 2;
    const gr = x.createRadialGradient(h, h, 0, h, h, h);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    x.fillStyle = gr; x.fillRect(0, 0, size, size);
    return c;
  }
  const STAR_COL = [[255, 255, 255, 48], [255, 244, 225, 10], [255, 190, 120, 11], [255, 96, 60, 10], [150, 190, 255, 9], [70, 140, 255, 7], [225, 140, 255, 5]];
  const weighted = [];
  STAR_COL.forEach((c, i) => { for (let k = 0; k < c[3]; k++) weighted.push(i); });
  const starSprites = STAR_COL.map(([r, gg, b]) => soft(32, [[0, 'rgba(255,255,255,1)'], [.24, `rgba(${r},${gg},${b},1)`], [.4, `rgba(${r},${gg},${b},.5)`], [.68, `rgba(${r},${gg},${b},.1)`], [1, `rgba(${r},${gg},${b},0)`]]));
  const flareBlue = soft(96, [[0, 'rgba(190,225,255,1)'], [.12, 'rgba(70,150,255,.95)'], [.42, 'rgba(30,90,255,.3)'], [1, 'rgba(20,60,255,0)']]);

  function galaxySprite() {
    const size = 48, c = mk(size, size), x = c.getContext('2d');
    const tone = R.pick([[225, 225, 225], [240, 175, 120], [185, 200, 240], [225, 130, 95], [200, 205, 195], [205, 110, 70], [150, 215, 200], [230, 165, 215]]);
    x.translate(size / 2, size / 2); x.rotate(R.range(0, Math.PI)); x.scale(1, R.range(.14, .6));
    const gr = x.createRadialGradient(0, 0, 0, 0, 0, size / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.22, `rgba(${tone},1)`); gr.addColorStop(.62, `rgba(${tone},.42)`); gr.addColorStop(1, `rgba(${tone},0)`);
    x.fillStyle = gr; x.beginPath(); x.arc(0, 0, size / 2, 0, 7); x.fill();
    return c;
  }
  const galaxies = Array.from({ length: 36 }, galaxySprite);

  /* A nebula: hundreds of additive puffs plus fibrous streaks thrown out from its lobes. */
  function nebulaSprite(lobes, seed) {
    const S = 700, c = mk(S, S), x = c.getContext('2d'), r = LCARS.rng(seed);
    x.globalCompositeOperation = 'lighter';
    const gauss = () => (r() + r() + r() - 1.5) / 1.5;
    lobes.forEach((l) => {
      const clumps = Array.from({ length: 11 }, () => { const a = r() * 6.283, d = Math.sqrt(r()) * l.spread * .8; return [S * l.x + Math.cos(a) * d, S * l.y + Math.sin(a) * d]; });
      for (let i = 0; i < l.n; i++) {
        const cl = clumps[Math.floor(r() * clumps.length)];
        const px = cl[0] + gauss() * l.spread * .55, py = cl[1] + gauss() * l.spread * .55;
        const a = Math.atan2(py - S * l.y, px - S * l.x) + (r.chance(.25) ? 0 : 1.57 + r.range(-.7, .7));
        const rad = r.range(l.r[0], l.r[1]);
        const stretch = l.fibre ? r.range(2.5, 7) : r.range(1.1, 2.2);
        x.save(); x.translate(px, py); x.rotate(a); x.scale(stretch, 1);
        const gr = x.createRadialGradient(0, 0, 0, 0, 0, rad);
        const al = r.range(l.a[0], l.a[1]) * .6;
        gr.addColorStop(0, `rgba(${l.col},${al})`); gr.addColorStop(.55, `rgba(${l.col},${al * .34})`); gr.addColorStop(1, `rgba(${l.col},0)`);
        x.fillStyle = gr; x.fillRect(-rad, -rad, rad * 2, rad * 2); x.restore();
      }
    });
    /* Dust lanes carve the cloud so it does not read as a blurry ball. */
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 90; i++) {
      const px = S * r.range(.14, .86), py = S * r.range(.14, .86), rad = r.range(14, 46);
      const gr = x.createRadialGradient(px, py, 0, px, py, rad);
      gr.addColorStop(0, `rgba(0,0,0,${r.range(.06, .22)})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    x.globalCompositeOperation = 'lighter';
    lobes.filter((l) => !l.fibre).forEach((l) => { for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * l.spread * .75, px = S * l.x + Math.cos(a) * d, py = S * l.y + Math.sin(a) * d, rad = r.range(30, 70); const gr = x.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, `rgba(${l.col},.016)`); gr.addColorStop(1, `rgba(${l.col},0)`); x.fillStyle = gr; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); } });
    return c;
  }
  /* Saturated complementary pairs: green with blue, orange with green, magenta with violet,
     amber with teal. */
  const nebulaArt = [
    nebulaSprite([
      { x: .5, y: .5, spread: 190, n: 130, r: [26, 80], a: [.035, .09], col: '10,50,225' },
      { x: .5, y: .48, spread: 150, n: 420, r: [3, 13], a: [.06, .18], col: '10,120,190', fibre: true },
      { x: .5, y: .48, spread: 120, n: 210, r: [10, 40], a: [.05, .14], col: '0,180,60' },
      { x: .5, y: .48, spread: 105, n: 420, r: [2, 10], a: [.08, .22], col: '40,235,90', fibre: true },
      { x: .47, y: .44, spread: 48, n: 90, r: [10, 28], a: [.05, .13], col: '30,250,170' },
      { x: .57, y: .57, spread: 42, n: 50, r: [8, 22], a: [.05, .12], col: '40,240,200' },
    ], 4711),
    nebulaSprite([
      { x: .5, y: .52, spread: 180, n: 80, r: [26, 72], a: [.03, .08], col: '15,40,200' },
      { x: .5, y: .48, spread: 95, n: 200, r: [10, 36], a: [.05, .13], col: '30,170,25' },
      { x: .52, y: .46, spread: 85, n: 320, r: [2, 9], a: [.08, .2], col: '90,225,50', fibre: true },
      { x: .42, y: .4, spread: 58, n: 130, r: [9, 32], a: [.06, .15], col: '245,95,0' },
      { x: .42, y: .4, spread: 62, n: 240, r: [2, 8], a: [.09, .22], col: '255,135,20', fibre: true },
      { x: .54, y: .63, spread: 60, n: 130, r: [9, 32], a: [.06, .14], col: '245,95,5' },
      { x: .54, y: .63, spread: 60, n: 220, r: [2, 8], a: [.08, .2], col: '255,130,20', fibre: true },
    ], 1729),
    nebulaSprite([
      { x: .5, y: .5, spread: 200, n: 110, r: [30, 86], a: [.03, .07], col: '50,20,210' },
      { x: .5, y: .5, spread: 110, n: 140, r: [10, 38], a: [.04, .1], col: '150,30,180' },
      { x: .5, y: .5, spread: 110, n: 320, r: [2, 9], a: [.06, .16], col: '220,70,190', fibre: true },
    ], 2207),
    nebulaSprite([
      { x: .5, y: .5, spread: 190, n: 100, r: [28, 80], a: [.03, .08], col: '0,90,150' },
      { x: .46, y: .5, spread: 110, n: 180, r: [10, 38], a: [.05, .13], col: '255,120,0' },
      { x: .46, y: .5, spread: 110, n: 340, r: [2, 9], a: [.07, .2], col: '255,170,40', fibre: true },
      { x: .6, y: .5, spread: 80, n: 160, r: [10, 34], a: [.05, .13], col: '0,200,190' },
      { x: .6, y: .5, spread: 80, n: 260, r: [2, 8], a: [.07, .18], col: '40,235,220', fibre: true },
    ], 3301),
    nebulaSprite([
      { x: .5, y: .5, spread: 210, n: 120, r: [30, 90], a: [.03, .08], col: '120,10,60' },
      { x: .5, y: .5, spread: 120, n: 180, r: [10, 38], a: [.05, .13], col: '230,40,90' },
      { x: .5, y: .5, spread: 120, n: 330, r: [2, 9], a: [.07, .2], col: '255,90,60', fibre: true },
      { x: .55, y: .45, spread: 70, n: 120, r: [8, 28], a: [.05, .12], col: '60,40,230' },
    ], 5519),
  ];
  const hazeSprite = soft(256, [[0, 'rgba(150,100,255,.55)'], [.45, 'rgba(210,90,60,.28)'], [1, 'rgba(20,10,60,0)']]);

  /* ---------- scene state ---------- */
  const THEMES = {
    cruise: { A: [10, 136, 204], AT: '#6fd0ff', B: [226, 98, 16], BT: '#ffa050', ret: '0,115,145', pip: '#00ccff' },
    survey: { A: [20, 168, 160], AT: '#7ff0e0', B: [214, 150, 40], BT: '#ffd070', ret: '0,150,140', pip: '#27f0d8' },
    nebula: { A: [150, 100, 220], AT: '#d2b0ff', B: [230, 120, 40], BT: '#ffb070', ret: '130,70,190', pip: '#c090ff' },
  };
  const S = (VS.S = {
    W: 0, H: 0, DPR: 1, F: 1,
    warp: 0, warpTarget: 0, maxWarp: 9.99, yaw: 0, pitch: 0, heading: 0, elev: 0, yawV: 0, pitchV: 0,
    showNeb: true, alertOn: false, marks: false, marksMode: 'stars', markMax: 4, reticle: 'off',
    turb: 0, density: 0, haze: 0, hazeT: 0, flash: 0, nebGain: 1, deflFactor: 1,
    tgt: null, label: null, modCap: 9.99, theme: THEMES.cruise, cpRect: null, hudTick: null, running: false, hold: false,
  });
  VS.THEMES = THEMES;
  const space = $('space'), ctx = space.getContext('2d'), hudC = $('hud'), hx = hudC.getContext('2d');
  let bg = null;
  function makeBackdrop() {
    const w = Math.ceil(S.W / 2), h = Math.ceil(S.H / 2), c = mk(w, h), x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'lighter';
    const blob = (px, py, rad, col, al) => { const gr = x.createRadialGradient(px * w, py * h, 0, px * w, py * h, rad * w); gr.addColorStop(0, `rgba(${col},${al})`); gr.addColorStop(.6, `rgba(${col},${al * .42})`); gr.addColorStop(1, `rgba(${col},0)`); x.fillStyle = gr; x.fillRect(0, 0, w, h); };
    blob(1.02, .22, .38, '26,16,180', .66); blob(.98, .62, .3, '36,18,140', .46); blob(.94, .98, .28, '70,26,130', .56); blob(.7, .08, .22, '10,30,120', .32); blob(.08, .05, .3, '6,10,50', .4);
    x.globalCompositeOperation = 'destination-out';
    const dark = (px, py, rad, al) => { const gr = x.createRadialGradient(px * w, py * h, 0, px * w, py * h, rad * w); gr.addColorStop(0, `rgba(0,0,0,${al})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); };
    dark(.8, .5, .13, .55); dark(.86, .8, .1, .45); dark(.72, .24, .12, .5);
    bg = c;
  }
  function resize() {
    S.DPR = Math.min(devicePixelRatio || 1, 1.5);
    S.W = innerWidth; S.H = innerHeight; S.F = Math.min(S.W, S.H) * .95;
    for (const c of [space, hudC]) { c.width = S.W * S.DPR; c.height = S.H * S.DPR; }
    makeBackdrop();
  }

  const SX = 2.1, SY = 1.3;
  const stars = [];
  function spawn(s, far) {
    s.x = R.range(-SX, SX); s.y = R.range(-SY, SY); s.z = far ? R.range(.72, 1) : R.range(.05, 1);
    s.c = weighted[R.int(0, weighted.length - 1)];
    const q = R();
    s.b = q < .7 ? R.range(.5, 1) : q < .93 ? R.range(1, 1.8) : R.range(1.8, 3.4);
    s.kind = 0; s.a = R.range(.6, 1);
    return s;
  }
  for (let i = 0; i < 3400; i++) stars.push(spawn({}, false));
  for (let i = 0; i < 950; i++) { const s = spawn({}, false); s.kind = 1; s.spr = R.pick(galaxies); s.b = R.chance(.9) ? R.range(4, 9) : R.range(9, 17); stars.push(s); }
  for (let i = 0; i < 7; i++) { const s = spawn({}, false); s.kind = 2; s.b = R.range(9, 18); stars.push(s); }

  /* The nebula pool: how many are live, and whether one is held as a survey target, is the
     module's choice. Entries fade in and out through k. */
  const nebulae = Array.from({ length: 12 }, (_, i) => ({ art: nebulaArt[i % nebulaArt.length], x: R.range(-1.2, 1.2), y: R.range(-.7, .7), z: R.range(.4, 1), size: R.range(1, 1.5), k: 0, on: false, hold: false, i }));
  [[.32, -.22, .8, 1.2, 0], [.05, .36, .82, 1.18, 1], [-1.15, -.52, .9, 1.05, 2]].forEach(([x, y, z, size, a], i) => { Object.assign(nebulae[i], { x, y, z, size, art: nebulaArt[a], on: true, k: 1 }); });
  function place(n) { const sp = S.dense ? .5 : 1; n.x = R.range(-1.3, 1.3) * sp; n.y = R.range(-.75, .75) * sp; n.z = R.range(.35, 1); n.size = S.dense ? R.range(1.4, 2) : R.range(1, 1.55); n.art = R.pick(nebulaArt); }

  /* profile({ count, hold, hazeT, nebGain, theme, reticle, marksMode, art }) */
  S.profile = (p) => {
    S.dense = !!p.dense;
    if (p.theme) S.theme = THEMES[p.theme] || THEMES.cruise;
    if (p.hazeT != null) S.hazeT = p.hazeT;
    if (p.nebGain != null) S.nebGain = p.nebGain;
    if (p.reticle) S.reticle = p.reticle;
    if (p.marksMode) S.marksMode = p.marksMode;
    if (p.count != null) {
      nebulae.forEach((n, i) => {
        const want = i < p.count;
        if (want && !n.on) { place(n); n.k = 0; }
        n.on = want;
      });
    }
    if (p.hold != null) { const t = nebulae[0]; t.hold = p.hold >= 0; S.hold = t.hold; if (t.hold) { t.art = nebulaArt[p.hold % nebulaArt.length]; t.z = .95; t.x = .5; t.y = -.1; t.size = 1.05; t.k = Math.min(t.k, .2); } }
    else if (p.count != null) { nebulae[0].hold = false; S.hold = false; S.tgt = null; }
  };
  S.retarget = (artIdx) => { const t = nebulae[0]; t.art = nebulaArt[artIdx % nebulaArt.length]; t.z = .98; t.k = 0; t.x = .6; t.y = -.15; };
  S.artImage = (idx) => { const a = nebulaArt[idx % nebulaArt.length], c = mk(360, 360), x = c.getContext('2d'); x.fillStyle = '#02050a'; x.fillRect(0, 0, 360, 360); x.globalCompositeOperation = 'lighter'; x.drawImage(a, 0, 0, 360, 360); x.drawImage(a, 0, 0, 360, 360); return c.toDataURL('image/jpeg', .88); };
  S.snap = () => { nebulae.forEach((n) => { n.k = n.on && S.showNeb ? 1 : 0; }); S.haze = S.hazeT; };
  S.nebulaeLive = () => nebulae.filter((n) => n.on).length;

  /* ---------- the picture ---------- */
  let t0 = 0;
  function drawSpace(dt, now) {
    const { W, H, F, warp } = S, cx = W / 2, cy = H / 2, cpRect = S.cpRect;
    const T = now / 1000;
    /* turbulence shakes the whole picture by a few pixels */
    const sh = S.turb * 5.5 * (S.deflFactor), shx = (Math.sin(T * 13.1) * .6 + Math.sin(T * 7.7 + 1) * .4) * sh, shy = (Math.sin(T * 11.3 + 2) * .6 + Math.sin(T * 5.9) * .4) * sh;
    ctx.setTransform(S.DPR, 0, 0, S.DPR, shx * S.DPR, shy * S.DPR);
    const speed = (.00028 + warp * warp * .00062 + warp * .0007) * dt;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(bg, -24 - S.yaw * 18, -14 - S.pitch * 12, W + 48, H + 28);
    ctx.globalCompositeOperation = 'lighter';
    let dens = 0; S.tgt = null;
    for (const n of nebulae) {
      n.k += ((n.on && S.showNeb ? 1 : 0) - n.k) * Math.min(1, .05 * dt);
      if (n.k < .008) continue;
      if (n.hold) {
        n.z += (.5 - n.z) * .012 * dt;
        n.x += S.yawV * dt * .34 * n.z; n.y += S.pitchV * dt * .34 * n.z;
        n.x += ((.05 * W) / (F * .5) * n.z - n.x) * .0016 * dt; n.y += ((-.03 * H) / (F * .5) * n.z - n.y) * .0016 * dt;
      } else {
        n.z -= speed * .22;
        n.x += S.yawV * dt * .34 * n.z; n.y += S.pitchV * dt * .34 * n.z;
        if (n.z < .14) { place(n); n.z = 1; }
      }
      const fade = n.hold ? Math.min(1, (1 - n.z) * 6) : Math.min(1, (1 - n.z) / .12) * Math.min(1, (n.z - .14) / .1);
      const s = (n.size * F * .5) / n.z;
      ctx.globalAlpha = Math.max(0, fade) * Math.max(.22, 1 - warp * .1) * n.k * S.nebGain;
      let ncx = cx + (n.x / n.z) * F * .5, ncy = cy + (n.y / n.z) * F * .5;
      if (n.hold) S.tgt = { x: ncx, y: ncy, r: s * .22, k: n.k * fade };
      else if (cpRect) {
        const rad = s * .4, nx = clamp(ncx, cpRect.left, cpRect.right), ny = clamp(ncy, cpRect.top, cpRect.bottom);
        const ddx = ncx - nx, ddy = ncy - ny, dist = Math.hypot(ddx, ddy);
        if (dist < rad) { if (dist > .01) { ncx += (ddx / dist) * (rad - dist); ncy += (ddy / dist) * (rad - dist); } else { ncx = cpRect.left - rad; ncy = cpRect.top - rad; } }
      }
      ctx.drawImage(n.art, ncx - s / 2, ncy - s / 2, s, s);
      if (!n.hold) dens += n.k * clamp((.78 - n.z) / .45) * clamp(1.2 - Math.hypot(n.x, n.y) / (n.z * 1.5));
    }
    S.density += (clamp(dens * .55) - S.density) * .03 * dt;
    S.turb += (clamp(S.density * (.45 + warp * .1)) - S.turb) * .04 * dt;
    /* haze: the cloud's own glow, filling the glass */
    S.haze += (S.hazeT - S.haze) * .02 * dt;
    const hz = S.haze * (.8 + .2 * Math.sin(T * .7)) + S.density * .22;
    if (hz > .01) { ctx.globalAlpha = clamp(hz, 0, .6); ctx.drawImage(hazeSprite, -W * .1, -H * .1, W * 1.2, H * 1.2); }
    if (S.flash > .01) { ctx.globalAlpha = S.flash; ctx.fillStyle = 'rgb(150,170,255)'; ctx.fillRect(0, 0, W, H); S.flash *= Math.pow(.9, dt); }
    const dim = 1 - S.density * .35;
    const streak = warp > 1.2 ? Math.min(1, (warp - 1.2) / 3) : 0;
    for (const s of stars) {
      s.z -= speed;
      s.x += S.yawV * dt * s.z; s.y += S.pitchV * dt * s.z;
      if (s.x > SX) s.x -= 2 * SX; else if (s.x < -SX) s.x += 2 * SX;
      if (s.y > SY) s.y -= 2 * SY; else if (s.y < -SY) s.y += 2 * SY;
      if (s.z < .035) { spawn(s, true); if (s.kind === 1) s.b = R.chance(.9) ? R.range(4, 9) : R.range(9, 17); if (s.kind === 2) s.b = R.range(9, 18); continue; }
      const sx = cx + (s.x / s.z) * F * .5, sy = cy + (s.y / s.z) * F * .5;
      if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 60) { if (s.z < .5) spawn(s, true); continue; }
      const fadeIn = Math.min(1, (1 - s.z) / .12) * dim;
      const near = Math.pow(1 / s.z, .62);
      if (s.kind === 1) { const d = Math.min(s.b * near * .95, 42); ctx.globalAlpha = fadeIn; ctx.drawImage(s.spr, sx - d / 2, sy - d / 2, d, d); continue; }
      if (s.kind === 2) { const d = Math.min(s.b * near * 2.4, 64); ctx.globalAlpha = fadeIn; ctx.drawImage(flareBlue, sx - d / 2, sy - d / 2, d, d); continue; }
      const size = s.b * near;
      ctx.globalAlpha = fadeIn * s.a;
      if (streak > 0) {
        const dz = speed * (2 + streak * 5);
        const px = cx + (s.x / (s.z + dz)) * F * .5, py = cy + (s.y / (s.z + dz)) * F * .5;
        ctx.strokeStyle = `rgb(${STAR_COL[s.c][0]},${STAR_COL[s.c][1]},${STAR_COL[s.c][2]})`;
        ctx.globalAlpha *= .75; ctx.lineWidth = Math.min(2, size * .42); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx, sy); ctx.stroke();
      } else if (size < 1.1) {
        ctx.fillStyle = `rgb(${STAR_COL[s.c][0]},${STAR_COL[s.c][1]},${STAR_COL[s.c][2]})`;
        ctx.fillRect(sx, sy, 1.15, 1.15);
      } else {
        const d = Math.min(size * 4.1, 28); ctx.drawImage(starSprites[s.c], sx - d / 2, sy - d / 2, d, d);
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- HUD: rulers, reticle, ref marks ---------- */
  const marks = Array.from({ length: 4 }, () => ({ s: null, code: '', sub: '', ang: 0 }));
  const CONST = ['AND', 'ANT', 'APS', 'AQL', 'ARA', 'AUR', 'BOO', 'CAE', 'CAM', 'CAP', 'CEN', 'CET', 'CRA', 'CYG', 'DRA', 'ERI', 'GEM', 'HYA', 'LEO', 'LYR', 'ORI', 'PEG', 'PER', 'PUP', 'TAU', 'VEL'];
  VS.CONST = CONST;
  S.pickMarks = () => {
    const big = stars.filter((s) => !s.kind && s.b > 1.2 && s.z > .25 && s.z < .85 && Math.abs(s.x / s.z) < 1.5 && Math.abs(s.y / s.z) < .75);
    marks.forEach((m, i) => { m.s = R.pick(big); m.ang = i * 1.5708 + R.range(.2, .6); m.code = `${R.pick(CONST)}. ${R.int(10, 99)}.${R.int(1, 9)}-${R.int(1, 9)}`; m.sub = S.marksMode === 'target' ? `${R.range(.4, 9).toFixed(1)} LY` : `TYPE ${R.pick('OBAFGKM')}-${R.pick(['I', 'II', 'III', 'IV', 'V'])}`; });
  };
  const fmtDeg = (v) => ((Math.round(v) % 360) + 360) % 360;
  function pill(x, y, code, sub, a) {
    hx.globalAlpha = a; hx.textAlign = 'left'; hx.font = '500 17px Oswald'; hx.fillStyle = '#e2e2e2'; hx.fillText(code, x, y);
    hx.fillStyle = '#888'; hx.beginPath(); hx.roundRect(x, y + 9, 74, 11, 5.5); hx.fill();
    hx.fillStyle = '#000'; hx.fillRect(x + 9, y + 9, 2, 11);
    hx.fillStyle = '#111'; hx.font = '500 9px Oswald'; hx.fillText(sub, x + 15, y + 15);
  }
  function drawHUD(t) {
    const { W, H, F } = S;
    hx.setTransform(S.DPR, 0, 0, S.DPR, 0, 0);
    hx.clearRect(0, 0, W, H);
    const cx = W / 2, th = S.theme, al = S.alertOn;
    const wash = hx.createLinearGradient(0, 0, 0, 78); wash.addColorStop(0, 'rgba(0,0,0,.5)'); wash.addColorStop(1, 'rgba(0,0,0,0)');
    hx.fillStyle = wash; hx.fillRect(0, 0, W, 78);
    const reach = Math.min(cx - 210, 780);
    const A = al ? 'rgb(235,52,26)' : `rgb(${th.A})`, AT = al ? '#ff8d73' : th.AT;
    const fade = (dx, max) => Math.max(0, 1 - Math.pow(Math.abs(dx) / max, 3.4));
    hx.textAlign = 'center'; hx.textBaseline = 'middle';
    const pxDeg = 400 / 30;
    hx.lineWidth = 1;
    for (let dx = -reach; dx < reach; dx += 24) { hx.globalAlpha = fade(dx, reach); hx.fillStyle = A; hx.fillRect(cx + dx, 7, 22, 5); }
    const off = ((S.heading % 1) + 1) % 1;
    for (let d = Math.ceil(-reach / pxDeg); d * pxDeg < reach; d++) {
      const dx = (d - off) * pxDeg, val = fmtDeg(S.heading - off + d);
      hx.globalAlpha = fade(dx, reach);
      const major = val % 10 === 0, x = cx + dx;
      hx.fillStyle = major ? AT : A;
      hx.fillRect(x, 11, 1, major ? 11 : 5);
      if (val % 30 === 0) { hx.fillStyle = A; hx.fillRect(x - 15, 12, 30, 15); hx.fillStyle = '#04161f'; hx.font = '500 14px Oswald'; hx.fillText(String(val), x, 20); }
    }
    const B = al ? 'rgb(205,36,14)' : `rgb(${th.B})`, BT = al ? '#ff6a4c' : th.BT;
    const reach2 = Math.min(cx - 210, 590), px2 = 17.5;
    const arcY = (dx) => 38 + Math.pow(dx / 590, 2) * 13;
    for (let dx = -reach2; dx < reach2; dx += 12) { hx.globalAlpha = fade(dx, reach2) * .34; hx.fillStyle = B; const y = arcY(dx); hx.fillRect(cx + dx, 26, 12.5, y - 26); }
    for (let d = -40; d <= 40; d += 10) { const dx = d * px2; if (Math.abs(dx) > reach2) continue; hx.globalAlpha = fade(dx, reach2); hx.fillStyle = BT; hx.fillRect(cx + dx - .75, 12, 1.5, arcY(dx) - 12); }
    hx.beginPath();
    for (let dx = -reach2; dx <= reach2; dx += 12) { const y = arcY(dx); if (dx === -reach2) hx.moveTo(cx + dx, y); else hx.lineTo(cx + dx, y); }
    hx.globalAlpha = .3; hx.strokeStyle = B; hx.lineWidth = 7; hx.stroke();
    hx.globalAlpha = 1; hx.lineWidth = 2.5; hx.setLineDash([10, 2]); hx.stroke(); hx.setLineDash([]);
    const off2 = ((S.elev % 1) + 1) % 1;
    for (let d = Math.ceil(-reach2 / px2); d * px2 < reach2; d++) {
      const dx = (d - off2) * px2, val = Math.round(S.elev - off2 + d), y = arcY(dx), x = cx + dx;
      hx.globalAlpha = fade(dx, reach2);
      hx.fillStyle = val % 10 === 0 ? BT : B;
      hx.fillRect(x, y, 1, val % 10 === 0 ? 9 : 5);
      if (val % 10 === 0) { hx.fillStyle = B; hx.fillRect(x - 12, y - 8, 24, 14); hx.fillStyle = '#160700'; hx.font = '500 13px Oswald'; hx.fillText(String(val), x, y - 1); }
    }
    hx.globalAlpha = 1; hx.fillStyle = al ? '#ff5a3c' : th.pip;
    hx.fillRect(cx - 1.5, 2, 3, 6);
    hx.fillStyle = BT; hx.fillRect(cx - 1.5, 30, 3, 5);

    /* Target reticle: dashed additive rings, centred on the held target when there is one */
    const mode = al && S.reticle === 'off' ? 'centre' : S.reticle;
    const tg = S.tgt;
    const rcx = mode === 'target' && tg ? tg.x : cx, rcy = mode === 'target' && tg ? tg.y : H / 2;
    const rk = mode === 'target' ? (tg ? tg.k : 0) : 1;
    const RS = Math.min(W, H) * (mode === 'target' ? .28 : .42);
    if (mode !== 'off' && rk > .02) {
      hx.save(); hx.translate(rcx, rcy); hx.globalCompositeOperation = 'lighter';
      const col = al ? '179,51,0' : th.ret;
      [[.105, 2, 10, .8], [.54, 1.5, 0, .55], [.65, 6, 180, .65], [.667, 1.5, 0, .5], [.76, 2, 240, .55], [.798, 9, 4, .3], [.865, 2, 150, .45]].forEach(([r, w, n, a], i) => {
        hx.strokeStyle = `rgba(${col},${a * rk})`; hx.lineWidth = w;
        const rr = r * RS, c = 2 * Math.PI * rr;
        hx.setLineDash(n ? [(c / n) * .62, (c / n) * .38] : []);
        hx.lineDashOffset = t * (i % 2 ? 9 : -6);
        hx.beginPath(); hx.arc(0, 0, rr, 0, 6.2832); hx.stroke();
      });
      hx.setLineDash([]);
      hx.strokeStyle = `rgba(${col},${.75 * rk})`; hx.lineWidth = 2;
      const b = RS * .1;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, c]) => { hx.beginPath(); hx.moveTo(a * b, c * (b - 12)); hx.lineTo(a * b, c * b); hx.lineTo(a * (b - 12), c * b); hx.stroke(); });
      hx.restore();
    }
    hx.globalAlpha = 1;
    /* Survey label rides on the reticle */
    if (mode === 'target' && tg && S.label && rk > .5) {
      const lx = rcx + RS * .62, ly = rcy - RS * .62;
      hx.globalAlpha = .9; hx.strokeStyle = 'rgba(226,226,226,.6)'; hx.lineWidth = 1; hx.beginPath(); hx.moveTo(rcx + RS * .42, rcy - RS * .42); hx.lineTo(lx - 4, ly + 4); hx.lineTo(lx + 150, ly + 4); hx.stroke();
      pill(lx, ly - 12, S.label.code, S.label.sub, .95);
    }
    /* Ref marks */
    if (S.marks && S.markMax > 0) {
      hx.textAlign = 'left';
      if (S.marksMode === 'target' && tg) {
        marks.slice(0, S.markMax).forEach((m, i) => {
          const a = m.ang + t * .03, r0 = RS * .865, r1 = RS * 1.0 + 26;
          const x0 = rcx + Math.cos(a) * r0, y0 = rcy + Math.sin(a) * r0, x1 = rcx + Math.cos(a) * r1, y1 = rcy + Math.sin(a) * r1;
          hx.globalAlpha = .75; hx.strokeStyle = '#d8d8d8'; hx.lineWidth = 1; hx.beginPath(); hx.moveTo(x0, y0); hx.lineTo(x1, y1); hx.lineTo(x1 + (Math.cos(a) >= 0 ? 24 : -24), y1); hx.stroke();
          hx.fillStyle = '#e8e8e8'; hx.fillRect(x0 - 2, y0 - 2, 4, 4);
          const lx = Math.cos(a) >= 0 ? x1 + 28 : x1 - 28 - 74;
          pill(lx, y1 - 4, `REF.${String.fromCharCode(65 + i)}-${m.code.slice(-3)}`, m.sub, .9);
        });
      } else {
        marks.slice(0, S.markMax).forEach((m) => {
          const s = m.s; if (!s || s.z < .08) return;
          const x = cx + (s.x / s.z) * F * .5 + 8, y = H / 2 + (s.y / s.z) * F * .5 - 14;
          if (x < 20 || x > W - 150 || y < 70 || y > H - 40) return;
          pill(x, y, m.code, m.sub, .92);
        });
      }
    }
    hx.globalAlpha = 1;
  }

  /* ---------- frame loop ---------- */
  let lastT = 0, hudLast = 0;
  function frame(ts) {
    if (!S.running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(3, (ts - lastT) / 16.67); lastT = ts;
    S.warp += (S.warpTarget - S.warp) * .025 * dt;
    if (Math.abs(S.warp - S.warpTarget) < .004) S.warp = S.warpTarget;
    S.heading -= S.yawV * dt * 40; S.elev += S.pitchV * dt * 40;
    S.yaw = clamp(S.yaw + S.yawV * dt * 10, -1, 1); S.pitch = clamp(S.pitch + S.pitchV * dt * 10, -1, 1);
    const damp = Math.pow(1 - .0006, dt); S.yawV *= damp; S.pitchV *= damp;
    drawSpace(dt, ts);
    if (ts - hudLast > 50) { hudLast = ts; drawHUD(ts / 1000); S.hudTick && S.hudTick(ts); }
  }
  S.start = () => { if (S.running) return; S.running = true; lastT = performance.now(); requestAnimationFrame(frame); };
  S.drawOnce = () => { drawSpace(0, 0); drawHUD(0); S.hudTick && S.hudTick(0); };
  S.resize = resize;
  VS.nebulaArtCount = nebulaArt.length;
})();
