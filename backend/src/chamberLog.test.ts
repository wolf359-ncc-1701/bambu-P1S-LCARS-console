import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createChamberLogStore } from './chamberLog.js'

const tmpDirs: string[] = []
const makeTempStore = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p1s-chamber-log-'))
  tmpDirs.push(dir)
  return { dir, store: createChamberLogStore(dir) }
}

afterEach(() => {
  while (tmpDirs.length) {
    const dir = tmpDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('backend chamberLog store', () => {
  it('writes daily JSONL files, skips malformed rows, and lists files newest-first', () => {
    const { store } = makeTempStore()
    const t1 = new Date('2026-12-12T10:00:00.000Z').getTime()
    const t2 = new Date('2026-12-13T10:00:00.000Z').getTime()

    const res = store.appendEntries([
      null,
      { ts: t1, temp: 46.2, target: 46.0, relay: 1, duty: 0.42, bed: 90, bedZ: 60, mode: 'hold', fanOn: 1, ptcGuard: 1 },
      { ts: 'bad', temp: 50 },
      { ts: t2, temp: 53.1, target: 53.0, relay: 0, duty: 0.58, bed: 90, bedZ: 120, mode: 'hold', fanOn: 1, ptcGuard: 1 },
    ])
    expect(res.written).toBe(2)

    const listed = store.listFiles()
    expect(listed.files).toHaveLength(2)
    expect(listed.files[0].date > listed.files[1].date).toBe(true)
    expect(listed.totalBytes).toBeGreaterThan(100)

    const raw = store.readRawJsonl({})
    const lines = raw.trim().split('\n')
    expect(lines).toHaveLength(2)
    expect(JSON.parse(lines[0]).temp).toBe(46.2)
    expect(JSON.parse(lines[1]).bedZ).toBe(120)
  })

  it('computes exact full-population stats and min/max-preserving downsampling over 3,000 samples', () => {
    const { store } = makeTempStore()
    const t0 = new Date('2026-12-13T01:00:00.000Z').getTime()
    const entries: Record<string, unknown>[] = []

    for (let batch = 0; batch < 6; batch++) {
      entries.length = 0
      for (let i = 0; i < 500; i++) {
        const idx = batch * 500 + i
        let temp = 53.0
        if (idx === 777) temp = 54.6
        if (idx === 1999) temp = 51.4
        entries.push({
          date: '2026-12-13',
          ts: t0 + idx * 4000,
          temp,
          target: 53.0,
          relay: idx % 2 === 0 ? 1 : 0,
          duty: 0.5,
          guard: idx === 1999 ? 2 : 0,
          mode: 'hold',
        })
      }
      store.appendEntries(entries)
    }

    const res = store.queryJson({ date: '2026-12-13', max: 200 })
    expect(res.total).toBe(3000)
    expect(res.samples.length).toBeLessThanOrEqual(202)
    expect(res.stats).not.toBeNull()
    expect(res.stats!.count).toBe(3000)
    expect(res.stats!.min).toBe(51.4)
    expect(res.stats!.max).toBe(54.6)
    expect(res.stats!.cutoffs).toBe(1)
    expect(res.stats!.dutyAvg).toBe(50)
    expect(res.stats!.rmse).not.toBeNull()
    expect(Math.max(...res.samples.map(s => s.temp))).toBe(54.6)
    expect(Math.min(...res.samples.map(s => s.temp))).toBe(51.4)
  })

  it('filters raw JSONL by time range and safely handles date deletion and path traversal', () => {
    const { store } = makeTempStore()
    const t0 = new Date('2026-12-13T12:00:00.000Z').getTime()
    store.appendEntries([
      { date: '2026-12-13', ts: t0, temp: 52.0, relay: 1, duty: 0.6 },
      { date: '2026-12-13', ts: t0 + 10_000, temp: 53.0, relay: 0, duty: 0.4 },
      { date: '2026-12-13', ts: t0 + 20_000, temp: 53.2, relay: 0, duty: 0.3 },
    ])

    const sliced = store.readRawJsonl({ date: '2026-12-13', from: t0 + 5000, to: t0 + 15000 })
    expect(sliced.trim().split('\n')).toHaveLength(1)
    expect(JSON.parse(sliced.trim()).temp).toBe(53.0)

    expect(store.deleteLogs({ date: '../../etc/passwd' })).toBe(0)
    expect(store.deleteLogs({ date: '2026-12-13' })).toBe(1)
    expect(store.listFiles().files).toHaveLength(0)
  })
})

it('preserves Z=0, short protection events and real gaps in a flat archive', () => {
  const { store } = makeTempStore()
  const ts = 1_800_000_000_000
  store.appendEntries(Array.from({ length: 250 }, (_, i) => ({
    ts: ts + i * 4000 + (i > 180 ? 65000 : 0), temp: 53, bedZ: 0, guard: i === 15 ? 2 : 0,
  })))
  const res = store.queryJson({ max: 40 })
  expect(res.samples.length).toBeLessThanOrEqual(40)
  expect(res.samples[0].bedZ).toBe(0)
  expect(res.samples.some(s => s.guard === 2)).toBe(true)
  expect(res.samples.filter(s => s.gapBefore)).toHaveLength(1)
})

it('weights power by observed time and counts cutoff transitions chronologically', () => {
  const { store } = makeTempStore()
  const ts = 1_800_000_000_000
  store.appendEntries([{ ts, temp: 53, guard: 2, duty: 1 },
    { ts: ts + 10000, temp: 53, guard: 2 }, { ts: ts + 2000, temp: 53, duty: 0 }])
  expect(store.queryJson({}).stats).toMatchObject({ dutyAvg: 20, cutoffs: 2 })
})
