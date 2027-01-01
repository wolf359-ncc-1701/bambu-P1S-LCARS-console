// Nothing is queued across visibility changes or retried on behalf of a human.
const pending = new Map()
let seq = 0
const fail = error => ({ ok:false, error })
export function drop() {
  for (const [id, p] of pending) {
    clearTimeout(p.timer)
    p.resolve(fail(p.call === 'send' ? 'unconfirmed' : 'offline'))
    pending.delete(id)
  }
}
window.teamReply = (id, b64) => {
  const p = pending.get(id)
  if (!p) return
  clearTimeout(p.timer)
  pending.delete(id)
  try {
    if ((p.call === 'frame' || p.call === 'still') && b64.startsWith('/9j/')) {
      return p.resolve({ ok:true, photo:'data:image/jpeg;base64,' + b64 })
    }
    if (b64.length > 24576) throw Error()
    const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    p.resolve(JSON.parse(new TextDecoder().decode(raw)))
  } catch { p.resolve(fail(p.call === 'send' ? 'unconfirmed' : 'invalid')) }
}
export const query = data => new Promise(resolve => {
  const id = ++seq
  const call = data.call
  const timer = setTimeout(() => {
    pending.delete(id)
    resolve(fail(call === 'send' ? 'unconfirmed' : 'timeout'))
  }, call === 'still' ? 48000 : call === 'frame' ? 20000 : 14000)
  pending.set(id, { timer, resolve, call })
  try {
    if (window.Station?.request(id, JSON.stringify(data))) return
  } catch { /* No native service. */ }
  clearTimeout(timer)
  pending.delete(id)
  resolve(fail('joining'))
})
