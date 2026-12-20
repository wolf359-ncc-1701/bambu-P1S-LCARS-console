import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, shallowRef } from 'vue'
import { GcodeState, type DeviceHMS } from '@bambulab-p1screen/printer-api'
import { i18n } from '../../i18n'
import { lcarsMessages } from '../i18n'
import { brightPref, kiosk, setBright } from '../kiosk'
import { ui } from '../ui'
import { voiceAction } from './actions'
import { registerSurface } from './context'
import { connectVoice, voiceWindow, type Command } from './bridge'
import catalog from './commands.json'
import natural from './natural.json'

const v = vi.hoisted(() => ({
  printer: { isDemo: false, setLight: vi.fn() }, refresh: vi.fn(), lan: vi.fn(),
  demo: { on: false }, align: { editing: false },
  cam: { enabled: false }, enable: vi.fn(), mode: vi.fn(),
  requestChamber: vi.fn(),
  chamber: { hold: { on: false, target: 35 }, stopped: false, relay: false, afterPrint: false, timer: null,
    temp: 29.4, unit: 'C' }, live: vi.fn(),
  bright: vi.fn(), battery: vi.fn(),
  standby: { enabled: true }, enter: vi.fn(),
}))
vi.mock('../../printer', () => ({ client: v.printer, lanTarget: v.lan }))
vi.mock('../../stores/printer', () => ({ refreshPrinter: v.refresh }))
vi.mock('../demo', () => ({ demo: v.demo }))
vi.mock('../align', () => ({ align: v.align }))
vi.mock('../camera', () => ({ cam: v.cam, setCamEnabled: v.enable, setCamMode: v.mode }))
vi.mock('../chamber', () => ({ chamber: v.chamber, chamberLive: v.live, requestChamber: v.requestChamber }))
vi.mock('../standby', () => ({ enterStandby: v.enter, standby: v.standby }))

let scope: ReturnType<typeof effectScope>
i18n.global.mergeLocaleMessage('en', { x: { ...lcarsMessages.en.x, v_no_undo: 'NO ADJUSTMENT TO UNDO' } })
i18n.global.mergeLocaleMessage('zh', lcarsMessages.zh)
beforeEach(() => {
  scope = effectScope()
  i18n.global.locale.value = 'en'
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 31, 23, 50))
  vi.clearAllMocks()
  vi.stubGlobal('window', { P1ScreenBridge: { setBrightness: v.bright, getBattery: v.battery } })
  vi.stubGlobal('localStorage', { setItem: vi.fn() })
  v.battery.mockReturnValue(JSON.stringify({ level: 85, temp: 31.1 }))
  Object.assign(brightPref, { auto: false, level: .5 })
  kiosk.canDim = true
  kiosk.battery = null
  v.demo.on = v.printer.isDemo = v.align.editing = false
  ui.hold = ui.ackedError = 0
  ui.keypad.show = ui.confirm.show = ui.chamberHistory = false
  ui.voiceBrief = null
  v.chamber.unit = 'C'
  v.chamber.hold.on = v.chamber.stopped = v.chamber.relay = v.chamber.afterPrint = false
  v.live.mockReturnValue(true)
  v.lan.mockReturnValue('local')
})

afterEach(() => {
  scope.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function setup() {
  const currentRoute = shallowRef({ path: '/setting', fullPath: '/setting' })
  const visit = (fullPath: string) => { currentRoute.value = { path: fullPath.split('?')[0], fullPath } }
  const guards = new Set<(to: { fullPath: string }) => false | void>()
  const router = {
    currentRoute, guards,
    beforeResolve(guard: (to: { fullPath: string }) => false | void) {
      guards.add(guard)
      return () => guards.delete(guard)
    },
    replace: vi.fn(async (url: string): Promise<void | boolean> => {
      await Promise.resolve()
      if (Array.from(guards).some(guard => guard({ fullPath: url }) === false)) return true
      visit(url)
    }),
    back: vi.fn(),
  }
  const plant = { connected: { value: true }, active: { value: false }, printing: { value: false }, condition: shallowRef('green'),
    device: { value: { mc_percent: 31, mc_remaining_time: 19, nozzle_temper: 210.2, bed_temper: 47,
      gcode_state: GcodeState.Idle, layer_num: 15, total_layer_num: 50, print_error: 0, hms: [] as DeviceHMS[] } } }
  const dispatch = scope.run(() => voiceAction(...[router, plant] as unknown as Parameters<typeof voiceAction>))!
  const run = (id: Command, value?: number) => dispatch(id, 21, value)
  return { ...plant, ...router, run, visit, dispatch }
}

it('sets the chamber directly from any ordinary page and never routes a parameter into setup', async () => {
  const a = setup()
  v.requestChamber.mockResolvedValue('ok')
  for (const page of ['/setting', '/home', '/files', '/control', '/ams']) {
    a.visit(page)
    expect(await a.run('chamberSet', 350)).toMatchObject({ accepted: true, detail: 'HOLD TARGET 35°C' })
    expect(v.requestChamber).toHaveBeenLastCalledWith('chamberSet', 350, expect.any(Function))
  }
  expect(a.replace).not.toHaveBeenCalled()
  expect((await a.run('chamberTarget')).detail).toBe('HOLD TARGET 35°C')
  ui.confirm.show = true
  expect((await a.run('chamberSet', 350)).accepted).toBe(false)
  ui.confirm.show = false
  v.demo.on = true
  expect((await a.run('chamberSet', 350)).accepted).toBe(false)
  expect(v.requestChamber).toHaveBeenCalledTimes(5)
})

it('cancels a lazy voice navigation before it commits without blocking later touch navigation', async () => {
  const a = setup()
  const task = new AbortController()
  const pending = a.dispatch('home', 31, undefined, task.signal)
  expect(a.guards.size).toBe(1)
  task.abort()
  expect((await pending).accepted).toBe(false)
  expect(a.currentRoute.value.fullPath).toBe('/setting')
  expect(a.guards.size).toBe(0)
  await a.replace('/home')
  expect(a.currentRoute.value.fullPath).toBe('/home')
})

function running() {
  const a = setup()
  a.active.value = a.printing.value = true
  a.device.value.gcode_state = GcodeState.Running
  return a
}

it('executes in place across the console and respects all modal locks', async () => {
  const a = setup()
  vi.stubGlobal('document', { hidden: false })
  const requestTemperature = vi.fn(async () => ({}))
  Object.assign(v.printer, { connectOptions: { serial: 'fixture' }, mqttClient: { connected: true },
    lastPrintStatusAt: Date.now(), device: { print: a.device.value }, requestTemperature })
  for (const page of ['/home', '/control', '/files', '/ams', '/setting']) {
    a.visit(page)
    a.dispatch.beginPrinterTurn()
    expect((await a.run('bedSet', 60)).accepted, page).toBe(true)
    expect((await a.run('bedSet', 60)).accepted).toBe(false)
    expect(a.currentRoute.value.path).toBe(page)
  }
  a.visit('/setting/device')
  a.dispatch.beginPrinterTurn()
  expect((await a.run('nozzleSet', 220)).accepted).toBe(false)
  a.visit('/home')
  for (const modal of [ui.keypad, ui.confirm]) {
    a.dispatch.beginPrinterTurn()
    modal.show = true
    expect((await a.run('nozzleSet', 220)).accepted).toBe(false)
    modal.show = false
  }
  a.dispatch.beginPrinterTurn()
  v.demo.on = true
  expect((await a.run('nozzleSet', 220)).accepted).toBe(false)
  expect(requestTemperature).toHaveBeenCalledTimes(5)
  expect(a.replace).not.toHaveBeenCalled()
  expect(v.requestChamber).not.toHaveBeenCalled()
})

it('keeps the original fixed keyword catalog limited to explicit light switches for device writes', async () => {
  const a = setup()
  for (const id of Object.keys(catalog) as Command[]) {
    if (id === 'cancel') continue // consumed by the native turn, before dispatch
    const release = id === 'files' ? registerSurface({ name: 'files', handle: key => key === 'files' }) : undefined
    try {
      const result = await a.run(id)
      expect(result.accepted, id).toBe(true)
    } finally { release?.() }
  }
  expect(v.printer.setLight.mock.calls).toEqual([['chamber_light', true], ['chamber_light', false]])
  expect(v.refresh).toHaveBeenCalledTimes(2)
})

it('will not accept device commands in a demo, modal, calibration or disconnected session', async () => {
  const a = setup()
  v.demo.on = true
  expect((await a.run('lightOn')).accepted).toBe(false)
  v.demo.on = false
  v.printer.isDemo = true
  expect((await a.run('lightOn')).accepted).toBe(false)
  v.printer.isDemo = false
  ui.confirm.show = true
  expect((await a.run('lightOff')).accepted).toBe(false)
  expect((await a.run('micOff')).accepted).toBe(true)
  ui.confirm.show = false
  v.align.editing = true
  expect((await a.run('lightOff')).accepted).toBe(false)
  v.align.editing = false
  a.connected.value = false
  expect((await a.run('lightOff')).accepted).toBe(false)
  expect((await a.run('progress')).accepted).toBe(false)
  expect(v.printer.setLight).not.toHaveBeenCalled()
})

it('keeps control in the foreground during a job, heat regulation or lost telemetry', async () => {
  const a = setup()
  a.active.value = true
  expect((await a.run('phoneSettings')).accepted).toBe(false)
  expect((await a.run('volumeDown')).accepted).toBe(true)
  a.active.value = false
  v.chamber.hold.on = true
  expect((await a.run('calculator')).accepted).toBe(false)
  v.chamber.stopped = true
  v.live.mockReturnValue(false)
  expect((await a.run('phoneCamera')).accepted).toBe(false)
  v.live.mockReturnValue(true)
  expect((await a.run('calculator')).accepted).toBe(true)
  v.chamber.afterPrint = true
  expect((await a.run('clockApp')).accepted).toBe(false)
  a.condition.value = 'red'
  expect((await a.run('standby')).accepted).toBe(false)
  expect((await a.run('alerts')).accepted).toBe(true)
  expect(v.enter).not.toHaveBeenCalled()
})

it('reads separate sensors and only opens a printer camera with a LAN target', async () => {
  const a = setup()
  expect((await a.run('batteryTemp')).reading).toBe(31.1)
  expect(a.replace).toHaveBeenLastCalledWith('/setting?v=power&turn=21')
  expect((await a.run('battery')).reading).toBe(85)
  expect((await a.run('bed')).reading).toBe(47)
  expect((await a.run('temperature')).reading).toBe(210.2)
  expect((await a.run('chamber')).reading).toBe(29.4)
  v.lan.mockReturnValue(null)
  expect((await a.run('camera')).accepted).toBe(false)
  expect(v.enable).not.toHaveBeenCalled()
  v.lan.mockReturnValue('local')
  await a.run('snapshot')
  expect(v.mode).toHaveBeenCalledWith('snap')
  expect(v.enable).toHaveBeenCalledWith(true)
  expect(a.replace).toHaveBeenLastCalledWith('/home?v=camera&turn=21')
})

it('accepts neither arbitrary actions nor hidden confirmation requests', async () => {
  const a = setup()
  for (const id of ['constructor', 'toString', 'setHeating', 'launch', 'ok', 'cancel']) {
    expect((await a.run(id as Command)).accepted).toBe(false)
  }
  expect(a.replace).not.toHaveBeenCalled()
})

it('accepts integer percentages only on level commands, with no inline ticket parsing', async () => {
  const a = setup()
  for (const id of ['brightnessLevel', 'volumeLevel'] as const) {
    for (const value of [undefined, null, '40', NaN, Infinity, -1, 100.01, 101, 2.5]) {
      expect((await a.run(id, value as number)).accepted).toBe(false)
    }
    for (const ticket of [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect((await a.dispatch(id, ticket, 40)).accepted).toBe(false)
    }
    expect((await a.run((id + ':40') as Command)).accepted).toBe(false)
  }
  expect((await a.run('lightOn', 40)).accepted).toBe(false)
  expect((await a.run('undo')).accepted).toBe(false)
  expect(v.printer.setLight).not.toHaveBeenCalled()
  expect(v.bright).not.toHaveBeenCalled()
  for (const value of [0, 40, 100]) {
    expect(await a.run('volumeLevel', value)).toEqual({ accepted: true })
    expect(await a.run('brightnessLevel', value)).toMatchObject({ accepted: true, detail: Math.max(5, value) + '%' })
    expect(v.bright).toHaveBeenLastCalledWith(Math.max(5, value) / 100)
  }
  kiosk.canDim = false
  expect((await a.run('brightnessLevel', 10)).accepted).toBe(false)
  expect(v.bright).toHaveBeenCalledTimes(3)
})

it('claims the exact token before dispatch and distinguishes native volume undo from local brightness undo', async () => {
  const a = setup()
  const bridge = { connectVoice: vi.fn(), configureVoice: vi.fn(), claimVoice: vi.fn(() => true),
    completeVoice: vi.fn(), setBrightness: v.bright }
  const host = { P1ScreenBridge: bridge, __lcarsVoice: undefined as
    undefined | ((event: Record<string, unknown>) => Promise<void>) }
  vi.stubGlobal('window', host)
  const close = connectVoice({ wake: vi.fn(), perform: a.dispatch, notify: vi.fn() })
  const send = (state: string, extra = {}) => host.__lcarsVoice!({
    state, ticket: 0, action: '', outcome: '', enabled: true, cues: false, replies: false, readouts: false, ...extra,
  })
  const turn = async (ticket: number, action: string) => {
    await send('listening')
    await send('working', { ticket, action })
    expect(bridge.claimVoice).toHaveBeenLastCalledWith(ticket, action)
  }
  try {
    await turn(1, 'volumeLevel:40')
    expect(bridge.completeVoice).toHaveBeenLastCalledWith(1, true, -1)
    await send('ready', { outcome: 'ok', volume: 38 })
    expect(voiceWindow).toMatchObject({ phase: 'ok', command: 'volumeLevel', value: 40, detail: '38%' })
    await turn(2, 'undo')
    expect(bridge.completeVoice).toHaveBeenLastCalledWith(2, true, -1)
    await send('ready', { outcome: 'failed' })
    expect(voiceWindow.phase).toBe('failed')
    expect(v.bright).not.toHaveBeenCalled()
    await turn(3, 'brightnessLevel:0')
    await send('ready', { outcome: 'ok' })
    expect(voiceWindow.detail).toBe('5%')
    await turn(4, 'undo')
    expect(bridge.completeVoice).toHaveBeenLastCalledWith(4, true, 50)
    await send('ready', { outcome: 'ok' })
    await turn(5, 'undo')
    expect(bridge.completeVoice).toHaveBeenLastCalledWith(5, false, -1)
    await send('ready', { outcome: 'failed' })
    expect(voiceWindow).toMatchObject({ phase: 'failed', detail: 'NO ADJUSTMENT TO UNDO' })
    bridge.claimVoice.mockReturnValueOnce(false)
    await turn(6, 'brightnessLevel:90')
    expect(brightPref.level).toBe(.5)
    expect(bridge.completeVoice).toHaveBeenCalledTimes(5)
    await send('ready')
    await turn(7, 'volumeLevel:90')
    await send('ready', { outcome: 'failed' })
    expect(voiceWindow).toMatchObject({ phase: 'failed', detail: '' })
  } finally { close() }
})

it('restores one change including the saved automatic preference and the kiosk floor', async () => {
  const a = setup()
  brightPref.auto = true
  expect((await a.run('brightnessLevel', 0)).detail).toBe('5%')
  expect(brightPref).toEqual({ auto: false, level: .05 })
  await a.run('briefing')
  vi.advanceTimersByTime(29_999)
  expect(await a.run('undo')).toMatchObject({ accepted: true, reading: 0, detail: 'AUTO BRIGHTNESS' })
  expect(brightPref).toEqual({ auto: true, level: .5 })
  expect(v.bright).toHaveBeenLastCalledWith(-1)
  expect(await a.run('undo')).toMatchObject({ accepted: false, detail: 'NO ADJUSTMENT TO UNDO' })

  await a.run('lowBright')
  await a.run('autoBright')
  expect(await a.run('undo')).toMatchObject({ accepted: true, reading: 8, detail: 'BRIGHTNESS 8%' })
  expect(brightPref).toEqual({ auto: false, level: .08 })
  expect((await a.run('undo')).accepted).toBe(false)
})

it('explains an unavailable undo in the current locale even without a dedicated translation', async () => {
  const a = setup()
  for (const locale of ['zh', 'zh-Hant'] as const) {
    i18n.global.locale.value = locale
    const result = await a.run('undo')
    expect(result.accepted).toBe(false)
    expect(result.detail).toContain('撤')
    expect(result.detail).toMatch(/无|無/)
  }
})

it('invalidates brightness undo on manual changes, even a round trip, and after 30 seconds', async () => {
  const a = setup()
  await a.run('fullBright')
  setBright({ level: .6 })
  setBright({ level: 1 })
  expect((await a.run('undo')).accepted).toBe(false)
  expect(brightPref.level).toBe(1)
  await a.run('dimmer')
  setBright({ auto: true })
  expect((await a.run('undo')).accepted).toBe(false)
  expect(brightPref.auto).toBe(true)
  await a.run('midBright')
  vi.advanceTimersByTime(30_001)
  expect((await a.run('undo')).accepted).toBe(false)
  expect(brightPref.level).toBe(.5)
  await a.run('brighter')
  kiosk.canDim = false
  expect((await a.run('undo')).accepted).toBe(false)
  expect(brightPref.level).toBe(.65)
})

it('delegates only the latest volume adjustment once and never replays an older brightness', async () => {
  const a = setup()
  for (const id of ['volumeLevel', 'volumeUp', 'volumeDown', 'mute', 'unmute'] as const) {
    await a.run('dimmer')
    const level = brightPref.level
    await a.run(id, id === 'volumeLevel' ? 40 : undefined)
    const result = await a.run('undo')
    expect(result.accepted, id).toBe(true)
    expect(result.reading).toBeUndefined()
    expect(brightPref.level).toBe(level)
    expect((await a.run('undo')).accepted).toBe(false)
  }
  await a.run('volumeUp')
  await a.run('fullBright')
  expect(await a.run('undo')).toMatchObject({ accepted: true, reading: 5 })
  expect((await a.run('undo')).accepted).toBe(false)
  await a.run('volumeDown')
  vi.advanceTimersByTime(30_001)
  expect((await a.run('undo')).accepted).toBe(false)
})

it('shares real brief readings, including a local day rollover, layer zero and the last layer', async () => {
  const a = running()
  expect(await a.run('eta')).toMatchObject({ accepted: true, detail: '01/01 00:09', reading: 19 })
  expect(ui.voiceBrief).toBe('status')
  expect(await a.run('layer')).toMatchObject({ accepted: true, reading: 15, detail: '15 / 50' })
  expect(await a.run('remainingLayers')).toMatchObject({ accepted: true, reading: 35, detail: '35' })
  a.device.value.layer_num = 50
  expect(await a.run('remainingLayers')).toMatchObject({ accepted: true, reading: 0, detail: '0' })
  a.device.value.layer_num = 0
  a.device.value.mc_remaining_time = 0
  expect(await a.run('layer')).toMatchObject({ accepted: true, reading: 0, detail: '0 / 50' })
  expect(await a.run('eta')).toMatchObject({ accepted: true, detail: '23:50', reading: 0 })
  expect(a.replace).not.toHaveBeenCalled()
})

it('rejects stale, unavailable and inconsistent job readings without opening an empty report', async () => {
  const a = running()
  const p = a.device.value
  const unavailable = async () => {
    for (const id of ['eta', 'layer', 'remainingLayers'] as const) {
      const result = await a.run(id)
      expect(result.accepted, id).toBe(false)
      expect(result.detail).toBeTruthy()
      expect(result.reading).toBeUndefined()
    }
    expect(ui.voiceBrief).toBeNull()
  }
  a.connected.value = false
  await unavailable()
  a.connected.value = true
  a.printing.value = false
  await unavailable()
  a.printing.value = true
  p.gcode_state = GcodeState.Prepare
  await unavailable()
  p.gcode_state = GcodeState.Pause
  expect((await a.run('eta')).accepted).toBe(false)
  p.gcode_state = GcodeState.Running
  p.mc_remaining_time = -1
  p.layer_num = 51
  await unavailable()
  p.mc_remaining_time = Infinity
  p.layer_num = 4.5
  await unavailable()
  p.layer_num = 4
  p.total_layer_num = 0
  expect((await a.run('remainingLayers')).accepted).toBe(false)
  expect(await a.run('layer')).toMatchObject({ reading: 4, detail: '4' })
})

it('keeps the phone, chamber and printer independent in reports and KWS details', async () => {
  const a = running()
  i18n.global.locale.value = 'zh'
  expect((await a.run('briefing')).detail).toContain('31%')
  expect(ui.voiceBrief).toBe('status')
  expect((await a.run('nightWatch')).detail).toContain('01/01 00:09')
  expect(ui.voiceBrief).toBe('night')
  expect((await a.run('thermalReport')).detail).toBe('喷嘴 210.2°C · 热床 47°C · 仓温 29.4°C · 电池 31.1°C')
  expect(ui.voiceBrief).toBe('thermal')
  expect(v.bright).not.toHaveBeenCalled()
  expect(v.enter).not.toHaveBeenCalled()
  expect((await a.run('temperature')).detail).toBe('210.2°C')
  expect(ui.voiceBrief).toBeNull()
  expect((await a.run('bed')).detail).toBe('47°C')
  expect((await a.run('battery')).detail).toBe('85%')
  expect((await a.run('batteryTemp')).detail).toBe('31.1°C')
  a.connected.value = false
  v.chamber.unit = 'F'
  v.battery.mockReturnValue(JSON.stringify({ level: 0, temp: -1 }))
  const bay = await a.run('chamber')
  expect(bay.detail).toBe('29.4°F')
  expect(bay.reading).toBeUndefined() // native KWS speaks Celsius only
  expect((await a.run('thermalReport')).detail).toBe('仓温 29.4°F')
  expect((await a.run('briefing')).detail).toBe('未连接打印机 · 电池 0%')
  v.live.mockReturnValue(false)
  expect((await a.run('thermalReport')).detail).toBe('无数据')
  expect((await a.run('batteryTemp')).reading).toBeUndefined()
})

it('diagnoses warnings and errors without acknowledging them or enabling other red-alert commands', async () => {
  const a = running()
  expect((await a.run('diagnose')).accepted).toBe(true)
  expect(ui.voiceBrief).toBe('status')
  a.condition.value = 'yellow'
  a.device.value.hms = [{ attr: 1, code: 2, action: 0, timestamp: 0 }]
  expect((await a.run('diagnose')).detail).toContain('1')
  expect(a.replace).toHaveBeenLastCalledWith('/alerts')
  expect(ui.voiceBrief).toBeNull()
  a.visit('/home')
  await a.run('nightWatch')
  expect(ui.voiceBrief).toBe('night')
  a.device.value.print_error = 0x123400ff
  a.condition.value = 'red'
  expect(ui.voiceBrief).toBeNull()
  ui.ackedError = 9
  for (const id of Object.keys(natural) as Command[]) {
    if (id !== 'diagnose') expect((await a.run(id, levelFor(id))).accepted, id).toBe(false)
  }
  expect(a.currentRoute.value.path).toBe('/home')
  expect((await a.run('diagnose')).detail).toContain('1234-00FF')
  expect(a.currentRoute.value.path).toBe('/alerts')
  expect(ui.ackedError).toBe(9)
  expect(ui.chamberHistory).toBe(false)
  expect(ui.voiceBrief).toBeNull()
  expect(v.bright).not.toHaveBeenCalled()
  expect(v.enter).not.toHaveBeenCalled()
})

const levelFor = (id: Command) => id === 'brightnessLevel' || id === 'volumeLevel' ? 40 : undefined

it('keeps every new action behind the existing console interlocks', async () => {
  const a = running()
  const blocked = async () => {
    for (const id of Object.keys(natural) as Command[]) {
      expect((await a.run(id, levelFor(id))).accepted, id).toBe(false)
    }
    expect((await a.run('micOff')).accepted).toBe(true)
  }
  for (const lock of [v.demo, ui.keypad, ui.confirm]) {
    if ('on' in lock) lock.on = true
    else lock.show = true
    await blocked()
    if ('on' in lock) lock.on = false
    else lock.show = false
  }
  v.printer.isDemo = true
  await blocked()
  v.printer.isDemo = false
  v.align.editing = true
  await blocked()
  v.align.editing = false
  ui.hold = 1
  await blocked()
  ui.hold = 0
  a.visit('/setting/device/edit/123')
  await blocked()
  expect(ui.chamberHistory).toBe(false)
  expect(ui.voiceBrief).toBeNull()
  expect(a.replace).not.toHaveBeenCalled()
  expect(v.bright).not.toHaveBeenCalled()
  expect(v.printer.setLight).not.toHaveBeenCalled()
})

it('reissues each archive range, switches views in place and dismisses only an open overlay', async () => {
  const a = setup()
  await a.run('nightWatch')
  let seq = ui.chamberHistorySeq
  for (const [id, range] of [['historyHour', '1h'], ['historySix', '6h'], ['historyDay', '24h'],
    ['historyWeek', '7d'], ['historyWeek', '7d'], ['history', 'all']] as const) {
    expect((await a.run(id)).accepted, id).toBe(true)
    expect(ui.chamberHistory).toBe(true)
    expect(ui.chamberHistoryRange).toBe(range)
    expect(ui.chamberHistorySeq).toBe(++seq)
    expect(ui.voiceBrief).toBeNull()
  }
  expect((await a.run('dismiss')).accepted).toBe(true)
  expect(ui.chamberHistory).toBe(false)
  await a.run('historyDay')
  await a.run('briefing')
  expect(ui.chamberHistory).toBe(false)
  expect(ui.voiceBrief).toBe('status')
  expect((await a.run('dismiss')).accepted).toBe(true)
  expect(ui.voiceBrief).toBeNull()
  expect((await a.run('dismiss')).accepted).toBe(false)
  expect(a.replace).not.toHaveBeenCalled()
})

it('goes back through known internal views only, preserving a failed navigation for retry', async () => {
  const a = setup()
  expect((await a.run('goBack')).accepted).toBe(false)
  await a.run('fans')
  a.visit('/files')
  await a.run('historySix')
  await a.run('goBack')
  expect(ui.chamberHistory).toBe(false)
  await a.run('thermalReport')
  await a.run('goBack')
  expect(ui.voiceBrief).toBeNull()
  expect(a.currentRoute.value.path).toBe('/files')
  a.replace.mockResolvedValueOnce(true)
  expect((await a.run('goBack')).accepted).toBe(false)
  expect((await a.run('goBack')).accepted).toBe(true)
  expect(a.currentRoute.value.fullPath).toBe('/control?m=fans')
  await a.run('goBack')
  expect(a.currentRoute.value.path).toBe('/setting')
  expect((await a.run('goBack')).accepted).toBe(false)
  a.visit('/setting/device/add')
  a.visit('/home?v=camera&turn=123')
  a.visit('/files')
  await a.run('goBack')
  expect(a.replace).toHaveBeenLastCalledWith('/home')
  expect(a.replace).not.toHaveBeenCalledWith('/setting/device/add')
  expect(a.back).not.toHaveBeenCalled()
})

it('routes straight from a brief to home for G-code, and only asks the home view for a stop dialog', async () => {
  const a = running()
  await a.run('briefing')
  const handle = vi.fn(() => true)
  const off = registerSurface({ name: 'home', handle })
  try {
    expect((await a.run('codeOpen')).accepted).toBe(true)
    expect(a.replace).toHaveBeenCalledWith('/home')
    expect(ui.voiceBrief).toBeNull()
    expect(handle).toHaveBeenCalledWith('codeOpen', undefined)
    expect((await a.run('stopRequest')).accepted).toBe(true)
    expect(handle).toHaveBeenCalledWith('stopRequest', undefined)
    a.active.value = false
    expect((await a.run('stopRequest')).accepted).toBe(false)
    expect(handle).toHaveBeenCalledTimes(2)
    expect((await a.run('showNumbers' as Command)).accepted).toBe(false)
  } finally { off() }
})

it('opens history before a chart action and drops late work when interrupted', async () => {
  const a = setup()
  const handle = vi.fn(() => true)
  const task = new AbortController()
  const turn = a.dispatch('chartIn', 7, undefined, task.signal)
  expect(ui.chamberHistory).toBe(true)
  task.abort()
  const off = registerSurface({ name: 'history', handle })
  try {
    expect((await turn).accepted).toBe(false)
    expect(handle).not.toHaveBeenCalled()
    expect((await a.run('bedTrace')).accepted).toBe(true)
    expect(handle).toHaveBeenCalledExactlyOnceWith('bedTrace', undefined)
  } finally { off() }
})

it('plays a downloaded recording without requiring a LAN scan', async () => {
  const a = setup()
  const handle = vi.fn(() => true)
  const off = registerSurface({ name: 'timelapse', handle, loading: () => true, localLoading: () => false })
  try {
    expect((await a.run('recordLatest')).accepted).toBe(true)
    expect(a.replace).toHaveBeenCalledWith('/files?v=local')
    expect(handle).toHaveBeenCalledExactlyOnceWith('recordLatest', undefined)
  } finally { off() }
})

it('uses playback locally and exits the player for a new destination, never another modal', async () => {
  const a = setup()
  const off = registerSurface({ name: 'player', handle: id => {
    if (id === 'recordPause') return true
    if (id === 'recordClose') { ui.hold--; off(); return true }
  } })
  try {
    ui.hold = 2
    expect((await a.run('recordPause')).accepted).toBe(false)
    expect((await a.run('settings')).accepted).toBe(false)
    ui.hold = 1
    expect((await a.run('recordPause')).accepted).toBe(true)
    expect((await a.run('settingsChamber')).accepted).toBe(true)
    expect(a.replace).toHaveBeenCalledWith('/setting?v=chamber&turn=21')
    expect(ui.hold).toBe(0)
  } finally { off() }
})

it('uses the same mounted file view for a local name and leaves the phrase out of the route', async () => {
  const a = running()
  const findFile = vi.fn(() => ({ accepted: true }))
  const remove = registerSurface({ name: 'files', handle: id => id === 'files', findFile })
  try {
    expect((await a.dispatch('findFile', 41, undefined, undefined, 'outer shell')).accepted).toBe(true)
    expect(findFile).toHaveBeenCalledExactlyOnceWith('outer shell')
    expect(a.currentRoute.value.fullPath).toBe('/files?v=files')
    expect((await a.dispatch('findFile', 42, undefined, undefined, '../outer shell')).accepted).toBe(false)
    expect((await a.dispatch('home', 43, undefined, undefined, 'outer shell')).accepted).toBe(false)
    expect(findFile).toHaveBeenCalledOnce()
  } finally { remove() }
})

it('cannot select tabs, buttons or settings by a number', async () => {
  for (const name of ['control', 'voice', 'setting', 'home', 'camera'] as const) {
    const a = setup()
    const handle = vi.fn(() => true)
    const off = registerSurface({ name, handle })
    try {
      expect((await a.run('pick', 2)).accepted).toBe(false)
      expect(handle).not.toHaveBeenCalled()
    } finally { off() }
  }
})
