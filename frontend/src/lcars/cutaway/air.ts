import { block, fixings, group, ink as c, line, on, path, place, rect, ref, repeat, ring, solid, spin, use, zone } from './drawing'
import { bloom } from './materials'
import { probes } from './anchors'

/** Inlet end view. Radial blowers and axial exhaust have different impellers. */
export function impeller(r: number, axial = false) {
  const blades = axial
    ? spin(7, path('M-10 -9Q-20 -27 -7 -38Q6 -41 17 -34Q-1 -23 4 -12Z', c.mid, .62, ref('case')))
    : spin(28, path('M-3 -26Q-.7 -36 3 -38L6 -37Q1 -34 1 -26Z', c.fine, .6, c.rim))
  return place(0, 0, ring(43, c.night, c.mid, 1.15) + ring(40, c.void, c.edge, 1.5) + blades +
    (axial ? '' : ring(25, c.black, c.mid, 1.2) +
      spin(5, path('M-6 -13L-4 -24L4 -24L1 -12', c.edge, .8, ref('case')))) +
    ring(15, ref('truss'), c.fine, 1) + ring(10, c.black, c.edge, 1) +
    ring(6, ref('steel'), c.ice, .8) + ring(2.8, c.night) +
    path('M-39 -18A43 43 0 0 1 15 -40', c.ice, 1.75), r / 43)
}

export function sideBlower() {
  const [x, y, z] = probes.aux
  const skin = 'M-84 -112H86V-83L66 -17V11Q64 55 20 62H-25Q-67 53 -67 10V-49L-84 -82Z'
  const duct = 'M-71 -75H61L50 -18Q44 -45 23 -49L-40 -54L-50 -5Z'
  return zone('aux',
    block([20, y - 84, z + 82], 28, 170, 30, c.rim, c.shadow, c.rim) +
    on('side', [x - 18, y, z], path(skin, c.fine, 1.6, ref('cut'))) +
    on('side', probes.aux,
      path(skin, c.mid, 2, ref('case')) + path(duct, c.fine, 1.2, c.void) +
      path('M-60 -45L-47 -73H54L47 -52M-62 18L-54 44L-36 54H23L43 44L57 23', c.edge, 2) +
      rect(-84, -112, 170, 28, ref('truss'), c.mid, 1.4, 4) +
      rect(-77, -104, 155, 13, c.void, c.fine, 1.1, 2) +
      repeat(7, i => rect(-61 + i * 20, -103, 2.2, 11, c.edge)) +
      path('M-76 -103H77M-80 -85H75', c.ice, 1.3) +
      fixings([[-56, 12], [47, 35], [58, -54], [-74, -108], [76, -108]]) +
      impeller(51) + ring(43, 'none', c.edge, 1.4) +
      path('M-25 53Q0 60 19 53', c.ice, 1.6)) +
    // The outlet spans the top slot. The circular inlet is below it.
    group(repeat(4, i => line([[x, 148 + i * 37, z + 96], [x + 31, 148 + i * 37, z + 93],
      [x + 62, 148 + i * 37, z + 87]], c.mid, 1)), 'class="p1-flow" data-stream="aux" stroke-dasharray="5 4"') +
    line([[45, 185, 176], [45, 185, 167], [45, 332, 167], [45, 354, 185]], c.rim, 3) +
    line([[45, 185, 176], [45, 185, 167], [45, 332, 167], [45, 354, 185]], c.mid, .62))
}

export function rearFilter() {
  const [x, y, z] = probes.exhaust
  return zone('exhaust',
    // Back grille, fan mounting flange, then the clipped carbon cartridge.
    on('front', [x, 378, z], rect(-57, -58, 114, 116, c.void, c.fine, 1.5, 6) +
      repeat(13, i => rect(-46, -49 + i * 8, 92, 3, c.rim))) +
    block([x + 46, y, z - 49], 9, 31, 98, c.edge, ref('truss'), c.fine) +
    block([x - 55, y, z + 47], 110, 32, 7, c.rim, c.shadow, c.edge) +
    on('front', [x, y + 10, z],
      rect(-50, -50, 100, 100, ref('truss'), c.fine, 1, 6) +
      fixings([[-44, -44], [44, -44], [44, 44], [-44, 44]]) + impeller(43, true) +
      spin(4, path('M0 -14L16 -40', c.shadow, 5), 22) + ring(32, 'none', c.fine, .86) +
      ring(25, 'none', c.edge, .85) + ring(18, c.night, c.edge, 1) + use('race')) +
    on('front', probes.exhaust,
      path('M-53 -54H49V-41H-3L-23 -22V28L0 49H49V56H-53Z', c.fine, 1.3, ref('weave')) +
      repeat(8, i => rect(-51, -37 + i * 10, 25, 3, c.rim, c.fine, .4)) +
      rect(-56, -59, 111, 119, 'none', c.mid, 1.6, 3) + rect(-29, -62, 52, 7, ref('steel'), c.mid, .7, 2) +
      path('M-2 -41H45V47H-3', c.fine, .86, 'none', 'stroke-dasharray="4 3"') +
      solid('M-53 -55H-24L-32 -47H-53Z', c.mid) + bloom(-37, -46, 56, 27, false, .5)) +
    group(repeat(3, i => line([[x + 37, y, z - 22 + 16 * i], [x + 37, 404, z - 22 + 16 * i]], c.ice, 1.25)),
      'class="p1-flow" data-stream="exhaust" stroke-dasharray="5 4"'))
}

export function airField() {
  return zone('chamber', on('front', probes.chamber,
    bloom(0, 0, 90, 66, false, .32) +
    path('M-42 -18V-29H-26M25 -29H42V-17M42 17V29H25M-25 29H-42V17', c.mid, 1.3) +
    group(repeat(3, i => path(`M${-23 + i * 21} 17c12 -12 -10 -20 3 -34`, c.mid, 1.05)), 'stroke-dasharray="4 3"')))
}
