/* Motion-JPEG AVI, read as it streams in.

   What the P1S writes (checked against its own files): RIFF 'AVI ', a 'hdrl' list with
   'avih' (µs per frame, frame count, 1280x720) and one 'vids'/'MJPG' stream at 24 fps plus an
   OpenDML 'odml' list, then 'movi' running to the end of the file with one '00db' chunk per
   frame, and NO index ('idx1' is absent). So the frame table is built here, chunk header by
   chunk header, while the bytes arrive; the download keeps it with the video, and playback
   seeks straight to any frame without scanning the file again.

   Also handled, for other writers: '00dc' chunks, JUNK/padding, 'LIST rec ' groups inside
   movi, odd-size padding, an idx1 after movi (skipped: the scan already has every frame),
   a movi or RIFF size of 0 (still being written), and a file cut mid-frame (finish() drops
   the partial last frame). */

export type AviHeader = { w: number, h: number, fps: number, declared: number }

const fourcc = (b: Uint8Array, at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3])
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0

export class AviScanner {
  header: AviHeader = { w: 0, h: 0, fps: 0, declared: 0 }
  /* frame i is the JPEG at offsets[i], sizes[i] bytes (absolute file offsets) */
  offsets: number[] = []
  sizes: number[] = []
  error = ''

  private state: 'riff' | 'top' | 'movi' | 'done' = 'riff'
  private pos = 0 // absolute offset of the next chunk header to read
  private recv = 0 // bytes received so far
  private buf = new Uint8Array(0) // received bytes from bufAt on, kept only while needed
  private bufAt = 0
  private moviEnd = Infinity
  private video = '00' // stream number of the video, as the two digits of its chunk ids

  /* feed the next piece of the file, in order */
  push(chunk: Uint8Array) {
    if (this.state === 'done' || !chunk.length) {
      this.recv += chunk.length
      return
    }
    const start = this.recv
    this.recv += chunk.length
    if (this.recv <= this.pos) return // all of it inside a chunk being skipped
    const from = Math.max(0, this.pos - start)
    const piece = from ? chunk.subarray(from) : chunk
    const pieceAt = start + from
    if (this.bufAt + this.buf.length === pieceAt && this.buf.length) {
      const next = new Uint8Array(this.buf.length + piece.length)
      next.set(this.buf)
      next.set(piece, this.buf.length)
      this.buf = next
    } else {
      this.buf = piece.slice()
      this.bufAt = pieceAt
    }
    this.parse()
  }

  /* bytes [at, at + n) when they are all here */
  private have(at: number, n: number) {
    return at >= this.bufAt && at + n <= this.bufAt + this.buf.length
  }

  private at(abs: number) {
    return abs - this.bufAt
  }

  private skipTo(abs: number) {
    this.pos = abs
    // drop what is behind; keep what is ahead (it may already be here)
    if (abs >= this.bufAt + this.buf.length) {
      this.buf = new Uint8Array(0)
      this.bufAt = abs
    } else if (abs > this.bufAt) {
      this.buf = this.buf.subarray(abs - this.bufAt)
      this.bufAt = abs
    }
  }

  private parse() {
    for (;;) {
      if (this.state === 'riff') {
        if (!this.have(0, 12)) return
        const b = this.buf
        if (fourcc(b, this.at(0)) !== 'RIFF' || fourcc(b, this.at(8)) !== 'AVI ') {
          this.error = 'not an AVI file'
          this.state = 'done'
          return
        }
        this.state = 'top'
        this.skipTo(12)
        continue
      }
      if (this.state === 'top') {
        if (!this.have(this.pos, 12)) return
        const id = fourcc(this.buf, this.at(this.pos))
        const size = u32(this.buf, this.at(this.pos + 4))
        if (id === 'LIST') {
          const type = fourcc(this.buf, this.at(this.pos + 8))
          if (type === 'movi') {
            this.moviEnd = size >= 4 ? this.pos + 8 + size : Infinity
            this.state = 'movi'
            this.skipTo(this.pos + 12)
            continue
          }
          if (type === 'hdrl') {
            if (!this.have(this.pos, 8 + size)) return
            this.readHdrl(this.pos + 12, this.pos + 8 + size)
          }
        }
        this.skipTo(this.pos + 8 + size + (size & 1))
        continue
      }
      if (this.state === 'movi') {
        if (this.pos + 8 > this.moviEnd) {
          // past the frames: an idx1 may follow, the scan has everything already
          this.state = 'done'
          this.buf = new Uint8Array(0)
          return
        }
        if (!this.have(this.pos, 8)) return
        const id = fourcc(this.buf, this.at(this.pos))
        const size = u32(this.buf, this.at(this.pos + 4))
        if (id === 'LIST') {
          // a 'rec ' group: step inside it; any other list inside movi is skipped whole
          if (!this.have(this.pos, 12)) return
          if (fourcc(this.buf, this.at(this.pos + 8)) === 'rec ') {
            this.skipTo(this.pos + 12)
            continue
          }
        } else if (size > 0 && id.slice(0, 2) === this.video && (id.endsWith('db') || id.endsWith('dc'))) {
          this.offsets.push(this.pos + 8)
          this.sizes.push(size)
        }
        this.skipTo(this.pos + 8 + size + (size & 1))
        continue
      }
      return
    }
  }

  private readHdrl(from: number, end: number) {
    const b = this.buf
    let p = from
    let stream = -1
    let usPerFrame = 0
    while (p + 8 <= end) {
      const id = fourcc(b, this.at(p))
      const size = u32(b, this.at(p + 4))
      const d = this.at(p + 8)
      if (id === 'LIST') {
        // strl / odml: their chunks are read in the same walk
        p += 12
        continue
      }
      if (id === 'avih' && size >= 40) {
        usPerFrame = u32(b, d)
        this.header.declared = u32(b, d + 16)
        this.header.w = u32(b, d + 32)
        this.header.h = u32(b, d + 36)
      } else if (id === 'strh' && size >= 32) {
        stream++
        if (fourcc(b, d) === 'vids' && !this.header.fps) {
          const scale = u32(b, d + 20), rate = u32(b, d + 24)
          if (scale > 0 && rate > 0) this.header.fps = rate / scale
          this.video = String(stream).padStart(2, '0')
        }
      } else if (id === 'dmlh' && size >= 4) {
        const total = u32(b, d)
        if (total > this.header.declared) this.header.declared = total
      }
      p += 8 + size + (size & 1)
    }
    if (!this.header.fps && usPerFrame > 0) this.header.fps = 1e6 / usPerFrame
    if (!this.header.fps || !Number.isFinite(this.header.fps) || this.header.fps > 240) this.header.fps = 24
  }

  /* the whole file is in (total bytes): drop a frame that was cut off */
  finish(total = this.recv) {
    while (this.offsets.length && this.offsets[this.offsets.length - 1] + this.sizes[this.sizes.length - 1] > total) {
      this.offsets.pop()
      this.sizes.pop()
    }
    if (!this.error && !this.offsets.length) this.error = 'no frames'
    return { header: this.header, offsets: this.offsets, sizes: this.sizes, error: this.error }
  }
}

/* a timelapse file name carries its start time: video_2026-11-25_17-41-32.avi */
export const timeOfName = (name: string): number | null => {
  const m = /(\d{4})-(\d{2})-(\d{2})[_T ](\d{2})[-:](\d{2})[-:](\d{2})/.exec(name)
  if (!m) return null
  const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime()
  return Number.isFinite(t) ? t : null
}
