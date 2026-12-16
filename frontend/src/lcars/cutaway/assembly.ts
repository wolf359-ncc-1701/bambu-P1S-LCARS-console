import { block, camera, fixings, group, ink as c, line, on, path, place, rect, ref, repeat, solid, use, zone } from './drawing'
import { glass, lens, bloom } from './materials'
import { carriage, gantry } from './carriage'
import { bay, crown, plinth } from './chassis'
import { frontLifts, platform, rearLift } from './platform'
import { airField, rearFilter, sideBlower } from './air'

function hinge(z: number) {
  return block([3, -7, z], 31, 13, 36, ref('case'), c.night, c.rim, c.mid) +
    on('front', [3, -7, z + 36], rect(2, 0, 7, 36, ref('steel'), c.edge, .8, 1.5) +
      rect(3, 12, 6, 12, ref('cut')) + rect(12, 4, 14, 28, c.night, c.rim, .8, 1.5) +
      fixings([[19, 11], [19, 25]]))
}
function threshold() {
  let jambs = ''
  for (const x of [0, 370]) {
    jambs += block([x, 0, 54], 19, 26, 357, ref('cut'), c.night, c.rim, c.mid, 1.4) +
      on('front', [x, 0, 411],
        rect(4, 8, 10, 339, c.black, c.edge, .8, 2) +
        repeat(5, i => place(9, 17 + i * 76, use('screw'))) +
        repeat(4, i => rect(7, 25 + i * 76, 4, 54, c.rim))) +
      line([[x + 18, 0, 61], [x + 18, 0, 402]], c.ice, .93)
  }
  return zone('jamb', jambs +
    on('side', [389, 0, 411], rect(4, 4, 15, 348, ref('case'), c.fine, 1.2, 3) +
      rect(7, 97, 9, 126, ref('stripes')) +
      repeat(6, i => use('screw', 11, 12 + i * 66))) +
    block([0, 0, 54], 389, 21, 9, ref('truss'), c.night, c.rim, c.mid) +
    line([[0, 0, 63], [389, 0, 63], [389, 389, 63]], c.mid, 1.1) +
    on('side', [389, 22, 81],
      path('M0 0H70L88 12H280L297 0H355V26H0Z', c.fine, 1.1, ref('case')) +
      rect(3, 4, 54, 12, ref('stripes')) + fixings([[67, 11], [173, 18], [324, 9]])))
}
function reflection() {
  const light = path('M-6 310L124 -10M253 362L394 25', c.ice, 1.4, 'none', 'opacity=".23"') +
    path('M-2 322L129 4M249 352L355 98', c.ice, .66, 'none', 'opacity=".13"') +
    solid('M-20 31L356 -4V298L-20 258Z', ref('window')) +
    group(rect(22, -58, 15, 434, ref('glint')) + rect(41, -58, 66, 461, ref('glint')),
      'transform="translate(82 0) skewX(-22)"') +
    // The broad reflected source and its narrower return sit on different coats.
    solid('M-10 139L102 -9H160L-8 249ZM236 368L358 91V209L296 362Z', ref('glint')) +
    rect(5, 6, 349, 334, ref('fresnel'))
  return lens(group(light, 'clip-path="url(#p1-door-mask)"'))
}
function glazing() {
  // The right-hand skin is cut away. Keep the door and roof on separate planes.
  return zone('door', glass(
    on('front', [14, -1, 410],
      path('M140 0H0V345H359V0H280', c.fine, 1.4, ref('glass')) +
      path('M140 5H4V340H355V5H280', c.edge, .92) +
      path('M5 44V5H70M259 340H354V288', c.ice, 1.1) +
      reflection() +
      lens(path('M4 199V86M355 282V322', c.core, 1.6, 'none', 'opacity=".83"') +
        bloom(44, 12, 60, 24, false, .69) + bloom(349, 323, 14, 48, false, .9))) +
    hinge(325) + hinge(100) +
    block([343, -14, 209], 33, 14, 57, ref('cut'), c.edge, c.fine, c.ice) +
    on('front', [343, -14, 266], rect(4, 3, 25, 51, ref('carbon'), c.mid, .86, 2) +
      rect(7, 8, 6, 40, c.black, c.edge, .8) + rect(8, 9, 2, 38, c.ice) +
      path('M18 25H24M18 29H24M18 33H24', c.mid, .9))))
}

export function assembly() {
  const bounce = lens(on('front', [0, 102, 408],
    rect(-35, 3, 271, 300, ref('haze')) +
    rect(164, 104, 265, 227, ref('haze')) +
    bloom(65, 15, 124, 61, false, .6)))
  return group(plinth() + bay() + rearFilter() + zone('rear', rearLift()) + bounce +
    sideBlower() + zone('bridge', gantry()) + carriage() +
    platform() + zone('pillars', frontLifts()) + airField() +
    threshold() + glazing() + crown(), `class="p1-craft" transform="${camera()}" stroke-linejoin="round" stroke-linecap="round"`)
}
