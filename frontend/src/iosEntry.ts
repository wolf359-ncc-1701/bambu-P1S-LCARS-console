// Separate Vite entry for the bundled WKWebView only. Install the two narrow transports
// before mqtt.js is evaluated. Web/Android retain their normal network stack.
type Message = { op: string, [key: string]: unknown }
type IOS = {
  call: <T = unknown>(message: Message) => Promise<T>
  socketEvent: (id: number, event: string, bytes: string) => void
  user: string
  origin: string
  serial: string
  enabled: boolean
  supported: boolean
  chamberHost?: string
  cutout?: { side: 'left' | 'right', margin: number }
  navigate?: (page: string) => void
}

declare global {
  interface Window {
    lcarsIOS?: IOS
    webkit?: { messageHandlers?: { lcars?: { postMessage: IOS['call'] } } }
  }
}
const handler = window.webkit?.messageHandlers?.lcars
if (!handler) throw Error('Native console unavailable')
const call: IOS['call'] = msg => handler.postMessage(msg)
const rawFetch = window.fetch.bind(window)
window.fetch = async (input, init) => {
  if (typeof input === 'string' && input.startsWith('/api/https/')) {
    const target = new URL('https://' + input.slice('/api/https/'.length))
    if (target.port || target.username || target.password || target.hash) throw Error('Invalid cloud URL')
    const headers: Record<string, string> = {}
    new Headers(init?.headers).forEach((value, key) => { headers[key] = value })
    const res = await call<{status: number, text: string}>({
      op: 'http', host: target.hostname, path: target.pathname + target.search,
      method: init?.method ?? 'GET', body: init?.body ?? '', headers,
    })
    return new Response(res.status === 204 ? null : res.text, { status: res.status, headers: { 'Content-Type': 'application/json' } })
  }
  // Native iOS never exports diagnostics or a thermostat log over HTTP.
  if (typeof input === 'string' && input.startsWith('/api/')) return new Response(null, { status: 404 })
  return rawFetch(input, init)
}

const sockets = new Map<number, Broker>()
let nextSocket = 0

class Broker extends EventTarget {
  readonly OPEN = 1
  readonly id = ++nextSocket
  readonly protocol = 'mqtt'
  readyState = 0
  binaryType = 'arraybuffer'
  bufferedAmount = 0
  constructor(readonly url: string, host: string) {
    super()
    sockets.set(this.id, this)
    call({ op: 'open', id: this.id, host }).catch(() => this.signal('error'))
  }
  signal(type: string, bytes = '') {
    if (this.readyState === 3) return
    if (type === 'open') {
      if (this.readyState !== 0) return
      this.readyState = 1
      this.dispatchEvent(new Event('open'))
    } else if (type === 'message') {
      if (this.readyState !== 1) return
      const array = Uint8Array.from(atob(bytes), char => char.charCodeAt(0))
      this.dispatchEvent(new MessageEvent('message', { data: array.buffer }))
    } else {
      this.readyState = 3
      sockets.delete(this.id)
      if (type === 'error') this.dispatchEvent(new Event('error'))
      this.dispatchEvent(new CloseEvent('close', { code: type === 'error' ? 1006 : 1000 }))
    }
  }
  send(chunk: Uint8Array | ArrayBuffer | string) {
    if (this.readyState !== this.OPEN) throw Error('Broker closed')
    const data = typeof chunk === 'string' ? new TextEncoder().encode(chunk) :
      chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk)
    let raw = ''
    for (let i = 0; i < data.length; i += 0x4000) raw += String.fromCharCode(...data.subarray(i, i + 0x4000))
    this.bufferedAmount += data.length
    call({ op: 'write', id: this.id, bytes: btoa(raw) }).catch(() => {
      this.close()
    }).finally(() => { this.bufferedAmount -= data.length })
  }
  close() {
    if (this.readyState >= 2) return
    this.readyState = 2
    call({ op: 'close', id: this.id }).then(() => this.signal('close'), () => this.signal('error'))
  }
}
window.WebSocket = new Proxy(window.WebSocket, {
  construct(Original, args) {
    const url = new URL(String(args[0]))
    if (url.origin === 'wss://mq.sinilink.com' && url.pathname === '/mqtt') return Reflect.construct(Original, args)
    if (url.protocol !== 'ws:' || url.host !== 'localhost' || url.pathname !== '/tls') throw Error('Unsupported link')
    const broker = /^mqtts:\/\/((?:us|cn)\.mqtt\.bambulab\.com):8883$/.exec(url.searchParams.get('url') ?? '')
    if (!broker) throw Error('Cloud MQTT only')
    return new Broker(url.href, broker[1])
  },
})

async function start() {
  const setup = await call<Pick<IOS, 'user' | 'origin' | 'serial' | 'enabled' | 'supported'>>({ op: 'bootstrap' })
  window.lcarsIOS = { ...setup, call, socketEvent: (id, kind, data) => sockets.get(id)?.signal(kind, data) }
  await import('./main')
}
void start().catch(() => { document.body.textContent = 'LCARS · 请解锁后重试  /  Unlock and retry' })
export {}
