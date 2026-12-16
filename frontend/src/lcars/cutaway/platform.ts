import { block, fixings, group, ink as c, line, on, path, place, rect, ref, repeat, ring, solid, use, zone, type XYZ } from './drawing'
import { bloom, lens } from './materials'

const LEVEL = 139
// The pair of shafts next to each other is one lift point. The rear support
// is painted behind the bed. Both front supports occlude its leading edge.
export function lift(x: number, y: number, direction: number) {
  const guide = x + direction * 15
  let parts = ''
  for (const [axis, screw] of [[x, true], [guide, false]] as const) {
    const paint = rect(-4.3, 0, 8.6, 337, ref('steel'), c.rim, .4) +
      (screw ? repeat(72, i => use('thread', 0, 5 + i * 4.6)) : path('M-2 1V334', c.ice, .8)) +
      rect(-7.5, -1, 15, 11, ref('cut'), c.mid, .8, 1.2) + rect(-8, 322, 16, 16, ref('cut'), c.fine, .8, 2) +
      rect(-6.8, 313, 13.6, 10, ref('steel'), c.edge, .8) +
      group(rect(-8.5, -19, 17, 38, ref('cut'), c.fine, .85, 2) +
        repeat(3, i => rect(-9, i * 13 - 15, 18, 4, ref('steel'), c.mid, .6)), 'transform="translate(0 267)"')
    parts += on('front', [axis, y, 386], paint) +
      on('top', [axis, y, 387], ring(7.5, c.night, c.mid, 1) + ring(4, c.rim, c.fine, 1))
  }
  const edge = direction === 1 ? x - 10 : x - 25
  return parts + block([edge, y - 9, LEVEL - 26], 35, 19, 11) +
    on('front', [edge, y - 9.2, LEVEL - 15], fixings([[5, 5], [30, 5]]) + rect(11, 3, 13, 4, c.black)) +
    block([edge, y - 10, 42], 35, 19, 13)
}

export function rearLift() {
  return lift(187, 354, 1) + block([165, 314, LEVEL - 26], 57, 45, 15)
}
export function frontLifts() {
  return lift(33, 48, 1) + lift(356, 48, -1)
}

function adjuster(origin: XYZ) {
  return on('front', origin,
    rect(-3, 0, 6, 23, ref('steel')) + repeat(4, i =>
      path(`M-7 ${5 + i * 3}l14 -2`, c.mid, 1.5)) +
    rect(-13, 17, 26, 7, ref('carbon'), c.fine, .8, 1) +
    repeat(7, i => rect(-11 + i * 3.3, 18, 1, 5, c.edge)) +
    rect(-6, 24, 12, 3, c.rim, c.edge, .8))
}

function plate() {
  const perimeter = 'M-128 -115L-113 -128H113L128 -115V118L118 128H43L33 136H-33L-43 128H-118L-128 118Z'
  const tracks = repeat(10, i =>
    path(`M${24 + i * 9} -83v172q0 4.5 4.5 4.5t4.5 -4.5`, c.fire, 1.5))
  return path(perimeter, c.fire, 2.4, ref('plate')) +
    // A section in the PEI reveals a heater pattern. This is not a live heat map.
    path('M17 -101H118V103H32L17 88Z', c.rust, 1.2, '#301e22') +
    group(tracks, 'opacity=".78"') +
    path('M18 -100H119V-70L26 95H18ZM119 -42V102H30Z', c.fine, 1, ref('plate')) +
    group(repeat(9, i => path(`M-120 ${-120 + i * 30}h240M${-120 + i * 30} -120v240`, c.fine, .82)),
      'opacity=".54"') +
    rect(-120, -120, 240, 240, 'none', c.mid, 1.1, 4) +
    path('M-122 -80V-110Q-122 -122 -109 -122H-73M70 122H108L122 108V76', c.ice, 2) +
    path('M-104 0H104M0 -103V103', c.ice, 1, 'none', 'stroke-dasharray="14 4 2 4"') +
    ring(16, 'none', c.ice, 1.2) + ring(6, c.night, c.mid, 1) +
    repeat(33, i => rect(-115 + i * 7, 114 - (i % 4 ? 0 : 4), 1, i % 4 ? 4 : 8, c.mid)) +
    rect(-23, 125, 46, 6, c.night, c.fire, 1, 2) +
    solid('M-9 127H9L5 130H-5Z', c.fire) +
    lens(solid('M-126 -93L-53 -125H-6L-125 75Z', ref('glint'))) +
    bloom(68, -4, 76, 145, true, .36)
}

export function platform() {
  return zone('bed',
    adjuster([195, 303, 125]) +
    block([34, 49, 111], 321, 28, 14, ref('truss'), c.night, c.shell) +
    on('front', [58, 48, 125],
      repeat(8, i => path(`M${i * 34} 3h27l-4 8h-19Z`, c.edge, .7, c.void))) +
    line([[195, 328, 121], [208, 339, 103], [263, 350, 92], [277, 350, 61]], c.black, 6) +
    line([[195, 328, 121], [208, 339, 103], [263, 350, 92], [277, 350, 61]], c.mid, 1.4) +
    adjuster([95, 89, 123]) + adjuster([292, 89, 123]) +
    block([63, 64, 122], 263, 264, 8, ref('carbon'), c.night, c.edge) +
    block([64, 64, 130], 261, 262, 6, c.shadow, c.rim, c.fine, c.fire, .85) +
    on('front', [68, 63, 135], rect(0, 0, 253, 2, c.rust) +
      repeat(19, i => rect(i * 13.2, .3, 7.5, 1.2, c.fire))) +
    block([67, 66, 136], 256, 256, 3, c.rust, c.rust, c.shadow, c.pearl) +
    on('top', [194.5, 194.5, LEVEL], plate()) +
    on('front', [194.5, 58, LEVEL], rect(-33, 0, 66, 4.2, ref('carbon'), c.fire, .8, 1) +
      fixings([[-28, 2], [28, 2]]) + place(-16, 1, rect(0, 0, 32, 1.4, c.pearl)) +
      bloom(0, 1, 141, 18, true, .58)) +
    line([[67, 66, 139], [322, 66, 139], [322, 322, 139]], c.pearl, 1.15))
}
