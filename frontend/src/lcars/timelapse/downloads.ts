/* Timelapse downloads, one at a time, owned by the app rather than a page: leaving the
   Library does not stop one. The bytes go straight into IndexedDB in 2 MB pieces while the
   AVI scanner builds the frame table from the same stream; when the printer confirms the
   transfer the recording is complete and playable offline. The printer has no REST, so a
   cancelled or broken download is thrown away and starts over next time. */
import { reactive } from 'vue'
import type { FTPSClient } from '@bambulab-p1screen/printer-api'
import { openFtp } from '../thumbnail'
import { AviScanner, timeOfName } from './avi'
import { getCurrentDevice } from '../../utils/device'
import { CHUNK, mediaKey, getLocal, cleanIncomplete, putChunk, putMeta, removeLocal, storageLeft, type LocalRec } from './store'

export type RemoteRec = { name: string, size: number, mtime: number }
type Transfer = RemoteRec & { source: string, key: string }
export const mediaSource = () => getCurrentDevice()?.serial ?? ''
export const TL_DIR = '/timelapse/'

export const tlDownload = reactive({
  name: '' as string, // the recording being downloaded, '' when idle
  size: 0,
  got: 0,
  rate: 0, // bytes per second, smoothed
  queue: [] as Transfer[],
  error: '' as string, // the last failure, with the file it was for
  errorName: '',
  saved: 0, // bumps when a recording lands, for lists to reload
})

let ftp: FTPSClient | null = null
let cancelled = false
let started = false

export const resetTransfers = () => {
  tlDownload.queue.length = 0
  if (tlDownload.name) cancelDownload(tlDownload.name)
  tlDownload.errorName = tlDownload.error = ''
}
if (typeof indexedDB !== 'undefined') void cleanIncomplete().catch(() => {})

export const isQueued = (name: string) => tlDownload.queue.some(r => r.name === name)

export const queueDownload = (rec: RemoteRec) => {
  if (tlDownload.name === rec.name || isQueued(rec.name)) return
  const source = mediaSource()
  if (!source) return
  tlDownload.queue.push({ ...rec, source, key: mediaKey(source, rec.name) })
  if (!tlDownload.name) void runNext()
}

export const cancelDownload = (name: string) => {
  const i = tlDownload.queue.findIndex(r => r.name === name)
  if (i >= 0) tlDownload.queue.splice(i, 1)
  if (tlDownload.name === name) {
    cancelled = true
    ftp?.close()
  }
}

const runNext = async () => {
  const rec = tlDownload.queue.shift()
  if (!rec) return
  cancelled = false
  started = false
  Object.assign(tlDownload, { name: rec.name, size: rec.size, got: 0, rate: 0 })
  if (tlDownload.errorName === rec.name) Object.assign(tlDownload, { error: '', errorName: '' })
  try {
    await download(rec)
    tlDownload.saved++
  } catch (e: any) {
    if (started) await removeLocal(rec.key).catch(() => {})
    if (!cancelled) Object.assign(tlDownload, { error: e?.message ?? String(e), errorName: rec.name })
  } finally {
    ftp?.close()
    ftp = null
    Object.assign(tlDownload, { name: '', size: 0, got: 0, rate: 0 })
    if (tlDownload.queue.length) void runNext()
  }
}

const download = async (rec: Transfer) => {
  const valid = () => !cancelled && rec.source === mediaSource()
  if (!valid()) throw new Error('cancelled')
  const left = await storageLeft()
  if (left !== null && left < rec.size * 1.2) throw new Error('storage full')
  if (!valid()) throw new Error('cancelled')
  ftp = await openFtp(valid)
  if (await getLocal(rec.key)) return
  if (!valid()) throw new Error('cancelled')
  await removeLocal(rec.key)
  started = true
  if (!valid()) throw new Error('cancelled')

  const scan = new AviScanner()
  let piece = new Uint8Array(CHUNK)
  let fill = 0
  let index = 0
  // writes run one after another; a failed write fails the download, and once the download
  // stops no queued write runs (so cleaning up after it cannot be overtaken by a late write)
  let writes: Promise<void> = Promise.resolve()
  let writeError: unknown = null
  let aborted = false
  const flush = () => {
    if (!fill) return
    // the last piece is cut to size: a view would store the whole 2 MB buffer
    const bytes = fill === CHUNK ? piece : piece.slice(0, fill)
    const i = index++
    writes = writes
      .then(() => (aborted || writeError ? undefined : putChunk(rec.key, i, bytes)))
      .catch((e) => { writeError = e })
    piece = new Uint8Array(CHUNK)
    fill = 0
  }

  let t0 = performance.now(), b0 = 0
  let total = 0
  try {
    total = await ftp.downloadStream(TL_DIR + rec.name, (bytes) => {
    if (writeError) throw writeError
    if (!valid()) throw new Error('cancelled')
    scan.push(bytes)
    if (scan.error) throw new Error(scan.error)
    let at = 0
    while (at < bytes.length) {
      const take = Math.min(CHUNK - fill, bytes.length - at)
      piece.set(bytes.subarray(at, at + take), fill)
      fill += take
      at += take
      if (fill === CHUNK) flush()
    }
    tlDownload.got += bytes.length
    const now = performance.now()
    if (now - t0 >= 1000) {
      const r = (tlDownload.got - b0) * 1000 / (now - t0)
      tlDownload.rate = tlDownload.rate ? tlDownload.rate * .6 + r * .4 : r
      t0 = now
      b0 = tlDownload.got
    }
    })
  } catch (e) {
    aborted = true
    await writes
    throw e
  }
  flush()
  await writes
  if (writeError) throw writeError
  if (!valid()) throw new Error('cancelled')

  const out = scan.finish(total)
  if (out.error) throw new Error(out.error)
  const meta: LocalRec = {
    name: rec.key,
    filename: rec.name,
    source: rec.source,
    size: total,
    time: timeOfName(rec.name) ?? rec.mtime,
    fps: out.header.fps,
    w: out.header.w,
    h: out.header.h,
    offsets: Uint32Array.from(out.offsets),
    sizes: Uint32Array.from(out.sizes),
    chunks: index,
    savedAt: Date.now(),
  }
  await putMeta(meta)
}
