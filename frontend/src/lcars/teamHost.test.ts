import { it, expect, beforeEach, afterEach, vi } from 'vitest'
import { shallowRef, effectScope } from 'vue'
import { CurrentStage, GcodeState, LightType, type DevicePrint } from '@bambulab-p1screen/printer-api'
import { makeTeamHost } from './teamHost'
import { client } from '../printer'
import { chamber, requestChamber, setChamberAfterPrint } from './chamber'
import { ui } from './ui'

vi.mock('../printer', () => ({ client: {
  isDemo: false, connectOptions: { serial: 'private-device' }, mqttClient: { connected: true },
  device: {}, lastPrintStatusAt: 0, request: vi.fn(), setFanSpeed: vi.fn(), requestTemperature: vi.fn(),
  setPrintSpeedLevel: vi.fn(),
} }))
vi.mock('../stores/printer', () => ({ refreshPrinter: vi.fn() }))
const owner = vi.hoisted(() => ({ serial: 'private-device', active: true, job: 'private-job', writable: true }))
vi.mock('./chamber', () => ({
  chamberAuthority: () => owner,
  chamberLive: () => true,
  chamberPrintProgress: () => ({ phase: 'RUNNING', percent: 42, layer: 10, layers: 20, minutes: 30, job: owner.job }),
  chamber: { unit: 'C', config: { mac: 'private-mac' }, seen: 0, temp: 32.1, hold: { on: true, target: 30, ptcGuard: true, duty: 0.35 },
    afterPrint: false, stopStatus: 'idle' },
  requestChamber: vi.fn(async () => 'ok'), setChamberAfterPrint: vi.fn(),
}))
let scope: ReturnType<typeof effectScope>
type Host = ReturnType<typeof makeTeamHost>
let host: Host
const call = (req: Parameters<Host>[0]) => host(req, Date.now() + 1800)
const state = () => call({ call: 'state' }) as ReturnType<Host> & { revision: string, print: { fans: number[] } }
const prepare = (cmd: string, value?: number) => {
  const revision = state().revision
  const challenge = call({ call: 'prepare', cmd, value, revision })
  return { call: 'send', cmd, value, revision, confirm: challenge.confirm }
}
const complete = async (req: Parameters<Host>[0]) => {
  const { pending } = call(req)
  expect(pending).toHaveLength(32)
  await vi.advanceTimersByTimeAsync(1)
  return call({ call: 'result', ticket: pending })
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('document', { hidden: false })
  vi.stubGlobal('window', globalThis)
  vi.clearAllMocks()
  chamber.hold.ptcGuard = true
  chamber.afterPrint = false
  chamber.stopStatus = 'idle'
  Object.assign(owner, { active: true, writable: true, job: 'private-job' })
  Object.assign(client, { isDemo: false, lastPrintStatusAt: Date.now() })
  for (const f of [client.request, client.requestTemperature, client.setPrintSpeedLevel, client.setFanSpeed])
    vi.mocked(f).mockResolvedValue(undefined)
  client.device.print = { gcode_state: GcodeState.Running, stg_cur: CurrentStage.PRINTING, task_id: 'private-task',
    lights_report: [{ node: LightType.Chamber, mode: 'on' }], nozzle_temper: 201, bed_temper: 50,
    fan_gear: 0x8000ff, spd_lvl: 2 } as DevicePrint
  const plant = { connected: shallowRef(true), condition: shallowRef('green'), device: shallowRef(client.device.print) }
  scope = effectScope()
  host = scope.run(() => makeTeamHost(plant as Parameters<typeof makeTeamHost>[0]))!
})
afterEach(() => {
  ui.confirm.show = false
  scope.stop()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
it('exposes only typed, non-credential status', () => {
  const s = state()
  expect(s.print.fans).toEqual([100,0,50])
  expect(JSON.stringify(s)).not.toMatch(/private|serial|config|task_id|mac|token/)
})
it('rejects arbitrary transport, stale, mechanical and out-of-range actions', () => {
  const revision = state().revision
  for (const [cmd, value] of [['constructor'], ['moveZ', 1], ['print.gcode_line'], ['chamberSet', 551], ['bedSet', 101],
    ['chamberSet', '350'], ['chamberSet', 201.5], ['nozzleSet', 301], ['partFanSet', -1], ['speedSet', 5],
    ['chamberOff', 0], ['loadTray', 1], ['relay', 1], ['setChamberPtcGuard', 0]] as [string, number][]) {
    expect(call({ call: 'send', cmd, value, revision }).error, cmd).toBe('invalid')
  }
  expect(host({ call: 'send', cmd: 'pausePrint', revision }, Date.now()).error).toBe('offline')
  expect(call({ call: 'send', cmd: 'pausePrint', revision: 'unknown' }).error).toBe('stale')
  expect(client.request).not.toHaveBeenCalled()
  expect(requestChamber).not.toHaveBeenCalled()
})
it('binds the confirmation to the job and invalidates it on a reconnect', () => {
  const send = prepare('stopPrint')
  expect(send.confirm).toBeTruthy()
  owner.job = 'next'
  expect(call(send).error).toBe('stale')
  const next = prepare('stopPrint')
  Object.assign(client, { mqttClient: { connected: true } })
  expect(call(next).error).toBe('stale')
  expect(client.request).not.toHaveBeenCalled()
})
it('requires exact setpoint and fresh consent, consumes a write only once', async () => {
  const send = prepare('chamberSet', 350)
  expect(call({ ...send, value: 355 }).error).toBe('confirm')
  expect(call({ ...send, confirm: undefined }).error).toBe('confirm')
  expect((await complete(send)).ok).toBe(true)
  expect(call(send).error).toBe('stale')
  expect(requestChamber).toHaveBeenCalledExactlyOnceWith('chamberSet', 350, expect.any(Function))
  const stop = prepare('stopPrint')
  vi.advanceTimersByTime(12001)
  expect(call(stop).error).toBe('confirm')
  expect(client.request).not.toHaveBeenCalled()
})
it('blocks stale telemetry, a disabled chamber and local confirmation dialogs', () => {
  owner.writable = false
  expect(call({ call: 'send', cmd: 'chamberOff', revision: state().revision }).error).toBe('offline')
  ui.confirm.show = true
  expect(call({ call: 'send', cmd: 'lightOn', revision: state().revision }).error).toBe('offline')
  ui.confirm.show = false
  vi.advanceTimersByTime(16000)
  expect(call({ call: 'send', cmd: 'pausePrint', revision: state().revision }).error).toBe('offline')
  Object.assign(client, { isDemo: true })
  expect(state().error).toBe('offline')
})
it('executes safe printer routines and reports outcomes without relaying raw MQTT', async () => {
  for (const [cmd,value] of [['nozzleSet',220],['bedSet',60],['partFanSet',50],['auxFanSet',75],
    ['chamberFanSet',0],['speedSet',2],['pausePrint'],['lightOff'],['stopPrint']] as [string, number][]) {
    const req = prepare(cmd, value)
    expect((await complete(req)).ok, cmd).toBe(true)
  }
  expect(client.requestTemperature).toHaveBeenCalledTimes(2)
  expect(client.setFanSpeed).toHaveBeenCalledTimes(3)
  expect(client.request).toHaveBeenCalledWith('print.stop', { param: '' }, 1600)
  expect(client.request).toHaveBeenCalledWith('print.pause', { param: '' }, 1600)
})
it('does not replay a stop after a lost acknowledgement', async () => {
  vi.mocked(client.request).mockRejectedValueOnce(new Error('timeout'))
  const stop = prepare('stopPrint')
  const result = await complete(stop)
  expect(result.error).toBe('unconfirmed')
  expect(call(stop).error).toBe('stale')
  expect(client.request).toHaveBeenCalledTimes(1)
})

it('serializes two team phones and cannot use another pending preview', async () => {
  const first = prepare('stopPrint')
  const second = prepare('chamberSet', 355)
  expect(call(first).error).toBe('confirm')
  const started = call(second)
  expect(started.pending).toHaveLength(32)
  expect(call({ call: 'send', cmd: 'lightOff', revision: state().revision }).error).toBe('busy')
  expect(call({ call: 'result', ticket: 'unknown' }).error).toBe('unknown')
  await vi.advanceTimersByTimeAsync(1)
  expect(call({ call: 'result', ticket: started.pending }).ok).toBe(true)
  expect(call(second).error).toBe('stale')
  expect(requestChamber).toHaveBeenCalledExactlyOnceWith('chamberSet', 355, expect.any(Function))
  expect(client.request).not.toHaveBeenCalled()
})
it('keeps the heater interlock and only arms print-end shutdown for the live job', async () => {
  chamber.hold.ptcGuard = false
  expect(call({ call: 'prepare', cmd: 'chamberSet', revision: state().revision, value: 300 }).error).toBe('locked')
  owner.active = false
  expect(call({ call: 'send', cmd: 'chamberAfter', revision: state().revision }).error).toBe('job')
  for (const value of [0, 721, 10.5]) {
    expect(call({ call: 'send', cmd: 'chamberStopIn', revision: state().revision, value }).error).toBe('invalid')
  }
  expect(requestChamber).not.toHaveBeenCalled()
  owner.active = true
  for (const cmd of ['chamberAfter', 'chamberStopIn', 'chamberOff']) {
    const value = cmd === 'chamberStopIn' ? 30 : undefined
    expect((await complete({ call: 'send', cmd, value, revision: state().revision })).ok).toBe(true)
    expect(requestChamber).toHaveBeenLastCalledWith(cmd, value, expect.any(Function))
  }
})
it('needs fresh confirmation to cancel print-end shutdown and rejects a shutdown in progress', async () => {
  chamber.afterPrint = true
  const req = prepare('afterOff')
  expect(call({ ...req, confirm: undefined }).error).toBe('confirm')
  chamber.stopStatus = 'failed'
  expect(call(req).error).toBe('stale')
  expect((await complete(prepare('afterOff'))).error).toBe('locked')
  expect(setChamberAfterPrint).not.toHaveBeenCalled()
  chamber.stopStatus = 'idle'
  vi.mocked(setChamberAfterPrint).mockImplementationOnce(v => { chamber.afterPrint = v })
  expect((await complete(prepare('afterOff'))).ok).toBe(true)
  expect(setChamberAfterPrint).toHaveBeenCalledExactlyOnceWith(false)
})
it('only resumes a user pause after confirmation and preserves the filament lockout', async () => {
  const device = client.device.print!
  device.gcode_state = GcodeState.Pause
  device.stg_cur = CurrentStage.PAUSED_FILAMENT_RUNOUT
  expect((await complete(prepare('resumePrint'))).ok).toBe(false)
  expect(client.request).not.toHaveBeenCalled()
  device.stg_cur = CurrentStage.PAUSED_USER
  const resume = prepare('resumePrint')
  expect(call({ ...resume, confirm: '' }).error).toBe('confirm')
  expect((await complete(resume)).ok).toBe(true)
  expect(client.request).toHaveBeenCalledExactlyOnceWith('print.resume', { param: '' }, 1600)
})
