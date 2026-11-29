/* An AMS unit as a hologram, in millimetres: the clamshell housing (base, tapered ribbed lid,
   hinge knuckles at the back, front latches, window, seal line), four spools standing side by
   side (axle along x, so each spool is a pair of flanges in the YZ plane) resting on two rollers
   each, the wound filament (its radius follows the remaining amount when the AMS knows it), the
   first-stage feeders at the front of each bay, the filament paths from each spool through its
   feeder and under the floor to the 4-into-1 hub at the back, and the dryer (heater bank,
   circulation fan, motorised vent flap) of an AMS 2 Pro / AMS HT. */
import { MeshBuilder, T_DETAIL, T_HAIR, T_MICRO, T_STRUCT, X, Y, Z, type Mesh, type V3 } from './mesh'

export const AW = 372, AD = 280, AH = 226
export const SPOOL_X = [-129, -43, 43, 129]
export const SPOOL_Z = 118
export const SPOOL_R = 98
export const spoolC = (k: number): V3 => [SPOOL_X[k], 0, SPOOL_Z]

export type AmsSpool = { remain: number } // 0..1, or -1 when unknown
export type HoloSlot = { color: string, loaded: boolean, remain: number, active: boolean, pending: boolean }

// the dryer fan sits low at the back right; the component spins the group around this pivot
export const FAN_C: V3 = [150, 86, 40]
// the roller under the front of each spool (the active slot's one spins as group roller{k})
export const ROLLER_Y = -43, ROLLER_Z = 22, ROLLER_R = 8

/* Catmull-Rom through points of any dimension, n samples per segment */
const smooth = (p: number[][], n: number): number[][] => {
  const out: number[][] = []
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)]
    for (let s = 0; s < n; s++) {
      const t = s / n, t2 = t * t, t3 = t2 * t
      out.push(p1.map((_, d) => .5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t3)))
    }
  }
  out.push(p[p.length - 1])
  return out
}

export const buildAms = (spools: AmsSpool[], dryer: boolean): Mesh => {
  const m = new MeshBuilder()
  const hw = AW / 2, x0 = -hw, x1 = hw, y0 = -AD / 2, y1 = AD / 2
  const BASE = 56 // top of the base shell, the seal line sits just above

  // lid side profile (y, z, inset in x): low at the front, domed over the spools, falling
  // steeply to the hinge at the back; the inset makes the lid taper in towards the top
  const prof = smooth([
    [y0, BASE + 4, 0], [y0 + 2, 112, 4], [y0 + 20, 170, 10], [y0 + 70, 212, 16], [y0 + 130, 224, 18],
    [y0 + 190, 220, 18], [y1 - 35, 198, 14], [y1 - 3, 150, 8], [y1, 100, 2], [y1, BASE + 4, 0],
  ], 6)
  // a point of the lid surface at sample i, across x by u in -1..1
  const lid = (i: number, u: number): V3 => [u * (hw - prof[i][2]), prof[i][0], prof[i][1]]
  const lidLine = (u: number) => m.poly(prof.map((_, i) => lid(i, u)), false)

  m.group('housing', [0, .25], true)
  m.box([x0, y0, 0], [x1, y1, BASE])
  // lid silhouette on both sides, the cross edge at the front and back
  lidLine(-1); lidLine(1)
  m.tier(T_DETAIL)
  lidLine(0)
  for (const i of [prof.length - 1, 0]) m.line(lid(i, -1), lid(i, 1))
  // the window in the front slope of the lid: edges follow the lid surface
  const wa = 5, wb = 14
  const wl: V3[] = [], wr: V3[] = []
  for (let i = wa; i <= wb; i++) { wl.push(lid(i, -.86)); wr.push(lid(i, .86)) }
  m.poly(wl, false).poly(wr, false).line(wl[0], wr[0]).line(wl[wl.length - 1], wr[wr.length - 1])
  m.tier(T_HAIR)
  // ribs across the lid and the ridge lines along it
  for (const u of [-.5, .5]) lidLine(u)
  for (const i of [26, 32, 38, 44]) m.line(lid(i, -1), lid(i, 1))
  // seal line between base and lid, and the bay walls
  m.poly([[x0, y0, BASE + 1], [x1, y0, BASE + 1], [x1, y1, BASE + 1], [x0, y1, BASE + 1]])
  for (const x of [-86, 0, 86]) m.poly([[x, y0 + 8, 6], [x, y1 - 8, 6], [x, y1 - 8, 70], [x, y0 + 8, 70]])
  // hinge knuckles at the back
  m.tier(T_DETAIL)
  for (const xc of [-140, -70, 0, 70, 140]) m.cylinder([xc - 17, y1 + 4, BASE + 6], [xc + 17, y1 + 4, BASE + 6], 6, 6, 12, 2)
  // front latches on the seal line
  for (const s of [-1, 1]) {
    const xc = s * (hw - 40)
    m.chamferRect([xc - 10, y0 - 1, BASE - 12], X, Z, 20, 22, 3)
    m.line([xc - 5, y0 - 1, BASE - 4], [xc + 5, y0 - 1, BASE - 4])
  }
  // the back rollers, one under each spool
  for (let k = 0; k < 4; k++) {
    const cx = SPOOL_X[k]
    m.tier(T_DETAIL).cylinder([cx - 22, -ROLLER_Y, ROLLER_Z], [cx + 22, -ROLLER_Y, ROLLER_Z], ROLLER_R, ROLLER_R, 14, 4)
  }

  // fine housing detail: more ribs, the hinge pin, latch hooks, feet, the seam under the window
  m.group('housing~fine', [0, .25], false, 1.8)
  m.tier(T_MICRO)
  for (const u of [-.75, -.25, .25, .75]) lidLine(u)
  m.line([x0 + 8, y1 + 4, BASE + 6], [x1 - 8, y1 + 4, BASE + 6])
  for (const s of [-1, 1]) {
    const xc = s * (hw - 40)
    m.poly([[xc - 8, y0 - 1, BASE - 12], [xc - 8, y0 - 4, BASE - 12], [xc + 8, y0 - 4, BASE - 12], [xc + 8, y0 - 1, BASE - 12]], false)
  }
  for (const [x, y] of [[x0 + 14, y0 + 14], [x1 - 14, y0 + 14], [x0 + 14, y1 - 14], [x1 - 14, y1 - 14]] as [number, number][]) {
    m.box([x - 8, y - 8, -4], [x + 8, y + 8, 0])
  }
  m.chamferRect([x0 + 14, y0 - 1, 6], X, Z, AW - 28, BASE - 18, 6)

  for (let k = 0; k < 4; k++) {
    const [cx, , cz] = spoolC(k)
    // Bambu reusable spool: flanges with six radial window cutouts, a hub, a bore
    m.group(`spool${k}`, [.25 + k * .05, .55 + k * .05])
    for (const dx of [-31, 31]) {
      const c: V3 = [cx + dx, 0, cz]
      m.tier(T_STRUCT).circle(c, Y, Z, SPOOL_R, 40)
      m.tier(T_HAIR).circle(c, Y, Z, SPOOL_R - 6, 40)
      m.tier(T_DETAIL).circle(c, Y, Z, 26, 16)
      m.tier(T_HAIR).circle(c, Y, Z, 11, 10)
      for (let i = 0; i < 6; i++) {
        const a0 = i * Math.PI / 3 + .18, a1 = a0 + .68
        const pts: V3[] = []
        for (let s = 0; s <= 5; s++) { const a = a0 + (a1 - a0) * s / 5; pts.push([c[0], Math.cos(a) * 80, cz + Math.sin(a) * 80]) }
        for (let s = 5; s >= 0; s--) { const a = a0 + (a1 - a0) * s / 5; pts.push([c[0], Math.cos(a) * 40, cz + Math.sin(a) * 40]) }
        m.poly(pts)
      }
    }
    m.tier(T_HAIR)
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3
      m.line([cx - 31, Math.cos(a) * 26, cz + Math.sin(a) * 26], [cx + 31, Math.cos(a) * 26, cz + Math.sin(a) * 26])
    }
    // zoom detail: the RFID tag ring on the outer flange, rim ticks
    m.group(`spool${k}~fine`, [.25 + k * .05, .55 + k * .05], false, 1.8)
    m.tier(T_DETAIL)
    const tagX = cx - 31
    for (const r of [32, 37]) m.circle([tagX, 0, cz], Y, Z, r, 12, -.9, .9)
    m.line([tagX, Math.cos(-.9) * 32, cz + Math.sin(-.9) * 32], [tagX, Math.cos(-.9) * 37, cz + Math.sin(-.9) * 37])
    m.line([tagX, Math.cos(.9) * 32, cz + Math.sin(.9) * 32], [tagX, Math.cos(.9) * 37, cz + Math.sin(.9) * 37])
    m.tier(T_MICRO)
    for (let i = 0; i < 36; i++) {
      const a = i * Math.PI / 18
      for (const dx of [-31, 31]) m.line([cx + dx, Math.cos(a) * (SPOOL_R - 6), cz + Math.sin(a) * (SPOOL_R - 6)], [cx + dx, Math.cos(a) * SPOOL_R, cz + Math.sin(a) * SPOOL_R])
    }

    // wound filament: rings between the flanges, out to the remaining amount
    m.group(`fil${k}`, [.4 + k * .05, .7 + k * .05])
    const rem = spools[k]?.remain ?? -1
    const rOut = rem < 0 ? 70 : 32 + Math.max(0, Math.min(1, rem)) * 58
    for (const dx of [-24, -8, 8, 24]) m.tier(T_DETAIL).circle([cx + dx, 0, cz], Y, Z, rOut, 26)
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      m.tier(T_HAIR).line([cx - 26, Math.cos(a) * rOut, cz + Math.sin(a) * rOut], [cx + 26, Math.cos(a) * rOut, cz + Math.sin(a) * rOut])
    }
    // the winding lines themselves, as slanted helical laps
    m.group(`fil${k}~fine`, [.4 + k * .05, .7 + k * .05], false, 2)
    m.tier(T_MICRO)
    m.helix([cx - 26, 0, cz], X, rOut, 52, 4, 18)
    m.helix([cx - 26, 0, cz], X, Math.max(34, rOut - 5), 52, 4, 18, 2)

    /* the filament path: off the underside of the spool, forward-down into the feeder, through
       it, a U-turn at its front, then back under the floor and into its port on the hub. The
       reveal order runs along the path so the feed animation flows spool to hub. */
    m.group(`tube${k}`, [0, 1])
    const px = (k - 1.5) * 10
    const path = smooth([
      [cx - 6, 30, 30], [cx - 6, -30, 17], [cx - 6, -84, 14], [cx - 6, -116, 14], [cx, -124, 10], [cx + 6, -114, 7],
      [cx + 6, -60, 7], [cx + 6, 40, 8], [(cx + px) / 2 + 3, 80, 10], [px, 98, 12], [px, 108, 12],
    ], 5)
    for (let i = 0; i < path.length - 1; i++) m.tier(T_STRUCT).line(path[i] as V3, path[i + 1] as V3).setOrder(i / (path.length - 1))

    // first-stage feeder at the front of the bay: body, release button, status light
    m.group(`feeder${k}`, [.3, .5])
    m.tier(T_DETAIL).prism([cx - 17, -128, 6], X, Z, Y, 34, 34, 50, 5)
    m.tier(T_HAIR).box([cx + 3, -124, 40], [cx + 14, -108, 45])
    m.circle([cx - 8, y0 + 2, 30], X, Z, 3.2, 10)
    m.line([cx - 12, y0 + 2, 30], [cx - 4, y0 + 2, 30])
    m.circle([cx + 6, y0 + 2, 16], X, Z, 2.4, 8)
    // inside the feeder: the drive gear and the idler it pinches the filament against
    m.group(`feeder${k}~fine`, [.3, .5], false, 1.8)
    m.tier(T_HAIR).gear([cx, -100, 24], Y, Z, 7, 12, 10, 2.5)
    m.circle([cx - 6, -100, 14], Y, Z, 5, 10)
    m.tier(T_MICRO).line([cx - 6, -84, 14], [cx - 6, -116, 14])
    m.line([cx - 17, -90, 8], [cx + 17, -90, 8]).line([cx - 17, -112, 8], [cx + 17, -112, 8])

    // the front roller: the active slot's one turns with the spool
    m.group(`roller${k}`, [.3, .5])
    m.tier(T_DETAIL).cylinder([cx - 22, ROLLER_Y, ROLLER_Z], [cx + 22, ROLLER_Y, ROLLER_Z], ROLLER_R, ROLLER_R, 14, 6, T_DETAIL)
  }

  // the 4-into-1 hub, its outlet PTFE through the rear wall and the bus ports
  m.group('manifold', [.5, .7], true)
  m.tier(T_STRUCT).prism([-26, 112, 2], X, Z, Y, 52, 24, 22, 4)
  for (let k = 0; k < 4; k++) m.tier(T_DETAIL).cylinder([(k - 1.5) * 10, 106, 12], [(k - 1.5) * 10, 112, 12], 3, 3, 8, 0)
  m.tier(T_DETAIL).cylinder([0, y1 - 6, 12], [0, y1 + 8, 12], 5, 5, 10, 2)
  m.tube([[0, y1 + 8, 12], [0, y1 + 24, 14], [0, y1 + 42, 28], [0, y1 + 56, 56], [0, y1 + 60, 86]], 2.2, 6, 3)
  m.tier(T_DETAIL)
  for (const xs of [-150, -132]) {
    m.chamferRect([xs, y1 + 1, 14], X, Z, 14, 22, 2)
    m.line([xs + 3, y1 + 1, 18], [xs + 11, y1 + 1, 18]).line([xs + 3, y1 + 1, 30], [xs + 11, y1 + 1, 30])
  }
  m.group('manifold~fine', [.5, .7], false, 1.8)
  m.tier(T_HAIR)
  for (let k = 0; k < 4; k++) m.line([(k - 1.5) * 10, 112, 12], [0, 128, 12])
  m.tier(T_MICRO)
  for (const xs of [-150, -132]) for (let i = 0; i < 4; i++) m.line([xs + 3 + i * 2.7, y1 + 1, 21], [xs + 3 + i * 2.7, y1 + 1, 27])

  if (dryer) {
    // heater bank with its PTC plates, the duct to the fan, the motorised vent flap at the rear
    m.group('dryer', [.6, .8])
    m.tier(T_DETAIL)
    m.box([118, 8, 30], [178, 52, 50])
    const coil: V3[] = []
    for (let i = 0; i <= 12; i++) coil.push([122 + i * 4.5, i % 2 ? 12 : 48, 50])
    m.poly(coil, false)
    m.circle(FAN_C, X, Y, 28, 28)
    m.circle([FAN_C[0], FAN_C[1], FAN_C[2] - 8], X, Y, 28, 28)
    m.tier(T_HAIR)
    m.line([122, 52, 40], [FAN_C[0] - 28, FAN_C[1], 40]).line([178, 52, 40], [FAN_C[0] + 28, FAN_C[1], 40])
    for (const a of [0, 1.57, 3.14, 4.71]) m.line([FAN_C[0] + Math.cos(a) * 28, FAN_C[1] + Math.sin(a) * 28, 32], [FAN_C[0] + Math.cos(a) * 28, FAN_C[1] + Math.sin(a) * 28, 40])
    // vent opening and the flap swung open on its top hinge, with its motor
    m.tier(T_DETAIL)
    m.chamferRect([120, y1 + 1, 12], X, Z, 56, 32, 3)
    m.poly([[120, y1, 44], [176, y1, 44], [176, y1 + 15, 18], [120, y1 + 15, 18]])
    m.cylinder([108, y1 + 4, 44], [118, y1 + 4, 44], 5, 5, 10, 2)
    m.line([118, y1 + 4, 44], [120, y1, 44])
    m.group('dryer~fine', [.6, .8], false, 1.8)
    m.tier(T_MICRO)
    for (let i = 0; i < 8; i++) m.line([124 + i * 7, 8, 30], [124 + i * 7, 52, 30])
    for (let i = 1; i < 5; i++) m.line([120, y1 + 15 * i / 5, 44 - 26 * i / 5], [176, y1 + 15 * i / 5, 44 - 26 * i / 5])
    m.group('dryerFan', [.7, .85])
    m.tier(T_DETAIL).fanBlades(FAN_C, X, Y, 6, 24, 7, .6, 3)
  }
  return m.build()
}
