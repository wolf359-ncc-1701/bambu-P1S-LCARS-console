// Single-camera, outbound-only transport. No HTTP proxy, LAN target, device ID or printer password.
import { DurableObject } from 'cloudflare:workers'

const MAX = 4 * 1024 * 1024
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
    if (!['/v1/status','/v1/frame.jpg','/v1/publish'].includes(path)) return empty(404)
    const upload = path === '/v1/publish'
    if (!keyOK(env.VIEW_TOKEN) || !keyOK(env.PUBLISH_TOKEN) || env.VIEW_TOKEN === env.PUBLISH_TOKEN) return empty(503)
    if (!authorized(request.headers.get('Authorization'), upload ? env.PUBLISH_TOKEN : env.VIEW_TOKEN)) {
      return empty(401, { 'WWW-Authenticate': 'Bearer' })
    }
    if (upload && request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return empty(426)
    if (!upload && request.headers.has('Upgrade')) return empty(403)
    // Only the opaque frame identifier and WS handshake are passed through. Never relay credentials.
    const headers = new Headers()
    if (upload) headers.set('Upgrade', 'websocket')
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
  async fetch(request) {
    const path = new URL(request.url).pathname
    if (path === '/v1/publish') {
      if (request.headers.get('Upgrade') !== 'websocket') return empty(426)
      for (const old of this.ctx.getWebSockets('publisher')) old.close(1000, 'replaced')
      this.clear()
      this.asked = 0
      const [client, server] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(server, ['publisher'])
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
    if (ws !== this.socket()) return
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength > MAX || bytes.byteLength < 5) {
      ws.close(1003, 'invalid frame')
      this.clear()
      return
    }
    const now = Date.now()
    if (now - this.asked >= WATCH || (this.frame && now - this.frame.time < 400)) return
    const a = new Uint8Array(bytes)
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
    if (!this.socket()) { this.clear(); this.asked = 0 }
  }
  webSocketError(ws) { this.webSocketClose(ws) }
}
