/* Timelapse recordings kept on the phone, in IndexedDB.

   A recording is stored in pieces of CHUNK bytes ('chunks', keyed [name, index]) as it
   downloads, so the whole file is never held in memory, plus one 'meta' record: its size,
   frame rate, picture size and the frame table found while it streamed in (offsets and
   sizes as typed arrays). 'thumbs' caches the printer's small preview pictures by name, so
   the list shows them again without asking the printer. */

export const CHUNK = 2 * 1024 * 1024

export type LocalRec = {
  name: string // storage key, prefixed by the printer id since V1.3.11
  source?: string
  filename?: string
  size: number
  time: number // start of the print, from the file name (or the file's date)
  fps: number
  w: number
  h: number
  offsets: Uint32Array
  sizes: Uint32Array
  chunks: number
  savedAt: number
}

export const mediaKey = (source: string, name: string) => source + '\0' + name

const DB = 'lcars_timelapse'
let dbp: Promise<IDBDatabase> | null = null

const open = () => {
  if (dbp) return dbp
  dbp = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 2)
    req.onupgradeneeded = (event) => {
      const db = req.result
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'name' })
      if (!db.objectStoreNames.contains('chunks')) db.createObjectStore('chunks')
      if (!db.objectStoreNames.contains('partial')) db.createObjectStore('partial')
      // The exclusive v1 upgrade is the only point at which no other v1 writer can be active.
      if (event.oldVersion === 1) {
        const tx = req.transaction!
        const chunks = tx.objectStore('chunks')
        const cursor = chunks.openKeyCursor()
        cursor.onsuccess = () => {
          const c = cursor.result
          if (!c) return
          const name = (c.key as IDBValidKey[])[0]
          const meta = tx.objectStore('meta').count(name)
          meta.onsuccess = () => {
            if (!meta.result) chunks.delete(IDBKeyRange.bound([name, 0], [name, Infinity]))
            c.continue([name, Infinity])
          }
        }
      }
      if (!db.objectStoreNames.contains('thumbs')) db.createObjectStore('thumbs')
    }
    req.onsuccess = () => {
      const db = req.result
      // the WebView may close the connection (storage pressure, a newer version): open again next time
      db.onclose = () => { dbp = null }
      db.onversionchange = () => { db.close(); dbp = null }
      resolve(db)
    }
    req.onerror = () => { dbp = null; reject(req.error ?? new Error('indexedDB')) }
  })
  return dbp
}

const done = <T>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error ?? new Error('indexedDB request'))
})
/* the transaction is made in the same task that then uses it (only microtasks between),
   so it is still active for the first request */
const tx = async (stores: string[], mode: IDBTransactionMode) => {
  const db = await open()
  try {
    return db.transaction(stores, mode)
  } catch {
    // a connection closed under us: open a fresh one once
    dbp = null
    return (await open()).transaction(stores, mode)
  }
}
const finished = (t: IDBTransaction) => new Promise<void>((resolve, reject) => {
  t.oncomplete = () => resolve()
  t.onerror = () => reject(t.error ?? new Error('indexedDB transaction'))
  t.onabort = () => reject(t.error ?? new Error('indexedDB aborted'))
})

export const putChunk = async (name: string, index: number, bytes: Uint8Array) => {
  const t = await tx(['chunks', 'partial'], 'readwrite')
  t.objectStore('partial').put(Date.now(), name)
  t.objectStore('chunks').put(bytes, [name, index])
  await finished(t)
}

export const putMeta = async (rec: LocalRec) => {
  const t = await tx(['meta', 'partial'], 'readwrite')
  t.objectStore('partial').delete(rec.name)
  t.objectStore('meta').put(rec)
  await finished(t)
}

// A stale writer lease can outlive a killed WebView. Completed metadata always wins.
export const cleanIncomplete = async () => {
  const t = await tx(['meta', 'chunks', 'partial'], 'readwrite')
  const cursor = t.objectStore('partial').openCursor()
  cursor.onsuccess = () => {
    const c = cursor.result
    if (!c) return
    if (Date.now() - Number(c.value) < 30 * 60000) return c.continue()
    const key = c.key
    const meta = t.objectStore('meta').count(key)
    meta.onsuccess = () => {
      if (!meta.result) t.objectStore('chunks').delete(IDBKeyRange.bound([key, 0], [key, Infinity]))
      c.delete()
      c.continue()
    }
  }
  return finished(t)
}

export const listLocal = async (): Promise<LocalRec[]> => {
  const t = await tx(['meta'], 'readonly')
  return done(t.objectStore('meta').getAll() as IDBRequest<LocalRec[]>)
}

export const getLocal = async (name: string): Promise<LocalRec | undefined> => {
  const t = await tx(['meta'], 'readonly')
  return done(t.objectStore('meta').get(name) as IDBRequest<LocalRec | undefined>)
}

/* remove a recording (or what a cancelled download left) */
export const removeLocal = async (name: string) => {
  const t = await tx(['meta', 'chunks', 'partial'], 'readwrite')
  t.objectStore('partial').delete(name)
  t.objectStore('meta').delete(name)
  t.objectStore('chunks').delete(IDBKeyRange.bound([name, 0], [name, Infinity]))
  await finished(t)
}

export const getThumb = async (name: string): Promise<string | undefined> => {
  const t = await tx(['thumbs'], 'readonly')
  return done(t.objectStore('thumbs').get(name) as IDBRequest<string | undefined>)
}
export const putThumb = async (name: string, dataUrl: string) => {
  const t = await tx(['thumbs'], 'readwrite')
  t.objectStore('thumbs').put(dataUrl, name)
  await finished(t)
}

/* how much the phone lets us keep, where the WebView says */
export const storageLeft = async (): Promise<number | null> => {
  try {
    const e = await navigator.storage?.estimate?.()
    if (!e?.quota) return null
    return e.quota - (e.usage ?? 0)
  } catch {
    return null
  }
}

/* Reads byte ranges of a stored recording, a frame at a time. Keeps the last few pieces
   in memory: consecutive frames come from the same 2 MB piece. */
export class LocalReader {
  private cache = new Map<number, Uint8Array>()
  constructor(readonly rec: LocalRec) {}

  private async piece(i: number) {
    const hit = this.cache.get(i)
    if (hit) {
      // keep it as the most recent
      this.cache.delete(i)
      this.cache.set(i, hit)
      return hit
    }
    const t = await tx(['chunks'], 'readonly')
    const v = await done(t.objectStore('chunks').get([this.rec.name, i]) as IDBRequest<Uint8Array | ArrayBuffer | undefined>)
    if (!v) throw new Error(`missing piece ${i}`)
    const bytes = v instanceof Uint8Array ? v : new Uint8Array(v)
    this.cache.set(i, bytes)
    while (this.cache.size > 3) this.cache.delete(this.cache.keys().next().value!)
    return bytes
  }

  async read(offset: number, length: number): Promise<Uint8Array> {
    const first = Math.floor(offset / CHUNK), last = Math.floor((offset + length - 1) / CHUNK)
    if (first === last) {
      const p = await this.piece(first)
      const from = offset - first * CHUNK
      return p.subarray(from, from + length)
    }
    const out = new Uint8Array(length)
    let at = 0
    for (let i = first; i <= last; i++) {
      const p = await this.piece(i)
      const from = i === first ? offset - first * CHUNK : 0
      const take = Math.min(p.length - from, length - at)
      out.set(p.subarray(from, from + take), at)
      at += take
    }
    return out
  }

  /* frame i as a JPEG blob */
  async frame(i: number): Promise<Blob> {
    const bytes = await this.read(this.rec.offsets[i], this.rec.sizes[i])
    return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })
  }

  /* the whole file again, to save it out of the app */
  async blob(): Promise<Blob> {
    const parts: Uint8Array<ArrayBuffer>[] = []
    for (let i = 0; i < this.rec.chunks; i++) parts.push(await this.piece(i) as Uint8Array<ArrayBuffer>)
    return new Blob(parts, { type: 'video/x-msvideo' })
  }
}
