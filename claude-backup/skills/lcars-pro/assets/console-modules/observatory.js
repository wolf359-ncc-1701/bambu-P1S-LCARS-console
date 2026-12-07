/* Observatory Feed module: procedural deep-sky imaging viewer.
   Generates nebulae, spiral galaxies, globular clusters and ringed planets once per target
   onto cached offscreen canvases, displayed inside LCARS corner brackets with rulers,
   target reticle, scan overlay, 20-station link array, scrollable catalogue, terminal feed
   and spectral flux plot. */
(function () {
  'use strict';

  const VX = 560, VY = 230, VW = 900, VH = 506;
  const CW = 980, CH = 550; // offscreen canvas size (margin for slow drift without edge reveal)
  const LX = 231, LW = 277; // left catalogue column (safe clear of left vertical ruler)
  const RX = 1480, RW = 316; // right information column
  const TX = 560, TY = 768, TW = 900, TH = 124; // bottom terminal strip
  const LIST_Y = 208, LIST_H = 504, ITEM_H = 48, ITEM_P = 54;

  const STATIONS = [
    'ARQ-01', 'VLT-02', 'KPR-03', 'SOL-04', 'CER-05', 'LYR-06', 'DEN-07', 'VEL-08', 'RIG-09', 'ALT-10',
    'CYG-11', 'ORI-12', 'TAU-13', 'GEM-14', 'CAS-15', 'DRN-16', 'ANT-17', 'POL-18', 'MIR-19', 'OBS-20',
  ];

  const CATALOG = [
    {
      code: 'OB-4471.2', name: 'Vela Filament VII', kind: 'nebula', type: 'Emission Nebula', shortType: 'NEBULA', band: 'H-ALPHA',
      ra: '08h 35m 21.4s', dec: '-45° 10\' 34"', gal: '263.9° / -03.3°', dist: '2,840 ly',
      exp: '14,400s • F/8.2 • H-ALPHA / OIII', expPct: 0.84, snr: '68.4 dB', mag: '+7.2',
      seed: 1107, pal: [[28, 178, 214], [228, 72, 46]],
      pois: [[448, 252, 'ION FRONT A'], [612, 198, 'PILLAR KNOT'], [312, 316, 'DUST LANE'], [528, 344, 'OB CLUSTER']],
      spec: [[410, .18, 22], [486, .58, 11], [501, .92, 10], [656, .98, 12], [672, .48, 13]], base: 0.14,
      caption: [
        'Ionized hydrogen curtains sculpted by',
        'radiation pressure from embedded OB',
        'stars. Complementary OIII filaments',
        'trace high-velocity shock boundaries',
        'along the dense western dust ridge.',
      ],
    },
    {
      code: 'OB-4489.7', name: 'Aurelia Grand Spiral', kind: 'galaxy', type: 'Spiral Galaxy', shortType: 'SPIRAL', band: 'OPT-NIR',
      ra: '12h 29m 46.8s', dec: '+14° 24\' 52"', gal: '282.4° / +76.1°', dist: '41.6 Mly',
      exp: '21,600s • F/6.4 • BROAD OPT-NIR', expPct: 0.92, snr: '54.2 dB', mag: '+9.8',
      seed: 2219, rot: -0.34, tilt: 0.62, arms: 2, tight: 0.34, bar: 0.16,
      pois: [[450, 253, 'BULGE CORE'], [628, 214, 'ARM II KNOT'], [286, 294, 'HII CHAIN'], [540, 362, 'OUTER DISC']],
      spec: [[440, .52, 75], [530, .74, 95], [656, .68, 26], [760, .60, 85], [840, .44, 65]], base: 0.24,
      caption: [
        'Two-arm grand-design spiral exhibiting',
        'symmetric logarithmic pitch across',
        'sixty kiloparsecs. Warm stellar bulge',
        'transitions cleanly into young blue',
        'star-forming arcs and narrow dust.',
      ],
    },
    {
      code: 'OB-4512.0', name: 'Carina Halo Cluster', kind: 'cluster', type: 'Globular Cluster', shortType: 'CLUSTER', band: 'UV-B',
      ra: '16h 41m 41.2s', dec: '+36° 27\' 36"', gal: '059.0° / +40.9°', dist: '25,100 ly',
      exp: '9,200s • F/9.0 • UBV PHOTOMETRY', expPct: 0.66, snr: '74.1 dB', mag: '+5.8',
      seed: 3341, tint: [246, 218, 166],
      pois: [[458, 256, 'DENSE CORE'], [554, 192, 'RED GIANT'], [342, 298, 'BLUE STRAG'], [492, 378, 'TIDAL HALO']],
      spec: [[430, .38, 65], [545, .82, 95], [640, .76, 85], [740, .58, 80], [850, .42, 70]], base: 0.22,
      caption: [
        'Ancient metal-poor stellar sphere of',
        'over four hundred thousand gravitation-',
        'ally bound stars. Core density peaks',
        'sharply with blue stragglers mixed',
        'among luminous orange giant branches.',
      ],
    },
    {
      code: 'OB-4538.5', name: 'Kestrel VI System', kind: 'planet', type: 'Ringed Gas Giant', shortType: 'PLANET', band: 'CH4-IR',
      ra: '19h 14m 09.1s', dec: '-22° 41\' 18"', gal: '015.2° / -14.8°', dist: '18.4 ly',
      exp: '1,840s • F/14.0 • METHANE + VIS', expPct: 0.42, snr: '88.6 dB', mag: '+1.4',
      seed: 4453, rTilt: -0.28, rFlat: 0.26, sunAng: -0.42,
      bands: ['#c9a97c', '#9d7d57', '#d8bf97', '#7b6246', '#b8986c', '#63503c'], ringHue: [204, 186, 154],
      pois: [[450, 250, 'EQUAT BELT'], [636, 218, 'CASSINI GAP'], [532, 166, 'RING SHADOW'], [264, 296, 'SHEPHERD I']],
      spec: [[460, .76, 80], [560, .86, 70], [619, -.36, 16], [727, -.42, 18], [890, -.38, 22]], base: 0.44,
      caption: [
        'High-albedo ringed giant imaged at',
        'thirty-eight degrees solar phase.',
        'Crisp planetary shadow bisects the',
        'icy B-ring arc while zonal ammonia',
        'bands show calm equatorial shear.',
      ],
    },
    {
      code: 'OB-4560.4', name: 'Bipolar Shroud IX', kind: 'nebula', type: 'Planetary Nebula', shortType: 'NEBULA', band: 'OIII / NII',
      ra: '20h 58m 17.5s', dec: '+44° 19\' 08"', gal: '085.4° / -00.8°', dist: '4,120 ly',
      exp: '16,800s • F/8.2 • NARROWBAND', expPct: 0.88, snr: '63.9 dB', mag: '+8.4',
      seed: 5512, pal: [[42, 118, 232], [238, 144, 44]],
      pois: [[454, 252, 'WHITE DWARF'], [324, 206, 'NORTH LOBE'], [590, 304, 'SOUTH LOBE'], [440, 146, 'OUTFLOW RIM']],
      spec: [[434, .34, 12], [486, .66, 10], [501, .96, 11], [656, .84, 12], [658, .72, 10]], base: 0.10,
      caption: [
        'Symmetric twin-lobe outflow ejected',
        'by a hot central remnant. Fast polar',
        'winds inflate cobalt-cyan cavities',
        'rimmed by warm amber nitrogen shocks',
        'expanding at forty kilometers/sec.',
      ],
    },
    {
      code: 'OB-4594.1', name: 'Tarsis Barred Disc', kind: 'galaxy', type: 'Barred Spiral', shortType: 'SPIRAL', band: 'OPT-B',
      ra: '03h 18m 54.0s', dec: '-66° 29\' 51"', gal: '283.7° / -44.6°', dist: '58.2 Mly',
      exp: '24,000s • F/6.4 • DEEP COMPOSITE', expPct: 0.96, snr: '51.0 dB', mag: '+10.3',
      seed: 6623, rot: 0.48, tilt: 0.46, arms: 2, tight: 0.30, bar: 0.42,
      pois: [[450, 253, 'CENTRAL BAR'], [664, 308, 'STARBURST'], [250, 204, 'TIDAL TAIL'], [498, 174, 'DUST SPUR']],
      spec: [[420, .48, 70], [520, .70, 90], [656, .76, 22], [750, .62, 85], [860, .45, 70]], base: 0.22,
      caption: [
        'Prominent central stellar bar funnels',
        'molecular gas inward toward a bright',
        'nuclear ring. Outer arms show subtle',
        'asymmetric warping from a past tidal',
        'encounter with a dwarf companion.',
      ],
    },
    {
      code: 'OB-4617.8', name: 'Borealis Ice Giant', kind: 'planet', type: 'Tilted Ice Giant', shortType: 'PLANET', band: 'VIS-NIR',
      ra: '05h 42m 11.7s', dec: '+19° 08\' 43"', gal: '188.4° / -05.6°', dist: '31.7 ly',
      exp: '2,400s • F/14.0 • CYAN CONTINUUM', expPct: 0.48, snr: '81.3 dB', mag: '+2.6',
      seed: 7731, rTilt: 0.42, rFlat: 0.31, sunAng: -0.25,
      bands: ['#6ea8c2', '#4c809c', '#88bfd6', '#3d6984', '#5b92ad', '#2e5169'], ringHue: [142, 184, 206],
      pois: [[452, 254, 'POLAR HOOD'], [602, 336, 'EPSILON ARC'], [544, 184, 'UMBRA CUT'], [316, 172, 'ICE MOON']],
      spec: [[450, .88, 70], [540, .76, 65], [619, -.44, 18], [727, -.50, 20], [890, -.46, 24]], base: 0.38,
      caption: [
        'Steeply inclined cyan ice giant with',
        'translucent narrow dust rings. Deep',
        'methane absorption suppresses red',
        'continuum while high-altitude cirrus',
        'streaks frame the sunlit polar hood.',
      ],
    },
    {
      code: 'OB-4643.6', name: 'Cinder Veil Cloud', kind: 'nebula', type: 'Reflection Nebula', shortType: 'NEBULA', band: 'SII / OIII',
      ra: '06h 09m 38.2s', dec: '+20° 30\' 12"', gal: '189.9° / +00.4°', dist: '5,480 ly',
      exp: '18,000s • F/8.2 • DUAL BAND', expPct: 0.90, snr: '61.5 dB', mag: '+8.9',
      seed: 8845, pal: [[34, 198, 158], [216, 54, 128]],
      pois: [[432, 238, 'GLOBULE 04'], [580, 294, 'ROSE RIDGE'], [296, 212, 'EMERALD ARC'], [486, 370, 'PROTO-STAR']],
      spec: [[410, .24, 24], [486, .52, 12], [501, .86, 12], [656, .92, 14], [672, .74, 12]], base: 0.16,
      caption: [
        'Seafoam-cyan reflection sheets cross',
        'deep rose sulfur-ionized ridges inside',
        'a turbulent molecular cloud. Compact',
        'dark Bok globules mark active sites',
        'of low-mass protostellar collapse.',
      ],
    },
    {
      code: 'OB-4672.9', name: 'Alcyone Star Sphere', kind: 'cluster', type: 'Core-Collapse Cluster', shortType: 'CLUSTER', band: 'OPT-V',
      ra: '17h 50m 13.0s', dec: '-37° 03\' 05"', gal: '353.6° / -05.0°', dist: '19,800 ly',
      exp: '11,400s • F/9.0 • HIGH-RES V/I', expPct: 0.72, snr: '77.8 dB', mag: '+6.1',
      seed: 9917, tint: [228, 224, 214],
      pois: [[442, 248, 'CUSPY CORE'], [534, 286, 'GIANT PAIR'], [356, 184, 'HALO STREAM'], [612, 218, 'FIELD STAR']],
      spec: [[440, .44, 70], [550, .86, 95], [660, .74, 85], [770, .54, 80], [870, .38, 65]], base: 0.20,
      caption: [
        'Post-core-collapse globular cluster',
        'showing an exceptionally steep central',
        'luminosity cusp. High-resolution plate',
        'resolves thousands of sub-giant stars',
        'to within two arcseconds of center.',
      ],
    },
    {
      code: 'OB-4705.3', name: 'Delphini Tri-Spiral', kind: 'galaxy', type: 'Multi-Arm Spiral', shortType: 'SPIRAL', band: 'Hα + OPT',
      ra: '10h 19m 58.6s', dec: '+41° 25\' 09"', gal: '178.3° / +56.4°', dist: '67.4 Mly',
      exp: '25,200s • F/6.4 • MULTI-EPOCH', expPct: 0.94, snr: '49.7 dB', mag: '+10.8',
      seed: 1049, rot: 0.14, tilt: 0.74, arms: 3, tight: 0.38, bar: 0.06,
      pois: [[450, 253, 'ACTIVE NUCLEUS'], [598, 174, 'ARM III ARC'], [316, 332, 'HII SUPERBUB'], [642, 314, 'OUTER SPUR']],
      spec: [[430, .56, 75], [520, .72, 95], [656, .88, 18], [740, .56, 80], [850, .42, 70]], base: 0.21,
      caption: [
        'Nearly face-on three-arm spiral rich',
        'in luminous H-alpha star-forming knots',
        'distributed along feathering spurs.',
        'Compact warm core indicates quiescent',
        'accretion with low nuclear extinction.',
      ],
    },
    {
      code: 'OB-4731.6', name: 'Sable Super-Jovian', kind: 'planet', type: 'Ringed Super-Giant', shortType: 'PLANET', band: 'NIR-K',
      ra: '22h 06m 44.3s', dec: '-09° 52\' 27"', gal: '049.1° / -47.9°', dist: '44.2 ly',
      exp: '3,100s • F/14.0 • THERMAL + VIS', expPct: 0.56, snr: '79.2 dB', mag: '+3.1',
      seed: 1187, rTilt: -0.16, rFlat: 0.23, sunAng: -0.58,
      bands: ['#b87e58', '#86543b', '#d09b72', '#643d2b', '#a46d4c', '#4c2e22'], ringHue: [194, 166, 138],
      pois: [[448, 248, 'STORM OVAL'], [662, 232, 'OUTER RING'], [536, 206, 'SHADOW EDGE'], [248, 274, 'INNER ANSA']],
      spec: [[470, .62, 75], [580, .82, 80], [619, -.30, 16], [727, -.38, 18], [890, -.32, 20]], base: 0.40,
      caption: [
        'Massive ochre gas giant ringed by a',
        'broad silicate-ice debris disc. Deep',
        'terminator shadow reveals an oval',
        'anticyclone and dark ring-shadow bands',
        'projected across the southern tropics.',
      ],
    },
    {
      code: 'OB-4768.0', name: 'Pyxis Outer Swarm', kind: 'cluster', type: 'Halo Globular', shortType: 'CLUSTER', band: 'OPT-B/R',
      ra: '09h 07m 57.8s', dec: '-37° 13\' 17"', gal: '261.3° / +07.0°', dist: '128,000 ly',
      exp: '15,600s • F/9.0 • DEEP HALO', expPct: 0.78, snr: '66.4 dB', mag: '+8.2',
      seed: 1293, tint: [212, 224, 242],
      pois: [[462, 250, 'CORE REGION'], [358, 224, 'HORIZONTAL BR'], [574, 316, 'OUTER SHELL'], [438, 148, 'TAIL TRACE']],
      spec: [[430, .54, 70], [535, .80, 90], [645, .68, 85], [755, .50, 80], [860, .36, 70]], base: 0.19,
      caption: [
        'Remote outer-halo globular cluster',
        'orbiting high above the galactic plane.',
        'Well-populated blue horizontal branch',
        'and sparse tidal outskirts point to an',
        'accreted dwarf-galaxy origin epoch.',
      ],
    },
  ];

  const CSS = `
  .obs-row { cursor: pointer; }
  .obs-row rect.obs-bg { transition: fill .2s ease, stroke .2s ease; }
  .obs-row:hover rect.obs-bg { filter: brightness(1.3); }
  .obs-list-inner { transition: transform .55s cubic-bezier(.5,0,.25,1); }
  .obs-bracket { transition: transform 1.15s cubic-bezier(.5,0,.2,1.06), opacity .5s ease; }
  .obs-canvas { display: block; will-change: transform, filter, opacity; }
  @media (prefers-reduced-motion: reduce) {
    .obs-list-inner, .obs-bracket, .obs-canvas, .obs-row rect.obs-bg { transition: none !important; }
  }
  `;

  /* ---------- procedural sky rendering (cached once per target) ---------- */
  const spriteCache = new Map();
  function glowSprite(rgb, size) {
    const key = `${rgb[0]},${rgb[1]},${rgb[2]}:${size}`;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d'), h = size / 2;
    const grad = g.createRadialGradient(h, h, 0, h, h, h);
    grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`);
    grad.addColorStop(0.28, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.52)`);
    grad.addColorStop(0.62, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.14)`);
    grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    spriteCache.set(key, c);
    return c;
  }

  const STAR_TINTS = [
    [172, 212, 250], [204, 224, 246], [236, 232, 220], [246, 214, 166], [240, 166, 118],
  ];

  function drawStar(ctx, x, y, r, rgb, alpha, spikes) {
    ctx.globalAlpha = alpha;
    if (r < 1.35) {
      ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      ctx.fillRect(x - r * 0.5, y - r * 0.5, r, r);
    } else {
      const sp = glowSprite(rgb, 32), d = r * 4.4;
      ctx.drawImage(sp, x - d / 2, y - d / 2, d, d);
    }
    if (spikes) {
      const len = r * (6.5 + spikes * 4);
      ctx.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(alpha * 0.55).toFixed(2)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
      ctx.moveTo(x, y - len * 0.85); ctx.lineTo(x, y + len * 0.85);
      ctx.stroke();
    }
  }

  function drawStarField(ctx, w, h, r, count, brightSpikes) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
      const x = r() * w, y = r() * h;
      const p = r();
      const rad = p < 0.78 ? r.range(0.55, 1.15) : p < 0.96 ? r.range(1.2, 2.0) : r.range(2.1, 3.3);
      const tint = r.pick(STAR_TINTS);
      const alpha = p < 0.78 ? r.range(0.18, 0.58) : r.range(0.58, 0.94);
      drawStar(ctx, x, y, rad, tint, alpha, brightSpikes && p > 0.986 ? r.range(0.5, 1.2) : 0);
    }
    ctx.restore();
  }

  function fillSkyBg(ctx, w, h, tint) {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, tint || '#050a14');
    bg.addColorStop(1, '#010307');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  function drawNebula(ctx, w, h, item, r) {
    fillSkyBg(ctx, w, h, '#040812');
    drawStarField(ctx, w, h, r, 620, false);

    const [colA, colB] = item.pal;
    const spA = glowSprite(colA, 128), spB = glowSprite(colB, 128);
    const spHot = glowSprite([236, 224, 210], 96);
    const spDark = glowSprite([2, 4, 9], 128);

    // 4 curved filament spines across the center
    const spines = [];
    for (let s = 0; s < 4; s++) {
      const pts = [];
      let px = w * r.range(0.16, 0.34), py = h * r.range(0.22, 0.78);
      const ang0 = r.range(-0.45, 0.45);
      for (let k = 0; k < 18; k++) {
        pts.push([px, py]);
        px += r.range(24, 44) * Math.cos(ang0 + Math.sin(k * 0.45 + s) * 0.55);
        py += r.range(18, 34) * Math.sin(ang0 + Math.cos(k * 0.4 + s) * 0.75);
      }
      spines.push(pts);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Broad complementary atmospheric wash
    for (let i = 0; i < 42; i++) {
      const sp = i % 2 === 0 ? spA : spB;
      const pt = r.pick(r.pick(spines));
      const rad = r.range(110, 230);
      ctx.globalAlpha = r.range(0.055, 0.125);
      ctx.drawImage(sp, pt[0] + r.range(-120, 120) - rad, pt[1] + r.range(-95, 95) - rad, rad * 2, rad * 2);
    }
    // Medium additive filament puffs in complementary pairs
    for (let i = 0; i < 95; i++) {
      const si = i % spines.length, pt = r.pick(spines[si]);
      const sp = si % 2 === 0 ? (r.chance(0.76) ? spA : spB) : (r.chance(0.76) ? spB : spA);
      const rad = r.range(36, 108);
      ctx.globalAlpha = r.range(0.075, 0.175);
      ctx.drawImage(sp, pt[0] + r.range(-54, 54) - rad, pt[1] + r.range(-48, 48) - rad, rad * 2, rad * 2);
    }
    // Bright ionization knots along ridge intersections
    for (let i = 0; i < 55; i++) {
      const pt = r.pick(r.pick(spines));
      const sp = r.chance(0.35) ? spHot : r.chance(0.5) ? spA : spB;
      const rad = r.range(14, 42);
      ctx.globalAlpha = r.range(0.10, 0.24);
      ctx.drawImage(sp, pt[0] + r.range(-30, 30) - rad, pt[1] + r.range(-26, 26) - rad, rad * 2, rad * 2);
    }
    ctx.restore();

    // Dark Bok globules and dust pillars for contrast
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 24; i++) {
      const pt = r.pick(r.pick(spines));
      const rad = r.range(24, 78);
      ctx.globalAlpha = r.range(0.28, 0.56);
      ctx.drawImage(spDark, pt[0] + r.range(-65, 65) - rad, pt[1] + r.range(-45, 45) - rad, rad * 2, rad * 2);
    }
    ctx.restore();

    // Embedded OB cluster + foreground bright diffraction stars
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 90; i++) {
      const x = w * 0.5 + r.range(-230, 230) * r(), y = h * 0.5 + r.range(-150, 150) * r();
      const rad = r.range(0.9, 2.3);
      drawStar(ctx, x, y, rad, r.pick(STAR_TINTS), r.range(0.5, 0.92), r.chance(0.09) ? r.range(0.5, 1.1) : 0);
    }
    ctx.restore();
  }

  function drawGalaxy(ctx, w, h, item, r) {
    fillSkyBg(ctx, w, h, '#030610');
    drawStarField(ctx, w, h, r, 460, true);

    const cx = w * 0.5, cy = h * 0.5;
    const rot = item.rot || -0.3, tilt = item.tilt || 0.55;
    const arms = item.arms || 2, tight = item.tight || 0.34, bar = item.bar || 0.15;
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    const proj = (lx, ly) => [cx + lx * cosR - ly * tilt * sinR, cy + lx * sinR + ly * tilt * cosR];

    const spCore = glowSprite([246, 214, 154], 128);
    const spWarm = glowSprite([224, 146, 78], 128);
    const spArm = glowSprite([76, 152, 224], 96);
    const spPink = glowSprite([226, 86, 138], 64);
    const spDark = glowSprite([3, 5, 11], 96);

    // Broad tilted disc haze + warm galactic bulge
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, tilt);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.24;
    ctx.drawImage(spArm, -340, -340, 680, 680);
    ctx.globalAlpha = 0.38;
    ctx.drawImage(spWarm, -165, -165, 330, 330);
    if (bar > 0.2) {
      ctx.globalAlpha = 0.42;
      ctx.drawImage(spCore, -110, -34, 220, 68);
    }
    ctx.globalAlpha = 0.72;
    ctx.drawImage(spCore, -84, -84, 168, 168);
    ctx.restore();

    // Logarithmic spiral arm gas puffs & HII knots
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let a = 0; a < arms; a++) {
      const a0 = (a * Math.PI * 2) / arms;
      for (let t = 0.25; t < 3.6 * Math.PI; t += 0.22) {
        const rad = 16 * Math.exp(tight * t * 0.56);
        if (rad > 360) break;
        const spread = 12 + rad * 0.16;
        const [px, py] = proj(Math.cos(t + a0) * rad + r.range(-spread, spread) * 0.5, Math.sin(t + a0) * rad + r.range(-spread, spread) * 0.5);
        const pr = r.range(18, 48) * (0.65 + rad / 420);
        ctx.globalAlpha = Math.max(0.025, 0.12 * (1 - rad / 390));
        ctx.drawImage(spArm, px - pr, py - pr, pr * 2, pr * 2);
        if (r.chance(0.28) && rad > 48 && rad < 290) {
          const kr = r.range(7, 16);
          ctx.globalAlpha = r.range(0.14, 0.28);
          ctx.drawImage(spPink, px - kr, py - kr, kr * 2, kr * 2);
        }
      }
    }
    ctx.restore();

    // Subtle inner dust lanes along spiral arms
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    for (let a = 0; a < arms; a++) {
      const a0 = (a * Math.PI * 2) / arms;
      for (let t = 0.4; t < 3.1 * Math.PI; t += 0.34) {
        const rad = 14.5 * Math.exp(tight * t * 0.56);
        if (rad > 280) break;
        const [px, py] = proj(Math.cos(t + a0) * rad, Math.sin(t + a0) * rad);
        const dr = r.range(14, 30);
        ctx.globalAlpha = r.range(0.22, 0.40);
        ctx.drawImage(spDark, px - dr, py - dr, dr * 2, dr * 2);
      }
    }
    ctx.restore();

    // Thousands of stars populating the bulge and logarithmic spiral arms
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4200; i++) {
      let lx, ly, tint, alpha, sr;
      if (i < 1050) {
        // Warm central bulge / bar
        const u = Math.pow(r(), 1.9), ang = r() * Math.PI * 2;
        const br = u * 95;
        lx = Math.cos(ang) * br * (1 + bar * 0.9);
        ly = Math.sin(ang) * br * (1 - bar * 0.35);
        tint = r.chance(0.65) ? [246, 224, 178] : [238, 182, 118];
        alpha = r.range(0.16, 0.62) * (1 - u * 0.55);
        sr = r.range(0.6, 1.45);
      } else {
        // Logarithmic spiral arms
        const a0 = (r.int(0, arms - 1) * Math.PI * 2) / arms;
        const t = r.range(0.15, 3.55 * Math.PI);
        const rad = 16 * Math.exp(tight * t * 0.56);
        if (rad > 365) continue;
        const jitter = (r() + r() - 1) * (16 + rad * 0.24);
        const aJit = (r() + r() - 1) * 0.26;
        lx = Math.cos(t + a0 + aJit) * (rad + jitter);
        ly = Math.sin(t + a0 + aJit) * (rad + jitter);
        const warm = rad < 95 ? 0.55 : 0.16;
        tint = r.chance(warm) ? [244, 214, 162] : r.chance(0.14) ? [234, 142, 176] : r.pick(STAR_TINTS.slice(0, 3));
        alpha = r.range(0.14, 0.72) * Math.max(0.2, 1 - rad / 420);
        sr = r.chance(0.88) ? r.range(0.55, 1.25) : r.range(1.3, 2.2);
      }
      const [px, py] = proj(lx, ly);
      drawStar(ctx, px, py, sr, tint, alpha, 0);
    }
    ctx.restore();
  }

  function drawCluster(ctx, w, h, item, r) {
    fillSkyBg(ctx, w, h, '#02050d');
    drawStarField(ctx, w, h, r, 320, false);

    const cx = w * 0.5 + r.range(-24, 24), cy = h * 0.5 + r.range(-16, 16);
    const coreTint = item.tint || [244, 222, 174];
    const spCore = glowSprite(coreTint, 128);
    const spHalo = glowSprite([146, 186, 228], 128);

    // Unresolved stellar core light
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22;
    ctx.drawImage(spHalo, cx - 220, cy - 220, 440, 440);
    ctx.globalAlpha = 0.42;
    ctx.drawImage(spCore, cx - 135, cy - 135, 270, 270);
    ctx.globalAlpha = 0.68;
    ctx.drawImage(spCore, cx - 64, cy - 64, 128, 128);

    // Dense Plummer-like point cloud of 5,400 stars
    for (let i = 0; i < 5400; i++) {
      const u = r();
      const rad = i < 4700 ? 275 * Math.pow(u, 2.35) : r.range(120, 390);
      const ang = r() * Math.PI * 2;
      const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad * r.range(0.92, 1.06);
      const p = r();
      let tint, sr, alpha, spikes = 0;
      if (p < 0.14) {
        tint = r.chance(0.5) ? [246, 178, 108] : [238, 138, 86]; // red giants
        sr = r.range(1.15, 2.35);
        alpha = r.range(0.55, 0.94);
        if (p < 0.0022 && rad > 28) spikes = r.range(0.5, 1.0);
      } else if (p < 0.21 && rad < 170) {
        tint = [146, 204, 248]; // blue stragglers
        sr = r.range(1.0, 2.0);
        alpha = r.range(0.50, 0.88);
      } else {
        tint = r.chance(0.6) ? [242, 232, 206] : [214, 224, 240];
        sr = r.range(0.55, 1.35);
        alpha = r.range(0.18, 0.78) * Math.max(0.25, 1 - rad / 390);
      }
      drawStar(ctx, x, y, sr, tint, alpha, spikes);
    }
    ctx.restore();
  }

  function drawRingHalf(ctx, R, rFlat, ringHue, r, isFront) {
    ctx.save();
    ctx.beginPath();
    if (isFront) ctx.rect(-R * 3.2, 0, R * 6.4, R * 2.2);
    else ctx.rect(-R * 3.2, -R * 2.2, R * 6.4, R * 2.2);
    ctx.clip();

    const rMin = R * 1.32, rMax = R * 2.48, count = 52;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1);
      // Cassini gap around f = 0.64..0.71 and Encke division around 0.88..0.90
      if ((f > 0.64 && f < 0.71) || (f > 0.88 && f < 0.905)) continue;
      const rad = rMin + f * (rMax - rMin);
      const density = f < 0.18 ? 0.22 + f : f < 0.64 ? 0.56 + Math.sin(f * 31) * 0.18 : 0.44 + Math.cos(f * 43) * 0.14;
      const shade = 0.78 + ((i * 37) % 11) * 0.032;
      const cr = Math.min(238, Math.round(ringHue[0] * shade));
      const cg = Math.min(238, Math.round(ringHue[1] * shade));
      const cb = Math.min(238, Math.round(ringHue[2] * shade));
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${(density * (isFront ? 0.88 : 0.76)).toFixed(3)})`;
      ctx.lineWidth = (rMax - rMin) / count * 1.28;
      ctx.beginPath();
      ctx.ellipse(0, 0, rad, rad * rFlat, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlanet(ctx, w, h, item, r) {
    fillSkyBg(ctx, w, h, '#02050c');
    drawStarField(ctx, w, h, r, 460, false);

    const cx = w * 0.5, cy = h * 0.5;
    const R = r.range(122, 138);
    const rTilt = item.rTilt ?? -0.26;
    const rFlat = item.rFlat ?? 0.26;
    const bands = item.bands || ['#c9a97c', '#9d7d57', '#d8bf97', '#7b6246'];
    const ringHue = item.ringHue || [204, 186, 154];

    // 1. Back half of rings + crisp shadow of planet cast onto the back rings
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rTilt);
    drawRingHalf(ctx, R, rFlat, ringHue, r, false);

    // Planet shadow falling across back-right arc of rings
    ctx.save();
    ctx.beginPath();
    ctx.rect(-R * 3.2, -R * 2.2, R * 6.4, R * 2.2);
    ctx.clip();
    const shGrad = ctx.createLinearGradient(R * 0.12, -R * 0.1, R * 1.65, -R * 0.7);
    shGrad.addColorStop(0, 'rgba(1,2,5,0.96)');
    shGrad.addColorStop(0.75, 'rgba(1,2,5,0.92)');
    shGrad.addColorStop(1, 'rgba(1,2,5,0.0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.moveTo(R * 0.18, 0);
    ctx.lineTo(R * 2.55, -R * 0.92);
    ctx.lineTo(R * 1.48, -R * 1.12);
    ctx.lineTo(-R * 0.25, -R * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // 2. Planet globe with banded atmosphere, ring shadow across clouds, and spherical terminator
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.clip();

    ctx.save();
    ctx.rotate(rTilt);
    // Zonal atmospheric cloud belts
    const nBands = 22;
    for (let i = 0; i < nBands; i++) {
      const y0 = -R + (i / nBands) * R * 2;
      const bh = (R * 2) / nBands + 1.5;
      ctx.fillStyle = bands[i % bands.length];
      ctx.fillRect(-R - 4, y0, R * 2 + 8, bh);
      // Subtle wavy shear filament
      ctx.strokeStyle = 'rgba(235,230,220,0.09)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = -R; x <= R; x += 12) {
        const wy = y0 + bh * 0.5 + Math.sin(x * 0.055 + i * 1.7) * 2.2;
        if (x === -R) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    // Small oval storm system
    const sx = r.range(-R * 0.36, R * 0.12), sy = r.range(-R * 0.28, R * 0.34);
    ctx.fillStyle = 'rgba(232,208,180,0.34)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, R * 0.14, R * 0.065, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244,228,204,0.36)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Ring shadow cast across the planet's mid-latitude cloud tops
    ctx.strokeStyle = 'rgba(2,4,9,0.52)';
    ctx.lineWidth = R * 0.13;
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.06, R * 1.42, R * 0.24, 0, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
    ctx.restore();

    // 3D spherical lighting & crisp crescent/gibbous terminator shadow
    const shade = ctx.createRadialGradient(-R * 0.42, -R * 0.32, R * 0.12, -R * 0.18, -R * 0.12, R * 1.24);
    shade.addColorStop(0, 'rgba(238,236,228,0.14)');
    shade.addColorStop(0.46, 'rgba(12,16,24,0.05)');
    shade.addColorStop(0.72, 'rgba(4,7,14,0.68)');
    shade.addColorStop(0.92, 'rgba(2,3,8,0.95)');
    shade.addColorStop(1, 'rgba(1,2,6,0.98)');
    ctx.fillStyle = shade;
    ctx.fillRect(-R - 2, -R - 2, R * 2 + 4, R * 2 + 4);

    // Subtle sunlit limb scatter arc
    ctx.strokeStyle = 'rgba(180,218,242,0.28)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, R - 1, Math.PI * 0.72, Math.PI * 1.54);
    ctx.stroke();
    ctx.restore();

    // 3. Front half of rings passing across the globe
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rTilt);
    drawRingHalf(ctx, R, rFlat, ringHue, r, true);
    ctx.restore();

    // 4. Two small sunlit shepherd moons near the ring plane
    const moons = [
      { dist: -R * 2.15, dy: R * 0.18, rad: 4.5 },
      { dist: R * 2.65, dy: -R * 0.24, rad: 3.1 },
    ];
    moons.forEach((m) => {
      const mx = cx + m.dist * Math.cos(rTilt) - m.dy * Math.sin(rTilt);
      const my = cy + m.dist * Math.sin(rTilt) + m.dy * Math.cos(rTilt);
      const mg = ctx.createRadialGradient(mx - m.rad * 0.4, my - m.rad * 0.35, 0.5, mx, my, m.rad);
      mg.addColorStop(0, 'rgb(228,224,214)');
      mg.addColorStop(0.65, 'rgb(122,126,134)');
      mg.addColorStop(1, 'rgb(12,16,24)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, m.rad, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  /* ---------- module state & implementation ---------- */
  const mod = {
    id: 'observ',
    label: 'Observatory',
    title: 'Observatory Feed',
    frame: 'standard',

    built: false,
    sel: 0,
    playing: true,
    scanOn: true,
    alerting: false,
    luma: 1.0,
    driftX: 0,
    driftY: 0,
    playStep: 0,
    cache: new Map(),

    getImage(idx) {
      if (this.cache.has(idx)) return this.cache.get(idx);
      const item = CATALOG[idx];
      const off = document.createElement('canvas');
      off.width = CW;
      off.height = CH;
      const ctx = off.getContext('2d');
      const r = LCARS.rng(item.seed * 7919 + 47);
      if (item.kind === 'nebula') drawNebula(ctx, CW, CH, item, r);
      else if (item.kind === 'galaxy') drawGalaxy(ctx, CW, CH, item, r);
      else if (item.kind === 'cluster') drawCluster(ctx, CW, CH, item, r);
      else drawPlanet(ctx, CW, CH, item, r);
      this.cache.set(idx, off);
      return off;
    },

    build(layer) {
      const { el, g, block, text, lights, FMT, R } = LCARS;
      const P = (this.parts = {});
      this.ss = LCARS.core.scope();
      this.playSc = LCARS.core.scope();
      this.alertSc = LCARS.core.scope();
      this.liveAnims = [];
      this.termBuf = ['', '', '', '', ''];
      this.specVals = [];
      this.chaseIdx = 0;

      if (!document.getElementById('obs-mod-css')) {
        const st = document.createElement('style');
        st.id = 'obs-mod-css';
        st.textContent = CSS;
        document.head.appendChild(st);
      }

      /* 1. Top row of 20 fictional observatory station boxes (x 424..1796, y 134..176) */
      P.stationRow = g(layer);
      P.stations = [];
      const stPitch = 68.8, stW = 62, stH = 24;
      STATIONS.forEach((code, i) => {
        const sx = 424 + i * stPitch, sy = 140;
        const sg = g(P.stationRow);
        const topBar = el('rect', { x: sx, y: sy - 5, width: stW, height: 2.5, fill: 'var(--g2)' }, sg);
        const rect = el('rect', { x: sx, y: sy, width: stW, height: stH, fill: 'var(--g1)', stroke: 'var(--g2)', 'stroke-width': 0.9 }, sg);
        const lbl = text(sg, sx + stW / 2, sy + 16.5, code, { anchor: 'middle', fill: 'var(--g4)', size: 12, weight: 600, ls: '.04em' });
        const ticks = [];
        for (let k = 0; k < 4; k++) {
          ticks.push(el('rect', { x: sx + 2 + k * 15, y: sy + stH + 4, width: 12, height: 3, fill: 'var(--g2)', opacity: 0.7 }, sg));
        }
        P.stations.push({ g: sg, topBar, rect, lbl, ticks, code });
      });

      /* 2. Viewer header strip above main sky viewport (x 560..1460, y 186..223) */
      P.header = g(layer);
      P.heroName = text(P.header, VX, 214, '', { fill: 'var(--c4)', size: 32, weight: 300, ls: '.02em' });
      P.heroCode = text(P.header, VX + VW, 199, '', { anchor: 'end', fill: 'var(--g4)', size: 15, weight: 600, ls: '.08em' });
      P.heroMeta = text(P.header, VX + VW, 217, '', { anchor: 'end', fill: 'var(--c3)', size: 12.5, weight: 500, ls: '.06em' });
      P.headerRule = el('rect', { x: VX, y: 222, width: VW, height: 1, fill: 'var(--c1)' }, P.header);

      const defs = el('defs', null, layer);
      const rLClip = el('clipPath', { id: 'obsRulerLClip' }, defs);
      P.rulerLeftClipRect = el('rect', { x: 506, y: VY - 10, width: 52, height: VH + 20 }, rLClip);
      const rBClip = el('clipPath', { id: 'obsRulerBClip' }, defs);
      P.rulerBotClipRect = el('rect', { x: VX - 20, y: VY + VH, width: VW + 40, height: 32 }, rBClip);

      /* 3. Viewer frame, LCARS bracket corners, two-edge rulers (x 560..1460, y 230..736) */
      P.viewerFrame = g(layer);
      el('rect', { x: VX, y: VY, width: VW, height: VH, fill: '#020408' }, P.viewerFrame);

      // Machined LCARS corner brackets (weight 2.8) + fine inner ticks (weight 0.9)
      P.brackets = [];
      P.drawPaths = [];
      const cornerBr = (x, y, sx, sy) => {
        const p = el('path', {
          d: `M${x} ${y + sy * 38}V${y}H${x + sx * 48}`,
          fill: 'none', stroke: 'var(--c3)', 'stroke-width': 2.8,
        }, P.viewerFrame);
        const inner = el('path', {
          d: `M${x + sx * 6} ${y + sy * 18}V${y + sy * 6}H${x + sx * 20}`,
          fill: 'none', stroke: 'var(--g4)', 'stroke-width': 0.9, opacity: 0.7,
        }, P.viewerFrame);
        P.brackets.push(p);
        P.drawPaths.push(p, inner);
      };
      cornerBr(VX - 2, VY - 2, 1, 1);
      cornerBr(VX + VW + 2, VY - 2, -1, 1);
      cornerBr(VX - 2, VY + VH + 2, 1, -1);
      cornerBr(VX + VW + 2, VY + VH + 2, -1, -1);

      // Thin outer border hairlines between corner brackets
      [
        `M${VX + 52} ${VY - 0.55}H${VX + VW - 52}`,
        `M${VX + 52} ${VY + VH + 0.95}H${VX + VW - 52}`,
        `M${VX - 0.55} ${VY + 42}V${VY + VH - 42}`,
        `M${VX + VW + 0.95} ${VY + 42}V${VY + VH - 42}`,
      ].forEach((d) => {
        P.drawPaths.push(el('path', { d, fill: 'none', stroke: 'var(--g2)', 'stroke-width': 0.9 }, P.viewerFrame));
      });

      // Subtle ruler guide hairlines drawn in with the brackets
      P.drawPaths.push(el('path', { d: `M554.5 ${VY}V${VY + VH}`, fill: 'none', stroke: 'var(--g2)', 'stroke-width': 0.75, opacity: 0.65 }, P.viewerFrame));
      P.drawPaths.push(el('path', { d: `M${VX} ${VY + VH + 4}H${VX + VW}`, fill: 'none', stroke: 'var(--g2)', 'stroke-width': 0.75, opacity: 0.65 }, P.viewerFrame));

      // Left edge vertical ruler (declination offset scale, x 544..555, labels at x 540)
      P.rulerLeftG = g(P.viewerFrame, { 'clip-path': 'url(#obsRulerLClip)' });
      for (let i = 0; i <= 50; i++) {
        const ry = VY + (VH * i) / 50;
        const maj = i % 5 === 0;
        el('rect', {
          x: maj ? 545 : 549, y: ry - 0.4, width: maj ? 9 : 5, height: maj ? 1.2 : 0.8,
          fill: maj ? 'var(--g4)' : 'var(--g3)', opacity: maj ? 0.85 : 0.55,
        }, P.rulerLeftG);
        if (maj && i % 10 === 0) {
          const deg = 25 - i;
          const s = (deg > 0 ? '+' : '') + deg + '\'';
          text(P.rulerLeftG, 541, ry + 3.5, s, { anchor: 'end', fill: 'var(--g4)', size: 10, weight: 400 });
        }
      }

      // Bottom edge horizontal ruler (arcminute RA scale, y 740..758)
      P.rulerBotG = g(P.viewerFrame, { 'clip-path': 'url(#obsRulerBClip)' });
      for (let i = 0; i <= 60; i++) {
        const rx = VX + (VW * i) / 60;
        const maj = i % 6 === 0, mid = i % 3 === 0;
        el('rect', {
          x: rx - 0.4, y: VY + VH + 4, width: maj ? 1.2 : 0.8, height: maj ? 9 : mid ? 6 : 4,
          fill: maj ? 'var(--g4)' : 'var(--g3)', opacity: maj ? 0.85 : 0.5,
        }, P.rulerBotG);
        if (maj) {
          text(P.rulerBotG, rx, VY + VH + 24, String(i * 3).padStart(3, '0') + '\'', {
            anchor: i === 0 ? 'start' : i === 60 ? 'end' : 'middle', fill: 'var(--g4)', size: 10, weight: 400,
          });
        }
      }

      /* 4. Canvas sky viewer inside foreignObject (900 x 506 at x 560, y 230) */
      P.fo = el('foreignObject', { x: VX, y: VY, width: VW, height: VH, style: 'pointer-events:none' }, layer);
      const wrap = document.createElement('div');
      wrap.style.cssText = `width:${VW}px;height:${VH}px;overflow:hidden;position:relative;background:#020408;pointer-events:none`;
      const canvasWrap = document.createElement('div');
      canvasWrap.style.cssText = `position:absolute;left:0;top:0;width:${VW}px;height:${VH}px;transform-origin:50% 50%;will-change:transform;pointer-events:none`;
      const cv = document.createElement('canvas');
      cv.width = CW;
      cv.height = CH;
      cv.className = 'obs-canvas';
      cv.style.cssText = `position:absolute;left:${(VW - CW) / 2}px;top:${(VH - CH) / 2}px;width:${CW}px;height:${CH}px;opacity:0;pointer-events:none`;
      canvasWrap.appendChild(cv);
      wrap.appendChild(canvasWrap);

      // Sliding cover rectangle that uncovers the sky canvas top-to-bottom behind the scan edge
      const cover = document.createElement('div');
      cover.style.cssText = `position:absolute;left:0;top:0;width:${VW}px;height:${VH}px;background:#020408;pointer-events:none;opacity:0;will-change:transform,opacity`;
      wrap.appendChild(cover);

      // Opening astrometric calibration sweep band (visible only during opening calibration beats)
      const calSweep = document.createElement('div');
      calSweep.style.cssText = `position:absolute;left:0;top:0;width:210px;height:${VH}px;pointer-events:none;opacity:0;will-change:transform,opacity`;
      const calTail = document.createElement('div');
      calTail.style.cssText = 'position:absolute;left:0;top:0;width:176px;height:100%;background:var(--c2);opacity:0.28';
      const calLead = document.createElement('div');
      calLead.style.cssText = 'position:absolute;right:4px;top:0;width:30px;height:100%;background:var(--c3);opacity:0.46';
      const calEdge = document.createElement('div');
      calEdge.style.cssText = 'position:absolute;right:0;top:0;width:3.5px;height:100%;background:var(--c4);opacity:0.95';
      calSweep.appendChild(calTail);
      calSweep.appendChild(calLead);
      calSweep.appendChild(calEdge);
      wrap.appendChild(calSweep);

      // Horizontal bright scan reveal beam + edge brightener (flat palette fills)
      const beam = document.createElement('div');
      beam.style.cssText = `position:absolute;left:0;top:0;width:${VW}px;height:96px;pointer-events:none;opacity:0;will-change:transform,opacity`;
      const beamWash = document.createElement('div');
      beamWash.style.cssText = 'position:absolute;left:0;bottom:20px;width:100%;height:76px;background:var(--c3);opacity:0.32';
      const beamCore = document.createElement('div');
      beamCore.style.cssText = 'position:absolute;left:0;bottom:4px;width:100%;height:18px;background:var(--c4);opacity:0.62';
      const beamEdge = document.createElement('div');
      beamEdge.style.cssText = 'position:absolute;left:0;bottom:0;width:100%;height:4px;background:var(--c4)';
      LCARS.motion.glow(beamEdge, 'var(--c4)', 7);
      beam.appendChild(beamWash);
      beam.appendChild(beamCore);
      beam.appendChild(beamEdge);
      wrap.appendChild(beam);

      P.fo.appendChild(wrap);
      P.canvasWrap = canvasWrap;
      P.revealCover = cover;
      P.calSweep = calSweep;
      P.calTail = calTail;
      P.calLead = calLead;
      P.calEdge = calEdge;
      P.revealBeam = beam;
      P.revealWash = beamWash;
      P.revealCore = beamCore;
      P.revealEdge = beamEdge;
      P.canvas = cv;
      P.ctx2d = cv.getContext('2d');

      /* 5. Viewer SVG overlays (clipped to VX, VY, VW, VH) */
      const vClip = el('clipPath', { id: 'obsViewClip' }, defs);
      el('rect', { x: VX, y: VY, width: VW, height: VH }, vClip);

      P.overlays = g(layer, { 'clip-path': 'url(#obsViewClip)', style: 'pointer-events:none' });

      // Subtle crosshair fiducial ticks & centre-edge registration marks
      const cx = VX + VW / 2, cy = VY + VH / 2;
      P.drawPaths.push(el('path', {
        d: `M${cx} ${VY + 6}V${VY + 20}M${cx} ${VY + VH - 20}V${VY + VH - 6}M${VX + 6} ${cy}H${VX + 20}M${VX + VW - 20} ${cy}H${VX + VW - 6}`,
        stroke: 'var(--c3)', 'stroke-width': 1.1, opacity: 0.65,
      }, P.overlays));
      P.fidLabels = [];
      [[VX + 76, VY + 54, 'FID-A1'], [VX + VW - 76, VY + 54, 'FID-B2'], [VX + 76, VY + VH - 54, 'FID-C3'], [VX + VW - 76, VY + VH - 54, 'FID-D4']].forEach(([fx, fy, tag]) => {
        P.drawPaths.push(el('path', { d: `M${fx - 7} ${fy}H${fx + 7}M${fx} ${fy - 7}V${fy + 7}`, stroke: 'var(--c4)', 'stroke-width': 0.9, opacity: 0.55 }, P.overlays));
        P.fidLabels.push(text(P.overlays, fx + 10, fy - 4, tag, { fill: 'var(--g5)', size: 9, opacity: 0.55, ls: '.06em' }));
      });
      // Centre faint reticle ring
      P.reticleRing = el('circle', { cx, cy, r: 24, fill: 'none', stroke: 'var(--c3)', 'stroke-width': 0.8, 'stroke-dasharray': '4 6', opacity: 0.35 }, P.overlays);
      P.reticleCross = el('path', { d: `M${cx - 9} ${cy}H${cx - 3}M${cx + 3} ${cy}H${cx + 9}M${cx} ${cy - 9}V${cy - 3}M${cx} ${cy + 3}V${cy + 9}`, stroke: 'var(--c4)', 'stroke-width': 0.9, opacity: 0.48 }, P.overlays);

      // Scan overlay group (toggleable): subtle astrometric grid + travelling vertical scan hairline
      P.scanG = g(P.overlays);
      for (let i = 1; i < 6; i++) {
        el('line', { x1: VX + (VW * i) / 6, y1: VY, x2: VX + (VW * i) / 6, y2: VY + VH, stroke: 'var(--c2)', 'stroke-width': 0.7, opacity: 0.2 }, P.scanG);
      }
      for (let j = 1; j < 4; j++) {
        el('line', { x1: VX, y1: VY + (VH * j) / 4, x2: VX + VW, y2: VY + (VH * j) / 4, stroke: 'var(--c2)', 'stroke-width': 0.7, opacity: 0.2 }, P.scanG);
      }
      P.scanLine = g(P.scanG);
      P.scanStroke = el('line', { x1: VX + 24, y1: VY, x2: VX + 24, y2: VY + VH, stroke: 'var(--c4)', 'stroke-width': 1.2, opacity: 0.65 }, P.scanLine);
      P.scanTrail = el('rect', { x: VX + 6, y: VY, width: 18, height: VH, fill: 'var(--c3)', opacity: 0.08 }, P.scanLine);
      el('rect', { x: VX + 20, y: VY + 12, width: 8, height: 3, fill: 'var(--c4)', opacity: 0.8 }, P.scanLine);
      el('rect', { x: VX + 20, y: VY + VH - 15, width: 8, height: 3, fill: 'var(--c4)', opacity: 0.8 }, P.scanLine);

      // Gliding Nav Bracket targeting points of interest
      P.navBracket = g(P.overlays, { class: 'obs-bracket', transform: `translate(${cx} ${cy})` });
      P.navBracketsG = g(P.navBracket);
      P.navPaths = [
        el('path', { d: 'M-26 -14V-26H-14M14 -26H26V-14M26 14V26H14M-14 26H-26V14', fill: 'none', stroke: 'var(--c4)', 'stroke-width': 1.6 }, P.navBracketsG),
        el('path', { d: 'M-34 0H-22M22 0H34M0 -34V-22M0 22V34', fill: 'none', stroke: 'var(--c3)', 'stroke-width': 0.9, opacity: 0.85 }, P.navBracketsG),
        el('circle', { cx: 0, cy: 0, r: 2.2, fill: 'var(--o3)' }, P.navBracketsG),
      ];
      P.navTagG = g(P.navBracket);
      el('rect', { x: 30, y: -26, width: 98, height: 30, fill: '#02050a', opacity: 0.78, stroke: 'var(--c2)', 'stroke-width': 0.8 }, P.navTagG);
      P.navTag = text(P.navTagG, 36, -13, 'POI LOCK', { fill: 'var(--c4)', size: 11, weight: 600, ls: '.05em' });
      P.navPos = text(P.navTagG, 36, -1, '+00.0\'  +00.0\'', { fill: 'var(--g5)', size: 10, weight: 400 });

      // Top-left inside viewer tiny telemetry stamp
      P.viewStampG = g(P.overlays);
      el('rect', { x: VX + 14, y: VY + 12, width: 174, height: 22, fill: '#02050a', opacity: 0.72 }, P.viewStampG);
      P.viewStamp = text(P.viewStampG, VX + 22, VY + 27, 'OPTICAL FEED // LOCKED', { fill: 'var(--c4)', size: 11.5, weight: 500, ls: '.07em' });

      // Wipe blocker for transitions between images
      P.blocker = g(P.overlays);
      el('rect', { x: VX, y: VY, width: VW + 18, height: VH, fill: '#000' }, P.blocker);
      P.blockerEdge = el('rect', { x: VX, y: VY, width: 6, height: VH, fill: 'var(--c3)' }, P.blocker);
      for (let i = 0; i < 10; i++) {
        el('rect', { x: VX + 12, y: VY + 18 + i * 48, width: R.int(16, 68), height: 4, fill: R.pick(['var(--c3)', 'var(--c2)', 'var(--g4)']) }, P.blocker);
      }
      P.blocker.style.opacity = 0;

      /* 6. Left column: scrollable 12-entry catalogue + controls (x 231..508, y 174..856) */
      P.left = g(layer);
      // List header
      el('rect', { x: LX, y: 174, width: LW, height: 24, fill: 'var(--g1)' }, P.left);
      P.listAccent = el('rect', { x: LX, y: 174, width: 7, height: 24, fill: 'var(--c3)' }, P.left);
      text(P.left, LX + 15, 191, 'SKY CATALOGUE', { fill: 'var(--g5)', size: 14, weight: 600, ls: '.06em' });
      P.listCount = text(P.left, LX + LW - 8, 191, '01 / 12', { anchor: 'end', fill: 'var(--c4)', size: 14, weight: 600 });

      // Clipped scrollable viewport
      const lClip = el('clipPath', { id: 'obsListClip' }, defs);
      el('rect', { x: LX, y: LIST_Y, width: LW - 11, height: LIST_H }, lClip);
      const listWrap = g(P.left, { 'clip-path': 'url(#obsListClip)' });
      P.listInner = g(listWrap, { class: 'obs-list-inner' });
      this.rows = [];

      CATALOG.forEach((item, i) => {
        const iy = LIST_Y + i * ITEM_P;
        const row = g(P.listInner, {
          class: 'obs-row btn', 'data-id': 'obs:item:' + i,
          role: 'button', tabindex: '0', 'aria-label': `${item.code} ${item.name}, ${item.type}`,
        });
        const bg = el('rect', {
          x: LX + 1, y: iy + 1, width: LW - 14, height: ITEM_H - 2,
          fill: '#04070d', stroke: 'var(--g2)', 'stroke-width': 1, class: 'obs-bg',
        }, row);
        const stCol = item.kind === 'nebula' ? 'var(--c3)' : item.kind === 'galaxy' ? 'var(--c2)' : item.kind === 'cluster' ? 'var(--g4)' : 'var(--g3)';
        const stBlk = el('rect', { x: LX + 7, y: iy + 7, width: 8, height: 34, fill: stCol }, row);
        el('rect', { x: LX + 7, y: iy + 17, width: 8, height: 2, fill: '#000' }, row);
        el('rect', { x: LX + 7, y: iy + 29, width: 8, height: 2, fill: '#000' }, row);

        const codeTxt = text(row, LX + 23, iy + 20, item.code, { fill: 'var(--g5)', size: 15, weight: 600, ls: '.04em' });
        const nameTxt = text(row, LX + 23, iy + 38, item.name, { fill: 'var(--g4)', size: 12.5, weight: 400 });
        const typeTxt = text(row, LX + LW - 20, iy + 19, item.shortType, { anchor: 'end', fill: 'var(--c3)', size: 11, weight: 600, ls: '.06em' });
        const bandTxt = text(row, LX + LW - 20, iy + 37, item.band, { anchor: 'end', fill: 'var(--g3)', size: 10, weight: 500 });
        this.rows.push({ g: row, bg, stBlk, stCol, codeTxt, nameTxt, typeTxt, bandTxt });
      });

      // Scrollbar rail + thumb
      el('rect', { x: LX + LW - 6, y: LIST_Y, width: 6, height: LIST_H, fill: 'var(--g1)' }, P.left);
      for (let i = 0; i < 12; i++) {
        el('rect', { x: LX + LW - 9, y: LIST_Y + 6 + (LIST_H - 12) * (i / 11), width: 2.5, height: 1, fill: 'var(--g3)' }, P.left);
      }
      const totalH = CATALOG.length * ITEM_P - (ITEM_P - ITEM_H);
      const thumbH = Math.round((LIST_H / totalH) * LIST_H);
      P.scrollThumb = el('rect', { x: LX + LW - 6, y: LIST_Y, width: 6, height: thumbH, fill: 'var(--c2)' }, P.left);
      P.scrollMeta = { maxScroll: Math.max(0, totalH - LIST_H), maxThumb: LIST_H - thumbH };

      // Control buttons (y 724..794)
      el('rect', { x: LX, y: 717, width: LW, height: 1, fill: 'var(--g2)' }, P.left);
      P.btnPrev = block(P.left, LX, 724, 84, 34, { label: 'Prev', size: 17, btn: true, id: 'obs:prev', fill: 'var(--g3)', color: '#000' });
      P.btnPlay = block(P.left, LX + 90, 724, 96, 34, { label: 'Pause', size: 17, btn: true, id: 'obs:play', fill: 'var(--c2)', color: 'var(--c5)', dot: 'var(--c4)' });
      P.btnNext = block(P.left, LX + 192, 724, 85, 34, { label: 'Next', size: 17, btn: true, id: 'obs:next', fill: 'var(--g3)', color: '#000' });
      P.btnScan = block(P.left, LX, 764, 135, 30, { label: 'Scan On', size: 15, btn: true, id: 'obs:scan', fill: 'var(--c1)', color: 'var(--c5)', dot: 'var(--c3)' });
      P.btnPoi = block(P.left, LX + 141, 764, 136, 30, { label: 'Next POI', size: 15, btn: true, id: 'obs:poi', fill: 'var(--g2)', color: 'var(--g5)' });
      P.ctrlBtns = [P.btnPrev, P.btnPlay, P.btnNext, P.btnScan, P.btnPoi];

      // Left column bottom micro-detail (strictly y <= 854, clear of shell build label at y 864)
      text(P.left, LX, 813, 'ARRAY SYNC', { fill: 'var(--g4)', size: 11, weight: 600, ls: '.07em' });
      text(P.left, LX + LW, 813, 'CH-04A', { anchor: 'end', fill: 'var(--c3)', size: 11, weight: 500 });
      P.leftBars = [];
      for (let i = 0; i < 3; i++) {
        el('rect', { x: LX, y: 820 + i * 9, width: 150, height: 3, fill: 'var(--g1)' }, P.left);
        P.leftBars.push(el('rect', { x: LX, y: 820 + i * 9, width: 150, height: 3, fill: i === 1 ? 'var(--c3)' : 'var(--g4)' }, P.left));
      }
      P.leftLights = lights(P.left, LX + 162, 830, 9, { fill: 'var(--g5)', pitch: 12, r: 2.8 });
      LCARS.core.ambient.lights([...P.leftLights.children], [11, 31]);
      el('rect', { x: LX, y: 851, width: LW, height: 1.2, fill: 'var(--g2)' }, P.left);

      /* 7. Bottom Terminal Strip (x 560..1460, y 768..892) */
      P.terminal = g(layer);
      el('rect', { x: TX, y: TY, width: TW, height: TH, fill: '#03060b', stroke: 'var(--g2)', 'stroke-width': 0.9 }, P.terminal);
      P.termSpine = el('rect', { x: TX, y: TY, width: 10, height: TH, fill: 'var(--c2)' }, P.terminal);
      el('rect', { x: TX + 10, y: TY, width: TW - 10, height: 22, fill: 'var(--g1)' }, P.terminal);
      text(P.terminal, TX + 20, TY + 15, 'OBSERVATORY SUBSPACE FEED // CHANNEL 04-A', { fill: 'var(--c4)', size: 12, weight: 600, ls: '.07em' });
      P.termLive = text(P.terminal, TX + 610, TY + 15, 'DRIFT +0.00"  •  LUMA 1.00x', { anchor: 'end', fill: 'var(--g4)', size: 11, weight: 500, ls: '.04em' });
      P.termStatus = text(P.terminal, TX + TW - 10, TY + 15, 'NOMINAL', { anchor: 'end', fill: 'var(--c3)', size: 12, weight: 600, ls: '.08em' });

      P.termLines = [];
      for (let i = 0; i < 5; i++) {
        const ly = TY + 40 + i * 17;
        text(P.terminal, TX + 20, ly, `0${i + 1}>`, { fill: 'var(--g3)', size: 12, weight: 600 });
        P.termLines.push(text(P.terminal, TX + 44, ly, '', { fill: i === 4 ? 'var(--c4)' : 'var(--g5)', size: 13, weight: 500, ls: '.04em' }));
      }

      // Right sub-panel inside terminal strip: matrix + cycle tick bar + lights
      el('line', { x1: TX + 634, y1: TY + 26, x2: TX + 634, y2: TY + TH - 6, stroke: 'var(--g2)', 'stroke-width': 0.9 }, P.terminal);
      P.mxTerm = LCARS.core.matrix(P.terminal, {
        x: TX + 646, y: TY + 39, rows: 4, cols: [0, 72, 152], pitch: 14, size: 11,
        gen: (c) => (c === 0 ? FMT.code() : c === 1 ? FMT.pair() : FMT.dec()),
        color: (c) => (c === 2 ? 'var(--c3)' : 'var(--g5)'),
      });
      P.cycleTicks = [];
      for (let i = 0; i < 24; i++) {
        P.cycleTicks.push(el('rect', { x: TX + 646 + i * 10, y: TY + 96, width: 6, height: 6, fill: 'var(--g2)' }, P.terminal));
      }
      P.termLights = lights(P.terminal, TX + 648, TY + 113, 15, { fill: 'var(--g5)', pitch: 15, r: 2.5 });
      LCARS.core.ambient.lights([...P.termLights.children], [13, 37]);

      /* 8. Right Information Column (x 1480..1796, y 188..892) */
      P.info = g(layer);
      P.infoAccents = [];

      const secHdr = (y, title, rightTxt, parent = P.info) => {
        const hg = g(parent);
        el('rect', { x: RX, y, width: RW, height: 22, fill: 'var(--g1)' }, hg);
        const acc = el('rect', { x: RX, y, width: 6, height: 22, fill: 'var(--c3)' }, hg);
        P.infoAccents.push(acc);
        text(hg, RX + 14, y + 15.5, title, { fill: 'var(--g5)', size: 13, weight: 600, ls: '.07em' });
        const rt = rightTxt != null ? text(hg, RX + RW - 8, y + 15.5, rightTxt, { anchor: 'end', fill: 'var(--c4)', size: 12, weight: 500 }) : null;
        return { g: hg, right: rt };
      };

      // Block A: Coordinates
      P.infoCoordG = g(P.info);
      P.secCoord = secHdr(188, 'ASTROMETRIC COORDS', '', P.infoCoordG);
      P.coordVals = {};
      [['ra', 'RA'], ['dec', 'DEC'], ['gal', 'GAL L/B'], ['dist', 'DIST']].forEach(([k, lbl], i) => {
        const cy0 = 218 + i * 28;
        el('rect', { x: RX, y: cy0, width: 68, height: 20, fill: 'var(--g2)' }, P.infoCoordG);
        text(P.infoCoordG, RX + 60, cy0 + 14.5, lbl, { anchor: 'end', fill: 'var(--g6)', size: 12, weight: 600 });
        P.coordVals[k] = text(P.infoCoordG, RX + RW - 4, cy0 + 16, '', { anchor: 'end', fill: 'var(--c4)', size: 16, weight: 400, ls: '.03em' });
        el('rect', { x: RX + 74, y: cy0 + 21, width: RW - 74, height: 0.8, fill: 'var(--g2)' }, P.infoCoordG);
      });
      text(P.infoCoordG, RX, 338, 'EPOCH J2379.4  •  ICRS REFERENCE FRAME', { fill: 'var(--g4)', size: 10.5, weight: 500, ls: '.06em' });

      // Block B: Exposure & Graduated Scale Bar
      P.infoExpG = g(P.info);
      P.secExp = secHdr(350, 'EXPOSURE & PHOTOMETRY', '', P.infoExpG);
      P.expLine = text(P.infoExpG, RX + 4, 388, '', { fill: 'var(--c4)', size: 13, weight: 500, ls: '.03em' });
      // Crisp graduated exposure ruler (no chunky capsules)
      const exX = RX + 4, exW = RW - 8, exY = 400;
      for (let i = 0; i <= 30; i++) {
        const tx = exX + (exW * i) / 30, maj = i % 5 === 0;
        el('rect', { x: tx - 0.4, y: exY, width: maj ? 1.1 : 0.7, height: maj ? 8 : 4.5, fill: maj ? 'var(--g4)' : 'var(--g3)' }, P.infoExpG);
      }
      el('rect', { x: exX, y: exY + 12, width: exW, height: 4, fill: 'var(--g1)' }, P.infoExpG);
      P.expFill = el('rect', { x: exX, y: exY + 12, width: 10, height: 4, fill: 'var(--c3)' }, P.infoExpG);
      P.expThumb = el('rect', { x: exX, y: exY + 8, width: 2.5, height: 12, fill: 'var(--g6)' }, P.infoExpG);
      P.expGeom = { x: exX, w: exW };
      P.snrTxt = text(P.infoExpG, RX + 4, 434, 'SNR --', { fill: 'var(--g5)', size: 11.5, weight: 500 });
      P.magTxt = text(P.infoExpG, RX + RW / 2, 434, 'MAG --', { anchor: 'middle', fill: 'var(--g5)', size: 11.5, weight: 500 });
      P.bandTxt = text(P.infoExpG, RX + RW - 4, 434, 'BAND --', { anchor: 'end', fill: 'var(--c3)', size: 11.5, weight: 600 });
      el('rect', { x: RX, y: 446, width: RW, height: 0.8, fill: 'var(--g2)' }, P.infoExpG);

      // Block C: Caption Panel (revealed line by line)
      P.infoCapG = g(P.info);
      P.secCap = secHdr(456, 'OBSERVATION LOG', 'ANNOTATED', P.infoCapG);
      el('rect', { x: RX, y: 482, width: RW, height: 122, fill: '#03060b', stroke: 'var(--g2)', 'stroke-width': 0.9 }, P.infoCapG);
      P.capBar = el('rect', { x: RX, y: 482, width: 3, height: 122, fill: 'var(--c2)' }, P.infoCapG);
      P.infoAccents.push(P.capBar);
      P.capLines = [];
      for (let i = 0; i < 5; i++) {
        P.capLines.push(text(P.infoCapG, RX + 12, 504 + i * 22, '', { fill: 'var(--g5)', size: 13.5, weight: 400, ls: '.02em' }));
      }

      // Block D: Spectrum Plot (polyline + graduated tick scale)
      P.infoSpecG = g(P.info);
      P.secSpec = secHdr(616, 'SPECTRAL FLUX', '380–920 nm', P.infoSpecG);
      const spX = RX + 30, spY = 646, spW = RW - 34, spH = 132;
      el('rect', { x: spX, y: spY, width: spW, height: spH, fill: '#03060b', stroke: 'var(--g2)', 'stroke-width': 0.9 }, P.infoSpecG);
      // Y-axis ticks & grid lines
      [0, 0.5, 1].forEach((v) => {
        const yy = spY + spH - v * spH;
        el('line', { x1: spX - 5, y1: yy, x2: spX, y2: yy, stroke: 'var(--g4)', 'stroke-width': 0.9 }, P.infoSpecG);
        if (v > 0 && v < 1) el('line', { x1: spX, y1: yy, x2: spX + spW, y2: yy, stroke: 'var(--g2)', 'stroke-width': 0.7, opacity: 0.55 }, P.infoSpecG);
        text(P.infoSpecG, spX - 8, yy + 3.5, v.toFixed(1), { anchor: 'end', fill: 'var(--g4)', size: 10 });
      });
      // X-axis ticks (380..920 nm)
      for (let i = 0; i <= 27; i++) {
        const wl = 380 + i * 20, xx = spX + ((wl - 380) / 540) * spW;
        const maj = wl % 100 === 0;
        el('rect', { x: xx - 0.4, y: spY + spH, width: maj ? 1.1 : 0.7, height: maj ? 7 : 4, fill: maj ? 'var(--g4)' : 'var(--g3)' }, P.infoSpecG);
        if (maj) text(P.infoSpecG, xx, spY + spH + 17, String(wl), { anchor: 'middle', fill: 'var(--g4)', size: 10 });
      }
      // Faint spectral reference lines
      [[486, 'Hβ'], [501, 'OIII'], [656, 'Hα'], [727, 'CH4']].forEach(([wl, tag], k) => {
        const xx = spX + ((wl - 380) / 540) * spW;
        el('line', { x1: xx, y1: spY + 14, x2: xx, y2: spY + spH, stroke: 'var(--g3)', 'stroke-width': 0.7, 'stroke-dasharray': '2 3', opacity: 0.55 }, P.infoSpecG);
        text(P.infoSpecG, xx + (k === 1 ? 6 : 0), spY + 11, tag, { anchor: 'middle', fill: 'var(--g4)', size: 8.5, opacity: 0.8 });
      });
      P.specArea = el('polygon', { points: '', fill: 'var(--c1)', opacity: 0.34 }, P.infoSpecG);
      P.specLine = el('polyline', { points: '', fill: 'none', stroke: 'var(--c4)', 'stroke-width': 1.6 }, P.infoSpecG);
      P.specCursor = el('line', { x1: spX + 4, y1: spY + 2, x2: spX + 4, y2: spY + spH - 2, stroke: 'var(--c3)', 'stroke-width': 0.9, opacity: 0.55 }, P.infoSpecG);
      P.specGeom = { x: spX, y: spY, w: spW, h: spH };

      // Block E: Bottom Right Aux Matrix + Stepped Lights (y 812..892)
      P.infoAuxG = g(P.info);
      el('rect', { x: RX, y: 806, width: RW, height: 0.9, fill: 'var(--g2)' }, P.infoAuxG);
      P.mxInfo = LCARS.core.matrix(P.infoAuxG, {
        x: RX + 2, y: 824, rows: 4, cols: [0, 74, 152, 232], pitch: 14, size: 11,
        gen: (c) => (c === 0 ? FMT.pair() : c === 2 ? FMT.code() : FMT.dec()),
        color: (c) => (c === 2 ? 'var(--c3)' : 'var(--g5)'),
      });
      P.infoLights = lights(P.infoAuxG, RX + 4, 884, 21, { fill: 'var(--g5)', pitch: 14, r: 2.5 });
      P.infoBlocks = [P.infoCoordG, P.infoExpG, P.infoCapG, P.infoSpecG, P.infoAuxG];
      LCARS.core.ambient.lights([...P.infoLights.children], [15, 41]);

      /* 9. Button & list wiring (keyboard + pointer parity, matching fleet.js) */
      const act = (id) => {
        if (!id || !id.startsWith('obs:')) return;
        const [, kind, arg] = id.split(':');
        if (kind === 'item') this.show(+arg);
        else if (kind === 'next') this.step(1);
        else if (kind === 'prev') this.step(-1);
        else if (kind === 'play') this.togglePlay();
        else if (kind === 'scan') this.toggleScan();
        else if (kind === 'poi') this.moveBracket();
      };
      layer.addEventListener('click', (e) => {
        const b = e.target.closest('.btn');
        if (b) act(b.getAttribute('data-id'));
      });
      layer.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const b = e.target.closest('.btn');
        if (b) { e.preventDefault(); act(b.getAttribute('data-id')); }
      });

      this.built = true;
    },

    /* Plot deterministic spectrum polyline for target item */
    updateSpectrum(item) {
      const r = LCARS.rng(item.seed * 31 + 17);
      const vals = [], n = 64;
      for (let i = 0; i <= n; i++) {
        const f = i / n, wl = 380 + f * 540;
        let v = item.base + Math.sin(f * Math.PI) * 0.14 + (r() - 0.5) * 0.05;
        for (const [pk, amp, wd] of item.spec) {
          const d = (wl - pk) / wd;
          v += amp * Math.exp(-0.5 * d * d);
        }
        vals.push(Math.max(0.05, Math.min(0.96, v)));
      }
      this.specVals = vals;
      this.renderSpectrum();
    },

    renderSpectrum() {
      const P = this.parts, { x, y, w, h } = P.specGeom, vals = this.specVals;
      if (!vals || !vals.length) return;
      const n = vals.length - 1, pts = [];
      for (let i = 0; i <= n; i++) {
        pts.push([(x + (i / n) * w).toFixed(1), (y + h - vals[i] * h).toFixed(1)]);
      }
      const lineStr = pts.map((p) => p.join(',')).join(' ');
      const areaStr = `${x},${y + h} ${lineStr} ${x + w},${y + h}`;
      P.specLine.setAttribute('points', lineStr);
      P.specArea.setAttribute('points', areaStr);
    },

    stepSpectrum() {
      if (!this.built || !this.specVals || this.specVals.length < 4) return;
      const R = LCARS.R;
      for (let k = 0; k < 2; k++) {
        const v = this.specVals.shift();
        this.specVals.push(Math.max(0.05, Math.min(0.96, v + R.range(-0.012, 0.012))));
      }
      this.renderSpectrum();
    },

    /* Print stepped terminal lines */
    printTerminal(lines, scope) {
      const P = this.parts, sc = scope || this.ss;
      this.termBuf = lines.slice(0, P.termLines.length);
      while (this.termBuf.length < P.termLines.length) this.termBuf.push('');
      P.termLines.forEach((t) => { t.textContent = ''; t.style.opacity = ''; t.style.filter = ''; });
      let delay = 40;
      lines.forEach((str, i) => {
        if (i >= P.termLines.length) return;
        sc.after(delay, () => {
          P.termLines[i].textContent = str;
          P.termLines[i].setAttribute('fill', this.alerting && str.includes('RETASKED') ? 'var(--o3)' : i === lines.length - 1 ? 'var(--c4)' : 'var(--g5)');
          LCARS.core.flick(P.termLines[i], 1);
        });
        delay += LCARS.R.pick([150, 210, 290, 180]);
      });
    },

    /* Type terminal lines in 3..5 character chunks every 60..90 ms, 300..700 ms between lines, ghost then bright */
    typeTerminal(lines, sc, startAt = 0) {
      const P = this.parts, R = LCARS.R, M = LCARS.motion;
      this.termBuf = lines.slice(0, P.termLines.length);
      while (this.termBuf.length < P.termLines.length) this.termBuf.push('');
      P.termLines.forEach((t) => { t.textContent = ''; t.style.opacity = ''; t.style.filter = ''; });
      if (LCARS.REDUCED) {
        lines.forEach((str, i) => {
          if (i >= P.termLines.length) return;
          P.termLines[i].textContent = str;
          P.termLines[i].setAttribute('fill', this.alerting && str.includes('RETASKED') ? 'var(--o3)' : i === lines.length - 1 ? 'var(--c4)' : 'var(--g5)');
        });
        return startAt;
      }
      let t = startAt;
      lines.forEach((str, i) => {
        if (i >= P.termLines.length) return;
        const node = P.termLines[i];
        const fillCol = this.alerting && str.includes('RETASKED') ? 'var(--o3)' : i === lines.length - 1 ? 'var(--c4)' : 'var(--g5)';
        sc.after(t, () => {
          node.setAttribute('fill', fillCol);
          M.ghost(node, { opacity: 0.32 });
        });
        let pos = 0;
        while (pos < str.length) {
          pos = Math.min(str.length, pos + R.int(3, 5));
          const slice = str.slice(0, pos);
          sc.after(t, () => { node.textContent = slice; });
          t += R.int(60, 90);
        }
        sc.after(t, () => { M.ignite(node, { flare: 2, ms: 400, sc }); });
        if (i < lines.length - 1) t += R.int(300, 700);
      });
      return t;
    },

    appendTerminalLine(sc) {
      if (!this.built) return;
      const P = this.parts, R = LCARS.R, item = CATALOG[this.sel];
      const st = R.pick(STATIONS);
      const line = R.pick([
        `LINK ${st} // PHASE LOCK +0.0${R.int(1, 9)}" OK`,
        `FLUX SAMPLE ${R.int(410, 895)}nm // ${item.band} NOMINAL`,
        `FRAME INTEGRATE #${R.int(104, 998)} // SNR ${item.snr}`,
        `ASTROMETRY ${item.code} // RMS 0.0${R.int(2, 7)}"`,
        `PHOTON STREAM ${R.int(14, 96)}.${R.int(10, 99)}k/s // ${item.shortType}`,
        `GUIDE CALIBRATION // DRIFT COMP ACTIVE`,
        this.alerting ? `TACTICAL OVERRIDE // ${st} SCANNING` : `DARK FRAME CAL-0${R.int(1, 9)} // PASS`,
      ]);
      this.termBuf.shift();
      this.termBuf.push(line);
      P.termLines.forEach((node, i) => {
        const s = this.termBuf[i] || '';
        node.textContent = s;
        node.style.opacity = '';
        node.style.filter = '';
        node.setAttribute('fill', this.alerting && (s.includes('RETASKED') || s.includes('OVERRIDE')) ? 'var(--o3)' : i === P.termLines.length - 1 ? 'var(--c4)' : 'var(--g5)');
      });
      LCARS.motion.ignite(P.termLines[P.termLines.length - 1], { flare: 1.75, ms: 340, sc });
    },

    /* Track compositor animations created directly so double-enter always cancels prior ones */
    trackAnim(anim, sc) {
      if (!anim) return null;
      LCARS.motion.own(anim, sc);
      this.liveAnims.push(anim);
      const drop = () => { const k = this.liveAnims.indexOf(anim); if (k >= 0) this.liveAnims.splice(k, 1); };
      anim.addEventListener('finish', drop);
      anim.addEventListener('cancel', drop);
      return anim;
    },

    /* Top-to-bottom scan-line reveal uncovering the sky image with a brighter scan edge + 1.4x->1x reticle close */
    runImageReveal(dur, sc, opts = {}) {
      const P = this.parts, M = LCARS.motion;
      const ease = 'linear';
      P.canvas.style.transition = 'none';
      P.canvas.style.opacity = '1';
      P.canvas.style.filter = '';
      P.blocker.style.opacity = '0';

      if (LCARS.REDUCED || !P.revealCover.animate) {
        P.revealCover.style.opacity = '0';
        P.revealCover.style.transform = '';
        P.revealBeam.style.opacity = '0';
        P.navBracket.style.opacity = '';
        P.navBracketsG.style.transform = '';
        P.navTagG.style.opacity = '';
        this.moveBracket(0);
        return dur;
      }

      P.revealCover.style.opacity = '1';
      P.revealCover.style.transform = 'translateY(0px)';
      P.revealBeam.style.opacity = '0';

      const covAnim = this.trackAnim(
        P.revealCover.animate([{ transform: 'translateY(0px)' }, { transform: `translateY(${VH}px)` }], { duration: dur, easing: ease, fill: 'forwards' }),
        sc,
      );
      covAnim.addEventListener('finish', () => {
        P.revealCover.style.opacity = '0';
        P.revealCover.style.transform = '';
        try { covAnim.cancel(); } catch (e) { /* gone */ }
      });

      this.trackAnim(
        P.revealBeam.animate([{ transform: 'translateY(-96px)' }, { transform: `translateY(${VH - 96}px)` }], { duration: dur, easing: ease }),
        sc,
      );
      const opAnim = this.trackAnim(
        P.revealBeam.animate(
          [{ opacity: 0 }, { opacity: 1, offset: 0.03 }, { opacity: 1, offset: 0.95 }, { opacity: 0 }],
          { duration: dur, easing: 'linear' },
        ),
        sc,
      );
      opAnim.addEventListener('finish', () => { P.revealBeam.style.opacity = '0'; });

      // Exposure flare as the image finishes revealing and settles into nominal calibration
      const flareDur = opts.flareDur || dur + 1350;
      this.trackAnim(
        P.canvas.animate(
          [
            { filter: 'brightness(1.38) saturate(1.18)' },
            { filter: 'brightness(1.62) saturate(1.26)', offset: Math.min(0.82, dur / flareDur) },
            { filter: 'brightness(1) saturate(1)' },
          ],
          { duration: flareDur, easing: 'ease-out' },
        ),
        sc,
      );

      if (opts.zoomSettle && P.canvasWrap && P.canvasWrap.animate) {
        this.trackAnim(
          P.canvasWrap.animate(
            [
              { transform: 'translate3d(-6px, -4px, 0) scale(1.10)' },
              { transform: 'translate3d(-6px, -4px, 0) scale(1.00)' },
            ],
            { duration: opts.zoomDur || dur + 1400, easing: 'cubic-bezier(.22,.05,.2,1)' },
          ),
          sc,
        );
      }

      if (opts.closeReticle !== false) {
        const retDelay = opts.reticleDelay ?? Math.max(200, dur - 240);
        sc.after(retDelay, () => {
          this.moveBracket(0);
          P.navBracket.style.opacity = '';
          P.navBracketsG.style.transition = 'none';
          P.navBracketsG.style.transformOrigin = '0px 0px';
          P.navBracketsG.style.transform = '';
          this.trackAnim(
            P.navBracketsG.animate([{ transform: 'scale(1.4)', opacity: 0.25 }, { transform: 'scale(1)', opacity: 1 }], { duration: 720, easing: 'cubic-bezier(.2,0,.15,1)' }),
            sc,
          );
          M.ignite(P.navBracketsG, { flare: 2.2, ms: 520, sc });
          sc.after(260, () => {
            P.navTagG.style.opacity = '';
            M.ignite(P.navTagG, { flare: 1.8, ms: 380, sc });
          });
        });
      }
      return dur;
    },

    /* Idle compositor drift: scale 1.00 to 1.05 and 12 unit pan over 40 s, alternating */
    startDrift(sc) {
      const P = this.parts;
      if (LCARS.REDUCED || !P.canvasWrap || !P.canvasWrap.animate) return;
      this.trackAnim(
        P.canvasWrap.animate(
          [
            { transform: 'translate3d(-6px, -4px, 0) scale(1.00)' },
            { transform: 'translate3d(6px, 4px, 0) scale(1.05)' },
          ],
          { duration: 40000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' },
        ),
        sc,
      );
    },

    /* Idle compositor scan overlay: passes cleanly across viewer every 9 s */
    startScanPass(sc) {
      const P = this.parts;
      if (LCARS.REDUCED || !P.scanLine || !P.scanLine.animate) return;
      this.trackAnim(
        P.scanLine.animate(
          [{ transform: 'translateX(-28px)' }, { transform: `translateX(${VW - 4}px)` }],
          { duration: 9000, iterations: Infinity, easing: 'linear' },
        ),
        sc,
      );
    },

    /* Populate metadata, row highlights, spectrum & cached sky canvas for target idx */
    loadTargetData(idx, o = {}) {
      const item = CATALOG[idx], P = this.parts;
      this.sel = idx;
      this.playStep = 0;
      this.scrollTo(idx);

      this.rows.forEach((row, k) => {
        const on = k === idx;
        row.bg.setAttribute('fill', on ? 'var(--c0)' : '#04070d');
        row.bg.setAttribute('stroke', on ? (this.alerting ? 'var(--o3)' : 'var(--c4)') : 'var(--g2)');
        row.bg.setAttribute('stroke-width', on ? 1.6 : 1);
        row.stBlk.setAttribute('fill', on ? (this.alerting ? 'var(--o3)' : 'var(--c4)') : row.stCol);
        row.codeTxt.setAttribute('fill', on ? 'var(--c5)' : 'var(--g5)');
        row.nameTxt.setAttribute('fill', on ? 'var(--c4)' : 'var(--g4)');
        row.g.setAttribute('aria-pressed', on);
      });

      P.listCount.textContent = `${String(idx + 1).padStart(2, '0')} / ${CATALOG.length}`;
      P.heroName.textContent = item.name.toUpperCase();
      P.heroCode.textContent = `${item.code}  //  ${item.type.toUpperCase()}`;
      P.heroMeta.textContent = `SEQ ${String(idx + 1).padStart(2, '0')}/${CATALOG.length}  •  BAND ${item.band}`;
      if (!o.silent) LCARS.core.flick(P.heroName, 3);

      P.secCoord.right.textContent = item.code;
      P.secExp.right.textContent = item.band;
      P.coordVals.ra.textContent = item.ra;
      P.coordVals.dec.textContent = item.dec;
      P.coordVals.gal.textContent = item.gal;
      P.coordVals.dist.textContent = item.dist;

      P.expLine.textContent = item.exp;
      const ew = Math.round(P.expGeom.w * item.expPct);
      LCARS.ease([P.expFill, P.expThumb], !!o.instant);
      P.expFill.style.width = `${ew}px`;
      P.expThumb.style.x = `${P.expGeom.x + ew - 1}px`;
      P.snrTxt.textContent = `SNR ${item.snr}`;
      P.magTxt.textContent = `MAG ${item.mag}`;
      P.bandTxt.textContent = `BAND ${item.band}`;
      P.viewStamp.textContent = `${item.code}  //  ${item.shortType}`;

      this.updateSpectrum(item);

      const off = this.getImage(idx);
      P.ctx2d.clearRect(0, 0, CW, CH);
      P.ctx2d.drawImage(off, 0, 0);
      this.driftX = 0;
      this.driftY = 0;
      this.luma = 1.0;
      P.canvas.style.transform = 'translate(0px, 0px)';
    },

    /* Scroll left list so index i is comfortably visible */
    scrollTo(i) {
      const P = this.parts, { maxScroll, maxThumb } = P.scrollMeta;
      const target = Math.max(0, Math.min(maxScroll, i * ITEM_P - LIST_H / 2 + ITEM_H / 2));
      P.listInner.style.transform = `translateY(${-target}px)`;
      const ty = LIST_Y + (maxScroll > 0 ? (target / maxScroll) * maxThumb : 0);
      P.scrollThumb.setAttribute('y', ty.toFixed(1));
    },

    /* Show target index i with 2 s scan reveal, stepped terminal & line-by-line caption */
    show(i, o = {}) {
      if (!this.built) return;
      const idx = ((i % CATALOG.length) + CATALOG.length) % CATALOG.length;
      const item = CATALOG[idx], P = this.parts, ss = this.ss;
      ss.clear();

      this.loadTargetData(idx, { instant: !!o.quick });

      // Caption lines revealed line by line
      P.capLines.forEach((t) => { t.textContent = ''; t.style.opacity = 0; });
      item.caption.forEach((line, k) => {
        ss.after((o.quick ? 220 : 380) + k * 170, () => {
          P.capLines[k].textContent = line;
          P.capLines[k].style.opacity = '';
          LCARS.core.flick(P.capLines[k], 1);
        });
      });

      // Print loading sequence to bottom terminal
      const loadingLines = [
        `OPENING CHANNEL ${item.code} // ${item.name.toUpperCase()}`,
        `DECODING ${item.band} PHOTOMETRIC STREAM [16-BIT RAW]`,
        `CALIBRATING ASTROMETRIC GRID (${item.ra})`,
        this.alerting ? 'SENSOR GRID RETASKED // PRIORITY OVERRIDE' : `FRAME LOCK ACQUIRED // SNR ${item.snr} NOMINAL`,
        `TARGET READY — DRIFT COMPENSATION ENGAGED`,
      ];
      this.printTerminal(loadingLines, ss);

      // Shorter 2 s re-run of the top-to-bottom scan image reveal + reticle close
      this.runImageReveal(o.revealMs ?? 2000, ss, { closeReticle: true, reticleDelay: (o.revealMs ?? 2000) - 260 });

      this.schedulePlay();
    },

    step(dir) {
      if (!this.built) return;
      this.show(this.sel + dir);
    },

    schedulePlay() {
      if (!this.playSc) return;
      this.playSc.clear();
      if (!this.playing) return;
      const wait = LCARS.R.int(20000, 30000);
      this.playSc.after(wait, () => {
        if (this.playing && this.built) this.step(1);
      });
    },

    togglePlay() {
      if (!this.built) return;
      this.playing = !this.playing;
      const b = this.parts.btnPlay;
      b.label.textContent = this.playing ? 'Pause' : 'Play';
      b.rect.setAttribute('fill', this.playing ? 'var(--c2)' : 'var(--g3)');
      b.label.setAttribute('fill', this.playing ? 'var(--c5)' : '#000');
      b.setAttribute('aria-pressed', this.playing);
      if (this.playing) this.schedulePlay(); else this.playSc.clear();
    },

    toggleScan() {
      if (!this.built) return;
      this.scanOn = !this.scanOn;
      const P = this.parts;
      P.scanG.style.opacity = this.scanOn ? '' : '0';
      P.btnScan.label.textContent = this.scanOn ? 'Scan On' : 'Scan Off';
      P.btnScan.rect.setAttribute('fill', this.scanOn ? 'var(--c1)' : 'var(--g2)');
      P.btnScan.setAttribute('aria-pressed', this.scanOn);
    },

    moveBracket(poiIdx) {
      if (!this.built) return;
      const P = this.parts, item = CATALOG[this.sel], R = LCARS.R;
      let tx, ty, tag;
      if (typeof poiIdx === 'number' && item.pois[poiIdx]) {
        [tx, ty, tag] = item.pois[poiIdx];
      } else if (R.chance(0.75) && item.pois.length) {
        [tx, ty, tag] = R.pick(item.pois);
      } else {
        tx = R.int(120, VW - 160);
        ty = R.int(75, VH - 75);
        tag = `SCAN-${R.int(10, 99)}`;
      }
      // Keep tag box safely inside viewer right/top edges
      const gx = VX + Math.max(46, Math.min(VW - 140, tx));
      const gy = VY + Math.max(42, Math.min(VH - 42, ty));
      P.navBracket.setAttribute('transform', `translate(${gx} ${gy})`);
      const dxArc = (((gx - (VX + VW / 2)) / VW) * 180).toFixed(1);
      const dyArc = ((((VY + VH / 2) - gy) / VH) * 50).toFixed(1);
      P.navTag.textContent = tag;
      P.navPos.textContent = `${+dxArc >= 0 ? '+' : ''}${dxArc}'  ${+dyArc >= 0 ? '+' : ''}${dyArc}'`;
    },

    driftImage() {
      if (!this.built || LCARS.REDUCED) return;
      const R = LCARS.R, P = this.parts;
      this.driftX = R.range(-28, 28);
      this.driftY = R.range(-16, 16);
      P.canvas.style.transform = `translate(${this.driftX.toFixed(1)}px, ${this.driftY.toFixed(1)}px)`;
      this.updateLiveReadout();
    },

    driftBrightness() {
      if (!this.built) return;
      const R = LCARS.R, P = this.parts;
      this.luma = R.range(0.92, 1.12);
      P.canvas.style.filter = `brightness(${this.luma.toFixed(2)})`;
      this.updateLiveReadout();
    },

    updateLiveReadout() {
      if (!this.built) return;
      const dx = (this.driftX * 0.08).toFixed(2);
      this.parts.termLive.textContent = `DRIFT ${+dx >= 0 ? '+' : ''}${dx}"  •  LUMA ${this.luma.toFixed(2)}x`;
    },

    paintStation(st, mode) {
      if (mode === 'off') {
        st.rect.setAttribute('fill', 'var(--g1)');
        st.rect.setAttribute('stroke', 'var(--g2)');
        st.lbl.setAttribute('fill', 'var(--g3)');
        st.topBar.setAttribute('fill', 'var(--g2)');
      } else if (mode === 'idle') {
        st.rect.setAttribute('fill', 'var(--g2)');
        st.rect.setAttribute('stroke', 'var(--g3)');
        st.lbl.setAttribute('fill', 'var(--g5)');
        st.topBar.setAttribute('fill', 'var(--g3)');
      } else if (mode === 'active') {
        st.rect.setAttribute('fill', 'var(--c1)');
        st.rect.setAttribute('stroke', 'var(--c3)');
        st.lbl.setAttribute('fill', 'var(--c5)');
        st.topBar.setAttribute('fill', 'var(--c3)');
      } else if (mode === 'hot') {
        st.rect.setAttribute('fill', 'var(--c2)');
        st.rect.setAttribute('stroke', 'var(--c4)');
        st.lbl.setAttribute('fill', '#000');
        st.topBar.setAttribute('fill', 'var(--c4)');
      } else if (mode === 'alert') {
        st.rect.setAttribute('fill', 'var(--o2)');
        st.rect.setAttribute('stroke', 'var(--o4)');
        st.lbl.setAttribute('fill', '#000');
        st.topBar.setAttribute('fill', 'var(--o3)');
      }
      st.ticks.forEach((tk) => tk.setAttribute('fill', mode === 'alert' ? 'var(--o3)' : mode === 'hot' || mode === 'active' ? 'var(--c3)' : 'var(--g2)'));
    },

    enter(ctx) {
      const { sc } = ctx, P = this.parts, core = LCARS.core, M = LCARS.motion, R = LCARS.R;
      const reduced = LCARS.REDUCED;

      // Cancel any in-flight scopes/animations cleanly (safe on quick re-entry)
      this.ss.clear();
      this.playSc.clear();
      this.alertSc.clear();
      this.liveAnims.splice(0).forEach((a) => { try { a.cancel(); } catch (e) { /* gone */ } });
      P.leftBars.forEach((b) => LCARS.amb.remove(b, 'transform'));
      sc.onClear(() => {
        this.ss.clear();
        this.playSc.clear();
        this.alertSc.clear();
        P.leftBars.forEach((b) => LCARS.amb.remove(b, 'transform'));
      });

      // Populate initial target data & cached sky canvas silently
      const item = CATALOG[this.sel];
      this.loadTargetData(this.sel, { instant: true, silent: true });

      // Reset all prepared nodes back to their opening state
      P.blocker.style.opacity = '0';
      P.canvas.style.transition = 'none';
      P.canvas.style.opacity = reduced ? '1' : '0';
      P.canvas.style.filter = '';
      P.canvasWrap.style.transform = '';
      P.revealCover.style.opacity = reduced ? '0' : '1';
      P.revealCover.style.transform = 'translateY(0px)';
      P.calSweep.style.opacity = '0';
      P.calSweep.style.transform = '';
      P.revealBeam.style.opacity = '0';

      P.drawPaths.forEach((p) => {
        p.style.transition = 'none';
        p.style.strokeDasharray = '';
        p.style.strokeDashoffset = '';
        p.style.fillOpacity = '';
        p.style.opacity = '';
        p.style.filter = '';
      });
      P.rulerLeftClipRect.style.transition = 'none';
      P.rulerBotClipRect.style.transition = 'none';
      P.rulerLeftClipRect.style.transform = reduced ? '' : `translateY(${-(VH + 20)}px)`;
      P.rulerBotClipRect.style.transform = reduced ? '' : `translateX(${-(VW + 40)}px)`;

      P.fidLabels.forEach((t) => { t.style.transition = 'none'; t.style.opacity = reduced ? '' : '0'; });
      P.reticleRing.style.transition = 'none';
      P.reticleRing.style.opacity = reduced ? '' : '0';
      P.reticleCross.style.transition = 'none';
      P.reticleCross.style.opacity = reduced ? '' : '0';
      P.scanG.style.opacity = reduced ? (this.scanOn ? '' : '0') : '0';
      P.scanLine.style.transform = '';
      P.navBracket.style.opacity = reduced ? '' : '0';
      P.navBracketsG.style.transition = 'none';
      P.navBracketsG.style.transform = '';
      P.navBracketsG.style.filter = '';
      P.navTagG.style.opacity = reduced ? '' : '0';
      P.navTagG.style.filter = '';
      P.viewStampG.style.opacity = reduced ? '' : '0';

      P.specLine.style.transition = 'none';
      P.specLine.style.strokeDasharray = '';
      P.specLine.style.strokeDashoffset = '';
      P.specLine.style.opacity = reduced ? '' : '0';
      P.specArea.style.transition = 'none';
      P.specArea.style.opacity = reduced ? '0.34' : '0';
      P.specCursor.style.transition = 'none';
      P.specCursor.style.opacity = reduced ? '' : '0';
      P.specCursor.style.transform = '';

      P.capLines.forEach((t, k) => {
        t.textContent = reduced ? (item.caption[k] || '') : '';
        t.style.opacity = reduced ? '' : '0';
        t.style.filter = '';
      });
      P.termLines.forEach((t) => { t.textContent = ''; t.style.opacity = ''; t.style.filter = ''; });
      P.cycleTicks.forEach((tk) => tk.setAttribute('fill', 'var(--g2)'));

      // Reset panels, stations, catalogue rows and left bars
      core.prepare([P.header], { dy: -26 });
      core.prepare([P.terminal], { dy: 44 });
      core.prepare([P.left], { dx: -110 });
      core.prepare([P.info], { dx: 110 });
      P.infoBlocks.forEach((b) => { b.style.opacity = ''; b.style.filter = ''; });

      P.stations.forEach((st) => {
        this.paintStation(st, 'off');
        st.g.style.opacity = '';
        st.g.style.filter = '';
        if (!reduced) M.ghost(st.g, { opacity: 0.22 });
      });

      this.rows.forEach((r) => {
        r.g.style.transition = 'none';
        r.g.style.transformOrigin = `${LX}px 0px`;
        r.g.style.transform = reduced ? '' : 'scaleX(0)';
        r.g.style.opacity = '';
        r.g.style.filter = '';
        if (!reduced) M.ghost(r.g, { opacity: 0.34 });
      });
      P.ctrlBtns.forEach((b) => {
        b.style.opacity = '';
        b.style.filter = '';
        if (!reduced) M.ghost(b, { opacity: 0.24 });
      });
      P.leftBars.forEach((b) => {
        b.style.transition = 'none';
        b.style.transformBox = 'fill-box';
        b.style.transformOrigin = 'left';
        b.style.transform = reduced ? '' : 'scaleX(0)';
      });

      void P.viewerFrame.getBoundingClientRect();

      /* BEAT 1 (0 to 1.6 s): STRUCTURE — brackets & rulers draw in; 20 link-array stations light in random order */
      if (!reduced) {
        M.draw(P.drawPaths, { dur: [480, 820], stagger: [140, 260], order: 'random', sc });
        const rlAnim = this.trackAnim(
          P.rulerLeftClipRect.animate([{ transform: `translateY(${-(VH + 20)}px)` }, { transform: 'translateY(0px)' }], { duration: 1220, delay: 140, easing: 'ease-out', fill: 'forwards' }),
          sc,
        );
        rlAnim && rlAnim.addEventListener('finish', () => { P.rulerLeftClipRect.style.transform = ''; try { rlAnim.cancel(); } catch (e) { /* gone */ } });
        const rbAnim = this.trackAnim(
          P.rulerBotClipRect.animate([{ transform: `translateX(${-(VW + 40)}px)` }, { transform: 'translateX(0px)' }], { duration: 1320, delay: 220, easing: 'ease-out', fill: 'forwards' }),
          sc,
        );
        rbAnim && rbAnim.addEventListener('finish', () => { P.rulerBotClipRect.style.transform = ''; try { rbAnim.cancel(); } catch (e) { /* gone */ } });
      }

      const stDelays = M.stagger(P.stations.length, [45, 92], 'random');
      P.stations.forEach((st, i) => {
        sc.after(stDelays[i], () => {
          this.paintStation(st, this.alerting ? 'alert' : R.pick(['idle', 'idle', 'active', 'hot']));
          M.ignite(st.g, { flare: 2.3, ms: 440, sc });
        });
      });

      sc.after(420, () => {
        core.release(P.header);
        if (!reduced) M.ghost(P.header, { opacity: 0.28 });
      });

      /* BEAT 2 (1 to 6 s): TERMINAL BOOT + GHOST CATALOGUE & LEFT BARS GROW + ASTROMETRIC PRE-SCAN */
      sc.after(860, () => {
        core.release(P.terminal);
        P.mxTerm.reveal(sc);
      });

      const bootLines = [
        `INIT OBSERVATORY ARRAY // 20 LINKS`,
        `LOCK ${item.code} // ${item.name.toUpperCase()}`,
        `DECODE ${item.band} PHOTOMETRIC STREAM`,
        this.alerting ? 'SENSOR GRID RETASKED // PRIORITY' : `CALIBRATE ICRS GRID (${item.ra})`,
        `SNR ${item.snr} // OPTICAL SCAN READY`,
      ];
      this.typeTerminal(bootLines, sc, 1020);

      // Calibration pre-scan sweeps across the viewer during structure/terminal boot (0.15..3.92 s)
      sc.after(150, () => {
        P.scanG.style.opacity = this.scanOn ? '' : '0';
        if (!reduced && P.calSweep && P.calSweep.animate) {
          this.trackAnim(
            P.calSweep.animate([{ transform: 'translateX(-210px)' }, { transform: `translateX(${VW}px)` }], { duration: 1860, iterations: 2, direction: 'alternate', easing: 'linear' }),
            sc,
          );
          const calOp = this.trackAnim(
            P.calSweep.animate([{ opacity: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 1, offset: 0.94 }, { opacity: 0 }], { duration: 3720, easing: 'linear' }),
            sc,
          );
          calOp && calOp.addEventListener('finish', () => { P.calSweep.style.opacity = '0'; });
        }
        if (!reduced && P.scanLine.animate) {
          this.trackAnim(
            P.scanLine.animate([{ transform: 'translateX(-28px)' }, { transform: `translateX(${VW - 4}px)` }], { duration: 1860, iterations: 2, direction: 'alternate', easing: 'linear' }),
            sc,
          );
        }
      });

      sc.after(1040, () => {
        core.release(P.left);
        this.rows.forEach((r, i) => {
          sc.after(i * 120, () => {
            if (reduced || !r.g.animate) {
              r.g.style.transform = '';
              return;
            }
            const a = this.trackAnim(
              r.g.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 380, easing: 'cubic-bezier(.25,0,.2,1)', fill: 'forwards' }),
              sc,
            );
            a && a.addEventListener('finish', () => { r.g.style.transform = ''; try { a.cancel(); } catch (e) { /* gone */ } });
          });
        });

        P.leftBars.forEach((bar, i) => {
          sc.after(1560 + i * 120, () => {
            if (reduced || !bar.animate) {
              bar.style.transform = '';
              return;
            }
            const a = this.trackAnim(
              bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 380, easing: 'ease-out', fill: 'forwards' }),
              sc,
            );
            a && a.addEventListener('finish', () => { bar.style.transform = ''; try { a.cancel(); } catch (e) { /* gone */ } });
          });
        });
        sc.after(2350, () => core.ambient.dashbar(P.leftBars, [7, 23]));
      });

      // Right info column slides in ghosted, then coordinates & exposure ignite ahead of the set piece
      sc.after(1820, () => {
        core.release(P.info);
        if (!reduced) M.ghost(P.infoBlocks, { opacity: 0.28 });
      });
      sc.after(2960, () => {
        M.ignite(P.header, { flare: 2.2, ms: 460, sc });
        M.ignite(P.infoCoordG, { flare: 2.2, ms: 460, sc });
      });
      sc.after(3540, () => {
        M.ignite(P.infoExpG, { flare: 2.2, ms: 460, sc });
        P.fidLabels.forEach((t) => { t.style.opacity = ''; });
      });

      /* BEAT 3 (4 to 8.5 s): SET PIECE — 3 s top-to-bottom scan reveal + optical focus settle + closing 1.4x->1x reticle flare */
      sc.after(4000, () => {
        this.runImageReveal(3000, sc, { closeReticle: true, reticleDelay: 2820, zoomSettle: true, zoomDur: 4400, flareDur: 4450 });
      });

      sc.after(5180, () => {
        M.ignite(P.infoCapG, { flare: 2.1, ms: 460, sc });
        item.caption.forEach((line, k) => {
          sc.after(k * 230, () => {
            P.capLines[k].textContent = line;
            P.capLines[k].style.opacity = '';
            M.ignite(P.capLines[k], { flare: 1.9, ms: 380, sc });
          });
        });
      });

      sc.after(6820, () => {
        P.viewStampG.style.opacity = '';
        M.ignite(P.viewStampG, { flare: 2.1, ms: 420, sc });
        P.reticleRing.style.opacity = '';
        P.reticleCross.style.opacity = '';
        M.ignite(P.reticleRing, { flare: 2.2, ms: 440, sc });
      });

      /* BEAT 4 (7 to 10.5 s): SPECTRAL FLUX DRAW + CATALOGUE ROWS POWER ON ('sequence') */
      sc.after(7000, () => {
        M.ignite(P.infoSpecG, { flare: 2.2, ms: 460, sc });
        P.specLine.style.opacity = '';
        M.draw([P.specLine], { dur: [1750, 1950], stagger: [0, 0], sc });
      });
      sc.after(8650, () => {
        P.specArea.style.opacity = '0.34';
        if (!reduced && P.specArea.animate) {
          this.trackAnim(P.specArea.animate([{ opacity: 0 }, { opacity: 0.34 }], { duration: 480, easing: 'ease-out' }), sc);
        }
        P.specCursor.style.opacity = '';
        M.scan(P.specCursor, { dx: P.specGeom.w - 8, period: 14, sc });
      });

      sc.after(7320, () => {
        M.powerOn(this.rows.map((r) => r.g), { step: [140, 200], order: 'sequence', ghost: false, flare: 2.4, ms: 480, sc });
      });
      sc.after(9120, () => {
        M.powerOn(P.ctrlBtns, { step: [95, 165], order: 'sequence', ghost: false, flare: 2.3, ms: 440, sc });
        M.ignite(P.infoAuxG, { flare: 2.2, ms: 460, sc });
        P.mxInfo.reveal(sc);
      });

      /* Final astrometric verification sweep across the newly revealed frame (7.4..10.4 s) */
      sc.after(7400, () => {
        if (!reduced && P.calSweep && P.calSweep.animate) {
          this.trackAnim(
            P.calSweep.animate([{ transform: 'translateX(-210px)' }, { transform: `translateX(${VW}px)` }], { duration: 2950, easing: 'linear' }),
            sc,
          );
          const vOp = this.trackAnim(
            P.calSweep.animate([{ opacity: 0 }, { opacity: 0.72, offset: 0.06 }, { opacity: 0.72, offset: 0.92 }, { opacity: 0 }], { duration: 2950, easing: 'linear' }),
            sc,
          );
          vOp && vOp.addEventListener('finish', () => { P.calSweep.style.opacity = '0'; });
        }
        // Reticle ring pulses
        M.pulse(P.reticleRing, { from: 0.22, to: 0.95, period: 2.2, sc });
      });

      /* IDLE MOTION: seamless handover after the set piece */
      sc.after(8400, () => {
        // Slow compositor drift on the canvas wrapper (scale 1.00->1.05, 12 unit pan, 40 s alternating)
        this.startDrift(sc);
      });

      sc.after(10350, () => {
        // Scan overlay passes every 9 s
        P.scanG.style.opacity = this.scanOn ? '' : '0';
        this.startScanPass(sc);
      });

      sc.after(9400, () => {
        P.mxTerm.run(sc);
        P.mxInfo.run(sc);

        // Spectral plot scrolls in discrete steps
        sc.every(420, () => this.stepSpectrum());

        // Link array chases across the 20 stations
        this.chaseIdx = 0;
        sc.every(190, () => {
          const n = P.stations.length;
          const prevTail = (this.chaseIdx - 3 + n) % n;
          const mid2 = (this.chaseIdx - 2 + n) % n;
          const mid1 = (this.chaseIdx - 1 + n) % n;
          const head = this.chaseIdx;
          this.paintStation(P.stations[prevTail], R.chance(0.28) ? 'off' : 'idle');
          this.paintStation(P.stations[mid2], this.alerting ? 'idle' : 'active');
          this.paintStation(P.stations[mid1], this.alerting ? 'alert' : 'active');
          this.paintStation(P.stations[head], this.alerting ? 'alert' : 'hot');
          this.chaseIdx = (this.chaseIdx + 1) % n;
        });

        // Terminal feed appends a line every 1.2 to 2.5 s
        const nextFeed = () => {
          if (LCARS.REDUCED) return;
          sc.after(R.int(1200, 2500), () => {
            this.appendTerminalLine(sc);
            nextFeed();
          });
        };
        nextFeed();

        // Cycle tick bar, subtle brightness variation & occasional POI retarget
        sc.every(1050, () => {
          this.playStep = (this.playStep + 1) % P.cycleTicks.length;
          P.cycleTicks.forEach((tk, i) => {
            tk.setAttribute('fill', i <= this.playStep ? (this.alerting ? 'var(--o3)' : 'var(--c3)') : 'var(--g2)');
          });
        });
        sc.every(5170, () => this.driftBrightness());
        sc.every(11300, () => R.chance(0.65) && this.moveBracket());

        // Target changes on its existing timer with a shorter 2 s re-run of the image reveal
        this.schedulePlay();
      });

      return 12000;
    },

    exit() {
      if (this.ss) this.ss.clear();
      if (this.playSc) this.playSc.clear();
      if (this.alertSc) this.alertSc.clear();
      if (this.liveAnims) this.liveAnims.splice(0).forEach((a) => { try { a.cancel(); } catch (e) { /* gone */ } });
      if (this.parts && this.parts.leftBars) this.parts.leftBars.forEach((b) => LCARS.amb.remove(b, 'transform'));
    },

    alert(on) {
      if (!this.built) return;
      const was = this.alerting;
      this.alerting = !!on;
      const P = this.parts;
      const mainCol = on ? 'var(--o3)' : 'var(--c3)';
      const dimCol = on ? 'var(--o2)' : 'var(--c2)';
      const hiCol = on ? 'var(--o4)' : 'var(--c4)';

      // Restyle frame accents cleanly without hiding user information
      P.brackets.forEach((p) => p.setAttribute('stroke', mainCol));
      P.headerRule.setAttribute('fill', dimCol);
      P.listAccent.setAttribute('fill', mainCol);
      P.termSpine.setAttribute('fill', dimCol);
      P.blockerEdge.setAttribute('fill', mainCol);
      P.infoAccents.forEach((n) => n.setAttribute('fill', mainCol));
      P.navPaths[0].setAttribute('stroke', hiCol);
      P.navPaths[1].setAttribute('stroke', mainCol);
      P.scanStroke.setAttribute('stroke', hiCol);
      P.specLine.setAttribute('stroke', hiCol);
      P.expFill.setAttribute('fill', mainCol);
      if (P.revealWash) {
        P.revealWash.style.background = mainCol;
        P.revealCore.style.background = hiCol;
        P.revealEdge.style.background = hiCol;
        LCARS.motion.glow(P.revealEdge, hiCol, 7);
      }
      if (P.calTail) {
        P.calTail.style.background = dimCol;
        P.calLead.style.background = mainCol;
        P.calEdge.style.background = hiCol;
      }

      // Selected list row accent
      const cur = this.rows[this.sel];
      if (cur) {
        cur.bg.setAttribute('stroke', hiCol);
        cur.stBlk.setAttribute('fill', hiCol);
      }

      // Terminal status + SENSOR GRID RETASKED notice
      P.termStatus.textContent = on ? 'RETASKED' : 'NOMINAL';
      P.termStatus.setAttribute('fill', on ? 'var(--o3)' : 'var(--c3)');

      this.alertSc.clear();
      if (on) {
        P.termLines[3].textContent = 'SENSOR GRID RETASKED // PRIORITY OVERRIDE';
        P.termLines[3].setAttribute('fill', 'var(--o3)');
        P.termLines[4].textContent = 'DEEP-SKY ARRAY LOCKED TO TACTICAL SCAN';
        P.termLines[4].setAttribute('fill', 'var(--o4)');
        LCARS.core.flick(P.termLines[3], 2);

        // Flash the 20-box station row orange once
        if (!was) {
          P.stations.forEach((st) => this.paintStation(st, 'alert'));
          this.alertSc.after(680, () => {
            if (!this.built) return;
            P.stations.forEach((st, i) => {
              this.paintStation(st, this.alerting ? (i % 5 === 0 ? 'alert' : 'idle') : (i % 3 === 0 ? 'active' : 'idle'));
            });
          });
        }
      } else if (was) {
        P.termLines[3].textContent = 'SENSOR GRID RESTORED // OBSERVATORY FEED NOMINAL';
        P.termLines[3].setAttribute('fill', 'var(--c4)');
        P.stations.forEach((st, i) => this.paintStation(st, i % 3 === 0 ? 'active' : 'idle'));
      }
    },

    tasks: [
      { p: 0.3, run() { if (mod.built) mod.step(1); } },
      { p: 0.4, run() { if (mod.built) mod.moveBracket(); } },
      { p: 0.3, run() { if (mod.built) mod.toggleScan(); } },
      { p: 0.3, run() { if (mod.built) mod.driftBrightness(); } },
    ],
  };

  (window.CONSOLE_MODULES = window.CONSOLE_MODULES || []).push(mod);
})();
