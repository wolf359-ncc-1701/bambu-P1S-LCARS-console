// Single-camera, outbound-only transport. No HTTP proxy, LAN target, device ID or printer password.
import { DurableObject } from 'cloudflare:workers'

const MAX = 4 * 1024 * 1024
const CONTROL_MAX = 2 * 1024 * 1024
const CONTROL_REQUEST_MAX = 8192
const CONTROL_LIMIT = 4
const TEAM_LIMIT = 20 // An independent pool. Team load never spends owner slots.
const TEAM_CAP = 'X-LCARS-Team'
const TEAM_VERSION = 'gate-v1'
const TEAM_LIFETIME = 5 * 60 * 1000
const TEAM_IDLE = 45000
const RECENT_IDS = 24 // Keep the publisher attachment well below 2 KiB.
const TIMEOUT = { begin: 5000, challenge: 5000, request: 3000, reply: 15000 }
const CAPABILITY = 'X-LCARS-Control'
const CANCEL = 'cancel-v1'
const HEARTBEAT = 'X-LCARS-Heartbeat'
const MAX_SILENCE = 75000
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
    if (!['/v1/status','/v1/frame.jpg','/v1/publish','/v1/control','/v1/team'].includes(path)) return empty(404)
    const upload = path === '/v1/publish'
    const team = path === '/v1/team'
    const control = path === '/v1/control' || team
    if (team && (!keyOK(env.TEAM_TOKEN) || [env.VIEW_TOKEN,env.PUBLISH_TOKEN].includes(env.TEAM_TOKEN)))
      return empty(503)
    if (!keyOK(env.VIEW_TOKEN) || !keyOK(env.PUBLISH_TOKEN) || env.VIEW_TOKEN === env.PUBLISH_TOKEN) return empty(503)
    if (!authorized(request.headers.get('Authorization'), upload ? env.PUBLISH_TOKEN : team ? env.TEAM_TOKEN : env.VIEW_TOKEN)) {
      return empty(401, { 'WWW-Authenticate': 'Bearer' })
    }
    if ((upload || control) && request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return empty(426)
    if (!upload && !control && request.headers.has('Upgrade')) return empty(403)
    // Only the opaque frame identifier and WS handshake capabilities are passed through. Never relay credentials.
    const headers = new Headers()
    if (upload || control) headers.set('Upgrade', 'websocket')
    if (upload && request.headers.get(CAPABILITY) === CANCEL) headers.set(CAPABILITY, CANCEL)
    if (upload && request.headers.get(HEARTBEAT) === 'ping-v1') headers.set(HEARTBEAT, 'ping-v1')
    if (upload && request.headers.get(TEAM_CAP) === TEAM_VERSION) headers.set(TEAM_CAP, TEAM_VERSION)
    const last = request.headers.get('X-Last-Frame')
    if (!upload && !control && last && /^[a-f0-9-]{36}$/.test(last)) headers.set('X-Last-Frame', last)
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
    this.publisher = ctx.getWebSockets('publisher').find(s => s.readyState === WebSocket.OPEN)
    this.session = this.publisher?.deserializeAttachment()
    // A pre-upgrade publisher has no attachments and only understands v1.
    if (this.publisher && !this.session) this.startSession(false)
    this.controls = new Map()
    for (const socket of ctx.getWebSockets('control')) {
      const state = socket.deserializeAttachment()
      // A locally closed socket can remain tagged until its close handshake finishes.
      if (socket.readyState === WebSocket.CLOSED) continue
      if (!this.publisher || state?.generation !== this.session.generation ||
          (state?.team && !this.session.team) || this.full(!!state?.team)) {
        this.closeControl(socket, 1011, 'session ended')
        continue
      }
      this.controls.set(socket, state)
    }
  }
  full(team) {
    let used = 0
    for (const state of this.controls.values()) if (!!state.team === team) used++
    return used >= (team ? TEAM_LIMIT : CONTROL_LIMIT)
  }
  startSession(cancel, heartbeat = false, team = false) {
    this.lastTraffic = 0
    this.session = { generation: crypto.randomUUID(), cancel, team, recent: [], since: heartbeat ? Date.now() : 0 }
    this.publisher.serializeAttachment(this.session)
  }
  clear() {
    clearTimeout(this.expire)
    this.expire = null
    this.frame = null
  }
  socket() {
    if (this.publisher?.readyState !== WebSocket.OPEN) return null
    // Some proxies leave their upstream TCP connection open after the phone
    // has gone away. Auto-pongs are timestamped even while the DO hibernates.
    if (this.session?.since) {
      const ping = this.ctx.getWebSocketAutoResponseTimestamp(this.publisher)?.getTime() || 0
      if (Date.now() - Math.max(ping, this.lastTraffic || 0, this.session.since) > MAX_SILENCE) {
        this.disconnect(1011, 'heartbeat expired')
        return null
      }
    }
    return this.publisher
  }
  hex(bytes) {
    return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')
  }
  // Only routing metadata survives hibernation. Never restart a deadline on wake.
  schedule() {
    let next = Infinity
    for (const { deadline } of this.controls.values()) next = Math.min(next, deadline)
    if (next === this.wakeup) return
    this.wakeup = next
    // A JS timer pins the object in memory. Only the next wake time belongs in storage.
    this.ctx.waitUntil(next === Infinity ? this.ctx.storage.deleteAlarm() : this.ctx.storage.setAlarm(next))
  }
  alarm() {
    this.wakeup = undefined
    this.sweep()
    this.schedule()
  }
  advance(socket, stage, id = null, team = this.controls.get(socket)?.team || false) {
    const now = Date.now()
    const life = team ? this.controls.get(socket)?.life || now + TEAM_LIFETIME : 0
    const timeout = team && stage === 'begin' ? TEAM_IDLE : team && stage === 'request' ? 5000 : TIMEOUT[stage]
    const deadline = now + timeout
    const state = { generation: this.session.generation, team, life, stage, id, deadline }
    socket.serializeAttachment(state)
    this.controls.set(socket, state)
    this.schedule()
  }
  sweep() {
    const now = Date.now()
    for (const [socket, state] of this.controls) {
      if (socket.readyState !== WebSocket.OPEN || now >= state.deadline)
        this.closeControl(socket, 1011, 'control timeout')
    }
  }
  owner(id) {
    for (const [socket, state] of this.controls) if (state.id === id) return socket
  }
  closeControl(socket, code, reason, cancel = true) {
    const state = this.controls.get(socket)
    if (this.controls.delete(socket)) this.schedule()
    const id = state?.id
    if (id && this.socket()) {
      // Remember a bounded window of finished ids across wakeups. A retry uses a fresh id.
      this.session.recent = [...this.session.recent.slice(1 - RECENT_IDS), id]
      this.publisher.serializeAttachment(this.session)
      if (cancel && (state.team || this.session.cancel)) {
        const abort = Uint8Array.from([state.team ? 19 : 3, ...id.match(/../g).map(s => parseInt(s, 16))])
        try { this.publisher.send(abort) } catch {}
      }
    }
    try { socket.close(code, reason) } catch {}
  }
  disconnect(code, reason) {
    const publisher = this.publisher
    this.publisher = null
    try { publisher?.close(code, reason) } catch {}
    for (const socket of this.controls.keys()) this.closeControl(socket, 1011, 'publisher offline')
    this.clear()
    this.asked = 0
  }
  fromViewer(socket, bytes, state) {
    const invalid = () => this.closeControl(socket, 1003, 'invalid control')
    if (!this.socket()) return this.closeControl(socket, 1011, 'publisher offline')
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength < 17) return invalid()
    const a = new Uint8Array(bytes)
    const id = this.hex(a.subarray(1, 17))
    const base = state.team ? 16 : 0
    if (state.stage === 'begin' && a[0] === base + 1 && a.length === 17) {
      if (state.team && (!this.session.team || Date.now() >= state.life))
        return this.closeControl(socket,1000,'renew')
      if (this.owner(id) || this.session.recent.includes(id)) return invalid()
      this.advance(socket, 'challenge', id)
    } else if (state.stage === 'request' && a[0] === base + 2 && id === state.id &&
               a.length >= 45 && a.length <= 17 + (state.team ? 1024 : CONTROL_REQUEST_MAX)) {
      this.advance(socket, 'reply', id)
    } else return invalid()
    try { this.publisher.send(bytes) } catch { this.closeControl(socket, 1011, 'publisher offline') }
  }
  fromPublisher(a) {
    if (a.length < 17) return
    this.sweep()
    const target = this.owner(this.hex(a.subarray(1, 17)))
    if (!target) return
    const state = this.controls.get(target)
    const base = state.team ? 16 : 0
    if ((a[0] & 16) !== base) return
    if (a[0] === base + 3 && (state.team || this.session.cancel) && a.length === 17)
      return this.closeControl(target, 1011, 'chamber unavailable', false)
    const challenge = a[0] === base + 1 && state.stage === 'challenge' && a.length === 33
    const reply = a[0] === base + 2 && state.stage === 'reply' && a.length >= 45 && a.length <= 17 + CONTROL_MAX
    if (!challenge && !reply) return this.closeControl(target, 1003, 'invalid control')
    try { target.send(a.buffer) } catch { return this.closeControl(target, 1011, 'delivery failed') }
    if (reply && state.team && Date.now() < state.life) {
      // A warm connection can carry sequential transactions but never reuses
      // a challenge or transaction id. Only ciphertext reaches this object.
      this.session.recent = [...this.session.recent.slice(1 - RECENT_IDS), state.id]
      this.publisher.serializeAttachment(this.session)
      this.advance(target,'begin')
    } else if (reply) this.closeControl(target, 1000, 'done', false)
    else this.advance(target, 'request', state.id)
  }
  async fetch(request) {
    const path = new URL(request.url).pathname
    if (path === '/v1/publish') {
      if (request.headers.get('Upgrade') !== 'websocket') return empty(426)
      this.disconnect(1000, 'replaced')
      const [client, server] = Object.values(new WebSocketPair())
      const cancel = request.headers.get(CAPABILITY) === CANCEL
      this.publisher = server
      this.ctx.acceptWebSocket(server, ['publisher'])
      const heartbeat = request.headers.get(HEARTBEAT) === 'ping-v1'
      const team = request.headers.get(TEAM_CAP) === TEAM_VERSION
      this.startSession(cancel, heartbeat, team)
      const headers = new Headers()
      if (cancel) headers.set(CAPABILITY, CANCEL)
      if (team) headers.set(TEAM_CAP, TEAM_VERSION)
      if (heartbeat) headers.set(HEARTBEAT, 'ping-v1')
      return new Response(null, { status: 101, webSocket: client, headers })
    }
    if (path === '/v1/control' || path === '/v1/team') {
      const team = path === '/v1/team'
      if (request.headers.get('Upgrade') !== 'websocket') return empty(426)
      if (!this.socket()) return empty(503)
      this.sweep()
      if (team && !this.session.team) return empty(503)
      if (this.full(team)) return empty(429, { 'Retry-After': '1' })
      const [client, server] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(server, ['control'])
      this.advance(server, 'begin', null, team)
      return new Response(null, { status: 101, webSocket: client })
    }
    const publisher = this.socket()
    if (path === '/v1/status') {
      const result = { service: 'lcars-camera-v1', publisher: !!publisher }
      if (publisher && this.session.since) {
        const ping = this.ctx.getWebSocketAutoResponseTimestamp(publisher)
        result.heartbeatAgeMs = ping ? Math.max(0, Date.now() - ping.getTime()) : null
      }
      return Response.json(result, { headers: safeHeaders })
    }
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
    if (this.controls.has(ws)) {
      this.sweep()
      const state = this.controls.get(ws)
      if (state) this.fromViewer(ws, bytes, state)
      return
    }
    if (ws !== this.publisher || ws.readyState !== WebSocket.OPEN) return
    this.lastTraffic = Date.now()
    if (!(bytes instanceof ArrayBuffer)) return this.disconnect(1003, 'invalid frame')
    const a = new Uint8Array(bytes)
    // Even truncated, oversized and orphaned control replies are never JPEGs.
    if ([1,2,3,17,18,19].includes(a[0])) return this.fromPublisher(a)
    if (a.length > MAX || a.length < 5) return this.disconnect(1003, 'invalid frame')
    const now = Date.now()
    if (now - this.asked >= WATCH || (this.frame && now - this.frame.time < 400)) return
    if (a[0] !== 255 || a[1] !== 216 || a[a.length - 2] !== 255 || a[a.length - 1] !== 217) {
      return this.disconnect(1003, 'JPEG required')
    }
    this.clear()
    // Stored only in memory, with no object storage, SQL rows, analytics or frame logs.
    this.frame = { time: now, id: crypto.randomUUID(), data: bytes }
    this.expire = setTimeout(() => this.clear(), TTL)
  }
  webSocketClose(ws) {
    if (ws === this.publisher) this.disconnect(1000, 'done')
    else this.closeControl(ws, 1000, 'done')
  }
  webSocketError(ws) { this.webSocketClose(ws) }
}
