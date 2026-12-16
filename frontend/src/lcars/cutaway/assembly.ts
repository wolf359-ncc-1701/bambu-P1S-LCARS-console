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
function glazing() {
  // The right-hand skin is cut away. Keep the door and roof on separate planes.
  return zone('door', glass(
    on('front', [14, -1, 410],
      path('M140 0H0V345H359V0H280', c.fine, 1.4, ref('glass')) +
      path('M140 5H4V340H355V5H280', c.edge, .92) +
      path('M5 44V5H70M259 340H354V288', c.ice, 1.1) +
      lens(solid('M6 32L18 7H77L6 178ZM35 335L172 7H191L52 335ZM243 335L352 50V136L275 335Z', ref('glint')) +
        path('M33 333L167 8M318 320L348 241', c.ice, .92, 'none', 'opacity=".22"') +
        bloom(44, 12, 60, 24, false, .69) + bloom(349, 323, 14, 48, false, .9))) +
    hinge(325) + hinge(100) +
    block([343, -14, 209], 33, 14, 57, ref('cut'), c.edge, c.fine, c.ice) +
    on('front', [343, -14, 266], rect(4, 3, 25, 51, ref('carbon'), c.mid, .86, 2) +
      rect(7, 8, 6, 40, c.black, c.edge, .8) + rect(8, 9, 2, 38, c.ice) +
      path('M18 25H24M18 29H24M18 33H24', c.mid, .9))))
}

export function assembly() {
  return group(plinth() + bay() + rearFilter() + zone('rear', rearLift()) +
    sideBlower() + zone('bridge', gantry()) + carriage() +
    platform() + zone('pillars', frontLifts()) + airField() +
    threshold() + glazing() + crown(), `class="p1-craft" transform="${camera()}" stroke-linejoin="round" stroke-linecap="round"`)
}
