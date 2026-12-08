import { describe, expect, it } from 'vitest'
import {
  MAX_AGE_MS,
  MAX_SAMPLES,
  appendSample,
  buildChamberChart,
  deserializeHistory,
  downsampleSamples,
  serializeHistory,
  type ChamberSample,
} from './chamberHistory'

const makeSample = (t: number, temp: number, extra: Partial<ChamberSample> = {}): ChamberSample => ({
  t,
  temp,
  target: 58.5,
  startT: NaN,
  ptc: 64.0,
  relay: 1,
  duty: 0.4,
  bed: 100,
  bedZ: 40,
  guard: 0,
  ...extra,
})

describe('chamberHistory', () => {
  it('enforces sample spacing while admitting relay/guard edges and caps ring buffer', () => {
    const buf: ChamberSample[] = []
    expect(appendSample(buf, makeSample(10_000, 50.0, { relay: 0 }))).toBe(true)
    // too soon for regular sample
    expect(appendSample(buf, makeSample(12_500, 50.1, { relay: 0 }))).toBe(false)
    // edge (relay change >= 2s later) is admitted
    expect(appendSample(buf, makeSample(12_500, 50.1, { relay: 1 }))).toBe(true)
    // regular sample at >= 4s
    expect(appendSample(buf, makeSample(16_500, 50.3, { relay: 1 }))).toBe(true)
    expect(buf).toHaveLength(3)

    // overflow cap and age pruning
    const big: ChamberSample[] = []
    const t0 = 1_700_000_000_000
    for (let i = 0; i < MAX_SAMPLES + 50; i++) {
      appendSample(big, makeSample(t0 + i * 4000, 55))
    }
    expect(big.length).toBeLessThanOrEqual(MAX_SAMPLES)
    appendSample(big, makeSample(t0 + MAX_AGE_MS + 100_000, 56))
    expect(big[0].t).toBeGreaterThanOrEqual(t0 + 100_000)
  })

  it('preserves spike peaks and valleys during bucket downsampling', () => {
    const raw: ChamberSample[] = []
    const t0 = 1_700_000_000_000
    for (let i = 0; i < 300; i++) {
      const temp = i === 120 ? 61.8 : i === 210 ? 54.2 : 58.0
      raw.push(makeSample(t0 + i * 4000, temp))
    }
    const ds = downsampleSamples(raw, 60)
    expect(ds.length).toBeLessThanOrEqual(62)
    expect(Math.max(...ds.map(s => s.temp))).toBe(61.8)
    expect(Math.min(...ds.map(s => s.temp))).toBe(54.2)
  })

  it('builds tight Y bounds and adjusts cleanly when PTC overlay is enabled', () => {
    const now = 1_700_000_600_000
    const samples: ChamberSample[] = []
    for (let i = 0; i < 60; i++) {
      samples.push(makeSample(now - (59 - i) * 10_000, 58.3 + (i % 3) * 0.2, { ptc: 68.2, duty: 0.35 }))
    }

    const noPtc = buildChamberChart(samples, { windowMs: 15 * 60_000, now, showPtc: false })
    expect(noPtc.yMin).toBeLessThanOrEqual(58.0)
    expect(noPtc.yMax).toBeGreaterThanOrEqual(59.0)
    expect(noPtc.yMax).toBeLessThan(65)
    expect(noPtc.stats).toEqual({ min: 58.3, max: 58.7, span: 0.4, halfSpan: 0.2, dutyAvg: 35, count: 60 })
    expect(noPtc.xTicks).toHaveLength(4)

    const withPtc = buildChamberChart(samples, { windowMs: 15 * 60_000, now, showPtc: true })
    expect(withPtc.yMax).toBeGreaterThanOrEqual(70)
  })

  it('round-trips compact tuple serialization cleanly and handles corrupt input', () => {
    const now = 1_700_000_000_000
    const samples = [
      makeSample(now - 20_000, 58.1, { target: 58.5, startT: NaN, ptc: 65.2, relay: 1, guard: 1 }),
      makeSample(now - 10_000, 58.4, { target: NaN, startT: 57, ptc: NaN, relay: 0, guard: 0 }),
    ]
    const raw = serializeHistory(samples)
    const back = deserializeHistory(raw, now)
    expect(back).toHaveLength(2)
    expect(back[0].temp).toBe(58.1)
    expect(back[0].guard).toBe(1)
    expect(Number.isNaN(back[1].target)).toBe(true)
    expect(back[1].startT).toBe(57)
    expect(deserializeHistory('{bad json', now)).toEqual([])
  })
})
