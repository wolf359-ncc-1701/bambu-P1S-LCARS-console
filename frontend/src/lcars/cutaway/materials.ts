import { group, ink as c, path, rect, ring, solid, spin } from './drawing'

type Stop = [number, string, number?]
function ramp(name: string, axis: 'x' | 'y' | 'oblique' | 'spot', stops: Stop[]) {
  const tag = axis === 'spot' ? 'radialGradient' : 'linearGradient'
  const end = axis === 'spot' ? '' : `x2="${axis === 'y' ? 0 : 1}" y2="${axis === 'x' ? 0 : 1}"`
  return `<${tag} id="p1-${name}" ${end}>` +
    stops.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('') +
    `</${tag}>`
}

export const lens = (paint: string) => group(paint, 'class="p1-optical"')
export const glass = (paint: string) => group(paint, 'class="p1-glass"')
/** Local falloff, deliberately isolated from type, hairlines and input bounds. */
export const bloom = (x: number, y: number, rx: number, ry: number, warm = false, alpha = 1) =>
  group(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#p1-${warm ? 'heat' : 'light'})" opacity="${alpha}"/>`,
    warm ? 'class="p1-optical p1-warm"' : 'class="p1-optical"')

export function materials() {
  return [
    ramp('case', 'oblique', [[0, '#215676'], [.18, '#0c304a'], [.72, '#031421'], [1, '#135275']]),
    ramp('truss', 'y', [[0, '#447da0'], [.07, '#234e6c'], [.21, '#113953'], [.68, '#072235'], [.92, '#0b3047'], [1, '#215570']]),
    ramp('cut', 'x', [[0, '#2e6987'], [.22, '#163e57'], [.58, '#061c30'], [.94, '#0c3a56'], [1, '#5d8da1']]),
    ramp('bay', 'spot', [[0, '#123c53'], [.56, '#062133'], [1, '#020b12']]),
    ramp('steel', 'x', [[0, c.night], [.17, '#327993'], [.36, '#8ad4ea'], [.43, '#d3faff'], [.48, '#5dabc8'], [.8, c.shadow], [1, c.fine]]),
    ramp('carbon', 'y', [[0, '#56a1bf'], [.16, '#174461'], [.28, '#568aab'], [.37, '#0b2b3c'], [.8, '#03131e'], [1, '#1b4967']]),
    ramp('ceramic', 'oblique', [[0, '#b9f3ff'], [.12, '#75c5da'], [.45, '#4784a5'], [.75, '#154669'], [1, '#2d6681']]),
    ramp('dryer', 'x', [[0, '#431a19'], [.19, '#d86546'], [.42, '#fff0c7'], [.54, '#f28852'], [.9, '#883629'], [1, '#f4a077']]),
    ramp('plate', 'oblique', [[0, '#19334a'], [.22, '#235675'], [.47, '#1b475f'], [.82, '#151f31'], [1, '#354052']]),
    ramp('glass', 'oblique', [[0, '#a8eeff', .28], [.146, '#84cbf0', .06], [.148, '#cafaff', .13],
      [.29, '#266ea5', .04], [.68, '#0e3956', .08], [.84, '#5091b1', .025], [1, '#75d8ff', .2]]),
    ramp('glint', 'x', [[0, c.core, 0], [.18, '#b9efff', .17], [.6, '#3c85ad', .05], [1, '#8ae5ff', 0]]),
    ramp('light', 'spot', [[0, '#bfffff', .56], [.22, '#4cdaff', .34], [.52, '#3bc7fa', .12], [1, '#00baff', 0]]),
    ramp('heat', 'spot', [[0, '#ffe5a4', .88], [.16, '#ffa76e', .49], [.47, '#ff7248', .2], [1, '#ff4924', 0]]),
    ramp('fresnel', 'x', [[0, c.ice, .4], [.01, '#8deaff', .15], [.028, '#4ba1c3', .02], [.83, '#060f24', 0], [.976, '#409ac5', .13], [1, '#a7edff', .39]]),
    ramp('window', 'oblique', [[0, '#beefff', 0], [.18, '#4eb1e7', .08], [.32, c.core, .21], [.326, '#d2faff', .08], [.36, c.core, .14], [.44, '#8edfff', .03], [.93, '#81d8ff', 0]]),
    ramp('haze', 'spot', [[0, '#7cebff', .42], [.27, '#57d0fe', .28], [.49, '#1d82b0', .16], [.75, '#0d5b80', .08], [1, '#0a4164', 0]]),
    ramp('space', 'spot', [[0, '#093243', .8], [.64, '#082833', .36], [1, '#032536', 0]]),
    `<clipPath id="p1-door-mask"><rect x="5" y="6" width="349" height="333" rx="2"/></clipPath>`,
    `<pattern id="p1-stripes" width="5" height="5" patternUnits="userSpaceOnUse">${rect(0, 0, 5, 5, c.shadow)}${path('M-1 1L1 -1M0 5L5 0M4 6L6 4', c.mid, .85)}</pattern>`,
    `<pattern id="p1-weave" width="6" height="6" patternUnits="userSpaceOnUse">${rect(0, 0, 6, 6, c.black)}${path('M0 0L6 6M0 6L6 0', c.edge, .65)}</pattern>`,
    group(ring(2.65, c.black, c.fine, .62) + ring(1.65, c.edge) +
      solid('M-1.2 .5L-.9 -.82L.32 -1.28L1.2 -.52L.95 .88L-.2 1.24Z', c.black), 'id="p1-screw"'),
    group(ring(11, c.black, c.ice, .85) + ring(8, 'none', c.edge, 2.5) +
      spin(8, rect(-.58, -9.3, 1.16, 2.6, c.ice)) + ring(6, c.rim, c.fine, .8) + ring(3.5, c.void), 'id="p1-race"'),
    group(path('M-3.7 -.8L3.7 -2.4M-3.7 1.5L3.7 -.1', c.shadow, .86), 'id="p1-thread"'),
    group(rect(-1, -7.1, 14.8, 14.2, c.black, c.fine, .7, 2) +
      rect(2, -5, 8, 10, c.rim, c.edge, .7, 1) + ring(1.6, c.black, c.ice, .6) +
      path('M1 -6H11M2 5H10', c.mid, .8), 'id="p1-link"'),
  ].join('')
}
