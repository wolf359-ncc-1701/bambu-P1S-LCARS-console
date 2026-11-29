/* The P1S toolhead stack and heatbed as an exploded hologram (an MSD of the thermal path),
   in millimetres, z up, the hot end on the vertical axis x = y = 0:
     extruder   housing, planetary-reduction motor, dual drive gears, idler arm and spring,
                filament sensor, cutter lever, PTFE coupler
     hotend     heatsink with ears + fan, retaining clip, heat break, heater block with the flat
                ceramic heater + thermistor module, silicone sock, slim nozzle
     heatbed    textured PEI plate, magnetic sheet, aluminium plate with the PCB heater trace,
                thermistor, plastic tray, triangular frame with the three lead-screw nuts
   Parts are built stacked; the page spreads them apart with group offsets (EXPLODE), colours
   the heated parts by measured temperature, turns the gears on a feed and the fan when hot.

   Scale: the hotend is true size (nozzle hex 6.5 mm AF, heater block 20 x 16 x 10). The bed is
   257 mm wide, so its footprint is drawn at BED_S = 0.36 (92 mm) to keep both readable in the
   narrow panel; layer thicknesses are not scaled down (they are exaggerated so a slab reads
   as a slab). */
import { MeshBuilder, T_DETAIL, T_HAIR, T_MICRO, T_STRUCT, X, Y, Z, add, type Mesh, type V3 } from './mesh'

export const BED_S = .36
export const PARTS = {
  nozzle: 22, // z of the part's base (before the explode)
  block: 34,
  brk: 44,
  sink: 56,
  ext: 90,
} as const
export const GEAR_A: V3 = [-5, 0, 105]
export const GEAR_B: V3 = [5, 0, 105]
// the motor pinion sits where it meshes with the big reduction gear on shaft A
const PIN_D = 11.2 + 3.2
export const GEAR_M: V3 = [GEAR_A[0] + Math.cos(1.01) * PIN_D, 0, GEAR_A[2] + Math.sin(1.01) * PIN_D]
export const FAN_C: V3 = [0, -16, 66]
export const FIL_TOP = 150

/* resting offsets above the stacked position (mm); the page adds a little breathing on top */
export const EXPLODE: Record<string, number> = {
  nozzle: 0, block: 4, heater: 4, sock: 4, brk: 8, clip: 9, sink: 12, heFan: 12, heFanBlades: 12,
  ext: 16, gearA: 16, gearB: 16, gearM: 16, idler: 16, cutter: 16, sensor: 16,
  fil: 0, datum: 0,
  pei: -8, mag: -13, bed: -18, trace: -18, therm: -21, tray: -24, frame: -30,
}

// Catmull-Rom through points, n steps per span (smooth wires)
const curve = (p: V3[], n = 6): V3[] => {
  const out: V3[] = []
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t
      out.push([0, 1, 2].map(j => .5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3)) as V3)
    }
  }
  out.push(p[p.length - 1])
  return out
}

// a polygon with its corners cut by c (for the bed outlines)
const cutCorners = (pts: [number, number][], c: number): [number, number][] => {
  const out: [number, number][] = []
  pts.forEach((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]
    const t = (q: [number, number]) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [p[0] + (q[0] - p[0]) / d * c, p[1] + (q[1] - p[1]) / d * c] as [number, number] }
    out.push(t(a), t(b))
  })
  return out
}

export const buildThermal = (): Mesh => {
  const m = new MeshBuilder()
  const xy = (pts: [number, number][], z: number): V3[] => pts.map(([x, y]) => [x, y, z] as V3)
  const hexAt = (z: number, r: number) => Array.from({ length: 6 }, (_, k) => [Math.cos(k * Math.PI / 3 + Math.PI / 6) * r, Math.sin(k * Math.PI / 3 + Math.PI / 6) * r, z] as V3)

  /* ---------------- datum: centre axis with ticks ---------------- */
  m.group('datum', [0, .15])
  m.tier(T_HAIR).datumTick([0, 0, -50], [0, 0, 160], X, 1.1, 10, 5)

  /* ---------------- nozzle: slim, tapered, small wrench flats ---------------- */
  m.group('nozzle', [.62, .8], true)
  const z0 = PARTS.nozzle
  m.tier(T_DETAIL).cylinder([0, 0, z0], [0, 0, z0 + 4.5], 1.1, 3.6, 12, 6, T_HAIR)
  m.tier(T_STRUCT).poly(hexAt(z0 + 4.5, 3.75)).poly(hexAt(z0 + 8.5, 3.75))
  for (const p of hexAt(z0 + 4.5, 3.75)) m.tier(T_DETAIL).line(p, [p[0], p[1], z0 + 8.5])
  m.tier(T_DETAIL).cylinder([0, 0, z0 + 8.5], [0, 0, z0 + 12], 3, 3, 12, 4, T_HAIR)
  m.tier(T_HAIR).circle([0, 0, z0], X, Y, .3, 6)

  // half-section of the melt channel: bore, orifice, hatched walls
  m.group('nozzle~sec', [.62, .8], false, 2.2)
  m.tier(T_HAIR)
  for (const sx of [-1, 1]) {
    m.line([sx * .9, 0, z0 + 12], [sx * .9, 0, z0 + 1.3]).line([sx * .9, 0, z0 + 1.3], [sx * .2, 0, z0])
  }
  m.line([-3.25, 0, z0 + 4.5], [-3.25, 0, z0 + 8.5]).line([-3, 0, z0 + 8.5], [-3, 0, z0 + 12]).line([-1.1, 0, z0], [-3.6, 0, z0 + 4.5])
  m.tier(T_MICRO)
  m.hatchRect([-3.25, 0, z0 + 4.5], X, Z, 2.35, 4, .8)
  m.hatchRect([-3, 0, z0 + 8.5], X, Z, 2.1, 3.5, .8)
  m.helix([0, 0, z0 + 8.8], Z, 3, 3, 4, 14)

  /* ---------------- heater block ---------------- */
  const b = PARTS.block
  m.group('block', [.55, .75], true)
  m.tier(T_STRUCT).prism([-10, -8, b], X, Y, Z, 20, 16, 10, 1.6)
  m.tier(T_DETAIL)
  m.circle([0, 0, b], X, Y, 3, 12).circle([0, 0, b + 10], X, Y, 2.8, 12)
  // the slot the ceramic heater slides into on the +x face
  m.tier(T_HAIR)
  m.poly([[10, -7, b + 1.2], [10, 7, b + 1.2], [10, 7, b + 8.8], [10, -7, b + 8.8]])
  // the sock's clamping screw on the -x face
  m.circle([-10, 0, b + 5], Y, Z, 1.4, 8)

  m.group('block~sec', [.55, .75], false, 2.2)
  m.tier(T_HAIR)
  for (const sx of [-1, 1]) m.line([sx * .9, 0, b + 10], [sx * .9, 0, b])
  m.line([-3, 0, b], [-3, 0, b + 3.5]).line([-3, 0, b + 3.5], [-.9, 0, b + 3.5]).line([-2.8, 0, b + 10], [-2.8, 0, b + 7]).line([-2.8, 0, b + 7], [-.9, 0, b + 7])
  m.tier(T_MICRO)
  m.hatchRect([-10, 0, b], X, Z, 6.9, 10, 1.3)

  // thermal reticle around the block, takes the block's colour
  m.group('block~ret', [.5, .7])
  m.tier(T_HAIR)
  for (let k = 0; k < 4; k++) m.circle([0, 0, b + 5], X, Y, 17, 16, k * Math.PI / 2 + .22, k * Math.PI / 2 + Math.PI / 2 - .22)
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4
    m.line([Math.cos(a) * 15.5, Math.sin(a) * 15.5, b + 5], [Math.cos(a) * 19, Math.sin(a) * 19, b + 5])
  }

  /* ---------------- flat ceramic heater + thermistor module and its leads ---------------- */
  m.group('heater', [.55, .75])
  m.tier(T_DETAIL).box([10, -6.5, b + 1.5], [13.2, 6.5, b + 8.5])
  // element drawn on the outer face: a short serpentine; thermistor bead at the rear end
  const el: V3[] = []
  for (let i = 0; i < 5; i++) {
    const y = -5 + i * 2
    el.push([13.2, y, i % 2 ? b + 2.6 : b + 7.4], [13.2, y, i % 2 ? b + 7.4 : b + 2.6])
  }
  m.tier(T_HAIR).poly(el, false)
  m.circle([13.2, 5.2, b + 7.6], Y, Z, .7, 6)
  // terminal connector at the rear end
  m.tier(T_DETAIL).box([10.6, 6.5, b + 2.6], [13.6, 11.5, b + 7.4])
  m.tier(T_HAIR)
  for (const dz of [3.6, 4.9, 6.2]) m.line([13.6, 7.6, b + dz], [13.6, 10.4, b + dz])

  // four thin leads out of the connector, up along the back to the toolhead board
  m.group('heater~leads', [.55, .75])
  m.tier(T_HAIR)
  for (const [dx, dz] of [[0, 3.6], [.8, 4.9], [1.6, 6.2], [2.4, 7]] as [number, number][]) {
    m.poly(curve([[11 + dx * .3, 11.5, b + dz], [11.6 + dx * .3, 16, b + dz + 1], [13 + dx, 22, b + 11 + dz], [16 + dx, 27, b + 21 + dz], [17 + dx, 30, b + 30 + dz]], 5), false)
  }

  /* ---------------- silicone sock: faint shell around the block ---------------- */
  m.group('sock', [.55, .75])
  m.tier(T_DETAIL).prism([-11.6, -9.6, b - 1.6], X, Y, Z, 23.2, 19.2, 13.6, 3.6)
  m.tier(T_HAIR)
  m.circle([0, 0, b - 1.6], X, Y, 4.6, 14).circle([0, 0, b + 12], X, Y, 4.2, 12)
  m.poly([[11.6, -8, b + .6], [11.6, 8, b + .6], [11.6, 8, b + 9.6], [11.6, -8, b + 9.6]])

  /* ---------------- heat break: slim ---------------- */
  const k = PARTS.brk
  m.group('brk', [.4, .6])
  m.tier(T_DETAIL)
  m.cylinder([0, 0, k], [0, 0, k + 2], 3, 3, 12, 4, T_HAIR)
  m.cylinder([0, 0, k + 2], [0, 0, k + 3], 3.9, 3.9, 14, 4, T_HAIR)
  m.cylinder([0, 0, k + 3], [0, 0, k + 10], 2, 2, 10, 4, T_HAIR)
  m.cylinder([0, 0, k + 10], [0, 0, k + 12], 3.5, 3.5, 12, 4, T_HAIR)

  m.group('brk~sec', [.4, .6], false, 2.2)
  m.tier(T_HAIR)
  for (const sx of [-1, 1]) m.line([sx * .9, 0, k + 12], [sx * .9, 0, k])
  m.tier(T_MICRO)
  m.hatchRect([-2, 0, k + 3], X, Z, 1.1, 7, .6)
  m.hatchRect([-3.5, 0, k + 10], X, Z, 2.6, 2, .6)
  m.hatchRect([-3.9, 0, k + 2], X, Z, 3, 1, .6)

  /* ---------------- retaining clip: spring-steel horseshoe, pull tabs to the front ---------------- */
  const kz = k + 6.5
  m.group('clip', [.4, .6])
  m.tier(T_DETAIL)
  const a0 = -.75, a1 = Math.PI + .75
  for (const [r, dz] of [[5.8, 0], [3.6, 0], [5.8, 1.1], [3.6, 1.1]] as [number, number][]) {
    m.circle([0, 0, kz + dz], X, Y, r, 18, a0, a1)
  }
  for (const s of [-1, 1]) {
    // legs run out to the front and flare into pull tabs
    const aa = s > 0 ? a0 : a1
    const pO: V3 = [Math.cos(aa) * 5.8, Math.sin(aa) * 5.8, kz], pI: V3 = [Math.cos(aa) * 3.6, Math.sin(aa) * 3.6, kz]
    const tO: V3 = [s * 9.6, -14, kz], tI: V3 = [s * 7.4, -13, kz]
    m.line(pO, tO).line(pI, tI).line(tO, tI)
    m.tier(T_HAIR).line(add(pO, [0, 0, 1.1]), add(tO, [0, 0, 1.1])).line(add(tO, [0, 0, 1.1]), add(tI, [0, 0, 1.1])).line(tO, add(tO, [0, 0, 1.1])).line(tI, add(tI, [0, 0, 1.1]))
    m.tier(T_DETAIL)
  }

  /* ---------------- heatsink: thin fins, core, mounting ears and screws ---------------- */
  const sk = PARTS.sink
  const FIN = 2.9
  m.group('sink', [.3, .5])
  m.tier(T_DETAIL)
  m.cylinder([0, 0, sk], [0, 0, sk + 22], 4.6, 4.6, 14, 4, T_HAIR)
  for (let i = 0; i < 8; i++) m.tier(i === 0 || i === 7 ? T_STRUCT : T_DETAIL).chamferRect([-12.75, -10, sk + i * FIN], X, Y, 25.5, 20, 3)
  m.tier(T_HAIR)
  for (const [x, y] of [[-12.75, -7], [12.75, -7], [12.75, 7], [-12.75, 7]]) m.line([x, y, sk], [x, y, sk + 7 * FIN])
  // ears on the first fin, each with a hole and a screw head
  for (const s of [-1, 1]) {
    m.tier(T_DETAIL).poly([[s * 12.75, -4, sk], [s * 17.6, -4, sk], [s * 17.6, 4, sk], [s * 12.75, 4, sk]], false)
    m.poly([[s * 12.75, -4, sk + 2], [s * 17.6, -4, sk + 2], [s * 17.6, 4, sk + 2], [s * 12.75, 4, sk + 2]], false)
    m.tier(T_HAIR).line([s * 17.6, -4, sk], [s * 17.6, -4, sk + 2]).line([s * 17.6, 4, sk], [s * 17.6, 4, sk + 2])
    m.tier(T_DETAIL).cylinder([s * 15.2, 0, sk + 2], [s * 15.2, 0, sk + 3.6], 2.1, 2.1, 10, 0)
    m.tier(T_HAIR).circle([s * 15.2, 0, sk + 3.6], X, Y, .9, 6)
  }

  m.group('sink~fine', [.3, .5], false, 1.9)
  m.tier(T_MICRO)
  for (const s of [-1, 1]) {
    m.helix([s * 15.2, 0, sk - 6], Z, 1.25, 6, 5, 8)
    m.line([s * 15.2 - 1.2, 0, sk + 3.6], [s * 15.2 + 1.2, 0, sk + 3.6])
  }
  // the fin tips get a second edge so thin fins read as plates
  for (let i = 0; i < 8; i++) m.chamferRect([-12.75, -10, sk + i * FIN + .6], X, Y, 25.5, 20, 3)

  /* ---------------- hotend fan: 2510 on its side, in front of the heatsink ---------------- */
  m.group('heFan', [.3, .5])
  const [fx, fy, fz] = FAN_C
  m.tier(T_STRUCT).prism([fx - 12.5, fy - 5, fz - 12.5], X, Z, Y, 25, 25, 10, 3.5)
  m.tier(T_DETAIL)
  m.circle([fx, fy - 5, fz], X, Z, 11.4, 22).circle([fx, fy + 5, fz], X, Z, 11.4, 22)
  m.circle([fx, fy, fz], X, Z, 4.2, 12)
  m.tier(T_HAIR)
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    m.circle([fx + sx * 10.2, fy - 5, fz + sz * 10.2], X, Z, 1.2, 6)
    m.line([fx + sx * 4.2 * .7, fy, fz + sz * 4.2 * .7], [fx + sx * 8.1, fy, fz + sz * 8.1])
  }
  m.tier(T_HAIR).poly(curve([[fx + 12.4, fy + 3, fz - 8], [fx + 15, fy + 2, fz - 12], [fx + 17, fy + 10, fz - 14], [fx + 17, fy + 24, fz - 14]], 4), false)

  m.group('heFanBlades', [.3, .5])
  m.tier(T_DETAIL).fanBlades(FAN_C, X, Z, 4.2, 10.8, 7, .6, 3)

  /* ---------------- extruder: housing, gears, motor ---------------- */
  const e = PARTS.ext
  const HX = 18, HT = 38
  const [mx, , mz] = GEAR_M
  m.group('ext', [.05, .3], true)
  m.tier(T_STRUCT).prism([-HX, -7, e], X, Z, Y, 36, HT, 20, 5)
  m.tier(T_DETAIL)
  // lower nose carrying the filament down to the heatsink
  m.cylinder([0, 0, e - 8], [0, 0, e], 5.2, 5.2, 14, 4, T_HAIR)
  m.circle([0, 0, e - 3], X, Y, 6.4, 14)
  // PTFE coupler on top: collet nut, collet ring, and the tube stub
  m.cylinder([0, 0, e + HT], [0, 0, e + HT + 4], 3.6, 3.6, 6, 0)
  m.tier(T_STRUCT).circle([0, 0, e + HT + 4], X, Y, 4.8, 14)
  m.tier(T_DETAIL).cylinder([0, 0, e + HT + 4], [0, 0, e + HT + 6.5], 2.7, 2.7, 10, 0)
  m.tier(T_HAIR).cylinder([0, 0, e + HT + 6.5], [0, 0, FIL_TOP + 4], 2.1, 2.1, 10, 2)
  // mounting holes on the front plate
  m.tier(T_HAIR)
  for (const [x, z] of [[-14, e + 4], [14, e + 4], [-14, e + 34], [14, e + 34]]) m.circle([x, -7, z], X, Z, 1.6, 8)
  // motor flange, gearbox sleeve and can with its cooling slots
  m.tier(T_DETAIL).prism([mx - 12.5, 13, mz - 12.5], X, Z, Y, 25, 25, 2, 4)
  m.cylinder([mx, 15, mz], [mx, 22, mz], 11, 11, 24, 8, T_HAIR)
  m.cylinder([mx, 22, mz], [mx, 37, mz], 10, 10, 24, 0)
  m.tier(T_HAIR)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + .12
    for (const da of [-.1, .1]) m.line([mx + Math.cos(a + da) * 10, 25, mz + Math.sin(a + da) * 10], [mx + Math.cos(a + da) * 10, 33, mz + Math.sin(a + da) * 10])
  }
  m.tier(T_DETAIL).circle([mx, 38.5, mz], X, Z, 7.5, 16)
  m.tier(T_HAIR).circle([mx, 37, mz], X, Z, 7.5, 16).line([mx, 37, mz], [mx, 38.5, mz])
  for (const s of [-1, 1]) m.circle([mx + s * 3, 38.5, mz], X, Z, .8, 6)
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.circle([mx + sx * 9.6, 15, mz + sz * 9.6], X, Z, 1.2, 6)

  m.group('ext~fine', [.05, .3], false, 2)
  // the planetary stage seen in a cut at the gearbox: ring gear, sun and three planets
  const cc: V3 = [mx, 18.5, mz]
  m.tier(T_MICRO)
  m.gear(cc, X, Z, 9, 36, .4, 0, T_MICRO).gear(cc, X, Z, 3, 12, .4, 1, T_MICRO)
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + .4
    m.gear([cc[0] + Math.cos(a) * 6, cc[1], cc[2] + Math.sin(a) * 6], X, Z, 3, 12, .4, .8, T_MICRO)
  }
  m.circle(cc, X, Z, 10.4, 24)
  // front plate fasteners and the pocket around the gear train
  for (const [x, z] of [[-14, e + 4], [14, e + 4], [-14, e + 34], [14, e + 34]]) m.helix([x, -7, z], Y, 1.2, -3, 3, 8)

  /* big reduction gear + drive gear A + hob, on shaft A (spun by the page) */
  const [ax, , az] = GEAR_A, [bx, , bz] = GEAR_B
  m.group('gearA', [.15, .35])
  m.tier(T_DETAIL).gear([ax, 5.5, az], X, Z, 5, 14, 4, 1.5)
  m.tier(T_STRUCT).gear([ax, 10.5, az], X, Z, 11.2, 28, 4, 1.6)
  m.tier(T_DETAIL).cylinder([ax, -2.5, az], [ax, 2.5, az], 4.15, 4.15, 14, 6, T_HAIR)
  m.tier(T_HAIR).circle([ax, 0, az], X, Z, 3.6, 12)
  m.cylinder([ax, -6.5, az], [ax, 14, az], 1.5, 1.5, 8, 0)
  // lightening holes and spokes of the big gear
  m.tier(T_HAIR)
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 + .3
    m.circle([ax + Math.cos(a) * 6.8, 8.5, az + Math.sin(a) * 6.8], X, Z, 2.4, 8)
  }

  m.group('gearB', [.17, .37])
  m.tier(T_DETAIL).gear([bx, 5.5, bz], X, Z, 5, 14, 4, 1.5)
  m.tier(T_DETAIL).cylinder([bx, -2.5, bz], [bx, 2.5, bz], 4.15, 4.15, 14, 6, T_HAIR)
  m.tier(T_HAIR).circle([bx, 0, bz], X, Z, 3.6, 12)
  m.cylinder([bx, -6.5, bz], [bx, 8, bz], 1.5, 1.5, 8, 0)

  m.group('gearM', [.17, .37])
  m.tier(T_DETAIL).gear([mx, 10.5, mz], X, Z, 3.2, 8, 4, .8)
  m.tier(T_HAIR).cylinder([mx, 12.5, mz], [mx, 15, mz], .9, .9, 6, 0)

  /* idler / tension arm: carries gear B on its pivot, a spring pushes it onto the filament */
  m.group('idler', [.15, .35])
  const P: V3 = [16, -6, 96], Bc: V3 = [bx, -6, bz]
  const dx = Bc[0] - P[0], dz = Bc[2] - P[2], dl = Math.hypot(dx, dz)
  const nx = -dz / dl, nz = dx / dl
  m.tier(T_STRUCT)
  m.circle(P, X, Z, 2.6, 10).circle(Bc, X, Z, 2.2, 10)
  m.line([P[0] + nx * 2.6, -6, P[2] + nz * 2.6], [Bc[0] + nx * 2.2, -6, Bc[2] + nz * 2.2])
  m.line([P[0] - nx * 2.6, -6, P[2] - nz * 2.6], [Bc[0] - nx * 2.2, -6, Bc[2] - nz * 2.2])
  const t = (16 - 11) / (16 - bx)
  const armZ = 96 + t * (bz - 96)
  m.tier(T_DETAIL)
  m.circle([11, -6, armZ + 2.4], X, Y, 3, 10)
  m.helix([11, -6, armZ + 2.4], Z, 2.4, 112 - (armZ + 2.4), 7, 10)
  m.circle([11, -6, 112], X, Y, 3, 10)

  /* filament sensor above the gears: body, flag lever, little board */
  m.group('sensor', [.15, .35])
  const sz = e + 27
  m.tier(T_DETAIL).box([-4.5, -5, sz], [4.5, 5, sz + 6])
  m.tier(T_HAIR)
  m.circle([0, 0, sz], X, Y, 1.2, 6)
  m.poly([[-4.5, -5, sz + 3], [-9, -5, sz + 3], [-11, -5, sz + 6.5]], false)
  m.box([-6, 5, sz - 1], [6, 6.2, sz + 7])
  m.poly(curve([[0, 6.2, sz + 6], [0, 9, sz + 8], [-4, 11, sz + 10], [-8, 11, sz + 14]], 4), false)

  /* cutter lever on the left: a bell crank, blade under the gears across the filament path */
  m.group('cutter', [.15, .35])
  const cp: V3 = [-21, -3, e + 5]
  m.tier(T_DETAIL)
  m.circle(cp, X, Z, 2.4, 10)
  m.poly([[-19, -3, e + 3.4], [-1.6, -3, e + 5.2], [-1.6, -3, e + 6.4], [-19, -3, e + 6.6]], false)
  m.tier(T_STRUCT).poly([[cp[0] - 1.8, -3, cp[2] + 1.8], [-31, -3, e + 24], [-27.5, -3, e + 25.5], [cp[0] + 1.5, -3, cp[2] + 2.4]], false)
  m.tier(T_DETAIL).circle([-29.2, -3, e + 25.4], X, Z, 3, 10)
  m.tier(T_HAIR).line([-1.6, -3, e + 5.2], [.9, -3, e + 5.2])

  /* filament: dashes, so a feed visibly moves it (the page offsets the group along z) */
  m.group('fil', [.05, .6])
  m.tier(T_STRUCT)
  for (let z = PARTS.nozzle + 2; z < FIL_TOP + 4; z += 6) m.line([0, 0, z], [0, 0, z + 3.6])

  /* ---------------- heatbed: exploded sandwich, footprint scaled by BED_S ---------------- */
  const S = BED_S
  const H = 128.5 * S // half width of the plates
  const th = { pei: 1.2, mag: 2.4, bed: 3.6, tray: 5, frame: 3.2 }
  const zTop = { pei: 0, mag: -1.2, bed: -3.6, tray: -7.2, frame: -12.2 }
  const sc2 = (pts: [number, number][]) => pts.map(([x, y]) => [x * S, y * S] as [number, number])

  /* textured PEI spring-steel plate: front tab, rear alignment notches, faint grid */
  const R = 128.5
  const peiPts = sc2([[-R + 12, -R], [-30, -R], [-30, -R - 10], [-26, -R - 14.5], [26, -R - 14.5], [30, -R - 10], [30, -R], [R - 12, -R], [R, -R + 12], [R, R - 12], [R - 12, R],
    [70, R], [70, R - 7.5], [60, R - 7.5], [60, R], [-60, R], [-60, R - 7.5], [-70, R - 7.5], [-70, R], [-R + 12, R], [-R, R - 12], [-R, -R + 12]])
  m.group('pei', [.6, .85], true)
  m.tier(T_STRUCT).poly(xy(peiPts, zTop.pei))
  m.tier(T_DETAIL).poly(xy(peiPts, zTop.pei - th.pei))
  m.tier(T_HAIR)
  for (const [x, y] of peiPts) m.line([x, y, zTop.pei], [x, y, zTop.pei - th.pei])
  // faint grid on the top face
  m.tier(T_MICRO)
  for (let i = -5; i <= 5; i++) {
    m.line([i * 25 * S, -120 * S, zTop.pei], [i * 25 * S, 120 * S, zTop.pei])
    m.line([-120 * S, i * 25 * S, zTop.pei], [120 * S, i * 25 * S, zTop.pei])
  }
  m.group('pei~tex', [.6, .85], false, 2.6)
  m.tier(T_MICRO)
  m.hatchRect([-H + 3, -H + 3, zTop.pei], X, Y, 2 * H - 6, 2 * H - 6, 3.2, Math.PI / 4)
  m.hatchRect([-H + 3, -H + 3, zTop.pei], X, Y, 2 * H - 6, 2 * H - 6, 3.2, 3 * Math.PI / 4)

  /* 2 mm magnetic sheet */
  m.group('mag', [.6, .85])
  const Hm = 126 * S
  m.tier(T_STRUCT).prism([-Hm, -Hm, zTop.mag - th.mag], X, Y, Z, 2 * Hm, 2 * Hm, th.mag, 4)
  m.group('mag~fine', [.6, .85], false, 2)
  m.tier(T_MICRO)
  for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) m.circle([(i + .5) * 40 * S, (j + .5) * 40 * S, zTop.mag], X, Y, 1.1, 8)

  /* 3 mm aluminium plate with the laminated PCB heater */
  m.group('bed', [.55, .8], true)
  m.tier(T_STRUCT).prism([-H, -H, zTop.bed - th.bed], X, Y, Z, 2 * H, 2 * H, th.bed, 4.3)
  m.tier(T_HAIR)
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.circle([x * (H - 4), y * (H - 4), zTop.bed], X, Y, 1.6, 8)
  m.tier(T_DETAIL).chamferRect([-H + 5, -H + 5, zTop.bed], X, Y, 2 * H - 10, 2 * H - 10, 3)

  // rear cable exit: flat flex from a connector, bending down behind the frame
  m.group('bed~cable', [.55, .8])
  m.tier(T_DETAIL).box([-5.5, H - 9, zTop.bed - th.bed], [5.5, H - 1, zTop.bed])
  const flex = curve([[0, H - 1, zTop.bed - 1.8], [0, H + 6, zTop.bed - 1.8], [0, H + 13, zTop.bed - 8], [0, H + 15, zTop.bed - 24], [0, H + 15, zTop.bed - 40]], 5)
  m.tier(T_DETAIL)
  for (const sx of [-4, 4]) m.poly(flex.map(p => [p[0] + sx, p[1], p[2]] as V3), false)
  m.tier(T_HAIR)
  for (let i = 0; i < flex.length; i += 3) m.line([flex[i][0] - 4, flex[i][1], flex[i][2]], [flex[i][0] + 4, flex[i][1], flex[i][2]])

  /* PCB heater trace: a dense serpentine as a ribbon (two edges), heat-coloured by the page */
  m.group('trace', [.55, .8])
  const zt = zTop.bed + .2
  const RUNS = 21, pitch = 11.8 * S, hw = .75, rr = pitch / 2
  const x0 = -(RUNS - 1) / 2 * pitch, yB = -33, yT = 33
  const p1: V3[] = [], p2: V3[] = []
  for (let i = 0; i < RUNS; i++) {
    const x = x0 + i * pitch
    const dir = i % 2 === 0 ? 1 : -1 // up on even runs
    const s1 = i % 2 === 0 ? -hw : hw
    const ya = dir > 0 ? yB : yT, yb = dir > 0 ? yT : yB
    p1.push([x + s1, ya, zt], [x + s1, yb, zt])
    p2.push([x - s1, ya, zt], [x - s1, yb, zt])
    if (i < RUNS - 1) {
      const top = dir > 0, cx = x + pitch / 2, cy = top ? yT : yB
      const arc = (r: number): V3[] => Array.from({ length: 9 }, (_, q) => {
        const a = Math.PI - q / 8 * Math.PI
        return [cx + Math.cos(a) * r, cy + (top ? 1 : -1) * Math.sin(a) * r, zt] as V3
      })
      // the edge on the outer side of this turn alternates between the two boundary lines
      p1.push(...arc(i % 2 === 0 ? rr + hw : rr - hw))
      p2.push(...arc(i % 2 === 0 ? rr - hw : rr + hw))
    }
  }
  m.tier(T_DETAIL).poly(p1, false).poly(p2, false)
  // lead-outs to the rear connector
  const xl = x0 - 5, xr = x0 + (RUNS - 1) * pitch
  m.tier(T_DETAIL)
  m.poly([[x0, yB, zt], [x0, yB - 3, zt], [xl, yB - 3, zt], [xl, H - 6, zt], [-3, H - 6, zt], [-3, H - 3, zt]], false)
  m.poly([[xr, yT, zt], [xr, H - 6, zt], [3, H - 6, zt], [3, H - 3, zt]], false)

  /* heatbed sensor under the plate, with its leads to the cable exit */
  m.group('therm', [.55, .8])
  const ty = zTop.bed - th.bed
  m.tier(T_DETAIL).box([-24, -10, ty - 2.4], [-18, -5, ty])
  m.tier(T_HAIR).circle([-21, -7.5, ty - 2.4], X, Y, 1, 6)
  m.poly(curve([[-21, -5, ty - 1.2], [-21, 4, ty - 1.2], [-14, H - 14, ty - 1.2], [-4, H - 1, ty - 1.2]], 5), false)
  m.poly(curve([[-20, -5, ty - 1.6], [-19.5, 4, ty - 1.6], [-12, H - 14, ty - 1.6], [-3, H - 1, ty - 1.6]], 5), false)

  /* plastic insulating tray: rim, pocket, ribs */
  m.group('tray', [.5, .75])
  const Ht = 125 * S
  m.tier(T_STRUCT).prism([-Ht, -Ht, zTop.tray - th.tray], X, Y, Z, 2 * Ht, 2 * Ht, th.tray, 4)
  m.tier(T_DETAIL).chamferRect([-Ht + 3, -Ht + 3, zTop.tray], X, Y, 2 * Ht - 6, 2 * Ht - 6, 3)
  m.chamferRect([-Ht + 3, -Ht + 3, zTop.tray - 3], X, Y, 2 * Ht - 6, 2 * Ht - 6, 3)
  m.tier(T_HAIR)
  for (let i = -2; i <= 2; i++) {
    m.line([i * 18, -Ht + 3, zTop.tray - 3], [i * 18, Ht - 3, zTop.tray - 3])
    m.line([-Ht + 3, i * 18, zTop.tray - 3], [Ht - 3, i * 18, zTop.tray - 3])
  }

  /* triangular sheet-metal frame: two front corner mounts (by the door pillars) and one at the
     rear centre, each carrying a lead-screw nut (Bambu wiki, Z lead screw replacement) */
  const V: [number, number][] = [[-122 * S, -120 * S], [122 * S, -120 * S], [0, 124 * S]]
  const ab = Math.hypot(V[1][0] - V[0][0], V[1][1] - V[0][1]), bc = Math.hypot(V[2][0] - V[1][0], V[2][1] - V[1][1]), ca = Math.hypot(V[0][0] - V[2][0], V[0][1] - V[2][1])
  const per = ab + bc + ca
  const inc: [number, number] = [(V[0][0] * bc + V[1][0] * ca + V[2][0] * ab) / per, (V[0][1] * bc + V[1][1] * ca + V[2][1] * ab) / per]
  const area = Math.abs((V[1][0] - V[0][0]) * (V[2][1] - V[0][1]) - (V[2][0] - V[0][0]) * (V[1][1] - V[0][1])) / 2
  const inr = area / (per / 2)
  const kIn = (inr - 8) / inr
  const tri = cutCorners(V, 8)
  const triIn = cutCorners(V.map(v => [inc[0] + (v[0] - inc[0]) * kIn, inc[1] + (v[1] - inc[1]) * kIn] as [number, number]), 5)
  m.group('frame', [.45, .7])
  m.tier(T_STRUCT).poly(xy(tri, zTop.frame)).poly(xy(tri, zTop.frame - th.frame))
  m.tier(T_DETAIL).poly(xy(triIn, zTop.frame)).poly(xy(triIn, zTop.frame - th.frame))
  m.tier(T_HAIR)
  for (const [x, y] of tri) m.line([x, y, zTop.frame], [x, y, zTop.frame - th.frame])
  for (const [x, y] of triIn) m.line([x, y, zTop.frame], [x, y, zTop.frame - th.frame])
  const nuts = V.map(v => [v[0] + (inc[0] - v[0]) * .2, v[1] + (inc[1] - v[1]) * .2] as [number, number])
  for (const [x, y] of nuts) {
    m.tier(T_DETAIL).circle([x, y, zTop.frame], X, Y, 5.2, 16)
    m.cylinder([x, y, zTop.frame - th.frame], [x, y, zTop.frame - th.frame - 8], 3.6, 3.6, 12, 4, T_HAIR)
    m.tier(T_HAIR).circle([x, y, zTop.frame], X, Y, 2.2, 10)
  }

  m.group('frame~fine', [.45, .7], false, 2)
  m.tier(T_MICRO)
  for (const [x, y] of nuts) {
    m.helix([x, y, zTop.frame - th.frame - 14], Z, 1.7, 14, 6, 8)
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + .5
      m.circle([x + Math.cos(a) * 4.1, y + Math.sin(a) * 4.1, zTop.frame], X, Y, .7, 6)
    }
  }

  /* explode drop lines: from each layer's corners down to the top of the next one */
  const order: [string, number, number][] = [['pei', zTop.pei - th.pei, zTop.mag], ['mag', zTop.mag - th.mag, zTop.bed], ['bed', zTop.bed - th.bed, zTop.tray], ['tray', zTop.tray - th.tray, zTop.frame]]
  const next = ['mag', 'bed', 'tray', 'frame']
  order.forEach(([nm, bot, topN], i) => {
    m.group(`${nm}~drop`, [.6, .85])
    m.tier(T_MICRO)
    const L = bot + EXPLODE[nm] - (topN + EXPLODE[next[i]])
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.line([x * (Ht - 6), y * (Ht - 6), bot], [x * (Ht - 6), y * (Ht - 6), bot - L])
  })

  return m.build()
}

