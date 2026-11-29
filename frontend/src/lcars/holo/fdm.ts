/* Fused deposition, close up: a hot end laying beads along one layer's toolpath (two
   perimeters and a diagonal infill), on top of the layers laid before.
   Units are tenths of a millimetre: a 0.2 mm layer is 2 units, a 0.45 mm bead 4.5.

   The stack is a ring of SLOTS layer groups. Slot s always holds the newest layer n with
   n ≡ s (mod SLOTS); each frame moves it to (n - current) layers below the nozzle, so the
   stack grows forever without rebuilding anything. The layer being laid is revealed along
   its path (per-group reveal) while the nozzle group follows the same path.

   Infill alternates 45° / 135° so stacked layers cross-hatch. SLOTS is odd, so a slot's layer
   parity flips on every recycle; each slot therefore carries both directions as two groups
   (`L{s}` and `L{s}~b`) and the component shows the one that matches the layer's parity.
   The 135° path is the 45° one mirrored in x, so it has the same rhythm. */
import { MeshBuilder, T_DETAIL, T_HAIR, T_MICRO, T_STRUCT, X, Y, Z, add, cross, norm, scale, sub, type Mesh, type V3 } from './mesh'

export const LH = 2 // layer height
export const BEAD = 4.5 // bead width
export const SLOTS = 9
const W = 64, D = 40, R = 7 // outer perimeter footprint and corner radius

/* the toolpath of one layer, as a polyline. `alt` mirrors the infill (45° -> 135°); the
   perimeters are the same either way. */
const buildPath = (alt: boolean): V3[] => {
  const pts: V3[] = []
  const loop = (inset: number) => {
    const w = W / 2 - inset, d = D / 2 - inset, r = Math.max(1, R - inset)
    const corner = (cx: number, cy: number, a0: number) => {
      for (let i = 0; i <= 4; i++) {
        const a = a0 + i * Math.PI / 8
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0])
      }
    }
    corner(w - r, -d + r, -Math.PI / 2)
    corner(w - r, d - r, 0)
    corner(-w + r, d - r, Math.PI / 2)
    corner(-w + r, -d + r, Math.PI)
    pts.push([w - r, -d, 0])
  }
  loop(0)
  loop(BEAD)
  // diagonal infill inside the inner perimeter
  const iw = W / 2 - BEAD * 2, id = D / 2 - BEAD * 2
  const step = 9
  let flip = false
  const sx = alt ? -1 : 1
  for (let x = -iw - 2 * id; x < iw; x += step) {
    // the 45° line through (x, -id), clipped to the inner rectangle
    const t0 = Math.max(0, -iw - x), t1 = Math.min(2 * id, iw - x)
    if (t1 <= t0) continue
    const p0: V3 = [(x + t0) * sx, -id + t0, 0], p1: V3 = [(x + t1) * sx, -id + t1, 0]
    if (flip) pts.push(p1, p0)
    else pts.push(p0, p1)
    flip = !flip
  }
  return pts
}

const lens = (path: V3[]) => {
  const l = [0]
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i]
    l.push(l[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  return l
}

export const PATH = buildPath(false)
const PATH_B = buildPath(true)
const LENS = lens(PATH)
const LENS_B = lens(PATH_B)
export const PATH_LEN = LENS[LENS.length - 1]

/* nozzle position at fraction k of the path (alt = the 135° layer) */
export const pathAt = (k: number, alt = false): V3 => {
  const path = alt ? PATH_B : PATH, ln = alt ? LENS_B : LENS
  const d = Math.max(0, Math.min(1, k)) * ln[ln.length - 1]
  let i = 1
  while (i < ln.length - 1 && ln[i] < d) i++
  const a = path[i - 1], b = path[i]
  const seg = ln[i] - ln[i - 1] || 1
  const t = (d - ln[i - 1]) / seg
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0]
}

export const buildFdm = (): Mesh => {
  const m = new MeshBuilder()
  /* each layer: the bead's crown, shoulders and flanks follow the path. Cross-section of a
     squashed bead: flat crown, round shoulders, widest at mid height, toe on the layer below. */
  const RIB_EVERY = 30 // 3 mm
  for (let s = 0; s < SLOTS; s++) {
    for (const alt of [false, true]) {
      const path = alt ? PATH_B : PATH, ln = alt ? LENS_B : LENS, total = ln[ln.length - 1]
      const sfx = alt ? '~b' : ''
      m.group(`L${s}${sfx}`, [0, 1])
      const z = s * LH
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i]
        const dx = b[0] - a[0], dy = b[1] - a[1]
        const l = Math.hypot(dx, dy) || 1
        const nx = -dy / l * BEAD / 2, ny = dx / l * BEAD / 2
        // reveal order follows the path length, so a partial reveal is the bead laid so far
        const ord = ln[i] / total
        m.tier(T_STRUCT).line([a[0], a[1], z + LH / 2], [b[0], b[1], z + LH / 2])
        m.tier(T_DETAIL).line([a[0] + nx, a[1] + ny, z], [b[0] + nx, b[1] + ny, z])
        m.line([a[0] - nx, a[1] - ny, z], [b[0] - nx, b[1] - ny, z])
        // shoulders: faint, so the crown stays the brightest line
        m.tier(T_HAIR)
        for (const sg of [.3, -.3]) {
          m.line([a[0] + nx * sg, a[1] + ny * sg, z + LH * .41], [b[0] + nx * sg, b[1] + ny * sg, z + LH * .41])
        }
        m.setOrder(ord, 5)
      }
      // cross-section ribs every few mm, only seen up close
      m.group(`L${s}~rib${sfx}`, [0, 1], false, 2)
      m.tier(T_HAIR)
      let next = RIB_EVERY / 2
      const prof: [number, number][] = [[-1, 0], [-.85, .27], [-.55, .41], [0, .5], [.55, .41], [.85, .27], [1, 0]]
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i]
        const l = ln[i] - ln[i - 1]
        if (l < 1e-6) continue
        const nx = -(b[1] - a[1]) / l * BEAD / 2, ny = (b[0] - a[0]) / l * BEAD / 2
        while (next < ln[i]) {
          const t = (next - ln[i - 1]) / l
          const cx = a[0] + (b[0] - a[0]) * t, cy = a[1] + (b[1] - a[1]) * t
          const pts = prof.map(([q, h]) => [cx + nx * q, cy + ny * q, z + LH * h] as V3)
          for (let j = 1; j < pts.length; j++) m.line(pts[j - 1], pts[j])
          m.setOrder(next / total, pts.length - 1)
          next += RIB_EVERY
        }
      }
    }
  }

  /* hot end at the origin: nozzle tip on the current layer's crown. Drawn larger than the real
     0.4 mm orifice so it stays readable. */
  m.group('nozzle', [0, .5], true)
  const tip = LH / 2 + .6
  const hex = (z: number, r: number) => Array.from({ length: 6 }, (_, k) => [Math.cos(k * Math.PI / 3) * r, Math.sin(k * Math.PI / 3) * r, z] as V3)
  // slim tapered tip: orifice ring, cone rings, then a short hex flat section
  m.circle([0, 0, tip], X, Y, 1.2, 10)
  m.tier(T_DETAIL).circle([0, 0, tip + 2.6], X, Y, 2.1, 10).circle([0, 0, tip + 5], X, Y, 3, 10)
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2
    m.line([Math.cos(a) * 1.2, Math.sin(a) * 1.2, tip], [Math.cos(a) * 3, Math.sin(a) * 3, tip + 5])
  }
  const hx = hex(tip + 6.5, 4.6)
  m.tier(T_STRUCT).poly(hx).poly(hex(tip + 13, 4.6))
  for (const p of hx) m.line(p, [p[0], p[1], tip + 13])
  m.tier(T_DETAIL)
  for (const p of hex(tip + 5, 3)) m.line(p, [p[0] * 1.53, p[1] * 1.53, tip + 6.5])

  m.group('block', [.1, .6], true)
  // heater block with the flat ceramic heater + thermistor module sliding in at the front
  m.box([-12, -9, tip + 13], [12, 9, tip + 27])
  m.tier(T_DETAIL)
  const plate = (y: number) => [[-10, y, tip + 16], [3, y, tip + 16], [3, y, tip + 24], [-10, y, tip + 24]] as V3[]
  m.poly(plate(-9.5)).poly(plate(-11.5))
  for (let k = 0; k < 4; k++) m.line(plate(-9.5)[k], plate(-11.5)[k])
  // the thermistor lobe, and the terminal tab with its leads
  m.poly([[3, -10.5, tip + 21], [7, -10.5, tip + 21], [7, -10.5, tip + 24], [3, -10.5, tip + 24]], false)
  m.line([-7, -11.5, tip + 18], [-7, -22, tip + 18]).line([-7, -11.5, tip + 22], [-7, -22, tip + 22])
  m.line([-7, -22, tip + 18], [-7, -22, tip + 22])
  m.tier(T_HAIR).line([-3, -11.5, tip + 20], [-3, -19, tip + 20]).line([5, -10.5, tip + 22.5], [5, -17, tip + 28])

  // silicone sock: a faint shell round the block, open at the bottom for the nozzle
  m.group('block~sock', [.1, .6], false, 1.6)
  m.tier(T_MICRO)
  const sock = (z: number, e: number): V3[] => {
    const c = 2.5
    return [[-12 - e + c, -9 - e, z], [12 + e - c, -9 - e, z], [12 + e, -9 - e + c, z], [12 + e, 9 + e - c, z],
      [12 + e - c, 9 + e, z], [-12 - e + c, 9 + e, z], [-12 - e, 9 + e - c, z], [-12 - e, -9 - e + c, z]]
  }
  const s0 = sock(tip + 11.5, 1.1), s1 = sock(tip + 28, 1.1)
  m.poly(s0).poly(sock(tip + 20, 1.5)).poly(s1)
  for (let k = 0; k < 8; k += 2) m.line(s0[k], s1[k])
  m.circle([0, 0, tip + 11.5], X, Y, 5.4, 12)

  /* twin part-cooling duct mouths either side, aimed at the nozzle, with faint airflow */
  const aim: V3 = [0, 0, tip + 1.5]
  const ducts = [-1, 1].map((sx) => {
    const c: V3 = [sx * 15, -4, tip + 8]
    const ax = norm(sub(aim, c))
    const u = norm(cross(ax, Z)), v = cross(ax, u)
    return { c, ax, u, v }
  })
  m.group('duct', [.1, .6])
  m.tier(T_DETAIL)
  for (const { c, ax, u, v } of ducts) {
    const quad = (o: V3, w: number, h: number): V3[] => [
      add(o, add(scale(u, -w / 2), scale(v, -h / 2))), add(o, add(scale(u, w / 2), scale(v, -h / 2))),
      add(o, add(scale(u, w / 2), scale(v, h / 2))), add(o, add(scale(u, -w / 2), scale(v, h / 2)))]
    const mouth = quad(c, 8, 3.2), back = quad(add(c, scale(ax, -11)), 10, 5)
    m.poly(mouth).poly(back)
    for (let k = 0; k < 4; k++) m.line(mouth[k], back[k])
  }
  m.group('duct~air', [.1, .6], false, 1.8)
  m.tier(T_MICRO)
  for (const { c, ax, u } of ducts) {
    for (const f of [-1, 0, 1]) {
      const o0 = add(c, add(scale(ax, 1), scale(u, f * 2.6)))
      const o1 = add(aim, scale(u, f * .9))
      const d = sub(o1, o0)
      m.line(o0, add(o0, scale(d, .45))).line(add(o0, scale(d, .6)), o1)
    }
  }

  m.group('sink', [.2, .7])
  m.tier(T_DETAIL)
  // heat break and heatsink fins above the block
  m.line([-2, 0, tip + 27], [-2, 0, tip + 36]).line([2, 0, tip + 27], [2, 0, tip + 36])
  for (let k = 0; k < 6; k++) m.chamferRect([-9, -8, tip + 36 + k * 3], X, Y, 18, 16, 2)
  m.group('melt', [.3, .7])
  // molten stream from the tip into the bead, with the die-swell bell under the orifice
  m.tier(T_STRUCT).line([0, 0, tip], [0, 0, LH / 2])
  m.tier(T_DETAIL)
  m.circle([0, 0, tip - .3], X, Y, 1.7, 10).circle([0, 0, LH / 2], X, Y, 2.4, 10)
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), sn = Math.sin(a)
    m.line([c * 1.2, sn * 1.2, tip], [c * 1.7, sn * 1.7, tip - .3])
    m.line([c * 1.7, sn * 1.7, tip - .3], [c * 2.4, sn * 2.4, LH / 2])
  }

  /* datum grid under the stack, fades with the layers */
  m.group('grid', [0, .3])
  m.tier(T_HAIR)
  for (let k = -4; k <= 4; k++) {
    m.line([k * 10, -30, -SLOTS * LH - 1], [k * 10, 30, -SLOTS * LH - 1])
  }
  for (let k = -3; k <= 3; k++) m.line([-40, k * 10, -SLOTS * LH - 1], [40, k * 10, -SLOTS * LH - 1])
  // layer-height ruler beside the stack: a tick per layer, a long one per mm
  m.group('grid~ruler', [0, .3], false, 1.8)
  m.tier(T_HAIR).datumTick([40, -24, -SLOTS * LH], [40, -24, 2], X, 1.2, LH, 5)
  return m.build()
}
