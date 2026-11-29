/* Line geometry for the holographic wireframes. Everything is in printer millimetres, in the
   same frame as plant3d.ts (x right, y front→back, z up), so SVG leaders drawn with
   plant3d.project() land exactly on the GL lines.

   A mesh is a list of named groups. Each vertex carries:
     order  0..1  when the build-up reveal reaches it (frame first, rings last)
     weight 0..1  line tier: structure bright, details mid, datum hairlines faint
     h      0..1  height fraction, only used by the layered print model
   Groups are drawn one call each, so the page can colour, move or spin a group with
   uniforms (no per-vertex uniform indexing: old Adreno drivers dislike it). */

export type V3 = [number, number, number]

/* base: the style key (a name 'head~fine' is styled as 'head'); lod: the zoom from which the
   group fades in (0 = always drawn), for fine detail that would only be noise at full view */
export type MeshGroup = { name: string, base: string, start: number, count: number, heavy: boolean, lod: number }
export type Mesh = { pos: Float32Array, meta: Float32Array, groups: MeshGroup[] }

type Pending = { name: string, pos: number[], meta: number[], heavy: boolean, span: [number, number], lod: number }

export const T_STRUCT = 1
export const T_DETAIL = .62
export const T_HAIR = .26
// zoom-only detail (threads, hatching, micro ticks): put it in an LOD group
export const T_MICRO = .16

export class MeshBuilder {
  private list: Pending[] = []
  private cur: Pending | null = null
  private w = T_STRUCT
  private hFrac = 0

  /* start a group; span is its slice of the reveal (0..1) */
  group(name: string, span: [number, number], heavy = false, lod = 0) {
    this.cur = { name, pos: [], meta: [], heavy, span, lod }
    this.list.push(this.cur)
    this.w = T_STRUCT
    return this
  }

  tier(w: number) { this.w = w; return this }
  height(h: number) { this.hFrac = h; return this }

  line(a: V3, b: V3) {
    const g = this.cur!
    g.pos.push(a[0], a[1], a[2], b[0], b[1], b[2])
    g.meta.push(-1, this.w, this.hFrac, -1, this.w, this.hFrac)
    return this
  }

  /* pin the reveal order (0..1 within the group's span) of the last n lines */
  setOrder(ord: number, n = 1) {
    const g = this.cur!
    for (let i = g.meta.length - n * 6; i < g.meta.length; i += 3) if (i >= 0) g.meta[i] = ord
    return this
  }

  poly(pts: V3[], close = true) {
    for (let i = 0; i < pts.length - 1; i++) this.line(pts[i], pts[i + 1])
    if (close && pts.length > 2) this.line(pts[pts.length - 1], pts[0])
    return this
  }

  /* circle in the plane of unit axes u, v */
  circle(c: V3, u: V3, v: V3, r: number, n = 24, a0 = 0, a1 = Math.PI * 2) {
    const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6
    const pts: V3[] = []
    const steps = full ? n : Math.max(2, Math.round(n * (a1 - a0) / (Math.PI * 2)))
    for (let i = 0; i <= (full ? n - 1 : steps); i++) {
      const a = a0 + (a1 - a0) * i / (full ? n : steps)
      pts.push(add(c, add(scale(u, Math.cos(a) * r), scale(v, Math.sin(a) * r))))
    }
    return this.poly(pts, full)
  }

  /* spokes from the centre of a circle */
  spokes(c: V3, u: V3, v: V3, r0: number, r1: number, n: number, phase = 0) {
    for (let k = 0; k < n; k++) {
      const a = phase + k * Math.PI * 2 / n
      const d = add(scale(u, Math.cos(a)), scale(v, Math.sin(a)))
      // a swept blade: inner point and a slightly trailing outer point
      const a2 = a + .35
      const d2 = add(scale(u, Math.cos(a2)), scale(v, Math.sin(a2)))
      this.line(add(c, scale(d, r0)), add(c, scale(d2, r1)))
    }
    return this
  }

  /* axis-aligned box edges */
  box(a: V3, b: V3) {
    const [x0, y0, z0] = a, [x1, y1, z1] = b
    this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]])
    this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])
    this.line([x0, y0, z0], [x0, y0, z1]).line([x1, y0, z0], [x1, y0, z1])
    this.line([x1, y1, z0], [x1, y1, z1]).line([x0, y1, z0], [x0, y1, z1])
    return this
  }

  /* rectangle with chamfered corners lying in plane spanned by u (width) and v (height) */
  chamferRect(o: V3, u: V3, v: V3, w: number, h: number, c: number) {
    const p = (x: number, y: number): V3 => add(o, add(scale(u, x), scale(v, y)))
    return this.poly([p(c, 0), p(w - c, 0), p(w, c), p(w, h - c), p(w - c, h), p(c, h), p(0, h - c), p(0, c)])
  }

  /* ---- solids as lines ---- */

  /* cylinder or frustum from c0 to c1: end rings at the current tier, meridians at mTier */
  cylinder(c0: V3, c1: V3, r0: number, r1 = r0, n = 16, meridians = 4, mTier = T_HAIR) {
    const ax = norm(sub(c1, c0))
    const [u, v] = orthoBasis(ax)
    const w = this.w
    this.circle(c0, u, v, r0, n).circle(c1, u, v, r1, n)
    this.w = mTier
    for (let k = 0; k < meridians; k++) {
      const a = k * Math.PI * 2 / meridians
      const d = add(scale(u, Math.cos(a)), scale(v, Math.sin(a)))
      this.line(add(c0, scale(d, r0)), add(c1, scale(d, r1)))
    }
    this.w = w
    return this
  }

  /* helix around an axis: threads, springs, coils */
  helix(c0: V3, axis: V3, r: number, length: number, turns: number, perTurn = 12, phase = 0) {
    const ax = norm(axis)
    const [u, v] = orthoBasis(ax)
    const n = Math.max(2, Math.round(turns * perTurn))
    const pts: V3[] = []
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const a = phase + t * turns * Math.PI * 2
      pts.push(add(add(c0, scale(ax, t * length)), add(scale(u, Math.cos(a) * r), scale(v, Math.sin(a) * r))))
    }
    return this.poly(pts, false)
  }

  /* spur gear in the plane (u, v), thickness along u x v: the tooth outline on both faces,
     tooth tips joined across, a bore */
  gear(c: V3, u: V3, v: V3, pitchR: number, teeth: number, thick: number, bore = 0, flankTier = T_HAIR) {
    const nrm = norm(cross(u, v))
    const m = pitchR * 2 / teeth
    const ro = pitchR + m, ri = pitchR - 1.25 * m
    const outline = (off: number) => {
      const pts: V3[] = []
      for (let k = 0; k < teeth; k++) {
        const a = k * Math.PI * 2 / teeth, p = Math.PI * 2 / teeth
        for (const [f, r] of [[0, ri], [.18, ri], [.3, ro], [.55, ro], [.67, ri]] as [number, number][]) {
          const b = a + f * p
          pts.push(add(add(c, scale(nrm, off)), add(scale(u, Math.cos(b) * r), scale(v, Math.sin(b) * r))))
        }
      }
      return pts
    }
    const f0 = outline(-thick / 2), f1 = outline(thick / 2)
    this.poly(f0).poly(f1)
    const w = this.w
    this.w = flankTier
    for (let k = 0; k < teeth; k++) this.line(f0[k * 5 + 2], f1[k * 5 + 2]).line(f0[k * 5 + 3], f1[k * 5 + 3])
    if (bore > 0) this.circle(add(c, scale(nrm, -thick / 2)), u, v, bore, 10).circle(add(c, scale(nrm, thick / 2)), u, v, bore, 10)
    this.w = w
    return this
  }

  /* a tube along a polyline: `sides` longitudinal lines, a ring every few points */
  tube(path: V3[], r: number, sides = 6, ringsEvery = 3) {
    const frames = path.map((p, i) => {
      const t = norm(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]))
      return { p, b: orthoBasis(t) }
    })
    const w = this.w
    for (let s = 0; s < sides; s++) {
      const a = s * Math.PI * 2 / sides
      this.poly(frames.map(f => add(f.p, add(scale(f.b[0], Math.cos(a) * r), scale(f.b[1], Math.sin(a) * r)))), false)
    }
    this.w = Math.min(w, T_DETAIL)
    frames.forEach((f, i) => { if (i % ringsEvery === 0 || i === frames.length - 1) this.circle(f.p, f.b[0], f.b[1], r, Math.max(6, sides * 2)) })
    this.w = w
    return this
  }

  /* fan impeller: curved blades with a little pitch along the axis */
  fanBlades(c: V3, u: V3, v: V3, rHub: number, rTip: number, blades: number, sweep = .55, pitch = 2) {
    const ax = norm(cross(u, v))
    for (let k = 0; k < blades; k++) {
      const a0 = k * Math.PI * 2 / blades
      const lead: V3[] = [], trail: V3[] = []
      for (let i = 0; i <= 5; i++) {
        const t = i / 5
        const r = rHub + (rTip - rHub) * t
        const a = a0 + sweep * t * t
        const wd = (.55 - .25 * t) * Math.PI * 2 / blades
        const at = (ang: number, h: number) => add(add(c, scale(ax, h)), add(scale(u, Math.cos(ang) * r), scale(v, Math.sin(ang) * r)))
        lead.push(at(a, pitch / 2))
        trail.push(at(a + wd, -pitch / 2))
      }
      this.poly(lead, false).poly(trail, false).line(lead[5], trail[5])
    }
    return this.circle(c, u, v, rHub, 12)
  }

  /* parallel hatching of a w x h rectangle in the plane (u, v), at an angle */
  hatchRect(o: V3, u: V3, v: V3, w: number, h: number, spacing: number, angle = Math.PI / 4) {
    const dx = Math.cos(angle), dy = Math.sin(angle)
    // the lines x*dy - y*dx = cc, swept over cc
    const cs = [0, w * dy, -h * dx, w * dy - h * dx]
    const cMin = Math.min(...cs), cMax = Math.max(...cs)
    const P = (x: number, y: number) => add(o, add(scale(u, x), scale(v, y)))
    for (let cc = cMin + spacing / 2; cc < cMax; cc += spacing) {
      const hits: [number, number][] = []
      const tryX = (x: number) => { if (Math.abs(dx) > 1e-6) { const y = (x * dy - cc) / dx; if (y >= -1e-6 && y <= h + 1e-6) hits.push([x, y]) } }
      const tryY = (y: number) => { if (Math.abs(dy) > 1e-6) { const x = (cc + y * dx) / dy; if (x >= -1e-6 && x <= w + 1e-6) hits.push([x, y]) } }
      tryX(0); tryX(w); tryY(0); tryY(h)
      if (hits.length < 2) continue
      hits.sort((a, b) => a[0] - b[0] || a[1] - b[1])
      const p = hits[0], q = hits[hits.length - 1]
      this.line(P(p[0], p[1]), P(q[0], q[1]))
    }
    return this
  }

  /* a ruler from a to b with ticks along tickDir, a long tick every majorEvery */
  datumTick(a: V3, b: V3, tickDir: V3, tickLen: number, step: number, majorEvery = 5) {
    this.line(a, b)
    const d = sub(b, a), L = Math.hypot(d[0], d[1], d[2]) || 1
    const t = norm(tickDir)
    const n = Math.floor(L / step + 1e-6)
    for (let i = 0; i <= n; i++) {
      const p = add(a, scale(d, i * step / L))
      this.line(p, add(p, scale(t, i % majorEvery === 0 ? tickLen * 2 : tickLen)))
    }
    return this
  }

  /* a block with chamfered edges: chamferRect in (u, v), extruded by depth along w */
  prism(o: V3, u: V3, v: V3, w: V3, sw: number, sh: number, depth: number, c: number) {
    const dw = scale(norm(w), depth)
    this.chamferRect(o, u, v, sw, sh, c).chamferRect(add(o, dw), u, v, sw, sh, c)
    const p = (x: number, y: number): V3 => add(o, add(scale(u, x), scale(v, y)))
    for (const [x, y] of [[c, 0], [sw - c, 0], [sw, c], [sw, sh - c], [sw - c, sh], [c, sh], [0, sh - c], [0, c]] as [number, number][]) {
      const q = p(x, y)
      this.line(q, add(q, dw))
    }
    return this
  }

  /* part of a torus: a tube along an arc */
  torusArc(c: V3, u: V3, v: V3, R: number, r: number, a0: number, a1: number, segs = 14, sides = 6, ringsEvery = 3) {
    const path: V3[] = []
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (a1 - a0) * i / segs
      path.push(add(c, add(scale(u, Math.cos(a) * R), scale(v, Math.sin(a) * R))))
    }
    return this.tube(path, r, sides, ringsEvery)
  }

  build(): Mesh {
    let n = 0
    for (const g of this.list) n += g.pos.length / 3
    const pos = new Float32Array(n * 3)
    const meta = new Float32Array(n * 3)
    const groups: MeshGroup[] = []
    let at = 0
    for (const g of this.list) {
      const count = g.pos.length / 3
      pos.set(g.pos, at * 3)
      for (let i = 0; i < count; i++) {
        // reveal order: spread the group's lines over its slice, pairs share one order
        const pinned = g.meta[i * 3]
        const k = pinned >= 0 ? pinned : count > 2 ? Math.floor(i / 2) * 2 / (count - 2) : 0
        meta[(at + i) * 3] = g.span[0] + (g.span[1] - g.span[0]) * k
        meta[(at + i) * 3 + 1] = g.meta[i * 3 + 1]
        meta[(at + i) * 3 + 2] = g.meta[i * 3 + 2]
      }
      groups.push({ name: g.name, base: g.name.split('~')[0], start: at, count, heavy: g.heavy, lod: g.lod })
      at += count
    }
    return { pos, meta, groups }
  }
}

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const X: V3 = [1, 0, 0]
export const Y: V3 = [0, 1, 0]
export const Z: V3 = [0, 0, 1]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/* two unit vectors perpendicular to an axis and to each other */
export const orthoBasis = (axis: V3): [V3, V3] => {
  const a = norm(axis)
  const ref: V3 = Math.abs(a[2]) < .9 ? [0, 0, 1] : [1, 0, 0]
  const u = norm(cross(ref, a))
  return [u, cross(a, u)]
}
