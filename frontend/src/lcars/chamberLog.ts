/* Persistent chamber telemetry log client: mirrors every sample into IndexedDB for
   instant offline full-history viewing and batches compact JSONL records to
   /api/chamber-log (Android external files dir on port 8888 / Node logs/chamber on 8889). */
import { reactive } from 'vue'
import {
  computeChamberStats,
  downsampleSamples,
  type ChamberHistoryStats,
  type ChamberSample,
} from './chamberHistory'

export type ChamberLogEntry = {
  ts: number
  date?: string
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
  mode: 'hold' | 'auto' | 'manual'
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

export type ChamberLogQueryResponse = {
  samples: ChamberSample[]
  stats: ChamberHistoryStats | null
  total: number
  storageDir: string
  source: 'server' | 'local'
}

export const chamberLogState = reactive({
  available: false,
  storageDir: '',
  totalBytes: 0,
  fileCount: 0,
  files: [] as ChamberLogFileInfo[],
  pending: 0,
  lastSyncAt: 0,
})

const IDB_NAME = 'lcars_chamber_log_v1'
const IDB_STORE = 'samples'
const IDB_MAX_AGE_MS = 14 * 24 * 3600_000
const IDB_MAX_ROWS = 60_000
const OUTBOX_CAP = 2000
const FLUSH_INTERVAL_MS = 20_000
const FLUSH_BATCH_SIZE = 15

let dbPromise: Promise<IDBDatabase | null> | null = null
let outbox: ChamberLogEntry[] = []
let flushTimer = 0
let flushing: Promise<boolean> | null = null
let idbWritesSincePrune = 0
let listenersBound = false

const orNaN = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : NaN)

export const entryToSample = (e: ChamberLogEntry): ChamberSample => ({
  t: Math.round(e.ts),
  temp: e.temp,
  target: orNaN(e.target),
  startT: orNaN(e.startT),
  ptc: orNaN(e.ptc),
  relay: e.relay ? 1 : 0,
  duty: e.duty,
  bed: orNaN(e.bed),
  bedZ: typeof e.bedZ === 'number' && Number.isFinite(e.bedZ) ? e.bedZ : 40,
  guard: e.guard === 2 ? 2 : e.guard === 1 ? 1 : 0,
  phase: e.phase,
  mode: e.mode,
})

const pointToSample = (raw: Record<string, unknown>): ChamberSample | null => {
  const t = Number(raw.t ?? raw.ts)
  const temp = Number(raw.temp)
  if (!Number.isFinite(t) || !Number.isFinite(temp)) return null
  const g = Number(raw.guard)
  return {
    t: Math.round(t),
    gapBefore: raw.gapBefore === true,
    temp,
    target: orNaN(raw.target),
    startT: orNaN(raw.startT),
    ptc: orNaN(raw.ptc),
    relay: Number(raw.relay) === 1 ? 1 : 0,
    duty: typeof raw.duty === 'number' && Number.isFinite(raw.duty) ? raw.duty : 0,
    bed: orNaN(raw.bed),
    bedZ: typeof raw.bedZ === 'number' && Number.isFinite(raw.bedZ) ? raw.bedZ : 40,
    guard: g === 2 ? 2 : g === 1 ? 1 : 0,
    ...(typeof raw.phase === 'string' && raw.phase ? { phase: raw.phase } : {}),
    ...(typeof raw.mode === 'string' && raw.mode ? { mode: raw.mode } : {}),
  }
}

export const mergeChamberSamples = (lists: ChamberSample[][]): ChamberSample[] => {
  const byTs = new Map<number, ChamberSample>()
  for (const list of lists) {
    for (const s of list) {
      if (!s || !Number.isFinite(s.t) || !Number.isFinite(s.temp)) continue
      byTs.set(Math.round(s.t), s)
    }
  }
  const merged = Array.from(byTs.values())
  merged.sort((a, b) => a.t - b.t)
  return merged
}

const openDb = (): Promise<IDBDatabase | null> => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 't' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return dbPromise
}

const idbPutSample = async (sample: ChamberSample): Promise<void> => {
  const db = await openDb()
  if (!db) return
  try {
    const clean = {
      t: sample.t,
      temp: sample.temp,
      target: Number.isFinite(sample.target) ? sample.target : null,
      startT: Number.isFinite(sample.startT) ? sample.startT : null,
      ptc: Number.isFinite(sample.ptc) ? sample.ptc : null,
      relay: sample.relay,
      duty: sample.duty,
      bed: Number.isFinite(sample.bed) ? sample.bed : null,
      bedZ: sample.bedZ,
      guard: sample.guard,
      phase: sample.phase ?? '',
      mode: sample.mode ?? '',
    }
    const tx = db.transaction(IDB_STORE, 'readwrite')
    tx.objectStore(IDB_STORE).put(clean)
    idbWritesSincePrune++
    if (idbWritesSincePrune >= 200) {
      idbWritesSincePrune = 0
      void idbPrune()
    }
  } catch { /* ignore quota / private mode */ }
}

const idbPrune = async (): Promise<void> => {
  const db = await openDb()
  if (!db) return
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite')
    const store = tx.objectStore(IDB_STORE)
    const minT = Date.now() - IDB_MAX_AGE_MS
    store.delete(IDBKeyRange.upperBound(minT, true))
    const countReq = store.count()
    countReq.onsuccess = () => {
      const excess = countReq.result - IDB_MAX_ROWS
      if (excess <= 0) return
      let left = excess
      const curReq = store.openCursor()
      curReq.onsuccess = () => {
        const cur = curReq.result
        if (!cur || left <= 0) return
        cur.delete()
        left--
        cur.continue()
      }
    }
  } catch { /* ignore */ }
}

const idbReadRange = async (from?: number, to?: number): Promise<ChamberSample[]> => {
  const db = await openDb()
  if (!db) return []
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly')
      const store = tx.objectStore(IDB_STORE)
      const range = typeof from === 'number' && typeof to === 'number'
        ? IDBKeyRange.bound(from, to)
        : typeof from === 'number'
          ? IDBKeyRange.lowerBound(from)
          : typeof to === 'number'
            ? IDBKeyRange.upperBound(to)
            : undefined
      const out: ChamberSample[] = []
      const req = store.openCursor(range)
      req.onsuccess = () => {
        const cur = req.result
        if (!cur) {
          resolve(out)
          return
        }
        const pt = pointToSample(cur.value as Record<string, unknown>)
        if (pt) out.push(pt)
        cur.continue()
      }
      req.onerror = () => resolve(out)
    } catch {
      resolve([])
    }
  })
}

const canHttpFetch = () =>
  typeof fetch !== 'undefined' &&
  typeof location !== 'undefined' &&
  /^https?:$/i.test(location.protocol)

// A stalled log server must not hold the history screen or block all future batches.
const logRequest = async (url: string, options: RequestInit) => {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 12000)
  try {
    const response = await fetch(url, { ...options, signal: abort.signal })
    if (!response.ok) throw new Error('chamber log ' + response.status)
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

const bindLifecycleFlush = () => {
  if (listenersBound || typeof window === 'undefined' || typeof document === 'undefined') return
  if (typeof document.addEventListener !== 'function' || typeof window.addEventListener !== 'function') return
  listenersBound = true
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && outbox.length) void flushChamberLogs(true)
  })
  window.addEventListener('pagehide', () => {
    if (outbox.length) void flushChamberLogs(true)
  })
}

const scheduleFlush = (retry = false) => {
  if (typeof window === 'undefined' || !canHttpFetch()) return
  if (flushing) return
  if (!retry && outbox.length >= FLUSH_BATCH_SIZE) {
    if (flushTimer) {
      window.clearTimeout(flushTimer)
      flushTimer = 0
    }
    void flushChamberLogs(false)
    return
  }
  if (!flushTimer) {
    flushTimer = window.setTimeout(() => {
      flushTimer = 0
      void flushChamberLogs(false)
    }, FLUSH_INTERVAL_MS)
  }
}

export const enqueueChamberLog = (entry: ChamberLogEntry) => {
  bindLifecycleFlush()
  void idbPutSample(entryToSample(entry))
  outbox.push(entry)
  if (outbox.length > OUTBOX_CAP) {
    outbox.splice(0, outbox.length - OUTBOX_CAP)
  }
  chamberLogState.pending = outbox.length
  scheduleFlush()
}

export const flushChamberLogs = async (keepalive = false): Promise<boolean> => {
  if (typeof window !== 'undefined' && flushTimer) {
    window.clearTimeout(flushTimer)
    flushTimer = 0
  }
  if (flushing) return flushing
  if (!outbox.length || !canHttpFetch()) return false

  const batch = outbox.slice(0, keepalive ? 60 : 250)
  const payload = JSON.stringify({ entries: batch })
  const useKeepalive = keepalive && payload.length < 48_000

  let accepted = false
  flushing = (async () => {
    try {
      const data = await logRequest('/api/chamber-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: useKeepalive,
      })
      if (data?.ok !== true || data.written !== batch.length) return false
      accepted = true
      // The bounded queue may have evicted old rows while the request was in flight.
      const sent = new Set(batch)
      outbox = outbox.filter(row => !sent.has(row))
      chamberLogState.pending = outbox.length
      chamberLogState.available = true
      chamberLogState.lastSyncAt = Date.now()
      if (data?.storageDir) chamberLogState.storageDir = data.storageDir
      return true
    } catch {
      return false
    } finally {
      flushing = null
      if (outbox.length) scheduleFlush(!accepted || keepalive)
    }
  })()
  return flushing
}

const logPeer = () => typeof window !== 'undefined' && window.lcarsIOS?.chamberHost ? window.lcarsIOS : undefined

export const fetchChamberLogFiles = async (): Promise<ChamberLogFileInfo[]> => {
  const peer = logPeer()
  if (!canHttpFetch() && !peer) return []
  try {
    const data = (peer ? await peer.call({ op: 'g7', request: { op: 'files' } })
      : await logRequest('/api/chamber-log/files', { cache: 'no-store' })) as { storageDir?: string, totalBytes?: number, files?: ChamberLogFileInfo[] }
    const files = Array.isArray(data.files) ? data.files : []
    chamberLogState.available = true
    chamberLogState.storageDir = String(data.storageDir ?? '')
    chamberLogState.totalBytes = Number(data.totalBytes ?? 0) || 0
    chamberLogState.fileCount = files.length
    chamberLogState.files = files
    return files
  } catch {
    return []
  }
}

const dayRangeForDate = (date: string): [number, number] | null => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!parts) return null
  const y = Number(parts[1])
  const m = Number(parts[2]) - 1
  const d = Number(parts[3])
  const start = new Date(y, m, d, 0, 0, 0, 0).getTime()
  const end = new Date(y, m, d, 23, 59, 59, 999).getTime()
  return [start, end]
}

export const fetchChamberLogQuery = async (opts: {
  date?: string
  from?: number
  to?: number
  max?: number
  liveSamples?: ChamberSample[]
}): Promise<ChamberLogQueryResponse> => {
  const maxPts = Math.max(40, Math.min(2400, Math.round(opts.max ?? 480)))
  const pendingSamples = logPeer() ? [] : outbox.map(entryToSample)
  const extraLocal = mergeChamberSamples([opts.liveSamples ?? [], pendingSamples])

  let filterFrom = typeof opts.from === 'number' && Number.isFinite(opts.from) ? opts.from : undefined
  let filterTo = typeof opts.to === 'number' && Number.isFinite(opts.to) ? opts.to : undefined
  if (opts.date && filterFrom === undefined && filterTo === undefined) {
    const dr = dayRangeForDate(opts.date)
    if (dr) {
      filterFrom = dr[0]
      filterTo = dr[1]
    }
  }

  const inRange = (list: ChamberSample[]) =>
    list.filter(s => (filterFrom === undefined || s.t >= filterFrom) && (filterTo === undefined || s.t <= filterTo))

  if (outbox.length > 0) {
    await flushChamberLogs(false)
  }

  const peer = logPeer()
  if (canHttpFetch() || peer) {
    try {
      const params = new URLSearchParams()
      params.set('format', 'json')
      params.set('max', String(maxPts))
      if (opts.date) params.set('date', opts.date)
      if (typeof opts.from === 'number' && Number.isFinite(opts.from)) params.set('from', String(Math.round(opts.from)))
      if (typeof opts.to === 'number' && Number.isFinite(opts.to)) params.set('to', String(Math.round(opts.to)))

      const data = (peer
        ? await peer.call({ op: 'g7', request: { op: 'history', max: maxPts,
          ...(opts.date ? { date: opts.date } : {}),
          ...(filterFrom !== undefined ? { from: Math.round(filterFrom) } : {}),
          ...(filterTo !== undefined ? { to: Math.round(filterTo) } : {}) } })
        : await logRequest('/api/chamber-log?' + params.toString(), { cache: 'no-store' })) as {
        storageDir?: string
        total?: number
        samples?: Record<string, unknown>[]
        stats?: ChamberHistoryStats | null
      }
      if (Array.isArray(data?.samples) && data.samples.length) {
        chamberLogState.available = true
        if (data.storageDir) chamberLogState.storageDir = data.storageDir
        const serverSamples = Array.isArray(data.samples)
          ? data.samples.map(pointToSample).filter((s): s is ChamberSample => s !== null)
          : []
        const latestServerTs = serverSamples.length ? serverSamples[serverSamples.length - 1].t : 0
        const newerLocal = inRange(extraLocal).filter(s => s.t > latestServerTs)

        if (newerLocal.length === 0) {
          return {
            samples: serverSamples,
            stats: data.stats ?? computeChamberStats(serverSamples),
            total: typeof data.total === 'number' ? data.total : serverSamples.length,
            storageDir: chamberLogState.storageDir,
            source: 'server',
          }
        }
        const combined = mergeChamberSamples([serverSamples, newerLocal])
        return {
          samples: downsampleSamples(combined, maxPts),
          stats: data.total === serverSamples.length ? computeChamberStats(combined) : data.stats ?? null,
          total: Math.max(serverSamples.length, Number(data.total ?? 0)) + newerLocal.length,
          storageDir: chamberLogState.storageDir,
          source: 'server',
        }
      }
    } catch { /* fall back to IndexedDB + ring buffer */ }
  }

  // A previously monitored heater on the phone is not part of the G7 archive.
  const idbSamples = peer ? [] : await idbReadRange(filterFrom, filterTo)
  const localAll = mergeChamberSamples([idbSamples, inRange(extraLocal)])
  return {
    samples: downsampleSamples(localAll, maxPts),
    stats: computeChamberStats(localAll),
    total: localAll.length,
    storageDir: chamberLogState.storageDir,
    source: 'local',
  }
}
