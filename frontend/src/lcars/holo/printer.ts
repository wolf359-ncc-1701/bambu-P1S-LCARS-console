/* The P1S as a layered wireframe for the hologram views: enclosure with its glass door and
   lid, screen and D-pad, CoreXY gantry, toolhead, bed on three lead screws driven by one motor,
   fans, the bay heater, an AMS on the roof, the print growing on the bed, and orbit rings.

   Moving parts are built at a reference pose and moved with uniforms:
     head / partFan / partSpokes  built at the bed centre      → offset (x, y)
     xRail                        built at the bed centre line → offset y
     bed / model                  built with the bed at the nozzle (z = 0 printed) → offset -z
   Groups named `x~fine` are styled like `x` and only fade in when zoomed.
   Proportions follow the real machine loosely; the drawing is ours. */
import { BED0, BOX, BUILD, GANTRY_Z, TIP_Z } from '../plant3d'
import { MeshBuilder, T_DETAIL, T_HAIR, T_MICRO, T_STRUCT, X, Y, Z, add, norm, sub, type Mesh, type V3 } from './mesh'

export const [W, D, H] = BOX
export const BASE = 62
export const REF = BED0 + BUILD / 2 // reference toolhead position (bed centre)
export const RING_C: V3 = [W / 2, D / 2, -16]
export const RING_R = [292, 330, 372] as const
export const SPOOL_C = (k: number): V3 => [36 + (W - 72) * (k + .5) / 4, D / 2, H + 62]
export const AUX_C: V3 = [0, 200, 250]
export const CH_C: V3 = [300, D, 330]
export const PART_C: V3 = [REF, REF - 25, TIP_Z + 34]

export type ModelShape = { rows: [number, number][], aspect: number }

export type PrinterOpts = {
  ams?: boolean
  heater?: boolean
  rings?: boolean
  model?: ModelShape | null
}

/* size of the estimated print in mm: up to 150 wide, aspect from the silhouette */
export const modelDims = (shape: ModelShape) => {
  const wm = shape.aspect >= 1 ? 150 : 150 * shape.aspect
  return { wm, hm: Math.min(200, wm / Math.max(.3, shape.aspect)) }
}

/* belt path around a set of pulleys: the convex hull of points sampled on each circle */
const beltPath = (circles: { c: [number, number], r: number }[]): [number, number][] => {
  const pts: [number, number][] = []
  for (const { c, r } of circles) for (let i = 0; i < 16; i++) pts.push([c[0] + Math.cos(i * Math.PI / 8) * r, c[1] + Math.sin(i * Math.PI / 8) * r])
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const cr = (o: [number, number], p: [number, number], q: [number, number]) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
  const lo: [number, number][] = [], up: [number, number][] = []
  for (const p of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p) }
  for (const p of [...pts].reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p) }
  return [...lo.slice(0, -1), ...up.slice(0, -1)]
}

/* the three Z lead screws: two front corners and one rear centre (the bed frame is a triangle) */
const ZS: [number, number][] = [[44, 44], [W - 44, 44], [W / 2, D - 44]]
const ZM: [number, number] = [W / 2, 34] // the single Z motor, under the front edge of the base bay
const ZB = 40 // height of the Z belt plane in the base bay
const ZTOP = GANTRY_Z - 12 // top of the screws, above the highest bed position

export const buildPrinter = (o: PrinterOpts = {}): Mesh => {
  const m = new MeshBuilder()
  const c = 14
  const GZ = GANTRY_Z
  const OCT: [number, number][] = [[c, 0], [W - c, 0], [W, c], [W, D - c], [W - c, D], [c, D], [0, D - c], [0, c]]
  const DOOR_TOP = 398 // the band above the door holds the screen
  const DOOR_Z0 = BASE + 12

  /* ---- enclosure: corner posts, rails, feet ---- */
  m.group('frame', [0, .2], true)
  const ring = (z: number, k = 0) => m.poly(OCT.map(([x, y]) => [x + Math.sign(W / 2 - x) * k, y + Math.sign(D / 2 - y) * k, z] as V3))
  ring(0); ring(BASE); ring(H)
  for (const [x, y] of OCT) m.line([x, y, 0], [x, y, H])
  m.tier(T_DETAIL)
  ring(DOOR_TOP)
  // feet: round rubber pads
  for (const [x, y] of [[30, 30], [W - 30, 30], [W - 30, D - 30], [30, D - 30]] as [number, number][]) m.cylinder([x, y, -8], [x, y, 0], 14, 14, 10, 0)
  // PTFE inlet on the roof at the rear: a push-in coupler with its collar
  m.cylinder([W / 2, D - 60, H], [W / 2, D - 60, H + 10], 6, 6, 10, 0).circle([W / 2, D - 60, H + 10], X, Y, 3, 8)
  m.tier(T_HAIR).circle([W / 2, D - 60, H + 5], X, Y, 9, 12)

  m.group('frame~fine', [0, .2], false, 2)
  m.tier(T_HAIR)
  // inner face of the posts
  ring(BASE, 8); ring(H, 8)
  for (const [x, y] of OCT) m.line([x + Math.sign(W / 2 - x) * 8, y + Math.sign(D / 2 - y) * 8, BASE], [x + Math.sign(W / 2 - x) * 8, y + Math.sign(D / 2 - y) * 8, H])
  // screws holding the base rail
  for (let x = 40; x < W - 30; x += 52) m.circle([x, -1, 12], X, Z, 2.4, 6)

  /* ---- front door: hinges left, pull bar right, magnetic catch ---- */
  m.group('glass', [.12, .3])
  m.tier(T_DETAIL)
  m.chamferRect([18, -1, DOOR_Z0], X, Z, W - 36, DOOR_TOP - DOOR_Z0, 10)
  m.chamferRect([26, -1, DOOR_Z0 + 8], X, Z, W - 52, DOOR_TOP - DOOR_Z0 - 16, 7)
  // hinge knuckles on the left edge
  for (const z of [DOOR_Z0 + 36, DOOR_TOP - 62]) {
    m.box([12, -4, z], [22, 0, z + 26])
    m.tier(T_HAIR).line([17, -4.5, z + 4], [17, -4.5, z + 22]).tier(T_DETAIL)
  }
  // pull bar on the right edge
  for (const z of [205, 285]) m.line([W - 38, -1, z], [W - 38, -10, z]).line([W - 42, -1, z], [W - 42, -10, z])
  m.line([W - 38, -10, 200], [W - 38, -10, 290]).line([W - 42, -10, 200], [W - 42, -10, 290])
  m.line([W - 38, -10, 200], [W - 42, -10, 200]).line([W - 38, -10, 290], [W - 42, -10, 290])
  // magnetic catch at the top right of the door
  m.chamferRect([W - 40, -1, DOOR_TOP - 20], X, Z, 14, 12, 2)
  m.tier(T_HAIR).circle([W - 33, -2, DOOR_TOP - 14], X, Z, 3, 8)
  // reflections on the glass
  for (const [x, z, l] of [[70, 170, 90], [96, 168, 54], [250, 300, 70]] as [number, number, number][]) m.line([x, -1, z], [x + l * .6, -1, z + l])
  // side panel seams
  for (const x of [0, W]) for (const y of [D / 3, D * 2 / 3]) m.line([x, y, BASE], [x, y, H - 30])

  /* ---- lid with its frame, rear hinges and front catches ---- */
  m.group('glass~lid', [.14, .32])
  m.tier(T_DETAIL)
  m.chamferRect([22, 22, H + .5], X, Y, W - 44, D - 44, 12)
  m.chamferRect([36, 36, H + .5], X, Y, W - 72, D - 72, 8)
  m.chamferRect([14, 14, H - 6], X, Y, W - 28, D - 28, 12)
  for (const x of [70, W - 100]) m.box([x, D - 16, H - 8], [x + 30, D - 4, H + 4])
  m.tier(T_HAIR)
  for (const x of [34, W - 34]) m.circle([x, 20, H + .5], X, Y, 4, 8)
  for (const [x, y, l] of [[60, 70, 120], [90, 70, 70]] as [number, number, number][]) m.line([x, y, H + 1], [x + l * .7, y + l, H + 1])

  /* ---- screen and D-pad: front face, upper left, in the band above the door ---- */
  m.group('screen', [.14, .34])
  m.tier(T_DETAIL)
  m.chamferRect([26, -2, 408], X, Z, 76, 38, 4)
  m.tier(T_HAIR).chamferRect([31, -2, 413], X, Z, 66, 28, 2)
  m.tier(T_DETAIL)
  const dp: V3 = [140, -2, 427]
  m.circle(dp, X, Z, 16, 20)
  m.circle(dp, X, Z, 5.5, 10)
  // arrow notches at the four directions
  for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const px = dp[0] + dx * 11, pz = dp[2] + dz * 11
    m.poly([[px + dx * 2.6, -2, pz + dz * 2.6], [px - dx * 1.5 - dz * 3, -2, pz - dz * 1.5 + dx * 3], [px - dx * 1.5 + dz * 3, -2, pz - dz * 1.5 - dx * 3]])
  }
  // seams between the arrows
  m.tier(T_HAIR)
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2
    m.line([dp[0] + Math.cos(a) * 5.5, -2, dp[2] + Math.sin(a) * 5.5], [dp[0] + Math.cos(a) * 16, -2, dp[2] + Math.sin(a) * 16])
  }
  m.group('screen~fine', [.14, .34], false, 2)
  m.tier(T_HAIR)
  // a few UI rows on the display and a status light
  for (let i = 0; i < 4; i++) m.line([34, -2.5, 440 - i * 6], [34 + 26 + (i % 2) * 14, -2.5, 440 - i * 6])
  m.circle([172, -2, 435], X, Z, 2, 6)
  m.chamferRect([164, -2, 413], X, Z, 20, 10, 2)

  /* ---- base bay and back panel ---- */
  m.group('bay', [.15, .3])
  m.tier(T_HAIR)
  // front vent slots
  for (let i = 0; i < 9; i++) m.line([W - 150 + i * 13, -1, 18], [W - 150 + i * 13, -1, 44])
  m.tier(T_DETAIL)
  // purge chute, rear left: a slot in the back wall with a sloped waste tray
  m.chamferRect([44, D + 1, 72], X, Z, 66, 34, 6)
  for (const x of [44, 110]) m.line([x, D + 1, 72], [x, D + 24, 56])
  m.line([44, D + 24, 56], [110, D + 24, 56]).line([44, D + 24, 56], [44, D + 24, 70]).line([110, D + 24, 56], [110, D + 24, 70])
  m.tier(T_HAIR)
  m.line([44, D + 24, 70], [110, D + 24, 70])
  // carbon filter box on the back wall, left of the chamber fan
  m.tier(T_DETAIL).box([60, D, 262], [216, D + 16, 392])
  m.tier(T_HAIR).line([60, D + 16, 327], [216, D + 16, 327]).line([138, D + 16, 262], [138, D + 16, 392])
  // mains inlet
  m.chamferRect([W - 80, D + 1, 18], X, Z, 44, 28, 4)

  m.group('bay~fine', [.15, .3], false, 2.2)
  m.tier(T_MICRO)
  for (let x = 30; x < W - 30; x += 24) m.line([x, D, 8], [x, D, BASE - 8])
  // honeycomb of the carbon filter as a diagonal hatch on its face
  m.hatchRect([60, D + 16, 262], X, Z, 156, 130, 10, Math.PI / 4)

  /* ---- Z axis: three lead screws (2 front, 1 rear centre), guide rods, one motor and belt ---- */
  m.group('screws', [.2, .34])
  const rods = ZS.map(([x, y], i): [number, number] => [x + (i === 0 ? -18 : 18), y])
  ZS.forEach(([x, y], i) => {
    // screw core as two lines, the thread on top of it in the LOD group
    m.tier(T_DETAIL).line([x - 3.5, y, ZB + 6], [x - 3.5, y, ZTOP]).line([x + 3.5, y, ZB + 6], [x + 3.5, y, ZTOP])
    // lower and top bearing blocks
    m.box([x - 9, y - 9, 14], [x + 9, y + 9, 30])
    m.box([x - 9, y - 9, ZTOP], [x + 9, y + 9, ZTOP + 10])
    // guide rod beside it
    const [rx, ry] = rods[i]
    m.line([rx, ry, 20], [rx, ry, ZTOP + 6])
    m.tier(T_HAIR).circle([rx, ry, ZTOP + 6], X, Y, 3.5, 8).circle([rx, ry, 20], X, Y, 5, 8)
    m.line([rx, ry, ZTOP + 3], [x, y, ZTOP + 3])
  })
  m.group('screws~thread', [.2, .34], false, 1.8)
  for (const [x, y] of ZS) m.tier(T_MICRO).helix([x, y, ZB + 8], Z, 4.4, ZTOP - ZB - 8, (ZTOP - ZB - 8) / 8, 8)

  // one Z motor, a closed belt over three screw pulleys, the motor pulley and a tensioner
  m.group('screws~zdrive', [.2, .34])
  const mid: [number, number] = [(ZS[1][0] + ZS[2][0]) / 2, (ZS[1][1] + ZS[2][1]) / 2]
  const nr = norm([ZS[2][1] - ZS[1][1], -(ZS[2][0] - ZS[1][0]), 0])
  const tens: [number, number] = [mid[0] + nr[0] * 17, mid[1] + nr[1] * 17]
  const pulleys = [...ZS.map(p => ({ c: p, r: 13 })), { c: ZM, r: 9 }, { c: tens, r: 8 }]
  m.tier(T_DETAIL)
  for (const p of pulleys) { m.circle([p.c[0], p.c[1], ZB - 4], X, Y, p.r, 14); m.circle([p.c[0], p.c[1], ZB + 4], X, Y, p.r, 14) }
  const bp = beltPath(pulleys)
  m.tier(T_STRUCT).poly(bp.map(([x, y]) => [x, y, ZB] as V3))
  m.tier(T_DETAIL).box([ZM[0] - 21, ZM[1] - 21, 4], [ZM[0] + 21, ZM[1] + 21, ZB - 6])
  m.tier(T_HAIR)
  m.circle([ZM[0], ZM[1], ZB - 6], X, Y, 11, 12)
  // tensioner: a slotted bracket and its screw
  m.line([tens[0] - nr[1] * 12, tens[1] + nr[0] * 12, ZB - 5], [tens[0] + nr[1] * 12, tens[1] - nr[0] * 12, ZB - 5])
  m.line([tens[0] + nr[0] * 8, tens[1] + nr[1] * 8, ZB], [tens[0] + nr[0] * 22, tens[1] + nr[1] * 22, ZB])
  m.group('screws~teeth', [.2, .34], false, 2.4)
  m.tier(T_MICRO)
  for (let i = 0; i < bp.length; i++) {
    const p = bp[i], q = bp[(i + 1) % bp.length]
    const L = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (L < 20) continue
    const dx = (q[0] - p[0]) / L, dy = (q[1] - p[1]) / L
    for (let s = 3; s < L; s += 6) m.line([p[0] + dx * s, p[1] + dy * s, ZB], [p[0] + dx * s - dy * 2.5, p[1] + dy * s + dx * 2.5, ZB])
  }

  /* ---- CoreXY gantry: steel Y rods, rear motors, front idlers, belts on two levels ---- */
  m.group('gantry', [.24, .4], true)
  const yEnd = D - 62 // the rods stop in front of the motors
  for (const x of [22, W - 22]) {
    m.line([x, 18, GZ - 3], [x, yEnd, GZ - 3]).line([x, 18, GZ + 3], [x, yEnd, GZ + 3])
    m.tier(T_DETAIL)
    // rod holders at both ends
    m.box([x - 9, 12, GZ - 12], [x + 9, 24, GZ + 12]).box([x - 9, yEnd, GZ - 12], [x + 9, yEnd + 12, GZ + 12])
    m.tier(T_STRUCT)
  }
  m.tier(T_DETAIL)
  // front and rear cross members of the gantry frame
  m.line([22, 18, GZ - 16], [W - 22, 18, GZ - 16])
  m.line([22, yEnd + 6, GZ - 16], [W - 22, yEnd + 6, GZ - 16])
  for (const x of [34, W - 34]) {
    // motor under the rear corner, shaft with two pulleys; idlers at the front on both levels
    m.box([x - 20, D - 54, GZ - 50], [x + 20, D - 14, GZ - 16])
    m.line([x, D - 34, GZ - 16], [x, D - 34, GZ + 14])
    for (const dz of [-8, 12]) {
      m.circle([x, D - 34, GZ + dz], X, Y, 9, 12)
      m.circle([x, 34, GZ + dz], X, Y, 9, 12)
    }
    m.line([x, 34, GZ - 16], [x, 34, GZ + 14])
    m.tier(T_HAIR)
    // belts: the upper level on the outer tangent, the lower on the inner one
    const sg = x < W / 2 ? 1 : -1
    m.line([x - sg * 9, 34, GZ + 12], [x - sg * 9, D - 34, GZ + 12])
    m.line([x + sg * 9, 34, GZ - 8], [x + sg * 9, D - 34, GZ - 8])
    m.tier(T_DETAIL)
  }
  m.group('gantry~fine', [.24, .4], false, 2.2)
  m.tier(T_MICRO)
  for (const x of [34, W - 34]) {
    // belt teeth
    const sg = x < W / 2 ? 1 : -1
    for (let y = 44; y < D - 40; y += 8) {
      m.line([x - sg * 9, y, GZ + 12], [x - sg * 11, y, GZ + 12]).line([x + sg * 9, y, GZ - 8], [x + sg * 11, y, GZ - 8])
    }
    // motor flange screws
    for (const [dx, dy] of [[-15, -15], [15, -15], [15, 15], [-15, 15]]) m.circle([x + dx, D - 34 + dy, GZ - 16], X, Y, 2, 6)
  }
  // static flat cable and PTFE tube hanging from the rear to the toolhead's resting spot
  m.group('gantry~cable', [.24, .4])
  m.tier(T_HAIR)
  const drape = (x: number): V3[] => {
    const pts: V3[] = []
    for (let i = 0; i <= 14; i++) {
      const t = i / 14
      pts.push([x, D - 24 - (D - 24 - (REF + 56)) * t, GZ + 30 + 10 * t - Math.sin(t * Math.PI) * 18])
    }
    return pts
  }
  m.poly(drape(REF - 7), false).poly(drape(REF + 7), false)
  m.tier(T_DETAIL).tube([[W / 2, D - 60, H], [W / 2, D - 60, H - 24], [W / 2 - 8, D - 70, GZ + 66], [REF - 24, D - 90, GZ + 56], [REF - 24, REF + 80, GZ + 54], [REF - 24, REF + 56, GZ + 46]], 2.4, 6, 4)

  /* ---- X axis: two carbon rods and sliders on the Y rods, belts to the head ---- */
  m.group('xRail', [.32, .42], true)
  for (const dz of [-7, 7]) {
    m.line([22, REF - 4, GZ + dz], [W - 22, REF - 4, GZ + dz]).line([22, REF + 4, GZ + dz], [W - 22, REF + 4, GZ + dz])
  }
  m.tier(T_DETAIL)
  for (const x of [22, W - 22]) {
    // slider blocks: bearings round the steel rods and the rail clamp
    m.cylinder([x, REF - 20, GZ], [x, REF + 20, GZ], 8, 8, 10, 0)
    m.box([x - 11, REF - 12, GZ - 22], [x + 11, REF + 12, GZ + 22])
  }
  m.tier(T_HAIR)
  for (const dz of [-17, 17]) m.line([34, REF, GZ + dz], [W - 34, REF, GZ + dz])
  m.group('xRail~fine', [.32, .42], false, 2.2)
  m.tier(T_MICRO)
  for (let x = 40; x < W - 36; x += 14) m.line([x, REF, GZ + 17], [x, REF + 2.4, GZ + 17]).line([x, REF, GZ - 17], [x, REF + 2.4, GZ - 17])
  for (const x of [34, W - 34]) for (const dz of [-17, 17]) m.circle([x, REF, GZ + dz], X, Z, 5, 8)
  // carbon weave: short diagonal ticks on the rods
  for (let x = 50; x < W - 46; x += 18) for (const dz of [-7, 7]) m.line([x, REF - 4, GZ + dz], [x + 6, REF + 4, GZ + dz])

  /* ---- bed: PEI plate on a stack, carried by a triangular frame on the three nuts ---- */
  const bz = TIP_Z
  m.group('bed', [.28, .44], true)
  const P0 = BED0, P1 = BED0 + BUILD
  m.chamferRect([P0, P0, bz], X, Y, BUILD, BUILD, 8)
  m.tier(T_DETAIL)
  // aluminium plate edge and the insulating tray below it
  m.chamferRect([P0, P0, bz - 5], X, Y, BUILD, BUILD, 8)
  m.chamferRect([P0 + 8, P0 + 8, bz - 10], X, Y, BUILD - 16, BUILD - 16, 6)
  for (const [x, y] of [[P0, P0], [P1, P0], [P1, P1], [P0, P1]] as [number, number][]) m.line([x + Math.sign(REF - x) * 8, y + Math.sign(REF - y) * 8, bz - 10], [x, y, bz - 5])
  // plate tab at the front
  m.poly([[REF - 30, P0, bz], [REF - 24, P0 - 14, bz], [REF + 24, P0 - 14, bz], [REF + 30, P0, bz]], false)
  // triangular carrier frame with its three nuts
  const cz = bz - 14
  const cen: [number, number] = [(ZS[0][0] + ZS[1][0] + ZS[2][0]) / 3, (ZS[0][1] + ZS[1][1] + ZS[2][1]) / 3]
  const tri = (k: number) => ZS.map(([x, y]) => [cen[0] + (x - cen[0]) * k, cen[1] + (y - cen[1]) * k, cz] as V3)
  m.poly(tri(1))
  m.tier(T_HAIR).poly(tri(.72))
  for (let i = 0; i < 3; i++) m.line(tri(1)[i], tri(.72)[i])
  // arms from the nuts up to the tray
  const arm = (a: V3, b: V3, w: number) => {
    const d = norm(sub(b, a)), p: V3 = [-d[1] * w / 2, d[0] * w / 2, 0]
    m.line(add(a, p), add(b, p)).line(sub(a, p), sub(b, p))
  }
  m.tier(T_DETAIL)
  arm([ZS[0][0], ZS[0][1], cz], [P0 + 20, P0 + 20, bz - 10], 10)
  arm([ZS[1][0], ZS[1][1], cz], [P1 - 20, P0 + 20, bz - 10], 10)
  arm([ZS[2][0], ZS[2][1], cz], [W / 2, P1 - 14, bz - 10], 10)
  for (let i = 0; i < 3; i++) {
    const [x, y] = ZS[i], [rx, ry] = rods[i]
    m.tier(T_DETAIL).cylinder([x, y, cz - 12], [x, y, cz], 9, 9, 8, 0)
    // linear bearing sleeve on the guide rod and its tie to the nut
    m.cylinder([rx, ry, cz - 10], [rx, ry, cz + 4], 6, 6, 8, 0)
    m.tier(T_HAIR).line([x, y, cz - 4], [rx, ry, cz - 4])
  }
  // heatbed connector and thermistor housing under the rear edge, with its flat cable stub
  m.tier(T_DETAIL).box([REF - 16, P1 - 28, bz - 17], [REF + 16, P1 - 8, bz - 10])
  m.tier(T_HAIR).line([REF, P1 - 8, bz - 14], [REF, P1 + 24, bz - 14]).line([REF - 8, P1 - 8, bz - 14], [REF - 8, P1 + 24, bz - 14])
  // fiducial marks: the centre cross and the corners
  for (const [x, y] of [[P0, P0], [P1, P0], [P1, P1], [P0, P1]] as [number, number][]) {
    const sx = Math.sign(REF - x), sy = Math.sign(REF - y)
    m.line([x + sx * 6, y + sy * 14, bz + .5], [x + sx * 6, y + sy * 6, bz + .5]).line([x + sx * 14, y + sy * 6, bz + .5], [x + sx * 6, y + sy * 6, bz + .5])
  }
  m.line([REF - 8, REF, bz + .5], [REF + 8, REF, bz + .5]).line([REF, REF - 8, bz + .5], [REF, REF + 8, bz + .5])

  m.group('bed~fine', [.28, .44], false, 1.8)
  m.tier(T_MICRO)
  for (let k = 1; k < 8; k++) {
    const g = P0 + BUILD * k / 8
    m.line([g, P0, bz + .5], [g, P1, bz + .5]).line([P0, g, bz + .5], [P1, g, bz + .5])
  }
  // heater traces on the laminated PCB, magnets of the sheet
  const trace: V3[] = []
  for (let k = 0; k <= 14; k++) trace.push([P0 + 14 + (k % 2 ? BUILD - 28 : 0), P0 + 14 + k * (BUILD - 28) / 14, bz - 5.5])
  m.poly(trace, false)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) m.circle([P0 + 32 + i * (BUILD - 64) / 3, P0 + 32 + j * (BUILD - 64) / 3, bz - 2.5], X, Y, 5, 8)

  /* ---- toolhead at the bed centre: front cover, blower and duct, hotend, extruder ---- */
  const hx = REF, hy = REF
  const cz0 = TIP_Z + 18, cz1 = TIP_Z + 62
  m.group('head', [.42, .56], true)
  m.prism([hx - 26, hy - 27, cz0], X, Z, Y, 52, cz1 - cz0, 54, 6)
  m.tier(T_DETAIL)
  // front cover shoulder line
  m.line([hx - 26, hy - 27, cz1 - 10], [hx + 26, hy - 27, cz1 - 10])
  // cutter lever sticking out on the left
  m.poly([[hx - 26, hy - 8, cz0 + 28], [hx - 38, hy - 8, cz0 + 22], [hx - 41, hy - 8, cz0 + 33], [hx - 26, hy - 8, cz0 + 40]])
  m.line([hx - 26, hy + 2, cz0 + 28], [hx - 38, hy + 2, cz0 + 22]).line([hx - 38, hy - 8, cz0 + 22], [hx - 38, hy + 2, cz0 + 22])
  // hotend fan on the right side of the heatsink: a 25 mm fan with its round opening
  m.chamferRect([hx + 26, hy - 8, cz0 + 8], Y, Z, 25, 25, 3)
  m.circle([hx + 27, hy + 4.5, cz0 + 20.5], Y, Z, 10.5, 16)
  m.tier(T_HAIR).circle([hx + 27, hy + 4.5, cz0 + 20.5], Y, Z, 3, 8)
  // heater block, heat break and the stainless nozzle
  m.tier(T_DETAIL)
  m.box([hx - 9, hy - 8, TIP_Z + 5], [hx + 9, hy + 8, TIP_Z + 15])
  m.cylinder([hx, hy, TIP_Z + 15], [hx, hy, cz0], 3.2, 3.2, 8, 0)
  const hex = (r: number, z: number): V3[] => [0, 1, 2, 3, 4, 5].map(k => [hx + Math.cos(k * Math.PI / 3) * r, hy + Math.sin(k * Math.PI / 3) * r, z])
  m.poly(hex(4.8, TIP_Z + 5))
  for (const p of hex(4.8, TIP_Z + 5)) m.line(p, [hx, hy, TIP_Z])
  m.tier(T_HAIR).poly(hex(2.8, TIP_Z + 2.5))
  // extruder motor on top at the rear, PTFE coupler
  m.tier(T_DETAIL).cylinder([hx, hy + 12, cz1], [hx, hy + 12, cz1 + 16], 13, 13, 14, 4)
  m.cylinder([hx - 9, hy - 6, cz1], [hx - 9, hy - 6, cz1 + 8], 3, 3, 8, 0)
  m.tier(T_HAIR)
  // toolhead board on the back plate, flat cable and PTFE leaving to the back
  m.chamferRect([hx - 18, hy + 28, cz0 + 8], X, Z, 36, 24, 3)
  for (const sx of [-7, 7]) m.poly([[hx + sx, hy + 27, cz1 - 10], [hx + sx, hy + 40, cz1 + 4], [hx + sx, hy + 56, cz1 + 10]], false)
  m.poly([[hx - 9, hy - 6, cz1 + 8], [hx - 20, hy + 26, cz1 + 14], [hx - 24, hy + 56, cz1 + 10]], false)

  m.group('head~fine', [.42, .56], false, 2.2)
  m.tier(T_MICRO)
  // heatsink fins, silicone sock outline, ceramic heater module with its thermistor lead
  for (let k = 0; k < 8; k++) m.chamferRect([hx - 14, hy - 10, cz0 + 4 + k * 4], X, Y, 28, 20, 3)
  m.box([hx - 10.5, hy - 9.5, TIP_Z + 4], [hx + 10.5, hy + 9.5, TIP_Z + 16])
  m.box([hx + 9, hy - 4, TIP_Z + 8], [hx + 22, hy + 4, TIP_Z + 12])
  m.line([hx + 22, hy, TIP_Z + 10], [hx + 24, hy + 12, cz0 + 2])
  // extruder gear pair behind the cover
  m.gear([hx, hy - 4, cz0 + 28], X, Z, 6, 14, 5, 1.5)
  m.gear([hx + 11, hy - 4, cz0 + 28], X, Z, 4.5, 11, 5, 1.2)
  m.line([hx + 5, hy - 4, cz1], [hx + 5, hy - 4, cz0 + 4])
  // cover screws
  for (const [dx, dz] of [[-20, 6], [20, 6], [-20, 38], [20, 38]]) m.circle([hx + dx, hy - 27.5, cz0 + dz], X, Z, 1.8, 6)

  m.group('partFan', [.5, .58])
  m.tier(T_DETAIL)
  m.circle(PART_C, X, Z, 14, 16)
  m.circle(PART_C, X, Z, 4, 8)
  // blower housing proud of the cover
  m.prism([hx - 18, hy - 27, TIP_Z + 16], X, Z, [0, -1, 0], 36, 36, 6, 8)
  // duct: from the blower down and round the front of the nozzle
  m.circle([hx, hy, TIP_Z + 8], X, Y, 11, 16, Math.PI * 1.05, Math.PI * 1.95)
  m.circle([hx, hy, TIP_Z + 14], X, Y, 11, 16, Math.PI * 1.05, Math.PI * 1.95)
  m.tier(T_HAIR)
  for (const sg of [-1, 1]) m.line([hx + sg * 15, hy - 31, TIP_Z + 16], [hx + sg * 10.5, hy - 3, TIP_Z + 14])
  for (const a of [1.3, 1.5, 1.7]) m.line([hx + Math.cos(a * Math.PI) * 11, hy + Math.sin(a * Math.PI) * 11, TIP_Z + 8], [hx + Math.cos(a * Math.PI) * 11, hy + Math.sin(a * Math.PI) * 11, TIP_Z + 14])
  m.group('partSpokes', [.52, .58])
  m.tier(T_DETAIL).spokes(PART_C, X, Z, 4, 12, 5)

  /* ---- fans on the walls ---- */
  // auxiliary part fan on the left wall: a wide housing with the round fan in it
  m.group('auxFan', [.46, .6])
  m.chamferRect([0, AUX_C[1] - 100, AUX_C[2] - 62], Y, Z, 200, 124, 16)
  m.circle(AUX_C, Y, Z, 54, 28)
  m.tier(T_DETAIL).circle(AUX_C, Y, Z, 15, 12)
  // the housing stands out inside the wall
  m.chamferRect([16, AUX_C[1] - 100, AUX_C[2] - 62], Y, Z, 200, 124, 16)
  for (const [y, z] of [[-100, -62], [100, -62], [100, 62], [-100, 62]]) m.line([0, AUX_C[1] + y, AUX_C[2] + z], [16, AUX_C[1] + y, AUX_C[2] + z])
  m.group('auxFan~fine', [.46, .6], false, 2)
  m.tier(T_MICRO)
  for (let k = -3; k <= 3; k++) {
    const z = AUX_C[2] + k * 14
    const half = Math.sqrt(Math.max(0, 54 * 54 - (k * 14) ** 2))
    m.line([-1, AUX_C[1] - half, z], [-1, AUX_C[1] + half, z])
  }
  m.group('auxSpokes', [.5, .6])
  m.tier(T_DETAIL).spokes(AUX_C, Y, Z, 14, 50, 7)

  // chamber fan in its square housing on the back wall
  m.group('chFan', [.48, .62])
  m.chamferRect([CH_C[0] - 56, D + 1, CH_C[2] - 56], X, Z, 112, 112, 12)
  m.circle(CH_C, X, Z, 46, 24)
  m.tier(T_DETAIL).box([CH_C[0] - 56, D, CH_C[2] - 56], [CH_C[0] + 56, D + 12, CH_C[2] + 56])
  m.tier(T_HAIR)
  m.circle(CH_C, X, Z, 14, 10)
  for (let k = -3; k <= 3; k++) {
    const z = CH_C[2] + k * 12
    const half = Math.sqrt(Math.max(0, 50 * 50 - (k * 12) ** 2))
    m.line([CH_C[0] - half, D + 2, z], [CH_C[0] + half, D + 2, z])
  }
  m.group('chSpokes', [.52, .62])
  m.tier(T_DETAIL).spokes(CH_C, X, Z, 10, 42, 5)

  if (o.heater) {
    m.group('heater', [.5, .64])
    const x = W - 8
    m.poly([[x, 118, 138], [x, 272, 138], [x, 272, 250], [x, 118, 250]])
    const coil: V3[] = []
    for (let k = 0; k <= 8; k++) coil.push([x - 2, 130 + k * 16, k % 2 ? 150 : 236])
    m.tier(T_DETAIL).poly(coil, false)
  }

  /* ---- AMS on the roof: spools stand with their axles front to back ---- */
  if (o.ams) {
    m.group('ams', [.58, .72], true)
    const z0 = H + 4, z1 = H + 112
    m.chamferRect([20, 40, z0], X, Y, W - 40, D - 80, 10)
    m.tier(T_DETAIL)
    // domed lid seen as arcs on the front and back faces
    for (const y of [40, D - 40]) {
      const arc: V3[] = []
      for (let i = 0; i <= 12; i++) {
        const t = i / 12
        arc.push([20 + (W - 40) * t, y, z1 + Math.sin(t * Math.PI) * 26])
      }
      m.poly(arc, false)
      m.line([20, y, z0], [20, y, z1]).line([W - 20, y, z0], [W - 20, y, z1])
    }
    m.line([20, 40, z1], [20, D - 40, z1]).line([W - 20, 40, z1], [W - 20, D - 40, z1])
    m.line([W / 2, 40, z1 + 26], [W / 2, D - 40, z1 + 26])
    m.tier(T_HAIR)
    // bays between the spools
    for (let k = 1; k < 4; k++) {
      const x = 36 + (W - 72) * k / 4
      m.chamferRect([x, 40, z0], Y, Z, D - 80, z1 - z0, 6)
    }
    // humidity window on the front, handle on the lid
    m.chamferRect([W - 110, 39, z0 + 24], X, Z, 56, 34, 4)
    m.line([W / 2 - 26, 40, z1 + 18], [W / 2 + 26, 40, z1 + 18])
    // feeder ports on the back, joined by tubes into the hub, one PTFE down into the roof inlet
    const hub: V3 = [W / 2, D - 52, z0 + 8]
    for (let k = 0; k < 4; k++) {
      const px = SPOOL_C(k)[0]
      m.circle([px, D - 40, z0 + 14], X, Z, 5, 8)
      m.line([px, D - 40, z0 + 14], [px, D - 52, z0 + 8]).line([px, D - 52, z0 + 8], hub)
    }
    m.tier(T_DETAIL).circle(hub, X, Y, 6, 10)
    m.line([W / 2, D - 60, z0], [W / 2, D - 60, H + 4])
    m.group('ams~fine', [.58, .72], false, 2)
    m.tier(T_MICRO)
    // roof vents and the lid's parting lines
    for (let k = 0; k < 8; k++) m.line([40 + k * 18, 60, z1 + 8], [40 + k * 18, 100, z1 + 8])
    for (let k = 0; k < 4; k++) m.line([SPOOL_C(k)[0] - 28, 40, z0 + 10], [SPOOL_C(k)[0] + 28, 40, z0 + 10])
    for (let k = 0; k < 4; k++) {
      m.group(`spool${k}`, [.64 + k * .02, .76 + k * .02])
      const sc = SPOOL_C(k)
      for (const dy of [-34, 34]) {
        const cc: V3 = [sc[0], sc[1] + dy, sc[2]]
        m.tier(T_STRUCT).circle(cc, X, Z, 40, 20)
        m.tier(T_DETAIL).circle(cc, X, Z, 15, 10)
      }
      m.tier(T_HAIR)
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + .4
        const p: V3 = [sc[0] + Math.cos(a) * 40, sc[1], sc[2] + Math.sin(a) * 40]
        m.line([p[0], sc[1] - 34, p[2]], [p[0], sc[1] + 34, p[2]])
      }
      // wound filament: a few turns between the flanges
      for (const r of [26, 32]) m.circle(sc, X, Z, r, 16)
      m.group(`spool${k}~fine`, [.64 + k * .02, .76 + k * .02], false, 2)
      m.tier(T_MICRO)
      for (const dy of [-34, 34]) {
        const cc: V3 = [sc[0], sc[1] + dy, sc[2]]
        m.circle(cc, X, Z, 8, 8)
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3
          m.line([cc[0] + Math.cos(a) * 15, cc[1], cc[2] + Math.sin(a) * 15], [cc[0] + Math.cos(a) * 40, cc[1], cc[2] + Math.sin(a) * 40])
        }
      }
    }
  }

  /* ---- the print: a lathe of the thumbnail silhouette (an estimate, labelled as such) ---- */
  if (o.model?.rows.length) {
    m.group('model', [.72, .86])
    const rows = o.model.rows
    const { wm, hm } = modelDims(o.model)
    const N = 36
    const SEG = 20
    const ringsAt: { z: number, r: number, cx: number, h: number }[] = []
    for (let k = 0; k < N; k++) {
      const h = k / (N - 1)
      const ri = Math.round((1 - h) * (rows.length - 1))
      const [l, r] = rows[ri]
      ringsAt.push({ z: bz + h * hm, r: Math.max(0, (r - l) / 2 * wm), cx: ((l + r) / 2 - .5) * wm, h })
    }
    ringsAt.forEach((q, k) => {
      if (q.r < 1) return
      m.height(q.h).tier(k % 4 === 0 ? T_STRUCT : T_DETAIL).circle([REF + q.cx, REF, q.z], X, Y, q.r, SEG)
    })
    // meridians tie the rings into a surface
    for (let s = 0; s < 8; s++) {
      const a = s * Math.PI * 2 / 8
      for (let k = 0; k < N - 1; k++) {
        const p = ringsAt[k], q = ringsAt[k + 1]
        if (p.r < 1 || q.r < 1) continue
        m.height(p.h).tier(T_DETAIL).line(
          [REF + p.cx + Math.cos(a) * p.r, REF + Math.sin(a) * p.r, p.z],
          [REF + q.cx + Math.cos(a) * q.r, REF + Math.sin(a) * q.r, q.z],
        )
      }
    }
    m.height(0)
  }

  /* ---- orbit rings around the base ---- */
  if (o.rings) {
    const [cx, cy, cz] = RING_C
    m.group('floor', [.8, .9])
    m.tier(T_HAIR)
    m.line([cx - RING_R[2] - 12, cy, cz], [cx + RING_R[2] + 12, cy, cz]).line([cx, cy - RING_R[2] - 12, cz], [cx, cy + RING_R[2] + 12, cz])
    m.circle(RING_C, X, Y, 236, 40)

    m.group('ringA', [.84, .94])
    m.tier(T_DETAIL).circle(RING_C, X, Y, RING_R[0], 56)
    m.tier(T_HAIR)
    for (let i = 0; i < 72; i++) {
      const a = i * Math.PI * 2 / 72
      const l = i % 6 === 0 ? 14 : 6
      m.line([cx + Math.cos(a) * RING_R[0], cy + Math.sin(a) * RING_R[0], cz], [cx + Math.cos(a) * (RING_R[0] - l), cy + Math.sin(a) * (RING_R[0] - l), cz])
    }
    m.group('ringA~fine', [.84, .94], false, 2.4)
    m.tier(T_MICRO)
    // one tick per degree between the 5-degree ticks
    for (let i = 0; i < 360; i++) {
      if (i % 5 === 0) continue
      const a = i * Math.PI / 180
      m.line([cx + Math.cos(a) * RING_R[0], cy + Math.sin(a) * RING_R[0], cz], [cx + Math.cos(a) * (RING_R[0] - 3), cy + Math.sin(a) * (RING_R[0] - 3), cz])
    }

    m.group('ringB', [.88, .97])
    m.tier(T_STRUCT)
    for (let k = 0; k < 6; k++) {
      const a0 = k * Math.PI / 3 + .08, a1 = a0 + Math.PI / 3 - .3
      m.circle(RING_C, X, Y, RING_R[1], 48, a0, a1)
    }
    m.tier(T_DETAIL)
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2
      // card mounts: short radial stems where the data cards hang
      m.line([cx + Math.cos(a) * RING_R[1], cy + Math.sin(a) * RING_R[1], cz], [cx + Math.cos(a) * RING_R[1], cy + Math.sin(a) * RING_R[1], cz + 26])
    }

    m.group('ringC', [.92, 1])
    m.tier(T_DETAIL)
    for (const [a0, a1] of [[.2, 1.6], [2.3, 3.4], [3.9, 5.9]] as [number, number][]) {
      m.circle(RING_C, X, Y, RING_R[2], 64, a0, a1)
      m.circle(RING_C, X, Y, RING_R[2] - 7, 64, a0, a1)
    }
  }

  return m.build()
}
