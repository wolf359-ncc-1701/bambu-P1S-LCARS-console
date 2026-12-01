import { describe, expect, it } from 'vitest'
import { AviScanner, timeOfName } from './avi'

/* ---- a small AVI writer for the tests ---- */
const ascii = (s: string) => Array.from(s, c => c.charCodeAt(0))
const le32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]
const chunk = (id: string, body: number[]) => [...ascii(id), ...le32(body.length), ...body, ...(body.length & 1 ? [0] : [])]
const list = (type: string, body: number[], size?: number) => [...ascii('LIST'), ...le32(size ?? body.length + 4), ...ascii(type), ...body]
const zeros = (n: number) => new Array<number>(n).fill(0)

const avih = (us: number, frames: number, w: number, h: number) => {
  const b = zeros(56)
  b.splice(0, 4, ...le32(us))
  b.splice(16, 4, ...le32(frames))
  b.splice(32, 4, ...le32(w))
  b.splice(36, 4, ...le32(h))
  return chunk('avih', b)
}
const strh = (type: string, scale: number, rate: number) => {
  const b = zeros(48)
  b.splice(0, 4, ...ascii(type))
  b.splice(4, 4, ...ascii('MJPG'))
  b.splice(20, 4, ...le32(scale))
  b.splice(24, 4, ...le32(rate))
  return chunk('strh', b)
}
/* a fake JPEG of n bytes, its first byte tagging the frame */
const jpeg = (tag: number, n: number) => [0xFF, 0xD8, tag, ...zeros(Math.max(0, n - 5)), 0xFF, 0xD9].slice(0, Math.max(n, 5))

type Opts = { tag: 'db' | 'dc', idx1?: boolean, junk?: boolean, rec?: boolean, moviSize0?: boolean, audioFirst?: boolean }
const build = (sizes: number[], o: Opts) => {
  const frames = sizes.map((n, i) => jpeg(i + 1, n))
  const vid = o.audioFirst ? '01' : '00'
  let movi: number[] = []
  if (o.junk) movi.push(...chunk('JUNK', zeros(13)))
  const frameChunks = frames.map(f => chunk(`${vid}${o.tag}`, f))
  if (o.rec) movi.push(...list('rec ', frameChunks.flat()))
  else frameChunks.forEach(c => movi.push(...c))
  const strl = (o.audioFirst ? list('strl', [...strh('auds', 1, 8000), ...chunk('strf', zeros(16))]) : [])
    .concat(list('strl', [...strh('vids', 1, 24), ...chunk('strf', zeros(40)), ...list('odml', chunk('dmlh', le32(sizes.length)))]))
  const hdrl = list('hdrl', [...avih(41666, sizes.length, 1280, 720), ...strl])
  const moviList = list('movi', movi, o.moviSize0 ? 0 : undefined)
  const idx = o.idx1 ? chunk('idx1', zeros(16 * sizes.length)) : []
  const body = [...ascii('AVI '), ...hdrl, ...(o.junk ? chunk('JUNK', zeros(7)) : []), ...moviList, ...idx]
  const file = new Uint8Array([...ascii('RIFF'), ...le32(body.length), ...body])
  return { file, frames }
}

/* feed the file in pieces of random sizes, like WebSocket messages */
const scan = (file: Uint8Array, seed = 1, maxPiece = 97) => {
  const s = new AviScanner()
  let r = seed
  let at = 0
  while (at < file.length) {
    r = (r * 1103515245 + 12345) & 0x7fffffff
    const n = 1 + (r % maxPiece)
    s.push(file.subarray(at, at + n))
    at += n
  }
  return s.finish(file.length)
}

const sizes = [40, 33, 1, 0, 77, 64, 5, 120]

describe('AVI scanner', () => {
  for (const [label, o] of [
    ['the P1S layout (00db, odml, movi to the end, no index)', { tag: 'db' }],
    ['00dc with an idx1', { tag: 'dc', idx1: true }],
    ['JUNK before and inside movi', { tag: 'db', junk: true }],
    ['frames grouped in LIST rec', { tag: 'dc', rec: true }],
    ['movi size 0 (still being written)', { tag: 'db', moviSize0: true }],
    ['video as the second stream', { tag: 'dc', audioFirst: true }],
  ] as [string, Opts][]) {
    it(`finds every frame: ${label}`, () => {
      const { file, frames } = build(sizes, o)
      for (const seed of [1, 7, 42]) {
        for (const piece of [1, 9, 97, 4096]) {
          const out = scan(file, seed, piece)
          expect(out.error).toBe('')
          // a 0-byte frame chunk is not a frame
          const want = frames.filter(f => f.length > 0)
          expect(out.offsets.length).toBe(want.length)
          out.offsets.forEach((off, i) => {
            expect(Array.from(file.subarray(off, off + out.sizes[i]))).toEqual(want[i])
          })
        }
      }
    })
  }

  it('reads size, rate and the declared frame count', () => {
    const { file } = build(sizes, { tag: 'db' })
    const out = scan(file)
    expect(out.header).toEqual({ w: 1280, h: 720, fps: 24, declared: sizes.length })
  })

  it('drops a frame cut off at the end of a truncated file', () => {
    const { file } = build([50, 60, 70], { tag: 'db' })
    const cut = file.subarray(0, file.length - 20)
    const out = scan(cut, 3, 50)
    expect(out.offsets.length).toBe(2)
  })

  it('rejects what is not an AVI', () => {
    const s = new AviScanner()
    s.push(new TextEncoder().encode('RIFF....WAVEfmt '))
    expect(s.finish().error).toBe('not an AVI file')
  })
})

describe('timelapse names', () => {
  it('reads the start time', () => {
    const t = timeOfName('video_2026-11-25_17-41-32.avi')!
    const d = new Date(t)
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()]).toEqual([2026, 11, 25, 17, 41, 32])
    expect(timeOfName('notes.avi')).toBeNull()
  })
})
