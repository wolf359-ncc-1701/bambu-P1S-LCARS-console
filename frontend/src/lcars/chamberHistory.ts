/* In-memory & localStorage ring buffer and downsampling math for the LCARS chamber
   temperature telemetry plot (`LChamberChart.vue`). Pure TypeScript, zero DOM/MQTT deps. */

export type ChamberSample = {
  t: number         // epoch ms
  temp: number      // chamber °C
  target: number    // active target °C (NaN if none / manual)
  startT: number    // Auto startT °C (NaN unless auto mode)
  ptc: number       // estimated PTC core °C (NaN if inactive)
  relay: 0 | 1
  duty: number      // 0..1
  bed: number       // printer heatbed °C (NaN if unlinked)
  bedZ: number      // estimated bed Z drop mm
  guard: 0 | 1 | 2  // 0=normal, 1=ptc cooling, 2=cutoff
  phase?: string
  mode?: string
}

export type HistWindowKey = '5m' | '15m' | '1h' | '3h'

export const HIST_WINDOWS: readonly { k: HistWindowKey, ms: number }[] = [
  { k: '5m', ms: 5 * 60_000 },
  { k: '15m', ms: 15 * 60_000 },
  { k: '1h', ms: 60 * 60_000 },
  { k: '3h', ms: 3 * 60 * 60_000 },
]

export const MIN_SAMPLE_MS = 4000
export const GAP_MS = 30_000
export const MAX_AGE_MS = 3.5 * 60 * 60_000
// Relay edges can arrive at twice the normal sampling rate.
export const MAX_SAMPLES = Math.ceil(MAX_AGE_MS / 2000) + 1
export const PERSIST_LIMIT = MAX_SAMPLES

const r1 = (n: number) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : NaN)
const r2 = (n: number) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : 0)

export const appendSample = (buf: ChamberSample[], raw: ChamberSample): boolean => {
  if (!Number.isFinite(raw.t) || !Number.isFinite(raw.temp)) return false
  const prev = buf.length ? buf[buf.length - 1] : null
  if (prev) {
    const dt = raw.t - prev.t
    if (dt < 0) return false
    const edge = raw.relay !== prev.relay || raw.guard !== prev.guard
    if (dt < (edge ? 2000 : MIN_SAMPLE_MS)) return false
  }
  const s: ChamberSample = {
    t: Math.round(raw.t),
    temp: r1(raw.temp),
    target: r1(raw.target),
    startT: r1(raw.startT),
    ptc: r1(raw.ptc),
    relay: raw.relay ? 1 : 0,
    duty: Math.max(0, Math.min(1, r2(raw.duty))),
    bed: r1(raw.bed),
    bedZ: Math.max(0, Math.round(Number.isFinite(raw.bedZ) ? raw.bedZ : 40)),
    guard: raw.guard === 2 ? 2 : raw.guard === 1 ? 1 : 0,
  }
  buf.push(s)
  const minT = s.t - MAX_AGE_MS
  let drop = 0
  while (drop < buf.length - 1 && buf[drop].t < minT) drop++
  if (drop > 0) buf.splice(0, drop)
  if (buf.length > MAX_SAMPLES) buf.splice(0, buf.length - MAX_SAMPLES)
  return true
}

/** Min/max-preserving chronological bucket downsampling so peaks and valleys never wash out. */
export const downsampleSamples = (samples: ChamberSample[], maxPts = 110): ChamberSample[] => {
  if (samples.length <= maxPts || maxPts < 4) return samples.slice()
  const first = samples[0]
  const last = samples[samples.length - 1]
  const buckets = Math.max(2, Math.floor((maxPts - 2) / 2))
  const t0 = first.t
  const span = Math.max(1, last.t - t0)
  const out: ChamberSample[] = [first]
  let idx = 1
  for (let b = 0; b < buckets && idx < samples.length - 1; b++) {
    const endT = t0 + ((b + 1) / buckets) * span
    let lo: ChamberSample | null = null
    let hi: ChamberSample | null = null
    let loIdx = -1
    let hiIdx = -1
    while (idx < samples.length - 1 && (b === buckets - 1 || samples[idx].t <= endT)) {
      const s = samples[idx]
      if (!lo || s.temp < lo.temp) { lo = s; loIdx = idx }
      if (!hi || s.temp > hi.temp) { hi = s; hiIdx = idx }
      idx++
    }
    if (lo && hi) {
      if (loIdx === hiIdx) out.push(lo)
      else if (loIdx < hiIdx) { out.push(lo); out.push(hi) }
      else { out.push(hi); out.push(lo) }
    }
  }
  out.push(last)
  return out
}

export const formatClockHM = (epochMs: number): string => {
  const d = new Date(epochMs)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export type ChamberChartStats = {
  min: number
  max: number
  span: number
  halfSpan: number
  dutyAvg: number
  count: number
}

export type ChamberChartData = {
  raw: ChamberSample[]
  pts: ChamberSample[]
  rawCount: number
  tStart: number
  tEnd: number
  yMin: number
  yMax: number
  yTicks: number[]
  xTicks: { t: number, label: string }[]
  stats: ChamberChartStats | null
}

const pickTickStep = (span: number) => {
  if (span <= 6) return 1
  if (span <= 14) return 2
  if (span <= 30) return 5
  return 10
}

export const buildChamberChart = (
  samples: ChamberSample[],
  opts: { windowMs: number, now: number, showPtc: boolean, maxPts?: number },
): ChamberChartData => {
  const tEnd = opts.now
  const tStart = opts.now - opts.windowMs
  const inWin = samples.filter(s => s.t >= tStart && s.t <= tEnd)
  // Preserve both sides of gaps and target changes even when the temperature is flat.
  const keep = new Set(downsampleSamples(inWin, opts.maxPts ?? 110))
  for (let i = 1; i < inWin.length; i++) {
    const a = inWin[i - 1], b = inWin[i]
    if (b.t - a.t > GAP_MS || !Object.is(a.target, b.target) ||
        Number.isFinite(a.ptc) !== Number.isFinite(b.ptc)) {
      keep.add(a)
      keep.add(b)
    }
  }
  const pts = inWin.filter(s => keep.has(s))

  const xTicks = [0, 1 / 3, 2 / 3, 1].map((frac) => {
    const t = Math.round(tStart + frac * opts.windowMs)
    return { t, label: formatClockHM(t) }
  })

  if (!inWin.length) {
    return { raw: inWin, pts, rawCount: 0, tStart, tEnd, yMin: 20, yMax: 65, yTicks: [20, 35, 50, 65], xTicks, stats: null }
  }

  let minTemp = Infinity
  let maxTemp = -Infinity
  let dutySum = 0, observed = 0
  let prev: ChamberSample | undefined
  let loVal = Infinity
  let hiVal = -Infinity

  for (const s of inWin) {
    if (s.temp < minTemp) minTemp = s.temp
    if (s.temp > maxTemp) maxTemp = s.temp
    if (prev && s.t - prev.t <= GAP_MS) {
      const ms = s.t - prev.t
      dutySum += prev.duty * ms
      observed += ms
    }
    prev = s
    loVal = Math.min(loVal, s.temp)
    hiVal = Math.max(hiVal, s.temp)
    if (Number.isFinite(s.target)) {
      loVal = Math.min(loVal, s.target)
      hiVal = Math.max(hiVal, s.target)
    }
    if (Number.isFinite(s.startT)) {
      loVal = Math.min(loVal, s.startT)
    }
    if (opts.showPtc && Number.isFinite(s.ptc)) {
      hiVal = Math.max(hiVal, s.ptc, 70)
    }
  }

  const rawSpan = Math.max(3.2, hiVal - loVal)
  const pad = Math.max(0.8, rawSpan * 0.14)
  const step = pickTickStep(rawSpan + pad * 2)
  const yMin = Math.floor((loVal - pad) / step) * step
  let yMax = Math.ceil((hiVal + pad) / step) * step
  if (yMax - yMin < step * 2) yMax = yMin + step * 2

  const yTicks: number[] = []
  const countSteps = Math.round((yMax - yMin) / step)
  const stride = countSteps > 4 ? Math.ceil(countSteps / 4) : 1
  for (let i = 0; i <= countSteps; i += stride) {
    yTicks.push(yMin + i * step)
  }
  if (yTicks[yTicks.length - 1] !== yMax) yTicks.push(yMax)

  const span = Number((maxTemp - minTemp).toFixed(1))
  return {
    raw: inWin,
    pts,
    rawCount: inWin.length,
    tStart,
    tEnd,
    yMin,
    yMax,
    yTicks,
    xTicks,
    stats: {
      min: Number(minTemp.toFixed(1)),
      max: Number(maxTemp.toFixed(1)),
      span,
      halfSpan: Number((span / 2).toFixed(1)),
      dutyAvg: Math.round(((observed ? dutySum / observed : inWin[0].duty)) * 100),
      count: inWin.length,
    },
  }
}

const numOrNull = (n: number) => (Number.isFinite(n) ? n : null)
const orNaN = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN)

export const serializeHistory = (samples: ChamberSample[]): string => {
  const slice = samples.slice(-PERSIST_LIMIT)
  const tuples = slice.map(s => [
    s.t,
    s.temp,
    numOrNull(s.target),
    numOrNull(s.startT),
    numOrNull(s.ptc),
    s.relay,
    s.duty,
    numOrNull(s.bed),
    s.bedZ,
    s.guard,
  ])
  return JSON.stringify(tuples)
}

export const deserializeHistory = (raw: string | null | undefined, now = Date.now()): ChamberSample[] => {
  if (!raw) return []
  try {
    const arr = JSON.parse(raw)
    if (!Array.isArray(arr)) return []
    const cutoff = now - MAX_AGE_MS
    const out: ChamberSample[] = []
    for (const row of arr) {
      if (!Array.isArray(row) || row.length < 10) continue
      const t = Number(row[0])
      const temp = Number(row[1])
      if (!Number.isFinite(t) || !Number.isFinite(temp) || t < cutoff || t > now + 60_000) continue
      out.push({
        t,
        temp: r1(temp),
        target: r1(orNaN(row[2])),
        startT: r1(orNaN(row[3])),
        ptc: r1(orNaN(row[4])),
        relay: Number(row[5]) === 1 ? 1 : 0,
        duty: Math.max(0, Math.min(1, r2(Number(row[6]) || 0))),
        bed: r1(orNaN(row[7])),
        bedZ: Math.max(0, Math.round(Number.isFinite(row[8]) ? Number(row[8]) : 40)),
        guard: row[9] === 2 ? 2 : row[9] === 1 ? 1 : 0,
      })
    }
    return out.slice(-MAX_SAMPLES)
  } catch {
    return []
  }
}

export type ChamberHistoryStats = {
  min: number
  max: number
  avg: number
  span: number
  halfSpan: number
  rmse: number | null
  holdCount: number
  dutyAvg: number
  cutoffs: number
  count: number
  firstTs: number
  lastTs: number
}

export const computeChamberStats = (samples: ChamberSample[]): ChamberHistoryStats | null => {
  if (!samples.length) return null
  let min = Infinity
  let max = -Infinity
  let tempSum = 0
  let dutySum = 0
  let sqErrSum = 0
  let holdCount = 0
  let cutoffs = 0
  let prevGuard: 0 | 1 | 2 = 0
  let firstTs = Infinity
  let lastTs = -Infinity

  for (const s of samples) {
    if (!Number.isFinite(s.t) || !Number.isFinite(s.temp)) continue
    if (s.t < firstTs) firstTs = s.t
    if (s.t > lastTs) lastTs = s.t
    if (s.temp < min) min = s.temp
    if (s.temp > max) max = s.temp
    tempSum += s.temp
    dutySum += Number.isFinite(s.duty) ? s.duty : 0
    const isHoldSample = s.mode === 'hold' || (Number.isFinite(s.target) && !Number.isFinite(s.startT))
    if (isHoldSample && Number.isFinite(s.target)) {
      const d = s.temp - s.target
      sqErrSum += d * d
      holdCount++
    }
    if (s.guard === 2 && prevGuard !== 2) cutoffs++
    prevGuard = s.guard
  }

  if (!Number.isFinite(min)) return null
  const count = samples.length
  const span = Number((max - min).toFixed(1))
  return {
    min: Number(min.toFixed(1)),
    max: Number(max.toFixed(1)),
    avg: Number((tempSum / count).toFixed(2)),
    span,
    halfSpan: Number((span / 2).toFixed(1)),
    rmse: holdCount > 0 ? Number(Math.sqrt(sqErrSum / holdCount).toFixed(2)) : null,
    holdCount,
    dutyAvg: Math.round((dutySum / count) * 100),
    cutoffs,
    count,
    firstTs,
    lastTs,
  }
}

/** Splits sorted samples into contiguous telemetry sessions wherever a gap exceeds maxGapMs. */
export const splitSampleSegments = (samples: ChamberSample[], maxGapMs: number): ChamberSample[][] => {
  if (!samples.length) return []
  const segments: ChamberSample[][] = []
  let current: ChamberSample[] = [samples[0]]
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1]
    const cur = samples[i]
    if (cur.t - prev.t > maxGapMs) {
      if (current.length) segments.push(current)
      current = [cur]
    } else {
      current.push(cur)
    }
  }
  if (current.length) segments.push(current)
  return segments
}

const p2 = (n: number) => String(n).padStart(2, '0')

export const formatTimeTick = (epochMs: number, spanMs: number): string => {
  const d = new Date(epochMs)
  const hm = `${p2(d.getHours())}:${p2(d.getMinutes())}`
  if (spanMs <= 26 * 3600_000) return hm
  return `${p2(d.getMonth() + 1)}/${p2(d.getDate())} ${hm}`
}

export const formatScrubTime = (epochMs: number): string => {
  const d = new Date(epochMs)
  return `${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`
}

export const formatByteSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

