import { block, fixings, group, ink as c, label, line, on, path, place, rect, ref, repeat, ring, solid, use, zone } from './drawing'
import { bloom, glass, lens } from './materials'

function foot(x: number, y: number) {
  return block([x, y, 3], 44, 45, 19, ref('carbon'), c.night, c.rim) +
    on('front', [x, y, 19], rect(2, 6, 40, 4, c.void) + rect(6, 11, 32, 2, c.rim))
}

/** Fixed bed of the enclosure. The drive return is exposed only inside the plinth. */
export function plinth() {
  const floor = on('top', [0, 389, 54],
    rect(0, 0, 389, 389, ref('case'), c.mid, 1.3) +
    path('M18 34H370V354H18ZM45 70V315H348V70Z', c.edge, 2, c.night, 'fill-rule="evenodd"') +
    path('M66 83H318L337 102V293L320 311H66L51 296V98Z', c.edge, 1, c.void) +
    path('M62 116V95H326V288H62ZM91 124V266H299V124Z', c.shell, 3) +
    repeat(4, i => place(102 + i * 56, 275, rect(0, 0, 40, 5, c.rim))) +
    fixings([[28, 56], [360, 221], [342, 347], [36, 231], [90, 343], [265, 343]]))
  return zone('base', foot(14, 322) + foot(330, 322) + foot(14, 17) + foot(330, 17) +
    block([0, 0, 20], 389, 389, 34, ref('truss'), ref('case'), c.shadow, c.fine, 1.5) + floor +
    on('front', [0, 0, 54],
      path('M7 7H119L129 16H186M259 17H376V4', c.edge, 1) +
      rect(49, 19, 293, 10, c.void, c.rim, 1, 2) +
      path('M55 22H332M55 27H332', c.edge, .84) +
      repeat(26, i => rect(58 + 10.7 * i, 22.6, 6, 3.1, c.rim)) +
      rect(140, 2, 111, 11, c.night, c.fine, .75, 2) +
      rect(151, 5, 77, 4, ref('stripes')) + fixings([[12, 19], [371, 19], [244, 7]])) +
    on('side', [389, 0, 54], rect(26, 5, 336, 22, c.black, c.fine, 1, 2) +
      repeat(3, i => place(36 + i * 145, 16, use('race'), .93)) +
      path('M36 8H326M36 24H326', c.mid, 1.25) +
      path('M41 11H323M41 21H323', c.fine, 2, 'none', 'stroke-dasharray="1.6 3.2"') +
      fixings([[12, 14], [349, 16], [378, 14]])) +
    lens(line([[0, 0, 54], [389, 0, 54], [389, 389, 54]], c.ice, 1.1)))
}

function rearSpine() {
  return on('front', [0, 378, 444],
    rect(1, 0, 386, 390, ref('bay'), c.edge, 1.4, 4) +
    rect(10, 9, 369, 368, 'none', c.rim, 1.8, 9) +
    // Deep relief pressed into the back wall; leave a clear channel for the rear Z guides.
    path('M21 281V163L48 136H136L151 151V276L130 298H38ZM236 240H357V351H251L236 332Z', c.rim, 2, c.black) +
    path('M28 274V168L53 143H131L143 155V272L126 289H42ZM242 248H350V344H257L242 330Z', c.shadow, 2) +
    rect(161, 29, 68, 342, ref('case'), c.rim, 1.75, 4) +
    rect(174, 48, 42, 303, c.void, c.edge, 1, 4) +
    repeat(9, i => rect(167, 86 + i * 30, 3, 16, c.edge)) +
    rect(17, 314, 139, 42, ref('case'), c.rim, 1.5, 5) +
    repeat(14, i => rect(24 + i * 9, 320, 4, 30, c.void, c.edge, .64, 2)) +
    path('M51 191H127M51 200H109M51 209H123M51 218H114M51 227H97', c.shadow, 2.2) +
    path('M253 262H314L340 288V306H294L272 284H253Z', c.rim, 1.3, ref('case')) +
    fixings([[17, 14], [371, 17], [141, 186], [142, 275], [40, 163], [360, 238], [330, 326], [259, 328], [18, 369], [366, 368]])) +
    // Waste chute and feedthrough. Only their visible mouths are sectioned.
    block([68, 337, 302], 73, 39, 57, ref('case'), c.night, c.edge, c.fine) +
    on('front', [68, 337, 360], path('M3 6H68V20L52 51H16L3 24Z', c.fine, 1.3, c.void) +
      rect(9, 11, 53, 9, ref('carbon'), c.edge, 1, 2) +
      path('M11 24H59L47 42H21Z', c.rim, 1.5, ref('truss')) + fixings([[5, 52], [67, 52]])) +
    on('front', [128, 365, 382], ring(14, c.black, c.edge, 1.2) + use('race')) +
    block([163, 337, 369], 64, 28, 19, ref('cut'), c.night, c.rim) +
    on('front', [163, 337, 388], rect(7, 4, 50, 10, c.black, c.fine, 1, 1) +
      rect(17, 7, 31, 4, ref('stripes')) + fixings([[4, 4], [59, 14]]))
}

function leftWall() {
  return on('side', [9, 0, 443],
    rect(0, 0, 378, 391, ref('case'), c.edge, 1.6, 4) +
    rect(24, 28, 329, 336, 'none', c.rim, 3, 12) +
    path('M64 335V96Q64 81 79 81H318V327H165L145 347H81Z', c.rim, 1.8, c.night) +
    path('M80 60H319M304 95V278L268 316H140M95 130V284L117 308', c.shell, 4) +
    repeat(5, i => rect(241 + i * 20, 339, 10, 13, c.void, c.edge, .8)) +
    rect(38, 57, 9, 272, c.void, c.rim, 1.3) + rect(43, 78, 2, 101, c.mid) +
    fixings([[16, 19], [15, 374], [90, 91], [154, 90], [254, 90], [347, 373], [344, 15]])) +
    // Interior light and camera on the left jamb.
    block([14, 34, 336], 14, 43, 25, c.shadow, c.night, c.rim, c.edge) +
    on('side', [28.1, 57, 348], ring(10, c.void, c.fine, 1) + ring(6, ref('case'), c.mid, .95) +
      ring(3, c.ice) + bloom(0, 0, 16, 11)) +
    on('side', [18, 98, 371], rect(0, 0, 184, 8, ref('case'), c.mid, .8, 1) +
      rect(6, 2, 172, 3, c.ice) + bloom(95, 2, 148, 34, false, .89))
}

export function bay() {
  return zone('rear', rearSpine() + leftWall() +
    block([0, 367, 423], 389, 22, 35, ref('case'), c.night, c.shell) +
    block([368, 354, 54], 21, 35, 394, ref('cut'), c.night, c.edge, c.fine, 1.4) +
    on('side', [389, 354, 448], rect(5, 16, 17, 360, c.void, c.rim, 1.5, 3) +
      repeat(5, i => rect(9, 31 + i * 72, 7, 44, ref('stripes'))) +
      path('M29 0V389', c.mid, 1)) +
    on('front', [368, 354, 448], rect(6, 14, 8, 368, c.night, c.edge, .86, 2) +
      repeat(7, i => use('screw', 10, 17 + i * 59))))
}

function controlPanel() {
  return block([24, -18, 401], 127, 26, 45, ref('case'), c.shadow, c.rim, c.mid, 1.2) +
    on('front', [24, -19, 446],
      rect(0, 0, 127, 45, ref('carbon'), c.mid, 1.35, 4) +
      rect(6, 6, 72, 33, c.void, c.fine, .7, 1.8) +
      rect(11, 10, 62, 25, '#11304a', c.mid, .55, 1) +
      path('M16 16H53M16 20H39M16 26H35M16 30H48M58 16H67M58 30H67', c.mid, 1.15) +
      rect(41, 23, 26, 3, c.edge) + rect(41, 23, 15, 3, c.ice) +
      place(103, 22, ring(16.5, ref('steel'), c.edge, .8) + ring(15, c.black, c.ice, .8) +
        ring(7.4, ref('truss'), c.mid, .68) + ring(3.1, c.fine) +
        repeat(4, i => group(solid('M-3 -10L0 -13L3 -10Z', c.ice), `transform="rotate(${90 * i})"`))) +
      lens(path('M4 3H123M11 8H52', c.ice, .82)) + bloom(35, 23, 55, 29, false, .53))
}

export function crown() {
  // The near header would hide the part blower at this viewing angle.
  // Cut it between two web sections, leaving its continuation in phantom.
  return zone('crown',
    block([0, 15, 421], 19, 353, 37, c.edge, ref('truss'), c.rim) +
    block([365, 15, 423], 24, 352, 35, c.edge, ref('case'), c.shell) +
    block([0, 0, 411], 157, 20, 47, ref('truss'), ref('stripes'), c.shell, c.mid, 1.55) +
    block([294, 0, 411], 95, 20, 47, ref('truss'), c.night, c.shell, c.mid, 1.55) +
    on('side', [389, 0, 458],
      rect(30, 7, 331, 21, c.black, c.fine, 1.1, 2) +
      repeat(18, i => rect(40 + i * 17.5, 12, 9, 12, c.shadow, c.edge, .65, 1)) +
      path('M13 2H379M30 32H334', c.mid, 1) + fixings([[13, 15], [375, 15]])) +
    on('top', [0, 389, 458],
      path('M1 1H388V388H1ZM21 21V367H366V21Z', c.mid, 1.3, ref('case'), 'fill-rule="evenodd"') +
      rect(14, 14, 359, 360, 'none', c.fine, 1.25, 6) +
      glass(rect(21, 21, 345, 346, ref('glass'), c.mid, 1.1, 8) +
        lens(rect(22, 23, 343, 342, ref('window')) + bloom(119, 32, 103, 52, false, .67) +
          path('M31 29H188M72 360H332', c.ice, 1.68)) +
        lens(solid('M25 40L38 24H124L28 243ZM117 364L265 24H286L138 364ZM292 364L362 208V249L311 364Z', ref('glint'))) +
        path('M22 146V35Q22 22 39 22H173M366 126V351Q366 366 348 366H272', c.ice, 2)) +
      path('M1 1H388V388H1Z', c.mid, 1.3) + fixings([[8, 31], [380, 36], [380, 360], [8, 360]])) +
    on('front', [0, 0, 458],
      rect(7, 4, 144, 37, 'none', c.edge, 1, 3) +
      path('M158 45H293M172 4H270', c.fine, .67, 'none', 'stroke-dasharray="5 4" opacity=".6"') +
      rect(294, 0, 5, 47, ref('stripes'), c.ice, .6) +
      path('M158 46V2M293 46V2', c.fire, 1.6) +
      rect(301, 10, 70, 24, c.void, c.fine, .85, 2) +
      label(363, 30, 'P1S', 20, c.ice, 'end', 'font-weight="600" letter-spacing="1.6"') +
      fixings([[13, 11], [13, 35], [378, 11], [378, 35]])) +
    lens(line([[0, 0, 458], [389, 0, 458], [389, 389, 458]], c.ice, 1.2)) + controlPanel())
}
