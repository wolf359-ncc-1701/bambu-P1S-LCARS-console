import { group, ink as c, label, n, path, place, rect, ref, repeat, solid } from './drawing'
import type { Layout, Box, DisplayAction } from './layout'
import type { Translator } from './lexicon'
import { lens } from './materials'

export const grey = { dim: '#262e40', rail: '#505971', lit: '#8994af', text: '#b5c0d4', bright: '#e0ebf9' }
const cyan = '#65ccf3'
export function grid({ w, mid }: Layout) {
  const around = Math.ceil((w / 2 - 400) / 64)
  const x = mid - around * 64
  let lines = '', hits = ''
  for (let j = 0; j < 15; j++) {
    const y = 101 + j * 64
    lines += `M${x} ${y}h${around * 128}`
    for (let i = -around + 1; i < around; i += 2) {
      const px = mid + i * 64
      hits += `M${px - 4} ${y}h8M${px} ${y - 4}v8`
    }
  }
  for (let i = -around; i <= around; i++) lines += `M${mid + i * 64} 83V1018`
  return lens(rect(mid - 730, -95, 1460, 1280, ref('space'))) +
    group(path(lines, '#184560', .92) + path(hits, '#33708d', 1.2), 'opacity=".56"') +
    // A single drafting datum under the low corner. No invented ruler units.
    place(mid, 1018, repeat(57, i => rect(-275 + i * 9.8, i % 7 ? 1 : -3, 1.6, i % 7 ? 5 : 10, i % 7 ? c.rim : c.fine)) +
      solid('M-6 14H6L0 6Z', cyan))
}

function upper({ mid, w, edge }: Layout, t: Translator, demo: boolean) {
  const last = mid - 294
  const p = w - edge
  const corner = demo ? '#66578e' : grey.rail
  return [
    solid(`M22 153V106Q22 24 104 24H${edge}V48H144Q95 48 95 94V153Z`, corner),
    rect(34, 132, 9, 9, '#000'),
    rect(edge + 9, 24, last - edge - 24, 24, grey.dim),
    rect(last - 6, 24, 33, 24, grey.lit), rect(last + 38, 24, 32, 24, grey.dim),
    rect(last + 78, 24, 59, 24, corner),
    path(`M${edge + 24} 112H${edge + 46}Q${edge + 60} 112 ${edge + 75} 97L${edge + 96} 76Q${edge + 110} 62 ${edge + 140} 62H${mid - 117}`, grey.rail, 2.1),
    repeat(7, i => rect(last + i * 13, 70, 8, 9, i < 2 ? c.edge : grey.dim)),
    label(114, 111, 'P1S', 61, cyan), rect(201, 76, 6, 34, '#ff986d'),
    label(222, 109, t('title'), 47, grey.bright),
    label(116, 147, 'MSD  /  01—06', 23, grey.lit),
    label(edge - 1, 147, t('schematic'), 25, grey.text, 'end'),
    // A break across the ridge keeps the roof silhouette clear.
    label(mid + 2, 47, 'V2    /    PREVIEW', 23, grey.text, 'middle'),
    rect(mid + 119, 24, 112, 11, '#bd533d'), rect(mid + 239, 24, 45, 11, '#ff875e'),
    rect(mid + 292, 24, 32, 11, '#6d3f3b'),
    rect(mid + 119, 42, 205, 6, grey.dim),
    solid(`M${mid + 339} 24H${w - 99}Q${w - 22} 24 ${w - 22} 101V138H${w - 95}V99Q${w - 95} 48 ${w - 141} 48H${mid + 339}Z`, corner),
    path(`M${mid + 339} 61H${p - 83}Q${p - 33} 61 ${p - 33} 115V145`, grey.rail, 2.5),
    rect(w - 44, 116, 9, 9, '#000'),
    label(w - 116, 105, t('telemetry'), 44, cyan, 'end'),
    label(w - 116, 136, t('pose'), 23, grey.text, 'end'),
    rect(p, 76, 139, 50, demo ? '#bfa9ff' : grey.rail),
    label(p + 69.5, 112, demo ? t('demo') : t('read'), 27, demo ? '#000' : '#fff', 'middle'),
    place(mid + 336, 75, repeat(8, i => rect(i * 8, 0, i % 3 ? 4 : 2, 12, i < 4 ? grey.lit : grey.rail))),
  ].join('')
}

function toggle({x, y, w, h}: Box, key: DisplayAction, t: Translator) {
  return group(rect(x, y, w, h, 'currentColor') +
    rect(x + 12, y + 14, 13, 13, '#000') +
    rect(x + 15, y + 17, 7, 7, 'currentColor') +
    label(x + w - 12, y + h - 17, t(key), 32, '#000', 'end'),
  `data-switch="${key}" class="p1-switch"`)
}

function lower({w, mid, pad, detail, actions: a}: Layout, t: Translator, embedded: boolean) {
  const { panel, back } = a
  const width = detail - 117
  return [
    rect(22, 729, 73, 13, '#276688'), rect(105, 729, width - 35, 13, grey.dim),
    rect(detail - 35, 729, 29, 13, grey.lit),
    solid(`M22 751H95V982Q95 1033 146 1033H${detail - 5}V1056H102Q22 1056 22 976Z`, grey.rail),
    rect(36, 768, 45, 10, c.void), rect(36, 787, 45, 4, '#000'),
    rect(36, 796, 45, 4, '#000'),
    path(`M106 925V975Q106 1020 158 1020H${detail - 4}`, grey.rail, 1.75),
    label(117, 790, t('section'), 30, grey.text),
    label(detail - 6, 790, '', 27, cyan, 'end', 'data-mini-caption=""'),
    rect(detail - 100, 938, 95, 69, cyan, 'none', 0, 2),
    label(detail - 53, 985, t('enlarge'), 23, '#000', 'middle', 'data-expand=""'),
    // The lower rail climbs around the control bank as one double dogleg.
    rect(detail + 5, 1033, mid - detail - 248, 23, grey.dim),
    rect(mid - 234, 1033, 64, 23, grey.lit),
    solid(`M${mid - 161} 1033H${mid + 174}Q${mid + 204} 1033 ${mid + 229} 1008L${pad - 53} 937Q${pad - 35} 919 ${pad - 10} 919V949Q${pad - 26} 949 ${pad - 39} 962L${mid + 246} 1031Q${mid + 221} 1056 ${mid + 191} 1056H${mid - 161}Z`, grey.dim),
    path(`M${mid + 247} 1047L${pad - 32} 977Q${pad - 19} 964 ${pad - 10} 964`, grey.rail, 2),
    solid(`M${pad + 114} 708H${w - 22}V885H${w - 95}V830Q${w - 95} 774 ${w - 103} 774H${pad + 114}Z`, grey.rail),
    rect(pad + 125, 726, 9, 9, '#000'),
    label(w - 110, 752, '', 28, grey.bright, 'end', 'data-origin=""'),
    toggle(a.glass, 'glass', t), toggle(a.optics, 'optics', t), toggle(a.depth, 'depth', t),
    repeat(4, i => rect(w - 82, 820 + i * 12, 46, 5, i === 0 ? c.mid : c.black)),
    rect(pad, 893, w - pad - 22, 6, grey.dim),
    rect(panel.x, panel.y, panel.w, panel.h, grey.lit),
    label(panel.x + panel.w - 15, panel.y + panel.h - 21, embedded ? t('panel') : t('scenarios'), 34, '#000', 'end'),
    rect(panel.x + 13, panel.y + 15, 25, 5, '#000'),
    solid(`M${back.x} ${back.y}h${back.w}v45q0 62 -64 62H${back.x}Z`, '#fc916d'),
    label(back.x + 19, back.y + 68, t('back'), 36, '#000', 'start', 'data-return=""'),
    rect(pad, 1033, 69, 23, grey.dim), rect(pad + 80, 1033, 49, 23, grey.rail),
    rect(pad + 138, 1033, w - pad - 247, 23, grey.dim),
    rect(w - 98, 1033, 41, 23, grey.lit), rect(w - 48, 1033, 26, 23, '#276688'),
  ].join('')
}

export function frame(layout: Layout, t: Translator, demo: boolean, embedded: boolean) {
  return group(upper(layout, t, demo) + lower(layout, t, embedded), 'class="p1-frame"')
}
export function profile(d: string) {
  // The black ink holds a thin readout line over a bright shaft or glass edge.
  return path(d, '#000', 6, 'none', 'opacity=".83"') + path(d, 'currentColor', 2.1)
}
export const cornerTicks = (r: number) =>
  repeat(4, i => group(path(`M${-r} ${-r + 11}V${-r}H${n(-r + 11)}`, 'currentColor', 2.2), `transform="rotate(${i * 90})"`))
