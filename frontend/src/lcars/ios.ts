import { reactive } from 'vue'
import type { DevicePrint } from '@bambulab-p1screen/printer-api'

export const ios = typeof window === 'undefined' ? undefined : window.lcarsIOS
export const handset = reactive({
  serial: ios?.serial ?? '', origin: ios?.origin ?? '',
  supported: ios?.supported ?? false, enabled: ios?.enabled ?? false,
  revision: 0, activityProblem: false,
})
export const resetRelay = (serial = '', origin = '') => {
  handset.serial = serial
  handset.origin = origin
  handset.revision++
}
export const iosRoutes = new Map([
  ['home', '/home'], ['chamber', '/control?m=chamber'], ['temperature', '/control?m=chamber'],
  ['camera', '/home?v=camera'], ['connection', '/setting?v=comms'],
])

const originOK = /^https:\/\/([a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,24}$/
export const validViewer = (origin: string, token: string) =>
  origin.length < 256 && originOK.test(origin) && /^[a-f0-9]{64}$/.test(token)

// A configuration file never activates a connection. The operator reviews the destination first.
export const viewerFields = (text: string) => {
  if (text.length > 2048) throw Error('size')
  const value: unknown = JSON.parse(text)
  if (!value || typeof value !== 'object' || Object.keys(value).sort().join(',') !== 'VIEW_TOKEN,origin') throw Error('viewer')
  const { origin, VIEW_TOKEN: token } = value as Record<string, unknown>
  if (typeof origin !== 'string' || typeof token !== 'string' || !validViewer(origin, token)) throw Error('format')
  return { origin, token }
}

const n = (v: number) => Number.isFinite(v) ? Math.round(v) : 0
export const printReport = (p: DevicePrint | undefined, serial: string, online: boolean, last: number, now = Date.now()) => {
  if (!online || !Number.isFinite(last) || last <= 0 || now < last || now - last > 45000) return { op: 'status', phase: 'OFFLINE' }
  if (!serial || !p) return null
  const phase = p.gcode_state === 'SLICING' ? 'PREPARE' : String(p.gcode_state)
  if (!['PAUSE','PREPARE','RUNNING','FINISH','FAILED','IDLE'].includes(phase)) return null
  if (['RUNNING','PAUSE'].includes(phase) && (!Number.isFinite(p.mc_percent) || p.mc_percent < 0 || p.mc_percent > 100)) return null
  return { op: 'status', phase, job: [serial, p.task_id, p.subtask_id].join('|'), percent: Math.min(100, Math.max(0, n(p.mc_percent))),
    layer: n(p.layer_num), layers: n(p.total_layer_num), minutes: n(p.mc_remaining_time) }
}
let lastSent = ''
let lastTime = 0
let inflight = false
export const reportToIsland = async (p: DevicePrint | undefined, serial: string, online: boolean, last: number, simulated: boolean) => {
  if (!ios || !handset.enabled || inflight || document.hidden) return
  const payload = simulated || !serial ? { op: 'end' } : printReport(p, serial, online, last)
  if (!payload) return
  const id = JSON.stringify(payload)
  const elapsed = Date.now() - lastTime
  if (id === lastSent && elapsed < 30000) return
  inflight = true
  try {
    const ok = await ios.call<boolean>(payload)
    handset.activityProblem = !ok
    lastTime = Date.now()
    lastSent = id
  } catch { handset.activityProblem = true } finally { inflight = false }
}
export const followPrint = async (enabled: boolean) => {
  if (!ios) return
  handset.enabled = await ios.call<boolean>({ op: 'activity', enabled })
  handset.activityProblem = enabled && !handset.enabled
  lastSent = ''
}

export const frameData = (raw: string): Uint8Array => {
  if (!raw || raw.length > 5592408) throw Error('frame size')
  const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0))
  if (bytes.length > 4 * 1024 * 1024 || bytes.length < 5 || bytes[0] !== 255 || bytes[1] !== 216 ||
    bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217) throw Error('jpeg')
  return bytes
}
