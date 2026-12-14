import fs from 'node:fs'
import path from 'node:path'

export const CHAMBER_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const FILE_RE = /^chamber-(\d{4}-\d{2}-\d{2})\.jsonl$/
const MAX_FILES = 90
const MAX_TOTAL_BYTES = 64 * 1024 * 1024
const DEFAULT_MAX_PTS = 600
const MIN_MAX_PTS = 20
const MAX_MAX_PTS = 2400
const EOL = '\n'

export type ChamberLogRecord = {
  ts: number
  iso: string
  temp: number
  target: number | null
  startT: number | null
  stopT: number | null
  ptc: number | null
  ptcIn: number | null
  relay: 0 | 1
  duty: number
  rawDuty: number
  dutyCap: number
  phase: string
  err: number | null
  rate: number | null
  bed: number | null
  bedTarget: number | null
  bedZ: number | null
  bedComp: number | null
  cFan: number
  aFan: number
  guard: 0 | 1 | 2
  cutoffs: number
  mode: string
  fanOn: 0 | 1
  ptcGuard: 0 | 1
  ver: string
}

export type ChamberLogFileInfo = {
  date: string
  name: string
  bytes: number
  mtime: number
}

export type ChamberLogStats = {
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

export type ChamberLogPoint = {
  t: number
  temp: number
  target: number | null
  startT: number | null
  ptc: number | null
  relay: 0 | 1
  duty: number
  bed: number | null
  bedZ: number
  guard: 0 | 1 | 2
  gapBefore?: boolean
  phase?: string
  mode?: string
}

export type ChamberLogQueryResult = {
  storageDir: string
  total: number
  samples: ChamberLogPoint[]
  stats: ChamberLogStats | null
}

const r = (v: unknown, scale: number): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n * scale) / scale : null
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export const localDateKey = (ts: number): string => {
  const d = new Date(ts)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const cleanStr = (v: unknown, maxLen: number): string =>
  String(v ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen)

export const sanitizeChamberEntry = (raw: unknown): { date: string, record: ChamberLogRecord } | null => {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const tsRaw = Number(o.ts ?? o.t)
  const temp = r(o.temp, 10)
  if (!Number.isFinite(tsRaw) || tsRaw <= 0 || tsRaw > 8640000000000000 || temp === null) return null
  const ts = Math.round(tsRaw)
  const guardRaw = Number(o.guard)
  const guard: 0 | 1 | 2 = guardRaw === 2 ? 2 : guardRaw === 1 ? 1 : 0
  const dateHint = typeof o.date === 'string' && CHAMBER_DATE_RE.test(o.date) ? o.date : localDateKey(ts)
  const bedZNum = r(o.bedZ, 1)

  const record: ChamberLogRecord = {
    ts,
    iso: new Date(ts).toISOString(),
    temp,
    target: r(o.target, 10),
    startT: r(o.startT, 10),
    stopT: r(o.stopT, 10),
    ptc: r(o.ptc, 10),
    ptcIn: r(o.ptcIn, 10),
    relay: Number(o.relay) === 1 ? 1 : 0,
    duty: clamp(r(o.duty, 100) ?? 0, 0, 1),
    rawDuty: clamp(r(o.rawDuty, 100) ?? 0, 0, 1),
    dutyCap: clamp(r(o.dutyCap, 100) ?? 1, 0, 1),
    phase: cleanStr(o.phase, 16) || 'idle',
    err: r(o.err, 10),
    rate: r(o.rate, 10000),
    bed: r(o.bed, 10),
    bedTarget: r(o.bedTarget, 10),
    bedZ: bedZNum === null ? null : clamp(Math.round(bedZNum), 0, 256),
    bedComp: r(o.bedComp, 1000),
    cFan: clamp(r(o.cFan, 100) ?? 0, 0, 1),
    aFan: clamp(r(o.aFan, 100) ?? 0, 0, 1),
    guard,
    cutoffs: Math.max(0, Math.round(Number(o.cutoffs) || 0)),
    mode: cleanStr(o.mode, 16) || 'auto',
    fanOn: Number(o.fanOn) === 0 ? 0 : 1,
    ptcGuard: Number(o.ptcGuard) === 0 ? 0 : 1,
    ver: cleanStr(o.ver, 32),
  }
  return { date: dateHint, record }
}

const parseRecordLine = (line: string): ChamberLogPoint | null => {
  const trimmed = line.trim()
  if (!trimmed) return null
  try {
    const o = JSON.parse(trimmed) as Record<string, unknown>
    const t = Number(o.ts ?? o.t)
    const temp = r(o.temp, 10)
    if (!Number.isFinite(t) || temp === null) return null
    const guardRaw = Number(o.guard)
    const guard: 0 | 1 | 2 = guardRaw === 2 ? 2 : guardRaw === 1 ? 1 : 0
    return {
      t: Math.round(t),
      temp,
      target: r(o.target, 10),
      startT: r(o.startT, 10),
      ptc: r(o.ptc, 10),
      relay: Number(o.relay) === 1 ? 1 : 0,
      duty: clamp(r(o.duty, 100) ?? 0, 0, 1),
      bed: r(o.bed, 10),
      bedZ: clamp(r(o.bedZ, 1) ?? 40, 0, 256),
      guard,
      ...(o.phase ? { phase: cleanStr(o.phase, 16) } : {}),
      ...(o.mode ? { mode: cleanStr(o.mode, 16) } : {}),
    }
  } catch {
    return null
  }
}

const downsamplePoints = (samples: ChamberLogPoint[], maxPts: number): ChamberLogPoint[] => {
  if (samples.length <= maxPts || maxPts < 4) {
    return samples.map((s, i) => i && s.t - samples[i - 1].t > 30_000 ? { ...s, gapBefore: true } : s)
  }
  const first = samples[0]
  const last = samples[samples.length - 1]
  // Budget for both temperature extrema and the strongest protection event per bucket.
  const buckets = Math.max(1, Math.floor((maxPts - 2) / 3))
  const span = Math.max(1, last.t - first.t)
  const out: ChamberLogPoint[] = [first]
  let idx = 1
  let previous = 0
  const keep = (index: number) => {
    let gap = false
    for (let i = previous + 1; i <= index; i++) {
      if (samples[i].gapBefore || samples[i].t - samples[i - 1].t > 30_000) gap = true
    }
    previous = index
    out.push(gap ? { ...samples[index], gapBefore: true } : samples[index])
  }
  for (let b = 0; b < buckets && idx < samples.length - 1; b++) {
    const endT = first.t + ((b + 1) / buckets) * span
    const start = idx
    let lo = idx, hi = idx, event = idx
    while (idx < samples.length - 1 && (b === buckets - 1 || samples[idx].t <= endT)) {
      if (samples[idx].temp < samples[lo].temp) lo = idx
      if (samples[idx].temp > samples[hi].temp) hi = idx
      if (samples[idx].guard > samples[event].guard) event = idx
      idx++
    }
    if (idx === start) continue
    const chosen = new Set([lo, hi])
    if (samples[event].guard) chosen.add(event)
    Array.from(chosen).sort((a, b) => a - b).forEach(keep)
  }
  keep(samples.length - 1)
  return out
}

export const createChamberLogStore = (dir: string) => {
  const storageDir = path.resolve(dir)

  const listDailyFilesAsc = (): { date: string, name: string, file: string, bytes: number, mtime: number }[] => {
    if (!fs.existsSync(storageDir)) return []
    const out: { date: string, name: string, file: string, bytes: number, mtime: number }[] = []
    for (const ent of fs.readdirSync(storageDir, { withFileTypes: true })) {
      if (!ent.isFile()) continue
      const m = FILE_RE.exec(ent.name)
      if (!m) continue
      const full = path.join(storageDir, ent.name)
      try {
        const st = fs.statSync(full)
        out.push({ date: m[1], name: ent.name, file: full, bytes: st.size, mtime: Math.round(st.mtimeMs) })
      } catch { /* raced with delete */ }
    }
    out.sort((a, b) => a.date.localeCompare(b.date))
    return out
  }

  const pruneRetention = () => {
    const files = listDailyFilesAsc()
    let totalBytes = files.reduce((acc, f) => acc + f.bytes, 0)
    let remaining = files.length
    for (const f of files) {
      if (remaining <= MAX_FILES && totalBytes <= MAX_TOTAL_BYTES) break
      try {
        fs.unlinkSync(f.file)
        totalBytes -= f.bytes
        remaining--
      } catch { /* ignore */ }
    }
  }

  const appendEntries = (rawEntries: unknown[]): { written: number, storageDir: string } => {
    const byDate = new Map<string, string[]>()
    let written = 0
    for (const raw of rawEntries.slice(0, 500)) {
      const cleaned = sanitizeChamberEntry(raw)
      if (!cleaned) continue
      let list = byDate.get(cleaned.date)
      if (!list) {
        list = []
        byDate.set(cleaned.date, list)
      }
      list.push(JSON.stringify(cleaned.record))
      written++
    }
    if (!written) return { written: 0, storageDir }

    fs.mkdirSync(storageDir, { recursive: true })
    for (const [date, lines] of byDate.entries()) {
      if (!CHAMBER_DATE_RE.test(date)) continue
      const file = path.join(storageDir, `chamber-${date}.jsonl`)
      fs.appendFileSync(file, `${lines.join(EOL)}${EOL}`, 'utf8')
    }
    pruneRetention()
    return { written, storageDir }
  }

  const listFiles = (): { storageDir: string, totalBytes: number, files: ChamberLogFileInfo[] } => {
    const asc = listDailyFilesAsc()
    const totalBytes = asc.reduce((acc, f) => acc + f.bytes, 0)
    const files = asc
      .slice()
      .reverse()
      .map(({ date, name, bytes, mtime }) => ({ date, name, bytes, mtime }))
    return { storageDir, totalBytes, files }
  }

  const matchingFiles = (date?: string): string[] => {
    if (date !== undefined) {
      if (!CHAMBER_DATE_RE.test(date)) return []
      const file = path.join(storageDir, `chamber-${date}.jsonl`)
      return fs.existsSync(file) ? [file] : []
    }
    return listDailyFilesAsc().map(f => f.file)
  }

  const queryJson = (opts: { date?: string, from?: number, to?: number, max?: number }): ChamberLogQueryResult => {
    const maxPts = clamp(Math.round(Number(opts.max) || DEFAULT_MAX_PTS), MIN_MAX_PTS, MAX_MAX_PTS)
    const from = typeof opts.from === 'number' && Number.isFinite(opts.from) ? opts.from : -Infinity
    const to = typeof opts.to === 'number' && Number.isFinite(opts.to) ? opts.to : Infinity
    const files = matchingFiles(opts.date)

    const points: ChamberLogPoint[] = []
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

    for (const file of files) {
      let text: string
      try {
        text = fs.readFileSync(file, 'utf8')
      } catch {
        continue
      }
      const lines = text.split(/\r?\n/)
      for (const line of lines) {
        const pt = parseRecordLine(line)
        if (!pt || pt.t < from || pt.t > to) continue
        points.push(pt)
        if (pt.t < firstTs) firstTs = pt.t
        if (pt.t > lastTs) lastTs = pt.t
        if (pt.temp < min) min = pt.temp
        if (pt.temp > max) max = pt.temp
        tempSum += pt.temp
        const isHoldSample = pt.mode === 'hold' || (!pt.mode && pt.target !== null && pt.startT === null)
        if (isHoldSample && pt.target !== null) {
          const d = pt.temp - pt.target
          sqErrSum += d * d
          holdCount++
        }
      }
    }

    if (!points.length) {
      return { storageDir, total: 0, samples: [], stats: null }
    }

    points.sort((a, b) => a.t - b.t)
    let observed = 0
    for (let i = 0; i < points.length; i++) {
      const prev = points[i - 1]
      const pt = points[i]
      const dt = prev ? pt.t - prev.t : 0
      if (prev && dt <= 30_000) {
        observed += dt
        dutySum += dt * prev.duty
      }
      if (pt.guard === 2 && (prevGuard !== 2 || dt > 30_000)) cutoffs++
      prevGuard = pt.guard
    }
    const span = Number((max - min).toFixed(1))
    const count = points.length
    const stats: ChamberLogStats = {
      min: Number(min.toFixed(1)),
      max: Number(max.toFixed(1)),
      avg: Number((tempSum / count).toFixed(2)),
      span,
      halfSpan: Number((span / 2).toFixed(1)),
      rmse: holdCount > 0 ? Number(Math.sqrt(sqErrSum / holdCount).toFixed(2)) : null,
      holdCount,
      dutyAvg: Math.round((observed ? dutySum / observed : points[0].duty) * 100),
      cutoffs,
      count,
      firstTs,
      lastTs,
    }
    return {
      storageDir,
      total: count,
      samples: downsamplePoints(points, maxPts),
      stats,
    }
  }

  const readRawJsonl = (opts: { date?: string, from?: number, to?: number }): string => {
    const files = matchingFiles(opts.date)
    if (!files.length) return ''
    const hasFilter = typeof opts.from === 'number' && Number.isFinite(opts.from)
      || typeof opts.to === 'number' && Number.isFinite(opts.to)
    const from = typeof opts.from === 'number' && Number.isFinite(opts.from) ? opts.from : -Infinity
    const to = typeof opts.to === 'number' && Number.isFinite(opts.to) ? opts.to : Infinity

    const chunks: string[] = []
    for (const file of files) {
      let text: string
      try {
        text = fs.readFileSync(file, 'utf8')
      } catch {
        continue
      }
      if (!hasFilter) {
        if (text) chunks.push(text.endsWith(EOL) ? text : `${text}${EOL}`)
        continue
      }
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed) continue
        try {
          const obj = JSON.parse(trimmed) as { ts?: unknown, t?: unknown }
          const ts = Number(obj.ts ?? obj.t)
          if (Number.isFinite(ts) && ts >= from && ts <= to) {
            chunks.push(`${trimmed}${EOL}`)
          }
        } catch { /* skip malformed */ }
      }
    }
    return chunks.join('')
  }

  const deleteLogs = (opts: { date?: string, all?: boolean }): number => {
    let deleted = 0
    if (opts.all) {
      for (const f of listDailyFilesAsc()) {
        try {
          fs.unlinkSync(f.file)
          deleted++
        } catch { /* ignore */ }
      }
      return deleted
    }
    if (opts.date && CHAMBER_DATE_RE.test(opts.date)) {
      const file = path.join(storageDir, `chamber-${opts.date}.jsonl`)
      if (fs.existsSync(file)) {
        fs.unlinkSync(file)
        deleted = 1
      }
    }
    return deleted
  }

  return {
    storageDir,
    appendEntries,
    listFiles,
    queryJson,
    readRawJsonl,
    deleteLogs,
    pruneRetention,
  }
}
