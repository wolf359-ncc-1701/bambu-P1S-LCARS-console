import { assert, expect, it } from 'vitest'
import { probes, sequence } from './anchors'
import { plot } from './drawing'
import { diagramLayout, type Box } from './layout'
import { language, translate } from './lexicon'
import { notation, plate } from './plate'

const contains = (box: Box, x: number, y: number, radius = 0) =>
  x - radius >= box.x && x + radius <= box.x + box.w &&
  y - radius >= box.y && y + radius <= box.y + box.h

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

it('keeps all touch targets separate and leaders on their projected probes across the width range', () => {
  expect(diagramLayout(1600).w).toBe(1920)
  expect(diagramLayout(2560).w).toBe(2340)
  expect(sequence).toEqual(['part', 'aux', 'bed', 'nozzle', 'exhaust', 'chamber'])

  for (let w = 1920; w <= 2340; w++) {
    const layout = diagramLayout(w)
    const targets: Record<string, Box> = { ...layout.actions }
    assert(layout.w === w && layout.mid === w / 2, `viewport at ${w}`)
    expect(layout.rows.map(r => r.id)).toEqual(sequence)
    for (const { id, row, touch, probe: [x, y], left, centre, leader } of layout.rows) {
      targets[id] = row
      targets['point-' + id] = touch
      const at = `${id} at ${w}`
      const [dx, py] = plot(probes[id])
      assert(Math.abs(x - w / 2 - dx) < .01 && y === py, `projection: ${at}`)
      // Adjacent buttons can be offset vertically, but must contain the marker.
      assert(contains(touch, x, y, 16), `marker: ${at}`)
      const edge = left ? row.x + row.w : row.x
      assert(centre === row.y + row.h / 2 && (left ? edge < x : edge > x), `label: ${at}`)
      const route = /^M([\d.]+) ([\d.]+)H([\d.]+)L([\d.]+) ([\d.]+)H([\d.]+)$/.exec(leader)
      const [start, sy, a, b, by, end] = route?.slice(1).map(Number) ?? []
      assert(start === edge && sy === centre && by === y && end === x, `leader: ${at}`)
      assert(left ? edge < a && a <= b && b < x : edge > a && a >= b && b > x, `bends: ${at}`)
    }
    const boxes = Object.entries(targets)
    assert(boxes.length === 18, `six labels, probes and controls at ${w}`)
    for (const [i, [name, box]] of boxes.entries()) {
      const { x, y, w: width, h } = box
      assert(x >= 0 && y >= 0 && width > 0 && h > 0 && x + width <= w && y + h <= 1080, `${name} at ${w}`)
      for (const [other, b] of boxes.slice(i + 1)) {
        assert(!overlaps(box, b), `${name} overlaps ${other} at ${w}`)
      }
    }
  }
})

it.each([
  ['en', 'NOZZLE', 'TARGET', 'CHECK', 'LEVEL', 'IDLE', 'OFFLINE', 'NO DATA'],
  ['zh-Hans', '喷嘴', '目标', '注意', '档位', '待机', '离线', '无数据'],
  ['zh-Hant', '噴嘴', '目標', '注意', '檔位', '待機', '離線', '無資料'],
])('distinguishes zero, unavailable and partially reported readings in %s', (lang, nozzle, target, check, level, idle, offline, missing) => {
  const t = translate(language(lang))
  const zero = { value: 0, target: null, source: 'printer', state: 'standby' } as const
  expect(notation('part', zero, t)).toMatchObject({
    ready: true, digits: '0', unit: '%', note: level, condition: idle,
  })
  expect(notation('bed', { ...zero, target: 0 }, t)).toMatchObject({
    ready: true, digits: '0.0', unit: '°C', note: `${target}  0.0°`,
  })
  const hot = notation('nozzle', { ...zero, value: 204.26, target: 200, state: 'caution' }, t)
  expect(hot.text.replace(/\s+/g, ' ')).toBe(`${nozzle} 204.3°C ${target} 200.0° ${check}`)
  const empty = { value: null, target: null, source: 'none', state: 'off' } as const
  for (const [reason, label] of [['offline', offline], ['missing', missing]] as const) {
    expect(notation('part', { ...empty, reason }, t)).toMatchObject({
      ready: false, digits: '—', origin: label, note: label, condition: label,
    })
  }
  expect(notation('bed', { ...zero, state: 'off', reason: 'missing' }, t))
    .toMatchObject({ ready: true, digits: '0.0', condition: missing, note: missing })
  expect(notation('chamber', { ...empty, value: NaN, reason: 'missing' }, t))
    .toMatchObject({ ready: false, digits: '—', condition: missing })
})

it.each([[1920, 'en'], [2131, 'zh-Hans'], [2340, 'zh-Hant']] as const)(
  'renders matching labels, leads and markers with valid local SVG references at %i', (w, lang) => {
    const layout = diagramLayout(w)
    const t = translate(lang)
    const svg = plate(layout, t, lang === 'en', lang !== 'en')
    expect(svg).toContain(`viewBox="0 0 ${w} 1080"`)
    expect(svg.match(/NaN|Infinity|undefined|null|\b(?:width|height|r|rx|ry)="-| d=""/g)).toBeNull()

    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])
    const refs = [...svg.matchAll(/(?:href="#|url\(#)([^")]+)/g)].map(m => m[1])
    expect(new Set(ids).size).toBe(ids.length)
    expect([...new Set(refs)].filter(id => !ids.includes(id))).toEqual([])

    const groups = svg.split(/(?=<g [^>]*data-(?:lead|register)=)/)
    for (const { id, row, centre, leader, probe: [x, y] } of layout.rows) {
      const register = groups.find(g => g.includes(`data-register="${id}"`))
      const lead = groups.find(g => g.includes(`data-lead="${id}"`))
      expect(register).toContain(`translate(0 ${centre})`)
      const label = [...(register ?? '').matchAll(/<text x="([^"]+)" y="([^"]+)"[^>]*>([^<]*)<\/text>/g)]
        .find(m => m[3] === t(id))
      assert(label && contains(row, Number(label[1]), centre + Number(label[2])), `label anchor: ${id}`)
      expect(lead).toContain(`d="${leader}"`)
      expect(lead).toContain(`translate(${x} ${y})`)
      expect(refs.filter(ref => ref === 'p1-detail-' + id)).toHaveLength(2)
    }
  },
)
