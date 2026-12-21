// Single-camera, outbound-only transport. No HTTP proxy, LAN target, device ID or printer password.
import { DurableObject } from 'cloudflare:workers'

const MAX = 4 * 1024 * 1024
const CONTROL_MAX = 2 * 1024 * 1024
const CONTROL_REQUEST_MAX = 8192
const TTL = 5000
const WATCH = 12000
const safeHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'",
}
function empty(status, extra = {}) { return new Response(null, { status, headers: { ...safeHeaders, ...extra } }) }

const keyOK = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)
const ascii = new TextEncoder()
function authorized(auth, key) {
  if (!auth || !/^Bearer [0-9a-f]{64}$/.test(auth)) return false
  return crypto.subtle.timingSafeEqual(ascii.encode(auth.slice(7)), ascii.encode(key))
}

export default {
  async fetch(request, env) {
    const u = new URL(request.url)
    if (u.protocol !== 'https:') return empty(403)
    if (request.method !== 'GET' || u.search || request.headers.has('Origin')) return empty(403)
    const path = u.pathname
    if (!['/v1/status','/v1/frame.jpg','/v1/publish','/v1/control'].includes(path)) return empty(404)
    const upload = path === '/v1/publish'
    const control = path === '/v1/control'
    if (!keyOK(env.VIEW_TOKEN) || !keyOK(env.PUBLISH_TOKEN) || env.VIEW_TOKEN === env.PUBLISH_TOKEN) return empty(503)
    if (!authorized(request.headers.get('Authorization'), upload ? env.PUBLISH_TOKEN : env.VIEW_TOKEN)) {
      return empty(401, { 'WWW-Authenticate': 'Bearer' })
    }
    if ((upload || control) && request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return empty(426)
    if (!upload && !control && request.headers.has('Upgrade')) return empty(403)
    // Only the opaque frame identifier and WS handshake are passed through. Never relay credentials.
    const headers = new Headers()
    if (upload) headers.set('Upgrade', 'websocket')
    if (control) headers.set('Upgrade', 'websocket')
    const last = request.headers.get('X-Last-Frame')
    if (!upload && last && /^[a-f0-9-]{36}$/.test(last)) headers.set('X-Last-Frame', last)
    // Rotation moves viewers to a new object even if a former publisher is still connected.
    const camera = env.CAMERA.get(env.CAMERA.idFromName('single-camera-v1/' + (env.CHANNEL || 'main')))
    return camera.fetch(new Request('https://camera.invalid' + path, { headers }))
  },
}

export class Camera extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.frame = null
    this.expire = null
    this.asked = 0
    this.controls = new Map()
    this.controlUses = new Map()
    this.publisher = null
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'))
  }
  clear() {
    clearTimeout(this.expire)
    this.expire = null
    this.frame = null
  }
  socket() {
    return this.ctx.getWebSockets('publisher').find(s => s.readyState === WebSocket.OPEN)
  }
  hex(bytes) {
    return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')
  }
  closeControl(socket, code = 1000, reason = 'done') {
    try { socket.close(code, reason) } catch {}
    this.controlUses.delete(socket)
    for (const [id, target] of this.controls) if (target === socket) this.controls.delete(id)
  }
  async fetch(request) {
    const path = new URL(request.url).pathname
    if (path === '/v1/publish') {
      if (request.headers.get('Upgrade') !== 'websocket') return empty(426)
      for (const old of this.ctx.getWebSockets('publisher')) old.close(1000, 'replaced')
      this.clear()
      this.asked = 0
      const [client, server] = Object.values(new WebSocketPair())
      this.publisher = server
      this.ctx.acceptWebSocket(server, ['publisher'])
      return new Response(null, { status: 101, webSocket: client })
    }
    if (path === '/v1/control') {
      if (request.headers.get('Upgrade') !== 'websocket') return empty(426)
      if (!this.socket()) return empty(503)
      const [client, server] = Object.values(new WebSocketPair())
      this.controlUses.set(server, 0)
      this.ctx.acceptWebSocket(server, ['control'])
      return new Response(null, { status: 101, webSocket: client })
    }
    const publisher = this.socket()
    if (path === '/v1/status') return Response.json({ service: 'lcars-camera-v1', publisher: !!publisher }, { headers: safeHeaders })
    if (path !== '/v1/frame.jpg') return empty(404)
    if (!publisher) { this.clear(); return empty(503) }
    const now = Date.now()
    if (now - this.asked >= 3000) {
      try { publisher.send('watch') } catch { this.clear(); return empty(503) }
      this.asked = now
    }
    const frame = this.frame
    if (!frame || now - frame.time >= TTL || request.headers.get('X-Last-Frame') === frame.id) return empty(204)
    return new Response(frame.data, { headers: { ...safeHeaders, 'Content-Type': 'image/jpeg',
      'X-Frame-Age': String(Math.max(0, now - frame.time)), 'X-Frame-Id': frame.id } })
  }
  webSocketMessage(ws, bytes) {
    if (typeof bytes === 'string' || !(bytes instanceof ArrayBuffer)) {
      if (this.controlUses.has(ws)) this.closeControl(ws, 1003, 'invalid control')
      else if (ws === this.socket()) { ws.close(1003, 'invalid frame'); this.clear() }
      return
    }
    const a = new Uint8Array(bytes)
    if ((a[0] === 1 || a[0] === 2) && a.length >= 17 && this.controlUses.has(ws)) {
      const publisher = this.socket()
      if (!publisher) { this.closeControl(ws, 1011, 'publisher offline'); return }
      const id = this.hex(a.subarray(1, 17))
      const uses = this.controlUses.get(ws) + 1
      if (uses > 2 || (a[0] === 1 && a.length !== 17) ||
          (a[0] === 2 && (a.length < 45 || a.length > 17 + CONTROL_REQUEST_MAX)) ||
          (a[0] === 1 && this.controls.has(id))) {
        this.closeControl(ws, 1003, 'invalid control')
        return
      }
      this.controlUses.set(ws, uses)
      if (a[0] === 1) this.controls.set(id, ws)
      else if (this.controls.get(id) !== ws) { this.closeControl(ws, 1003, 'invalid control'); return }
      try { publisher.send(bytes) } catch { this.closeControl(ws, 1011, 'publisher offline') }
      return
    }
    if (ws !== this.socket()) return
    if (bytes.byteLength > MAX || bytes.byteLength < 5) {
      ws.close(1003, 'invalid frame')
      this.clear()
      return
    }
    if ((a[0] === 1 || a[0] === 2) && a.length >= 17 && this.controls.size) {
      if (!(bytes instanceof ArrayBuffer) || bytes.byteLength > 17 + CONTROL_MAX) {
        ws.close(1003, 'invalid control')
        this.clear()
        return
      }
      const id = this.hex(a.subarray(1, 17))
      const target = this.controls.get(id)
      if (!target || target.readyState !== WebSocket.OPEN) { ws.close(1003, 'invalid control'); this.clear(); return }
      try { target.send(bytes) } catch { this.closeControl(target, 1011, 'delivery failed') }
      if (a[0] === 2) this.controls.delete(id)
      return
    }
    const now = Date.now()
    if (now - this.asked >= WATCH || (this.frame && now - this.frame.time < 400)) return
    if (a[0] !== 255 || a[1] !== 216 || a[a.length - 2] !== 255 || a[a.length - 1] !== 217) {
      ws.close(1003, 'JPEG required')
      this.clear()
      return
    }
    this.clear()
    // Stored only in memory, with no object storage, SQL rows, analytics or frame logs.
    this.frame = { time: now, id: crypto.randomUUID(), data: bytes }
    this.expire = setTimeout(() => this.clear(), TTL)
  }
  webSocketClose(ws) {
    try { ws.close(1000, 'done') } catch {}
    if (this.controlUses.has(ws)) {
      this.closeControl(ws)
      return
    }
    if (ws === this.publisher) {
      for (const target of this.controlUses.keys()) this.closeControl(target, 1011, 'publisher offline')
      this.controls.clear()
      this.controlUses.clear()
      this.clear()
      this.asked = 0
    }
  }
  webSocketError(ws) { this.webSocketClose(ws) }
}
