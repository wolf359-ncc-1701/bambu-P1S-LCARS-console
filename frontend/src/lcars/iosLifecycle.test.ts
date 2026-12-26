import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

const dial = vi.hoisted(() => vi.fn())
vi.mock('mqtt', () => ({ default: { connect: dial } }))
const saved = new Map<string, string>()
const key = 'lcars_ios_print_v1'
const page = 'lcars_ios_page_v1'
const user = { account: 'example.invalid', username: 'dummy', region: 'china', accessToken: 'test-only' }
const printer = { name: 'not-for-cache', serial: 'SIM-A', from: 'china', connect: 'cloud' }
const status = { gcode_state: 'RUNNING', mc_percent: 61, layer_num: 4, total_layer_num: 10,
  mc_remaining_time: 15, task_id: 'private', subtask_name: 'private', gcode_file: 'private.3mf',
  net: { info: [{ ip: 12345 }] }, extra: 'ignored' }
const makeLink = () => Object.assign(new EventEmitter(), {
  connected: true, end: vi.fn(), reconnect: vi.fn(), publishAsync: vi.fn(async (_t: string, _p: string) => {}),
})
let link: ReturnType<typeof makeLink>
let api: typeof import('../printer')
let store: typeof import('../stores/printer')
let recovery: typeof import('./iosRecovery')
const lifecycle = (s: 'background' | 'foreground') => window.__P1ScreenOnAppLifecycle!(s)
const push = (patch: object) => link.emit('message', 'device/SIM-A/report',
  new TextEncoder().encode(JSON.stringify({ print: { command: 'push_status', ...patch } })))
const live = () => store.usePrinterStore().fresh.value
const boot = async () => {
  vi.resetModules()
  vi.stubGlobal('document', Object.assign(new EventTarget(), {
    hidden: false, documentElement: { hasAttribute: () => false }, createElement: () => ({}),
  }))
  vi.stubGlobal('window', Object.assign(new EventTarget(), {
    setTimeout, clearTimeout,
    lcarsIOS: { user: JSON.stringify(user), call: vi.fn(async () => true) },
    location: { protocol: 'lcars:', host: 'localhost' },
  }))
  api = await import('../printer')
  store = await import('../stores/printer')
  recovery = await import('./iosRecovery')
  const { getCurrentDevice } = await import('../utils/device')
  const connect = () => api.connectPrinter(getCurrentDevice()!)
  const { installIOSLifecycle } = await import('./iosLifecycle')
  installIOSLifecycle(connect)
  store.bindPrinterClient()
  connect()
}
beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-01-01T12:00:00Z') })
  saved.clear()
  saved.set('device', JSON.stringify([printer, { ...printer, serial: 'SIM-B' }]))
  saved.set('current_device', printer.serial)
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => saved.set(k, v),
    removeItem: (k: string) => saved.delete(k),
  })
  dial.mockReset().mockImplementation(() => (link = makeLink()))
  await boot()
})
afterEach(() => {
  store.unbindPrinterClient()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('keeps a suspended link, coalesces UIKit/WebKit signals and requires a real new baseline', async () => {
  link.connected = false
  const { usePlant } = await import('./systems')
  const { connected } = usePlant()
  expect(connected.value).toBe(false)
  link.connected = true
  push(status)
  expect(connected.value).toBe(true)
  expect(live()).toBe(true)
  const original = link
  lifecycle('background')
  window.dispatchEvent(new Event('pagehide'))
  vi.advanceTimersByTime(4000)
  push(status)
  expect(live()).toBe(false)
  expect(connected.value).toBe(false)
  expect(original.end).not.toHaveBeenCalled()
  lifecycle('foreground')
  window.dispatchEvent(new Event('pageshow'))
  lifecycle('foreground')
  expect(link.publishAsync).toHaveBeenCalledTimes(1)
  expect(JSON.parse(link.publishAsync.mock.calls[0][1]).pushing.command).toBe('pushall')
  link.emit('message', 'device/SIM-A/report', new TextEncoder().encode('{"info":{"command":"get_version"}}'))
  for (const patch of [{}, { mc_percent: 99 }, { gcode_state: 'RUNNING', mc_percent: -1 }]) {
    push(patch)
    expect(live()).toBe(false)
    await expect(api.client.request('print.pause')).rejects.toThrow()
  }
  expect(link.publishAsync).toHaveBeenCalledTimes(1)
  push({ gcode_state: 'PAUSE', mc_percent: 72 })
  expect(live()).toBe(true)
  expect(store.usePrinterStore().device.value?.subtask_name).toBeUndefined()
  push({ mc_percent: 73 })
  expect(recovery.recentPrint.value?.percent).toBe(73)
  api.client.setResume()
  expect(link.publishAsync).toHaveBeenCalledTimes(2)
  vi.advanceTimersByTime(5001)
  expect(dial).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(40000)
  expect(live()).toBe(false)
  await expect(api.client.request('system.ledctrl')).rejects.toThrow()
})

it('replaces a silent link once, cancels old watchdogs and retries a failed login immediately', () => {
  push(status)
  lifecycle('background')
  lifecycle('foreground')
  vi.advanceTimersByTime(4000)
  lifecycle('background')
  vi.advanceTimersByTime(3000)
  expect(dial).toHaveBeenCalledTimes(1)
  lifecycle('foreground')
  vi.advanceTimersByTime(5001)
  expect(dial).toHaveBeenCalledTimes(2)
  expect(live()).toBe(false)
  link.connected = false
  link.emit('close')
  lifecycle('background')
  lifecycle('foreground')
  expect(dial).toHaveBeenCalledTimes(3)
  vi.advanceTimersByTime(10000)
  expect(dial).toHaveBeenCalledTimes(3)
})

it('handles a long suspension without running timers and ignores the old socket', () => {
  push(status)
  const old = link
  Object.assign(document, { hidden: true })
  document.dispatchEvent(new Event('visibilitychange'))
  vi.setSystemTime(Date.now() + 180000)
  lifecycle('foreground')
  expect(dial).toHaveBeenCalledTimes(1)
  Object.assign(document, { hidden: false })
  document.dispatchEvent(new Event('visibilitychange'))
  expect(dial).toHaveBeenCalledTimes(2)
  expect(old.listenerCount('message')).toBe(0)
  expect(live()).toBe(false)
  expect(recovery.recentPrint.value?.percent).toBe(61)
  lifecycle('background')
  vi.setSystemTime(Date.now() + 1800000)
  lifecycle('foreground')
  expect(recovery.recentPrint.value).toBeUndefined()
  expect(saved.has(key)).toBe(false)
})

it('does not treat clock rollback, a demo or another connection as a fresh real print', async () => {
  push(status)
  vi.setSystemTime(Date.now() - 1000)
  await expect(api.client.request('print.pause')).rejects.toThrow()
  lifecycle('background')
  lifecycle('foreground')
  expect(saved.has(key)).toBe(false)
  const demo = { send: vi.fn(), close: vi.fn(), onReport: undefined as ((raw: string) => void) | undefined }
  api.client.connectDemo('demo', demo)
  demo.onReport?.(JSON.stringify({ print: { command: 'push_status', ...status } }))
  lifecycle('background')
  lifecycle('foreground')
  vi.advanceTimersByTime(6000)
  expect(api.client.isDemo).toBe(true)
  expect(saved.has(key)).toBe(false)
  expect(demo.close).not.toHaveBeenCalled()
  api.client.disconnect()
})

it('keeps the original non-iOS client and does not persist its reports', async () => {
  vi.resetModules()
  window.lcarsIOS = undefined
  const other = await import('../printer')
  const { PrinterClient } = await import('@bambulab-p1screen/printer-api')
  const { bindPrinterClient, unbindPrinterClient } = await import('../stores/printer')
  expect(other.client.constructor).toBe(PrinterClient)
  bindPrinterClient()
  other.client.connect({ mqttUrl: 'ws://localhost', username: 'dummy', password: 'fake', serial: printer.serial })
  push(status)
  expect(saved.has(key)).toBe(false)
  unbindPrinterClient()
  other.client.disconnect()
})

it('restores only bounded display data after a new document, with no live device or publish authority', async () => {
  push(status)
  expect(JSON.parse(saved.get(key)!)).toEqual({ phase: 'RUNNING', at: Date.now(), percent: 61,
    layer: 4, layers: 10, minutes: 15 })
  vi.clearAllTimers()
  vi.advanceTimersByTime(10000)
  await boot()
  expect(saved.has(key)).toBe(true)
  expect(recovery.recentPrint.value?.percent).toBe(61)
  expect(store.usePrinterStore().device.value).toBeUndefined()
  expect(api.client.device.print).toBeUndefined()
  expect(api.client.lastPrintStatusAt).toBe(0)
  expect(live()).toBe(false)
  await expect(api.client.request('print.stop')).rejects.toThrow()
  expect(link.publishAsync).not.toHaveBeenCalled()
  push({ gcode_state: 'IDLE' })
  expect(recovery.recentPrint.value).toBeUndefined()
  expect(saved.has(key)).toBe(false)
})

it('discards malformed, future, expired and extra data and clears on switch, removal and logout', async () => {
  push(status)
  const valid = JSON.parse(saved.get(key)!)
  for (const bad of [{ percent: 101 }, { at: Date.now() + 1 }, { at: Date.now() - 1800000 },
    { phase: 'UNKNOWN' }, { serial: 'no' }, { minutes: '15' }, { layer: -1 }]) {
    saved.set(key, JSON.stringify({ ...valid, ...bad }))
    recovery.restoreIOSPrint()
    expect(recovery.recentPrint.value).toBeUndefined()
    expect(saved.has(key)).toBe(false)
  }
  const { setCurrentDevice, removeDevice } = await import('../utils/device')
  const { removeCloudUser } = await import('../utils/user')
  push(status)
  setCurrentDevice('SIM-B')
  expect(saved.has(key)).toBe(false)
  setCurrentDevice('SIM-A')
  push(status)
  await removeCloudUser()
  expect(saved.has(key)).toBe(false)
  window.lcarsIOS!.user = JSON.stringify(user)
  push(status)
  removeDevice('SIM-A')
  expect(saved.has(key)).toBe(false)
})

it('restores an allowlisted station before navigation, leaving explicit destinations in charge', async () => {
  const prepare = (initial = '/') => {
    const history = createMemoryHistory()
    history.replace(initial)
    const router = createRouter({ history, routes: [{ path: '/:all(.*)*', component: {} }] })
    recovery.rememberIOSPage(router)
    return router
  }
  const router = prepare()
  await router.replace('/control?m=fans&ios=1&extra=private')
  await router.replace('/setting/device/edit/private')
  expect(saved.get(page)).toBe('/control?m=fans')
  expect(prepare().options.history.location).toBe('/control?m=fans')
  expect(prepare('/home').options.history.location).toBe('/home')
  await router.replace('/setting?v=comms&ios=1')
  recovery.rememberIOSSection('/setting', 'chamber')
  expect(prepare().options.history.location).toBe('/setting?v=chamber')
  recovery.rememberIOSSection('/setting', 'standby')
  expect(prepare().options.history.location).toBe('/setting?v=standby')
  recovery.rememberIOSSection('/files', 'tl')
  expect(prepare().options.history.location).toBe('/files?v=tl')
  recovery.rememberIOSSection('/setting', 'device/add?code=private')
  expect(prepare().options.history.location).toBe('/setting')
  for (const unsafe of ['/home?v=camera&extra=private', '/setting?v=chamber&extra=private', '/setting/device/add', '/control?m=__proto__', '//external']) {
    saved.set(page, unsafe)
    expect(prepare().options.history.location).toBe('/')
  }
})
