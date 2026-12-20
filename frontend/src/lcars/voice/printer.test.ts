import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, shallowRef } from 'vue'
import {
  CurrentStage, GcodeState, LightMode, LightType, type DevicePrint, type DemoLink,
} from '@bambulab-p1screen/printer-api'
import { client } from '../../printer'
import { i18n } from '../../i18n'
import { lcarsMessages } from '../i18n'
import { closeConfirm, ui } from '../ui'
import { printerControl } from './printer'
import { decodePrinter, printerWrites, validPrinterValue } from './printerProtocol'
import { modelActions, type Command } from './bridge'

vi.mock('../../printer', async () => {
  const { PrinterClient } = await import('@bambulab-p1screen/printer-api')
  return { client: new PrinterClient() }
})
vi.mock('../../stores/printer', () => ({ refreshPrinter: vi.fn() }))
vi.mock('../sfx', () => ({ play: vi.fn() }))

// Exercise the real MQTT serializer against a memory-only link. It has no
// network socket, cannot subscribe to any real printer and never connects.
const sent: { command: string, param: string, [key: string]: unknown }[] = []
const sample = () => ({
  task_id: 'example', subtask_id: '1', subtask_name: 'test-part', gcode_state: GcodeState.Idle,
  nozzle_temper: 208.5, nozzle_target_temper: 220, bed_temper: 56, bed_target_temper: 60,
  print_error: 0, hms: [], spd_lvl: 2, stg_cur: CurrentStage.PRINTING,
  fan_gear: 255 + (128 << 8), wifi_signal: '-50dBm', sdcard: true,
  lights_report: [{ node: LightType.Chamber, mode: LightMode.On }],
  ams: { tray_now: '0', tray_tar: '0', ams: [{ id: '0', humidity_raw: '32', humidity: '2',
    tray: [{ id: '0', tray_type: 'PLA', remain: 66 }, { id: '1', tray_type: 'PETG', remain: 23 }] }] },
}) as unknown as DevicePrint
const link: DemoLink = {
  close: () => {},
  send: payload => {
    const msg = JSON.parse(payload)
    const k = Object.keys(msg)[0], body = msg[k]
    if (k === 'print') sent.push(body)
    if (respond || k !== 'print') link.onReport!(JSON.stringify({ [k]: { ...body, result: reject ? 'fail' : 'success' } }))
  },
}
let respond = true, reject = false, scope: ReturnType<typeof effectScope>
const device = shallowRef<DevicePrint | undefined>()
const connected = shallowRef(true)
const condition = shallowRef<'green' | 'red'>('green')
let controls: ReturnType<typeof printerControl>
let events: EventTarget
const patch = (partial: Partial<DevicePrint>) => {
  const p = { ...device.value!, ...partial }
  client.device.print = p
  device.value = p
}
const ask = (id: Command, n?: number) => controls.perform(id, n, () => false)
const order = (id: Command, n?: number) => {
  controls.begin()
  return ask(id, n)
}
const settle = async () => { await vi.advanceTimersByTimeAsync(1) }
beforeEach(async () => {
  vi.useFakeTimers()
  vi.spyOn(console, 'debug').mockImplementation(() => {})
  events = new EventTarget()
  vi.stubGlobal('document', events)
  vi.stubGlobal('window', { setTimeout, clearTimeout })
  Object.assign(events, { hidden: false })
  i18n.global.mergeLocaleMessage('zh', lcarsMessages.zh)
  i18n.global.locale.value = 'zh'
  sent.length = 0
  respond = true
  reject = false
  connected.value = true
  condition.value = 'green'
  client.connectDemo('test-ledger', link)
  await settle()
  // Only the isolated link above is ever used. Test the execution policy for
  // a normal connection and test the demo veto separately in actions.test.
  client.connectOptions!.username = 'fixture'
  client.lastPrintStatusAt = Date.now()
  patch(sample())
  scope = effectScope()
  controls = scope.run(() => printerControl({ device, connected, condition } as unknown as Parameters<typeof printerControl>[0]))!
})
afterEach(() => {
  scope.stop()
  if (ui.confirm.show) closeConfirm(false)
  client.disconnect()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('checks exact values and refuses writes from a model or a catalog label', () => {
  for (const id of printerWrites) expect(modelActions.has(id)).toBe(false)
  for (const bad of ['nozzleSet', 'bedSet:101', 'nozzleSet:030', 'bedSet:+5', 'nozzleSet:301', 'bedSet:-0',
    'moveZ:-2', 'moveY:1.0', 'loadTray:5', 'scanTray:117', 'pausePrint:0', 'speedSet:0', 'speedSet:5',
    'partFanSet:101', 'auxFanSet:1\n', 'chamberFanSet:50%', 'loadTray:', 'moveX:0', 'constructor'])
    expect(decodePrinter(bad), bad).toBeUndefined()
  expect(decodePrinter('moveX:-10')).toEqual({ id: 'moveX', value: -10 })
  expect(decodePrinter('trayInfo:116')).toEqual({ id: 'trayInfo', value: 116 })
  for (let n = -1; n < 320; n++) {
    expect(validPrinterValue('bedSet', n)).toBe(n >= 0 && n <= 100)
    expect(validPrinterValue('nozzleSet', n)).toBe(n >= 0 && n <= 300)
    expect(validPrinterValue('auxFanSet', n)).toBe(n >= 0 && n <= 100)
  }
})

it('sends the exact device and value once, never a navigation shortcut', async () => {
  expect((await ask('bedSet', 60)).accepted).toBe(false)
  expect((await order('bedSet', 60)).detail).toContain('60°C')
  expect((await ask('bedSet', 60)).accepted).toBe(false)
  await order('nozzleSet', 220)
  await order('nozzleSet', 0)
  await order('partFanSet', 60)
  await order('auxFanSet', 50)
  await order('chamberFanSet', 0)
  expect(sent.map(m => m.param)).toEqual(['M190 S60\n', 'M109 S220\n', 'M109 S0\n', 'M106 P1 S153\n',
    'M106 P2 S128\n', 'M106 P3 S0\n'])
  expect(sent.every(m => m.command === 'gcode_line')).toBe(true)
  expect((await order('nozzleSet', 220.5)).accepted).toBe(false)
  expect((await order('bedSet', 105)).accepted).toBe(false)
  expect(sent).toHaveLength(6)
})

it('returns live measurements without changing a device', async () => {
  expect((await ask('nozzleTarget')).reading).toBe(220)
  expect((await ask('bedTarget')).reading).toBe(60)
  expect((await ask('speedStatus')).reading).toBe(100)
  expect((await ask('fanStatus')).detail).toContain('100%')
  expect((await ask('partFanStatus')).reading).toBe(100)
  expect((await ask('auxFanStatus')).reading).toBe(50)
  expect((await ask('chamberFanStatus')).reading).toBe(0)
  expect((await ask('materialStatus')).detail).toBe('A1 PLA 66%')
  expect((await ask('trayInfo', 2)).detail).toBe('A2 PETG 23%')
  expect((await ask('amsOverview')).detail).toContain('A2 PETG')
  expect((await ask('amsHumidity')).reading).toBe(32)
  expect((await ask('lightStatus')).detail).toContain('开启')
  expect((await ask('storageStatus')).detail).toContain('已插入')
  expect((await ask('printerSignal')).detail).toContain('-50 dBm')
  expect((await ask('jobName')).accepted).toBe(false)
  patch({ gcode_state: GcodeState.Running })
  expect((await ask('jobName')).detail).toContain('test-part')
  patch({ fan_gear: undefined, bed_target_temper: undefined, ams: undefined, wifi_signal: '' })
  for (const id of ['bedTarget', 'fanStatus', 'materialStatus', 'amsHumidity', 'printerSignal'] as const)
    expect((await ask(id)).accepted, id).toBe(false)
  expect(sent).toHaveLength(0)
})

it('will not unpause a fault or resume a different job', async () => {
  expect((await order('pausePrint')).accepted).toBe(false)
  expect((await order('speedSet', 1)).accepted).toBe(false)
  patch({ gcode_state: GcodeState.Running })
  await order('speedSet', 1)
  await order('speedUp')
  await order('speedSet', 4)
  expect((await order('speedUp')).accepted).toBe(false)
  await order('pausePrint')
  expect((await order('resumePrint')).accepted).toBe(false)
  patch({ gcode_state: GcodeState.Pause, stg_cur: CurrentStage.PAUSED_FILAMENT_RUNOUT })
  expect(await order('resumePrint')).toMatchObject({ accepted: false, detail: '缺料暂停，请先补料' })
  controls.begin()
  patch({ stg_cur: CurrentStage.PAUSED_USER })
  expect((await ask('resumePrint')).accepted).toBe(false)
  controls.begin()
  patch({ subtask_id: '2' })
  expect((await ask('resumePrint')).accepted).toBe(false)
  await order('resumePrint')
  expect(sent.map(x => [x.command, x.param])).toEqual([
    ['print_speed', '1'], ['print_speed', '2'], ['print_speed', '4'], ['pause', ''], ['resume', ''],
  ])
})

it('invalidates a pending turn on stale, hidden, reconnected, changed or failed equipment', async () => {
  controls.begin()
  connected.value = false
  connected.value = true
  expect((await ask('bedSet', 60)).accepted).toBe(false)
  controls.begin()
  condition.value = 'red'
  condition.value = 'green'
  expect((await ask('nozzleSet', 220)).accepted).toBe(false)
  controls.begin()
  client.connectOptions!.serial = 'other'
  expect((await ask('nozzleSet', 220)).accepted).toBe(false)
  controls.begin()
  expect((await controls.perform('nozzleSet', 220, () => true)).accepted).toBe(false)
  Object.assign(events, { hidden: true })
  expect((await order('bedSet', 60)).accepted).toBe(false)
  Object.assign(events, { hidden: false })
  client.lastPrintStatusAt = Date.now() - 16_000
  link.onReport!(JSON.stringify({ info: { command: 'get_version', module: [] } }))
  expect(client.lastMessageAt).toBe(Date.now())
  expect((await ask('fanStatus')).accepted).toBe(false)
  expect((await order('bedSet', 60)).accepted).toBe(false)
  client.lastPrintStatusAt = Date.now()
  patch({ print_error: 1 })
  expect((await order('bedSet', 60)).accepted).toBe(false)
  patch({ print_error: 0, hms: [{ code: 1, attr: 1, timestamp: 1, action: 1 }] })
  expect((await order('nozzleSet', 220)).accepted).toBe(false)
  patch({ nozzle_temper: Number.NaN, hms: [] })
  expect((await order('nozzleSet', 220)).accepted).toBe(false)
  expect(sent).toHaveLength(0)
})

it('never retries a missing acknowledgement and distinguishes a rejected command', async () => {
  reject = true
  expect((await order('bedSet', 60)).accepted).toBe(false)
  reject = false
  respond = false
  const pending = order('nozzleSet', 200)
  expect((await order('nozzleSet', 205)).accepted).toBe(false)
  await vi.advanceTimersByTimeAsync(1650)
  expect((await pending).accepted).toBe(false)
  expect(sent).toHaveLength(2)
  expect(client['pendingPublishes'].size).toBe(0)
})

it('only moves after physical confirmation and expires the preview on state changes or timeout', async () => {
  patch({ gcode_state: GcodeState.Pause })
  expect((await order('axesHome')).accepted).toBe(false)
  patch({ gcode_state: GcodeState.Idle })
  await order('moveX', 10)
  expect(ui.confirm.show).toBe(true)
  expect(ui.confirm.title).toContain('+10')
  expect(sent).toHaveLength(0)
  closeConfirm(false)
  await settle()
  await order('axesHome')
  events.dispatchEvent(new Event('visibilitychange'))
  expect(ui.confirm.show).toBe(false)
  await settle()
  await order('moveZ', -1)
  patch({ gcode_state: GcodeState.Running })
  expect(ui.confirm.show).toBe(false)
  await settle()
  patch({ gcode_state: GcodeState.Idle })
  await order('extrude')
  patch({ nozzle_temper: 150 })
  expect(ui.confirm.show).toBe(false)
  await settle()
  await order('moveY', 1)
  await vi.advanceTimersByTimeAsync(15050)
  expect(ui.confirm.show).toBe(false)
  expect(sent).toHaveLength(0)
  client.lastPrintStatusAt = Date.now()
  await order('moveX', 10)
  closeConfirm(true)
  await settle()
  expect(sent).toHaveLength(1)
  expect(sent[0].param).toContain('G1 X10 F3000')
})

it('resolves an AMS slot only on an unambiguous unit and rechecks the spool on touch', async () => {
  const ams = device.value!.ams
  const unit = ams.ams[0]
  patch({ ams: { ...ams, ams: [unit, { ...unit, id: '1' }] } })
  expect((await order('loadTray', 2)).accepted).toBe(false)
  expect((await order('loadTray', 106)).accepted).toBe(true)
  expect(ui.confirm.title).toContain('B2')
  patch({ ams: { ...ams, ams: [unit] } })
  expect(ui.confirm.show).toBe(false)
  await settle()
  expect(sent).toHaveLength(0)
  expect((await order('loadTray', 2)).accepted).toBe(true)
  closeConfirm(true)
  await settle()
  expect(sent[0]).toMatchObject({ command: 'ams_change_filament', ams_id: 0, slot_id: 1, target: 1 })
  await order('unloadTray')
  closeConfirm(true)
  await settle()
  expect(sent[1]).toMatchObject({ command: 'ams_change_filament', ams_id: 255, target: 255 })
  expect((await order('scanTray', 2)).accepted).toBe(true)
  closeConfirm(true)
  await settle()
  expect(sent[2]).toMatchObject({ command: 'ams_get_rfid', ams_id: 0, slot_id: 1 })
  patch({ ams: { ...ams, ams: [unit, { ...unit, id: '1' }] } })
  expect((await order('loadTray', 106)).accepted).toBe(true)
  closeConfirm(true)
  await settle()
  expect(sent[3]).toMatchObject({ command: 'ams_change_filament', ams_id: 1, slot_id: 1, target: 5 })
})
