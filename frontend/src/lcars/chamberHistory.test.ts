import { describe, expect, it } from 'vitest'
import {
  MAX_AGE_MS,
  MAX_SAMPLES,
  appendSample,
  buildChamberChart,
  computeChamberStats,
  deserializeHistory,
  downsampleSamples,
  formatByteSize,
  formatScrubTime,
  formatTimeTick,
  serializeHistory,
  splitSampleSegments,
  type ChamberSample,
} from './chamberHistory'
import { mergeChamberSamples } from './chamberLog'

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

  it('computes full-history stats (avg, RMSE, cutoff edges), splits gaps, merges, and formats cleanly', () => {
    const t0 = 1_700_000_000_000
    const samples = [
      makeSample(t0, 52.8, { target: 53.0, guard: 0, duty: 0.6 }),
      makeSample(t0 + 10_000, 53.2, { target: 53.0, guard: 2, duty: 0.0 }),
      makeSample(t0 + 20_000, 53.0, { target: 53.0, guard: 2, duty: 0.4 }),
      makeSample(t0 + 30 * 60_000, 53.0, { target: NaN, startT: 35, guard: 0, duty: 0.2 }),
    ]
    const st = computeChamberStats(samples)!
    expect(st.min).toBe(52.8)
    expect(st.max).toBe(53.2)
    expect(st.avg).toBe(53)
    expect(st.rmse).toBe(0.16)
    expect(st.holdCount).toBe(3)
    expect(st.cutoffs).toBe(1)
    expect(st.dutyAvg).toBe(30)

    const segs = splitSampleSegments(samples, 5 * 60_000)
    expect(segs).toHaveLength(2)
    expect(segs[0]).toHaveLength(3)
    expect(segs[1]).toHaveLength(1)

    const merged = mergeChamberSamples([
      [samples[0], samples[2]],
      [samples[1], makeSample(t0 + 10_000, 53.3)],
    ])
    expect(merged).toHaveLength(3)
    expect(merged[1].temp).toBe(53.3)

    expect(formatByteSize(512)).toBe('512 B')
    expect(formatByteSize(48 * 1024)).toBe('48 KB')
    expect(formatByteSize(1.5 * 1024 * 1024)).toBe('1.5 MB')
    expect(formatTimeTick(t0, 3600_000)).toMatch(/^\d{2}:\d{2}$/)
    expect(formatTimeTick(t0, 72 * 3600_000)).toMatch(/^\d{2}\/\d{2} \d{2}:\d{2}$/)
    expect(formatScrubTime(t0)).toMatch(/^\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  })
})

it('preserves protection events even when they are not temperature peaks', () => {
  const samples = Array.from({ length: 3600 }, (_, i) =>
    makeSample(1000 + 4000 * i + (i > 700 ? 65000 : 0), 53, { guard: i === 8 ? 2 : 0 }))
  const small = downsampleSamples(samples, 100)
  expect(small.filter(s => s.guard === 2)).toHaveLength(1)
  expect(splitSampleSegments(small, Infinity)).toHaveLength(2)
})
