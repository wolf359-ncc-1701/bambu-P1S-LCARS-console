import { shallowRef } from 'vue'
import type { Router } from 'vue-router'
import type { DevicePrint } from '@bambulab-p1screen/printer-api'

const PAGE = 'lcars_ios_page_v1'
const PRINT = 'lcars_ios_print_v1'
const MAX_AGE = 30 * 60_000
export const LIVE_MS = 45_000

// Never save a URL, arbitrary query strings, device editors, modal state or commands.
const destinations: Record<string, string[]> = {
  '/home': ['camera'],
  '/control': ['thermal', 'fans', 'speed', 'align', 'chamber'],
  '/setting': ['vessel', 'comms', 'chamber', 'soft', 'diag', 'proto', 'iface',
    'display', 'standby', 'power', 'voice', 'modes'],
  '/files': ['tl', 'local', 'files'],
  '/ams': [],
  '/alerts': [],
}
const safePage = (path: string, tab: unknown) => {
  if (!Object.prototype.hasOwnProperty.call(destinations, path)) return ''
  return typeof tab === 'string' && destinations[path].includes(tab)
    ? path + (path === '/control' ? '?m=' : '?v=') + tab : path
}

// Some LCARS panels change in-place, leaving the route at an earlier deep link.
// Store the visible tab name only, without replaying navigation or changing the URL.
export function rememberIOSSection(path: string, tab: unknown) {
  const page = safePage(path, tab)
  if (!page) return
  try { localStorage.setItem(PAGE, page) } catch { /* storage is optional */ }
}

export function rememberIOSPage(router: Router) {
  const history = router.options.history
  try {
    const saved = localStorage.getItem(PAGE)
    if (history.location === '/' && saved) {
      const [path, tab] = saved.split(/\?[mv]=/)
      if (saved === safePage(path, tab)) history.replace(saved)
    }
  } catch { /* storage is optional */ }
  router.afterEach((to, _from, failure) => {
    if (failure) return
    rememberIOSSection(to.path, to.path === '/control' ? to.query.m : to.query.v)
  })
}

// One slot, invalidated before a device/account change. Never serialize a DevicePrint,
// user, printer identifier, filename, task identifier or a native bridge response.
type Snapshot = {
  at: number, phase: string, percent: number, layer: number | null, layers: number | null, minutes: number | null
}
export const recentPrint = shallowRef<Snapshot>()
let expiry: ReturnType<typeof setTimeout> | undefined
const phases = ['RUNNING', 'PAUSE', 'SLICING', 'PREPARE']
const bounded = (n: unknown, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max
const optional = (n: number, max: number) => bounded(n, max) ? n : null
const recent = (at: number, now = Date.now()) => Number.isSafeInteger(at) && at > 0 && at <= now && now - at < MAX_AGE

export function clearIOSPrint() {
  clearTimeout(expiry)
  recentPrint.value = undefined
  try { localStorage.removeItem(PRINT) } catch { /* memory only */ }
}

function show(snapshot: Snapshot) {
  clearTimeout(expiry)
  recentPrint.value = snapshot
  expiry = setTimeout(clearIOSPrint, MAX_AGE - (Date.now() - snapshot.at))
}

export function expireIOSPrint() {
  // JS timers do not necessarily advance while the scene is suspended.
  if (recentPrint.value && !recent(recentPrint.value.at)) clearIOSPrint()
}

export function restoreIOSPrint() {
  try {
    const s = JSON.parse(localStorage.getItem(PRINT) || 'null')
    if (s && Object.keys(s).sort().join() === 'at,layer,layers,minutes,percent,phase' &&
      recent(s.at) &&
      phases.includes(s.phase) && bounded(s.percent, 100) &&
      [s.layer, s.layers, s.minutes].every(n => n === null || bounded(n, 1000000))) {
      show(s)
      return
    }
  } catch { /* corrupt or unavailable */ }
  clearIOSPrint()
}

export function validIOSStatus(p: Partial<DevicePrint>) {
  if (!p.gcode_state) return false
  if (['RUNNING', 'PAUSE'].includes(p.gcode_state)) {
    const n = p.mc_percent
    return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100
  }
  return ['PREPARE', 'SLICING', 'IDLE', 'FINISH', 'FAILED'].includes(p.gcode_state)
}

export function rememberIOSPrint(p: DevicePrint, at: number) {
  const prev = recentPrint.value
  if (!phases.includes(p.gcode_state) || !validIOSStatus(p)) {
    if (prev) clearIOSPrint()
    return
  }
  const percent = Math.round(['RUNNING', 'PAUSE'].includes(p.gcode_state) ? p.mc_percent : 0)
  const next = { at, phase: p.gcode_state, percent, layer: optional(p.layer_num, 1000000),
    layers: optional(p.total_layer_num, 1000000), minutes: optional(p.mc_remaining_time, 1000000) }
  // Limit synchronous writes during bursts without relying on a last chance background callback.
  if (prev && at >= prev.at && at - prev.at < 15000 && prev.phase === next.phase &&
      prev.percent === percent && prev.layer === next.layer && prev.layers === next.layers && prev.minutes === next.minutes) return
  show(next)
  try { localStorage.setItem(PRINT, JSON.stringify(next)) } catch { /* memory only */ }
}
