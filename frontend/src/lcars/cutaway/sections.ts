import type { CutawayId } from '../cutawayTelemetry'
import { fixings, group, ink as c, path, place, rect, ref, repeat, ring, solid, spin, type XY } from './drawing'
import { bloom, lens } from './materials'
import { throat } from './carriage'
import { impeller } from './air'

/* Enlargements describe a function. They deliberately share no unit scale.
 * Offsets are relative to each section centre, in the order of its three captions.
 * Both the margin miniature and the full plate instance the same SVG definition. */
export interface Section {
  paint: () => string
  marks: [XY, XY, XY]
}
const datum = (d: string) => path(d, c.fine, .8, 'none', 'stroke-dasharray="9 4 2 4"')
const arrow = (d: string, x: number, y: number, angle: number) =>
  path(d, c.mid, 1.2, 'none', 'stroke-dasharray="5 3"') +
  group(solid('M0 0L-8 -3L-7 0L-8 3Z', c.ice), `transform="translate(${x} ${y}) rotate(${angle})"`)

function nozzle() {
  const clamp = path('M-105 -49H-79V-75H-25V-32L-42 -18H-76L-86 -29H-105Z', c.fine, 1.1, ref('case')) +
    path('M-105 -42H-60L-51 -52H-23V-30H-44L-50 -24H-75L-88 -34H-105Z', c.mid, .9, ref('stripes')) +
    rect(-123, -50, 63, 12, ref('carbon'), c.mid, .85, 1) + rect(-122, -48, 13, 8, c.edge) +
    fixings([[-71, -64], [-36, -65]]) +
    repeat(5, i => rect(-60 + i * 4.8, -73, 2, 10, c.night))
  return datum('M0 -103V102M-140 -44H143') +
    clamp + group(clamp, 'transform="scale(-1 1)"') +
    rect(-17, -91, 34, 17, ref('steel'), c.mid, 1, 2) +
    place(0, 85, throat(), 2.15) +
    // Thermistor and heater leads terminate separately in the block.
    path('M25 36H63Q75 36 75 24V-6Q75 -14 84 -14H119M24 47H92Q99 47 99 40V11H119', c.void, 7) +
    path('M25 36H63Q75 36 75 24V-6Q75 -14 84 -14H119', c.fire, 2.8) +
    path('M24 47H92Q99 47 99 40V11H119', c.ice, 1.7) +
    rect(110, -22, 26, 15, ref('case'), c.fire, 1, 2) + rect(110, 4, 26, 15, ref('case'), c.mid, 1, 2) +
    repeat(2, i => rect(115, -18 + i * 26, 11, 7, ref('stripes'))) +
    path('M-4 -97V-70M4 -97V-70M-3 37V63L0 83L3 63V37', c.pearl, 1.4) +
    path('M0 -99V84', c.fire, 2.2) +
    path('M-42 23H-73L-93 46H-130M-42 57H-60L-90 76H-122', c.edge, 1) +
    rect(-129, 43, 16, 5, c.rust) + rect(-122, 73, 10, 5, c.fine) +
    bloom(0, 62, 101, 53, true, .91) + lens(path('M-13 67L-3 85H3L13 67', c.pearl, 1.7))
}

function bed() {
  const mount =
    rect(-5, 0, 10, 67, ref('steel'), c.mid, .75) +
    repeat(5, i => path(`M-13 ${21 + i * 6}l26 -4`, c.ice, 2)) +
    rect(-23, 45, 46, 10, ref('carbon'), c.mid, .8, 2) + rect(-9, 55, 18, 7, ref('cut'), c.fine, 1) +
    repeat(9, i => rect(-19 + i * 4.5, 47, 1.5, 6, c.fine))
  return datum('M-163 -15H163M-98 -94V94M94 -94V94') +
    place(-98, 5, mount) + place(94, 5, mount) +
    path('M-151 21H-135V33H134V21H150V47H-150Z', c.fine, 1, ref('stripes')) +
    rect(-147, -6, 294, 20, ref('truss'), c.ice, 1, 2) +
    repeat(9, i => rect(-138 + i * 31, -2, 25, 11, c.night, c.fine, .9, 2)) +
    rect(-146, -30, 292, 17, '#361f20', c.fire, 1.3) +
    repeat(19, i => place(-136 + i * 15, -21, ring(5, ref('dryer'), c.pearl, .86) + ring(2, c.rust))) +
    rect(-146, -48, 292, 12, ref('case'), c.mid, 1, 1) +
    repeat(15, i => rect(-142 + i * 19, -46, 16, 8, i % 2 ? c.rim : c.shell)) +
    path('M-155 -70H151V-61H-149L-155 -65Z', c.ice, 1.2, ref('carbon')) +
    repeat(49, i => rect(-148 + i * 6, -72, 3, 2, c.fine)) +
    path('M-151 -52V-61M150 -33V-42M-151 -9V-19', c.mid, 1.1) +
    bloom(14, -18, 165, 29, true, .92) +
    lens(path('M-149 -71H144M-140 -29H131', c.pearl, .96))
}

function part() {
  const trunk = path('M-108 -75H-56V-63L-74 -30V23L-36 66L-40 78L-87 54L-112 11Z', c.mid, 1.3, ref('case')) +
    path('M-99 -59H-80L-91 -21V8L-76 32L-41 68L-83 47L-103 12Z', c.fine, 1.2, c.void) +
    arrow('M-96 -45V8L-80 39L-20 81', -20, 81, 35) +
    path('M-109 -70H-70L-75 -63H-109Z', c.ice, .8, ref('stripes')) + fixings([[-103, -65], [-105, 4]])
  return datum('M-155 -16H155M0 -96V99') + trunk + group(trunk, 'transform="scale(-1 1)"') +
    place(0, 78, throat(), 1.31) +
    path('M-73 -76H70L82 -64V9L62 39H-58L-82 17V-64Z', c.ice, 1.36, ref('truss')) +
    path('M-73 -76L-80 -64V5L-65 22L-63 -45L-41 -76Z', c.fine, .8, ref('stripes')) +
    fixings([[-68, -60], [69, -60], [-60, 25], [60, 25]]) +
    place(0, -18, impeller(58) + ring(59, 'none', c.ice, .9)) +
    repeat(4, i => rect(64, -40 + i * 8, 12, 4, c.edge)) +
    path('M-15 86H15', c.pearl, 2) + bloom(0, 77, 39, 23, true, .8)
}

function aux() {
  return datum('M-157 27H154M-56 -99V100') +
    path('M-132 -77H132V-41H-5L13 10Q24 88 -55 88Q-131 88 -131 18Z', c.ice, 1.4, ref('case')) +
    path('M-111 -46H-94V-10L-105 9L-108 39H-116V-13ZM-5 -42H-50L-13 -17L2 7Z', c.mid, .9, ref('stripes')) +
    rect(-136, -86, 275, 37, ref('truss'), c.mid, 1.15, 3) +
    rect(-129, -78, 261, 21, c.void, c.ice, 1.15, 3) +
    repeat(11, i => rect(-116 + i * 23, -77, 2.5, 19, c.edge)) +
    place(-55, 21, impeller(57)) +
    path('M-115 33Q-103 82 -57 82Q-2 83 6 30Q10 -5 -26 -34L-68 -56', c.mid, 1.7) +
    arrow('M-95 54Q-134 -10 -85 -35L-53 -60', -53, -60, -38) +
    repeat(3, i => place(30 + i * 33, -56, arrow('M0 0Q0 22 27 33', 27, 33, 22))) +
    fixings([[-124, -53], [126, -53], [-117, 57], [-6, 69]]) + bloom(75, -60, 89, 33, false, .77)
}

function exhaust() {
  const side = path('M-124 -61H-115V-71H-54V-59H-45V-79H58V-69H117V-57H126', c.mid, 1.4) +
    rect(-113, -68, 55, 11, ref('stripes'), c.edge, .9) +
    rect(-39, -76, 88, 11, ref('cut'), c.mid, .85)
  return datum('M-163 0H163') + side + group(side, 'transform="scale(1 -1)"') +
    rect(-106, -55, 44, 110, c.night, c.fine, 1.2) +
    repeat(10, i => repeat(4, j => place(-101 + j * 10.2, -48 + i * 10.4,
      ring(3.7, c.shell, i % 2 ? c.fine : c.edge, .8)))) +
    rect(-44, -62, 116, 124, c.black, c.mid, 1, 6) +
    place(14, 0, impeller(54, true) + spin(4, rect(-1, -54, 2, 36, c.edge), 23)) +
    fixings([[-37, -55], [65, -55], [-37, 55], [65, 55]]) +
    repeat(10, i => path(`M91 ${-53 + i * 12}l26 -6`, c.ice, 2.3)) +
    repeat(3, i => place(0, -37 + i * 37,
      arrow('M-157 0H-117', -117, 0, 0) + arrow('M119 0H154', 154, 0, 0))) +
    bloom(115, 1, 40, 71, false, .66)
}

function chamber() {
  // Section through the air volume. No invented fixed thermistor or local temperature map.
  return rect(-103, -88, 206, 177, 'none', c.mid, 2, 4) +
    rect(-97, -80, 194, 159, ref('bay'), c.edge, 1) +
    rect(-87, -68, 174, 126, 'none', c.fine, .8, 2) +
    rect(-106, -91, 212, 13, ref('cut'), c.mid, 1.5, 2) +
    rect(-113, 70, 226, 17, ref('stripes'), c.fine, .85, 1.5) +
    rect(-76, 41, 152, 9, ref('carbon'), c.fire, 1.5) +
    rect(-69, 51, 138, 6, c.rust, c.pearl, .8) +
    place(-86, -19, impeller(15)) + place(82, -49, impeller(17, true)) +
    repeat(4, i => place(-48 + i * 32, 0,
      arrow('M0 30C-20 7 15 -12 0 -31', 0, -31, -120))) +
    path('M-32 -17V-27H-20M22 -27H32V-17M32 7V19H22M-20 19H-32V7', c.ice, 1.33) +
    bloom(0, -9, 96, 68, false, .56) + bloom(0, 51, 102, 27, true, .6) +
    arrow('M107 -53H141', 141, -53, 0)
}

export const sections: Record<CutawayId, Section> = {
  part: { paint: part, marks: [[-49, -34], [80, -5], [20, 81]] },
  aux: { paint: aux, marks: [[-82, -68], [103, -35], [-35, 39]] },
  bed: { paint: bed, marks: [[-80, -67], [72, -21], [96, 47]] },
  nozzle: { paint: nozzle, marks: [[-22, -25], [15, 39], [0, 85]] },
  exhaust: { paint: exhaust, marks: [[-88, -30], [36, -22], [108, 34]] },
  chamber: { paint: chamber, marks: [[-2, -12], [81, -48], [46, 45]] },
}
