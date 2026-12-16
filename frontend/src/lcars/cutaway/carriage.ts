import { block, fixings, group, ink as c, line, n, on, path, place, project, rect, ref, repeat, ring, solid, use, zone } from './drawing'
import { bloom, lens } from './materials'
import { impeller } from './air'
import { probes } from './anchors'

const X = probes.part[0], Y = 170

function pulley(x: number, y: number) {
  return block([x - 14, y - 13, 378], 28, 26, 34, ref('cut'), ref('truss'), c.night) +
    on('front', [x, y - 13.2, 408], rect(-9, 0, 18, 21, c.void) + rect(-7, 0, 14, 20, ref('steel')) +
      rect(-9, 3, 18, 5, c.black) + rect(-9, 13, 18, 5, c.black)) +
    on('top', [x, y, 414], use('race'))
}
function endBlock(x: number) {
  return block([x - 13, Y - 19, 362], 26, 41, 56, ref('truss'), ref('case'), c.edge, c.mid) +
    on('front', [x, Y - 19.1, 390],
      rect(-10, -24, 20, 48, ref('cut'), c.edge, .7, 2) +
      repeat(2, i => place(0, -13 + i * 26, use('race'), .81)) +
      fixings([[-8, -23], [8, 23]])) +
    on('top', [x, Y, 419], rect(-8, -13, 16, 29, c.night) + fixings([[0, -9], [0, 10]]))
}

function cableChain() {
  // Short rigid links turn together only through the bend, behind the hose.
  const [a, b] = project([X + 23, Y + 24, 417])
  const [x, y] = project([357, 348, 411])
  const d = `M${n(a)} ${n(b)}C${n(a + 68)} ${n(b - 100)} ${n(x - 35)} ${n(y + 62)} ${n(x)} ${n(y)}`
  const point = (t: number) => {
    const s = 1 - t
    return [s ** 3 * a + 3 * s ** 2 * t * (a + 68) + 3 * s * t ** 2 * (x - 35) + t ** 3 * x,
      s ** 3 * b + 3 * s ** 2 * t * (b - 100) + 3 * s * t ** 2 * (y + 62) + t ** 3 * y]
  }
  let segments = ''
  for (let i = 0; i < 17; i++) {
    const [u, v] = point(i / 17), [q, r] = point((i + 1) / 17)
    segments += group(use('link'), `transform="translate(${n(u)} ${n(v)}) rotate(${n(Math.atan2(r - v, q - u) * 180 / Math.PI)}) scale(${n(Math.hypot(q - u, r - v) / 13)} 1)"`)
  }
  return path(d, c.black, 16) + segments
}

export function gantry() {
  let rails = ''
  for (const x of [34, 355]) {
    rails += block([x - 11, 39, 381], 22, 300, 20) +
      on('side', [x + 13, 40, 400],
        rect(0, 0, 305, 9, ref('carbon'), c.edge, 1) + rect(0, 2, 305, 1.6, c.mid) +
        rect(0, 13, 305, 6, c.black, c.fine, .85)) +
      pulley(x, 41) + pulley(x, 338)
  }
  for (const z of [377, 403]) {
    rails += on('front', [42, Y, z],
      rect(0, -5.5, 309, 11, ref('carbon'), c.fine, .9, 2) +
      path('M4 -2.5H302M0 4H310', c.mid, .74) + rect(0, -4, 308, 4, ref('glint')) +
      repeat(2, i => rect(3 + i * 287, -6, 14, 12, ref('cut'), c.fine, .65, 1)))
  }
  // Two return runs. Show the tooth pitch on the near spans only.
  rails += on('front', [42, Y + 2, 392],
    repeat(2, i => place(0, i * 9 - 5,
      rect(0, 0, 309, 5, c.black, c.edge, .7) +
      path('M1 2H308', c.fine, 1.6, 'none', 'stroke-dasharray="1 3"')))) +
    endBlock(35) + endBlock(354) + cableChain()
  return rails
}

function feeder() {
  const [u, v] = project([X, 138, 430]), [x, y] = project([128, 366, 382])
  const hose = `M${n(x)} ${n(y)}C${n(x - 82)} ${n(y - 96)} ${n(u)} ${n(v - 36)} ${n(u)} ${n(v - 6)}V${n(v + 6)}`
  return path(hose, c.void, 10.5) + path(hose, c.fine, 7.2) +
    path(hose, c.night, 5.4) + path(hose, c.ice, 2.5) + path(hose, c.fire, 1) +
    on('front', [X, 138, 430],
      rect(-7, -7, 14, 8, ref('steel'), c.night, .8, 1) + rect(-9, 0, 18, 6, ref('cut'), c.fine, .8))
}

/** Reused in the enlarged longitudinal section. Origin at the nozzle tip. */
export function throat() {
  return rect(-6, -75, 12, 51, ref('steel'), c.fine, .7) +
    repeat(8, i => rect(-13, -69 + i * 4.6, 26, 2.7, ref('cut'), c.mid, .66, .65)) +
    rect(-7, -34, 14, 12, ref('dryer'), c.fire, .65, .8) +
    path('M-12 -27H11L14 -23V-12L10 -8H-9L-13 -12Z', c.fire, .9, ref('case')) +
    rect(-10, -24, 19, 13, ref('dryer'), c.pearl, .62, 1.35) +
    path('M-6 -11H6V-7L1.5 0H-1.5L-6 -7Z', c.pearl, .85, ref('dryer')) +
    path('M0 -75V-5', c.void, 3) + path('M0 -75V-1', c.fire, 1.1) +
    path('M-11 -21H-6V-14H-12M6 -20H14', c.ice, .75)
}

export function carriage() {
  const [x, y, z] = probes.part
  const outline = 'M-34 -26Q-34 -32 -27 -32H25Q34 -32 34 -24V22L27 33H-20L-34 23Z'
  const motor = block([X - 33, 140, 358], 67, 51, 68, ref('cut'), ref('case'), c.edge, c.mid) +
    on('side', [X + 33, 140, 423],
      rect(3, 2, 43, 53, ref('truss'), c.edge, 1, 3) +
      repeat(2, i => place(29, 17 + i * 25, use('race'), .85)) +
      fixings([[9, 7], [9, 51], [42, 7]])) +
    on('top', [X, 174, 426], rect(-26, -10, 50, 25, c.night, c.fine, 1, 2) +
      rect(-18, -5, 36, 15, ref('stripes')) + fixings([[-24, -7], [22, 12]])) + feeder()

  const hotEnd = on('front', probes.nozzle,
    path('M8 -68H18Q28 -68 26 -53V-30Q26 -20 12 -19', c.void, 5) +
    path('M8 -68H18Q28 -68 26 -53V-30Q26 -20 12 -19', c.fire, 1.2) +
    throat() + bloom(0, -10, 48, 47, true) + path('M-2 0H2', c.core, 1.75))

  const shell =
    on('side', [x + 34, y, z + 27], rect(0, 0, 37, 50, ref('truss'), c.ice, 1, 3) +
      repeat(5, i => rect(6 + 5 * i, 7, 2.6, 27, c.black, c.fine, .58, 1)) +
      path('M4 45H33', c.ice, 1.4)) +
    on('top', [x, y + 32, z + 32], rect(-32, 0, 64, 32, ref('ceramic'), c.ice, .95, 4) +
      rect(-9, 0, 18, 10, c.night, c.fine, .85) + fixings([[-26, 7], [26, 7]])) +
    // Two lower ducts bracket the throat instead of obscuring its tip.
    on('front', [x, y + 5, z],
      path('M-33 17L-28 48L-13 60L-10 52L-17 34V22ZM34 16L27 48L13 60L9 53L18 36V17Z', c.mid, 1.4, ref('cut')) +
      path('M-27 27L-21 45L-13 55M28 26L21 45L13 55', c.ice, .9) +
      group(path('M-14 59L-4 72M13 59L5 72', c.mid, 1.3), 'class="p1-flow" data-stream="part" stroke-dasharray="3 2"')) +
    on('front', probes.part,
      path('M-29 -25H-47V-12L-39 -9V20L-32 26H-26Z', c.mid, 1.2, ref('cut')) +
      rect(-48, -27, 7, 9, c.edge, c.ice, 1, 1) + use('screw', -36, 13) +
      path(outline, c.ice, 1.6, ref('ceramic')) +
      lens(path('M-33 10V-24Q-33 -31 -25 -31H18', c.core, 1.55)) +
      ring(25, c.void, c.ice, 1.4) + impeller(22.3) +
      path('M-28 -21H-19M19 22H26M23 17H29', c.black, 1.8) +
      solid('M-22 22H-16L-11 27H-17Z', c.fire) +
      bloom(-14, -22, 47, 18, false, .8)) +
    line([[x + 32, y + 3, z - 20], [x + 32, y + 3, z + 20], [x + 32, y + 30, z + 27]], c.ice, .92)
  return zone('carriage', motor) + zone('nozzle', hotEnd) + zone('part', shell)
}
