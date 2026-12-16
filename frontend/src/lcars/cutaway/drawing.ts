/**
 * Orthographic drafting. X runs to the operator's right, Y towards the rear,
 * Z upwards. Only the envelope uses nominal dimensions. This is a fixed,
 * exploded-in-depth illustration, never a position or clearance measurement.
 * Keep the hit areas and leaders on this same camera.
 */
export type XYZ = [number, number, number]
export type XY = [number, number]
export type Face = 'front' | 'side' | 'top'
export const n = (x: number) => Math.round(x * 100) / 100
const angle = 24 * Math.PI / 180
const pitch = 16 * Math.PI / 180
const cos = Math.cos(angle), sin = Math.sin(angle)
const lift = Math.sin(pitch), height = Math.cos(pitch)
export const project = ([x, y, z]: XYZ): XY =>
  [cos * x + sin * y, lift * (sin * x - cos * y) - height * z]
const centre = project([194.5, 194.5, 229])
export const MAG = 1.565
export const plot = (origin: XYZ): XY => {
  const [u, v] = project(origin)
  return [n((u - centre[0]) * MAG), n((v - centre[1]) * MAG + 546)]
}
export const camera = () => `translate(0 546) scale(${MAG}) translate(${n(-centre[0])} ${n(-centre[1])})`
const axes: Record<Face, number[]> = {
  front: [cos, lift * sin, 0, height],
  side: [sin, -lift * cos, 0, height],
  top: [cos, lift * sin, -sin, lift * cos],
}
export const repeat = (count: number, draw: (i: number) => string) => {
  let result = ''
  for (let i = 0; i < count; i++) result += draw(i)
  return result
}
export const group = (paint: string, attrs = '') => `<g ${attrs}>${paint}</g>`
export const place = (x: number, y: number, paint: string, scale = 1) =>
  group(paint, `transform="translate(${n(x)} ${n(y)}) scale(${n(scale)})"`)
export const spin = (count: number, mark: string, start = 0) =>
  repeat(count, i => group(mark, `transform="rotate(${n(start + 360 * i / count)})"`))
export const on = (face: Face, origin: XYZ, paint: string, attrs = '') =>
  group(paint, `transform="matrix(${axes[face].map(k => k.toFixed(5)).join(' ')} ${project(origin).map(n).join(' ')})" ${attrs}`)
export const ink = {
  void: '#020910', black: '#030e18', night: '#061c2d', shadow: '#0a2a3e', shell: '#103854',
  rim: '#215675', edge: '#32789a', fine: '#569eb8', mid: '#68c8e9', ice: '#b8eeff', core: '#efffff',
  rust: '#965846', fire: '#ff9167', pearl: '#ffe2bf', teal: '#48faec',
}
export const ref = (id: string) => `url(#p1-${id})`
export const path = (d: string, stroke = ink.mid, width = 1, fill = 'none', extra = '') =>
  `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="${fill}" ${extra}/>`
export const solid = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`
export const rect = (x: number, y: number, w: number, h: number, fill: string, stroke = 'none', sw = 0, r = 0) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`
export const ring = (r: number, fill: string, stroke = 'none', sw = 0, extra = '') =>
  `<circle r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`
export const poly = (pts: XYZ[], fill: string, edge = ink.fine, sw = 0.85, closed = true) =>
  path('M' + pts.map(pt => project(pt).map(n).join(' ')).join('L') + (closed ? 'Z' : ''), edge, sw, fill)
export const line = (pts: XYZ[], edge = ink.mid, sw = 1) => poly(pts, 'none', edge, sw, false)
// Front bottom left anchor. Draw the three visible planes in painter's order.
export const block = ([x, y, z]: XYZ, w: number, d: number, h: number,
  front = ref('case'), side = ink.night, top = ink.rim, edge = ink.fine, sw = .85) =>
  on('side', [x + w, y, z + h], rect(0, 0, d, h, side, edge, sw)) +
  on('front', [x, y, z + h], rect(0, 0, w, h, front, edge, sw)) +
  on('top', [x, y + d, z + h], rect(0, 0, w, d, top, edge, sw))
export const label = (x: number, y: number, value: string, size: number, fill: string, align = 'start', extra = '') =>
  `<text x="${n(x)}" y="${n(y)}" fill="${fill}" font-size="${size}" text-anchor="${align}" ${extra}>${value}</text>`
export const use = (id: string, x = 0, y = 0) =>
  `<use xlink:href="#p1-${id}" x="${n(x)}" y="${n(y)}"/>`
export const fixings = (pts: XY[]) => pts.map(([x, y]) => use('screw', x, y)).join('')
/** The selected zone stays sharp while other planes can fall out of focus. */
export const zone = (id: string, paint: string) => group(paint, `class="p1-zone" data-zone="${id}"`)
