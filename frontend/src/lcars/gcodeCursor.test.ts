import { describe, expect, it } from 'vitest'
import { buildIndex, layerSpan } from './gcode'
import { GcodeCursor, MAX_LPS, lineWeight } from './gcodeCursor'

const file = async (n: number) => {
  const lines: string[] = []
  for (let i = 0; i < n; i++) lines.push(`G1 X${(i % 50) * 2} Y${Math.floor(i / 50)} E0.01`)
  return buildIndex('job', new TextEncoder().encode(lines.join('\n')))
}

describe('G-code reading cursor', () => {
  it.each([
    ['; CHANGE_LAYER', '; CHANGE_LAYER'],
    [';LAYER_CHANGE', ';LAYER_CHANGE'],
    [';LAYER:0', ';LAYER:1'],
    ['; layer num/total_layer_count: 1/2', 'M73 L2'],
  ])('tracks the layer via %s when the live line is zero', async (a, b) => {
    const ix = await buildIndex('job', new TextEncoder().encode(
      ['G28', a, ';Z:0.2', 'G1 X1', b, ';Z:0.4', 'G1 X2', 'M73 L9999999'].join('\r\n')), false)
    expect(layerSpan(ix, 1)).toEqual([1, 3])
    expect(layerSpan(ix, 2)).toEqual([4, 7])
    expect(ix.layerZ.size).toBe(0)
    const c = new GcodeCursor()
    c.report(ix, 0, 1, 10000, 0)
    expect(c.mode).toBe('layer')
    for (let t = 80; t <= 30000; t += 80) c.tick(ix, .08, t)
    expect(c.line).toBe(3)
    c.report(ix, 0, 2, 10000, 30000)
    expect(c.line).toBe(4)
    c.report(ix, 6, 2, 10000, 31000)
    expect(c.mode).toBe('line')
    c.report(ix, 0, 2, 10000, 32000)
    expect(c.line).toBe(6)
    c.report(ix, 0, 3, 10000, 33000)
    expect(c.line).toBe(-1)
    expect(c.mode).toBe('')
  })

  it('weighs long moves and heat waits above short lines', () => {
    const at = { x: 0, y: 0 }
    expect(lineWeight('G1 X100 Y0', at)).toBeGreaterThan(lineWeight('G1 X101 Y0', at))
    expect(lineWeight('M109 S220', at)).toBe(3)
    expect(lineWeight('; comment', at)).toBeLessThan(.1)
  })

  it('jumps to the first report, then moves on by itself between reports', async () => {
    const ix = await file(5000)
    const c = new GcodeCursor()
    c.report(ix, 1000, 1, 60000, 0)
    expect(c.line).toBe(1000)
    for (let t = 80; t <= 1000; t += 80) c.tick(ix, .08, t)
    expect(c.line).toBeGreaterThan(1000)
    expect(c.mode).toBe('line')
  })

  it('never goes back: when ahead of a report it slows down and waits', async () => {
    const ix = await file(5000)
    const c = new GcodeCursor()
    c.report(ix, 1000, 1, 60000, 0)
    for (let t = 80; t <= 2000; t += 80) c.tick(ix, .08, t)
    const before = c.v
    // the printer is slower than predicted: it reports a line behind the cursor
    c.report(ix, 1002, 1, 60000, 2000)
    expect(c.v).toBeGreaterThanOrEqual(before)
    let last = c.v
    for (let t = 2080; t <= 6000; t += 80) {
      c.tick(ix, .08, t)
      expect(c.v).toBeGreaterThanOrEqual(last)
      last = c.v
    }
    // it waits near the last report instead of running away
    expect(c.v - 1002).toBeLessThan(12)
  })

  it('closes a gap too large to catch up at once, and never reads faster than it can show', async () => {
    const ix = await file(20000)
    const c = new GcodeCursor()
    c.report(ix, 1000, 1, 60000, 0)
    c.report(ix, 1400, 1, 60000, 1000)
    expect(c.line).toBe(1400)
    const v0 = c.v
    for (let t = 1080; t <= 2000; t += 80) c.tick(ix, .08, t)
    expect(c.v - v0).toBeLessThanOrEqual(MAX_LPS * 1.0 + .01)
  })
})
