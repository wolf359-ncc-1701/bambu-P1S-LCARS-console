// Integration tests with a local, inert transport. Never connect to a printer.
import { it, expect, vi, beforeEach, afterEach } from 'vitest'
import { EventEmitter } from 'node:events'
import { buildChamberChart, appendSample, serializeHistory, deserializeHistory, type ChamberSample } from './chamberHistory'
import { JobEnd } from './jobEnd'

const sim = vi.hoisted(() => ({ isDemo: false, connectOptions: {serial:'fake'}, broker: null as any }))
vi.mock('../printer', () => ({ client: sim }))
vi.mock('./plant3d', () => ({ toolPos: { known: false } }))
vi.mock('mqtt', () => ({ default: { connect: () => sim.broker } }))
const mac = '00:00:00:00:00:00'
let api: typeof import('./chamber')
const report = (state: string, tray = '255', id = 'a') =>
  ({ gcode_state: state, task_id: id, ams: { tray_now: tray } }) as any
const storage = new Map<string, string>()
const prepare = async () => {
  vi.resetModules()
  api = await import('./chamber')
  api.chamber.config = { mac, broker: 'sim' }
  await api.startChamber()
  sim.broker.emit('connect')
  const param = Array(19).fill(0)
  Object.assign(param, { 0: 1, 1: 'M', 3: 30, 4: 'C', 6: 32, 7: 33 })
  sim.broker.emit('message','PROWT' + mac, new TextEncoder().encode(JSON.stringify({ param })))
  sim.broker.publish.mockClear()
}
beforeEach(async () => {
  storage.clear()
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-10T12:00:00Z'))
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('location', { hostname: 'localhost' })
  vi.stubGlobal('document', { hidden: false, createElement: () => ({}) })
  vi.stubGlobal('localStorage', {getItem: (k: string) => storage.get(k), setItem: (k: string, v: string) => storage.set(k,v)})
  sim.isDemo = false
  sim.broker = Object.assign(new EventEmitter(), {connected:true, publish:vi.fn(), subscribe:vi.fn(), end:vi.fn()})
  await prepare()
})
afterEach(() => { api?.stopChamber(); vi.useRealTimers(); vi.unstubAllGlobals() })

const voiceReport = (mode: string, stopped: boolean, unit = 'C', error: unknown = 0) => {
  const param = Array(19).fill(0)
  Object.assign(param, { 0: 0, 1: mode, 3: 30, 4: unit, 6: 32, 7: 33, 18: stopped ? 1 : 0 })
  sim.broker.emit('message', 'PROWT' + mac, new TextEncoder().encode(JSON.stringify({ param, ERR: error })))
}
const commands = () => sim.broker.publish.mock.calls.map((call: any[]) => JSON.parse(call[1]))
  .filter((msg: any) => msg.method && msg.method !== 'find').map((msg: any) => msg.method + '=' + msg.param)

const fakePeer = async () => {
  const host = (await import('./chamberHost')).makeChamberHost()
  const sync = (q: unknown, expiry = Date.now() + 1000) => JSON.parse(host(JSON.stringify(q), expiry))
  const state = () => sync({ op: 'state' })
  const control = (action: unknown, revision = state().revision, expiry?: number) =>
    sync({ op: 'control', revision, action }, expiry)
  api.chamber.config.broker = 'cloud'
  voiceReport('M', false)
  return { host, state, control }
}
it('runs paired edits on G7 once, rejecting expired, stale or out-of-range commands', async () => {
  const { host, state, control } = await fakePeer()
  expect(state()).toMatchObject({ writable: true, active: false, serial: 'fake', reset: true })
  expect(host('{"op":"arbitrary"}', Date.now())).toBe('')
  const original = state()
  expect(control({ kind: 'hold' }, original.revision, Date.now() - 1).error).toBe('offline')
  expect(api.chamber.hold.on).toBe(false)
  expect(control({ kind: 'hold' }).state.hold.on).toBe(true)
  const next = state()
  expect(control({ kind: 'target', value: 34.5 }, next.revision).state.hold.target).toBe(34.5)
  expect(control({ kind: 'target', value: 45 }, next.revision).error).toBe('changed')
  for (const action of [null, { kind: 'target', value: 68.1 }, { kind: 'target', value: '34' },
    { kind: 'target', value: 33.55 }, { kind: 'relay', value: true }, { kind: 'fan', value: 1 },
    { kind: 'after', value: true }, { kind: 'timer', task: 'start', minutes: 1441 }, { kind: 'publish' }]) {
    expect(['invalid','offline']).toContain(control(action).error)
  }
  expect(state().state.hold.target).toBe(34.5)
  expect(control({ kind: 'fan', value: true }).state.hold.alwaysOnFan).toBe(true)
  expect(control({ kind: 'target', value: 56 }).error).toBe('invalid')
  expect(control({ kind: 'guard', value: true }).state.hold.ptcGuard).toBe(true)
  expect(control({ kind: 'timer', task: 'stop', minutes: 90 }).state.timer.at).toBe(Date.now()+90*60000)
  expect(control({ kind: 'cancelTimer' }).state.timer).toBeNull()
  const plan = control({ kind: 'addPlan', hh: 9, mm: 10, temp: 31.5 }).state.plan[0]
  expect(plan.temp).toBe(31.5)
  expect(control({ kind: 'editPlan', id: plan.id, field: 'daily', value: false }).state.plan[0].daily).toBe(false)
  expect(control({ kind: 'deletePlan', value: plan.id }).state.plan).toHaveLength(0)
})
it('scopes automatic peers to one printer and heater, and exports only fresh job progress', async () => {
  const { host, state } = await fakePeer()
  const binding = { serial: 'fake', mac }
  const query = (op: string, scope: unknown, extra = {}) =>
    host(JSON.stringify({ op, binding: scope, ...extra }), Date.now() + 1000)
  expect(query('scope', binding)).toBe('ok')
  for (const wrong of [{...binding, serial: 'other'}, {...binding, mac: 'other'}]) {
    expect(query('control', wrong, { revision: state().revision, action: { kind: 'hold' } })).toBe('')
    expect(query('state', wrong)).toBe('')
    expect(query('scope', wrong)).toBe('')
    expect(query('progress', wrong)).toBe('')
  }
  expect(api.chamber.hold.on).toBe(false)
  const p = { ...report('RUNNING'), subtask_name: 'private name', subtask_id: 'b', mc_percent: 76,
    layer_num: 93, total_layer_num: 138, mc_remaining_time: 43 }
  api.chamberPrintReport(p)
  const progress = () => JSON.parse(query('progress', binding))
  expect(progress().print).toBeNull()
  Object.assign(sim, { mqttClient: sim.broker, lastPrintStatusAt: Date.now() })
  try {
    expect(progress().print).toEqual({ job: 'fake|a|b', phase: 'RUNNING', percent: 76, layer: 93, layers: 138, minutes: 43, age: 0 })
    sim.isDemo = true
    expect(progress().print).toBeNull()
    sim.isDemo = false
    vi.setSystemTime(Date.now() + 31000)
    expect(progress().print).toBeNull()
  } finally {
    Reflect.deleteProperty(sim, 'lastPrintStatusAt')
    Reflect.deleteProperty(sim, 'mqttClient')
  }
})

it('rechecks the current job, user changes, sensor health, demo and connection at execution', async () => {
  const { state, control } = await fakePeer()
  api.chamberPrintReport(report('RUNNING'))
  const first = state()
  expect(first.active).toBe(true)
  api.chamberPrintReport(report('RUNNING','255','b'))
  expect(control({ kind: 'after', value: true }, first.revision).error).toBe('changed')
  expect(control({ kind: 'after', value: true }).state.afterPrint).toBe(true)
  const current = state()
  api.setChamberHold(true, 38)
  expect(control({ kind: 'target', value: 28 }, current.revision).error).toBe('changed')
  expect(api.chamber.hold.target).toBe(38)
  sim.broker.publish.mockClear()
  const locked = () => expect(control({ kind: 'target', value: 46 }).error).toBe('offline')
  sim.isDemo = true; locked(); sim.isDemo = false
  sim.broker.connected = false; locked(); sim.broker.connected = true
  api.chamber.config.broker = 'sim'; locked(); api.chamber.config.broker = 'cloud'
  voiceReport('M', false, 'C', '1'); locked()
  voiceReport('M', false, 'C', 0)
  vi.setSystemTime(Date.now()+31000); locked()
  expect(api.chamber.hold.target).toBe(38)
  expect(commands()).toEqual([])
})
it('starts a guarded hold, deduplicates and retargets it without clearing the current job stop', async () => {
  api.chamberPrintReport(report('RUNNING'))
  expect(await api.requestChamber('chamberAfter')).toBe('ok')
  expect(await api.requestChamber('chamberSet', 350)).toBe('ok')
  expect(api.chamber.hold).toMatchObject({ on: true, target: 35 })
  expect(await api.requestChamber('chamberSet', 350)).toBe('refused')
  expect(await api.requestChamber('chamberSet', 355)).toBe('ok')
  expect(api.chamber.hold.target).toBe(35.5)
  expect(api.chamber.afterPrint).toBe(true)
  expect(await api.requestChamber('chamberStopIn', 30)).toBe('ok')
  expect(await api.requestChamber('chamberStopIn', 40)).toBe('earlier')
  expect(api.chamber.timer?.at).toBe(Date.now() + 30 * 60000)
  expect(await api.requestChamber('chamberOff')).toBe('stop')
  expect(commands().slice(-2)).toEqual(['relay=close', 'stop=1'])
  expect(api.chamber.hold.on).toBe(false)
})

it('waits for manual mode and a resumed controller before arming a voice target', async () => {
  voiceReport('A', true)
  const request = api.requestChamber('chamberSet', 350)
  expect(commands()).toEqual(['oprate=M'])
  expect(api.chamber.hold.on).toBe(false)
  voiceReport('M', true)
  await vi.advanceTimersByTimeAsync(10)
  expect(commands()).toEqual(['oprate=M', 'stop=0'])
  expect(api.chamber.hold.on).toBe(false)
  voiceReport('M', false)
  expect(await request).toBe('ok')
  expect(api.chamber.hold).toMatchObject({ on: true, target: 35 })
  expect(commands().filter((k: string) => k === 'stop=0')).toHaveLength(1)
})

it('rejects malformed fault codes and respects a manual stop on an existing hold', async () => {
  for (const malformed of ['{', '{}', '{"param":[1]}']) {
    voiceReport('M', false)
    sim.broker.emit('message', 'PROWT' + mac, new TextEncoder().encode(malformed))
    expect(await api.requestChamber('chamberSet', 350)).toBe('refused')
  }
  for (const fault of ['sensor', '', {}, [], null, true, '1']) {
    voiceReport('M', false, 'C', fault)
    expect(await api.requestChamber('chamberSet', 350)).toBe('refused')
  }
  voiceReport('M', true, 'C', '0')
  api.setChamberHold(true, 40)
  expect(await api.requestChamber('chamberSet', 350)).toBe('refused')
  expect(api.chamber.hold.target).toBe(40)
  expect(commands()).toHaveLength(0)
})

it('does not pulse the previous high target on a manual-mode acknowledgement', async () => {
  voiceReport('A', false)
  api.setChamberHold(true, 48)
  sim.broker.publish.mockClear()
  const request = api.requestChamber('chamberSet', 250)
  voiceReport('M', false)
  expect(await request).toBe('ok')
  expect(api.chamber.hold.target).toBe(25)
  expect(commands()).toEqual(['oprate=M'])
})

it('refuses late, revoked, unavailable or unsafe heater requests without leaving a future start', async () => {
  for (const bad of [199, 551, 350.1, NaN, undefined]) expect(await api.requestChamber('chamberSet', bad)).toBe('refused')
  sim.isDemo = true
  expect(await api.requestChamber('chamberSet', 350)).toBe('refused')
  sim.isDemo = false
  expect(await api.requestChamber('chamberAfter')).toBe('job')
  voiceReport('M', false, 'F')
  expect(await api.requestChamber('chamberSet', 350)).toBe('refused')
  voiceReport('M', false, 'C', 1)
  expect(await api.requestChamber('chamberSet', 350)).toBe('refused')
  voiceReport('M', false)
  api.chamber.hold.ptcGuard = false
  expect(await api.requestChamber('chamberSet', 350)).toBe('refused')
  api.chamber.hold.ptcGuard = true
  sim.broker.connected = false
  expect(await api.requestChamber('chamberSet', 350)).toBe('offline')
  sim.broker.connected = true
  api.chamber.seen -= 30001
  expect(await api.requestChamber('chamberSet', 350)).toBe('offline')
  expect(commands()).toHaveLength(0)
  voiceReport('A', true)
  let cancelled = false
  const req = api.requestChamber('chamberSet', 350, () => cancelled)
  cancelled = true
  voiceReport('M', true)
  expect(await req).toBe('refused')
  voiceReport('A', true)
  const timeout = api.requestChamber('chamberSet', 350)
  await vi.advanceTimersByTimeAsync(1800)
  expect(await timeout).toBe('refused')
  voiceReport('M', true)
  expect(commands()).toEqual(['oprate=M', 'oprate=M'])
  expect(api.chamber.hold.on).toBe(false)
})

it('only a fresh stopped report confirms the stop', () => {
  const done = vi.fn()
  api.onChamberAfterPrint(done)
  api.chamberPrintReport(report('RUNNING','1'))
  api.setChamberAfterPrint(true)
  api.chamberPrintReport(report('FINISH'))
  expect(sim.broker.publish).toHaveBeenCalledOnce()
  expect(api.chamber.stopped).toBe(false)
  expect(done).not.toHaveBeenCalled()
  expect(api.chamber.afterPrint).toBe(true)
  const param = Array(19).fill(0)
  Object.assign(param, {0:0,1:'M',3:30,4:'C',6:32,7:33,18:1})
  sim.broker.emit('message','PROWT'+mac,new TextEncoder().encode(JSON.stringify({param})))
  expect(done).toHaveBeenCalledOnce()
  expect(api.chamber.afterPrint).toBe(false)
})
it('reload preserves the pending stop during unload', async () => {
  api.chamberPrintReport(report('RUNNING','1'))
  api.setChamberAfterPrint(true)
  api.chamberPrintReport(report('FINISH','1'))
  api.stopChamber()
  await prepare()
  expect(api.chamber.afterPrint).toBe(true)
  api.chamberPrintReport(report('FINISH'))
  expect(sim.broker.publish).toHaveBeenCalledOnce()
  expect(api.chamber.afterPrint).toBe(true)
})
it('demo cannot consume a real timer', () => {
  api.setChamberTimer('stop',0.2)
  sim.isDemo = true
  vi.advanceTimersByTime(15000)
  expect(api.chamber.timer).not.toBeNull()
  expect(sim.broker.publish).not.toHaveBeenCalled()
  expect(sim.broker.publish.mock.calls.some(([, s]: string[]) => JSON.parse(s).method === 'stop')).toBe(false)
})
it('an offline timeout never affects the next job', () => {
  api.chamberPrintReport(report('RUNNING','1'))
  api.setChamberAfterPrint(true)
  sim.broker.connected = false
  api.chamberPrintReport(report('FINISH'))
  vi.advanceTimersByTime(630000)
  expect(api.chamber.afterPrint).toBe(false)
  api.chamberPrintReport(report('RUNNING','1','b'))
  sim.broker.connected = true
  api.chamber.seen = Date.now()
  api.chamberPrintReport(report('FINISH','255','b'))
  expect(sim.broker.publish).not.toHaveBeenCalled()
})
it('two finished jobs with no observed active transition have separate clearance timers', () => {
  const j = new JobEnd()
  j.step(report('FINISH','255','a'),1000)
  j.step(undefined,10000)
  expect(j.step(report('FINISH','255','b'),302000).hide).toBe(false)
})
it('three hours of history including zero Z survives reload', () => {
  const buf: ChamberSample[] = []
  const now = Date.now()
  for (let i=2700;i>=0;i--) appendSample(buf,{ t:now-i*4000, temp:32, target:32, startT:NaN, ptc:NaN, relay:0, duty:0, bed:50, bedZ:0, guard:0 })
  const saved = deserializeHistory(serializeHistory(buf),now)
  expect(now-buf[0].t).toBe(10800000)
  expect(now-saved[0].t).toBe(10800000)
  expect(buf[buf.length-1].bedZ).toBe(0)
  expect(saved[saved.length-1].bedZ).toBe(0)
})

it('demo cannot arm HOLD for later', () => {
  api.chamber.relay = false
  sim.isDemo = true
  api.setChamberHold(true,42)
  expect(sim.broker.publish).not.toHaveBeenCalled()
  expect(api.chamber.hold.on).toBe(false)
  sim.isDemo = false
  vi.advanceTimersByTime(28000)
  expect(sim.broker.publish.mock.calls.some(([, s]: string[]) => JSON.parse(s).method === 'relay')).toBe(false)
})

vi.mock('./views/HomeView.vue', () => ({default:{}}))
vi.mock('./views/EngineeringView.vue', () => ({default:{}}))
vi.mock('./views/StoresView.vue', () => ({default:{}}))
it('compares layout tool URLs with the actual router, without loading a browser', async () => {
  const {createRouter,createMemoryHistory} = await import('vue-router')
  const {lcarsRoutes} = await import('./routes')
  const {getLayoutRoutes} = await import('../../../tools/chrome-layout-diff/routes')
  const router = createRouter({ history: createMemoryHistory('/'), routes: lcarsRoutes })
  const paths = getLayoutRoutes().map(r => r.path)
  const misses = paths.filter(p => router.resolve(p).matched.some(r=>r.path.includes('pathMatch')))
  expect(paths).toContain('/control?m=chamber')
  expect(misses).toHaveLength(0)
})

it('a single guard event survives when a flat temperature curve is reduced to 110 points', () => {
  const now=Date.now()
  const samples: ChamberSample[] = []
  for (let i=0;i<=225;i++) appendSample(samples, { t:now-(225-i)*4000, temp:32, target:32, startT:NaN, ptc:NaN, relay:0, duty:0, bed:50, bedZ:10, guard:i===2?2:0 })
  const chart = buildChamberChart(samples, {windowMs:900000,now,showPtc:true,maxPts:110})
  expect(samples.filter(s=>s.guard===2)).toHaveLength(1)
  expect(chart.raw.filter(s=>s.guard===2)).toHaveLength(1)
})

it('rejects retained and malformed stop reports, then cancels on a different job', () => {
  const done = vi.fn()
  api.onChamberAfterPrint(done)
  api.chamberPrintReport(report('RUNNING'))
  api.setChamberAfterPrint(true)
  api.chamberPrintReport(report('FAILED'))
  const param = Array(19).fill(0)
  param[18] = 1
  const send = (retain: boolean) => sim.broker.emit('message', 'PROWT' + mac,
    new TextEncoder().encode(JSON.stringify({ param })), { retain })
  send(true)
  param[0] = ''
  send(false)
  expect(done).not.toHaveBeenCalled()
  api.chamberPrintReport(report('RUNNING', '1', 'b'))
  expect(done).toHaveBeenCalledWith(false)
  expect(api.chamber.afterPrint).toBe(false)
})

it('limits the clearance delay even if unload occurs just before the cap', () => {
  const end = new JobEnd()
  end.step(report('FINISH', '1'), 0)
  expect(end.step(report('FINISH'), 19 * 60000).wake).toBe(20 * 60000)
})

it('does not run Celsius HOLD from a Fahrenheit report', () => {
  const param = Array(19).fill(0)
  Object.assign(param, { 3: 86, 4: 'F', 6: 90, 7: 95 })
  sim.broker.emit('message', 'PROWT' + mac, new TextEncoder().encode(JSON.stringify({ param })))
  api.setChamberHold(true, 42)
  expect(api.chamber.hold.on).toBe(false)
  expect(sim.broker.publish).not.toHaveBeenCalled()
})

it('limits always-on HOLD and isolates the wiring choice from simulation', () => {
  api.setChamberAlwaysOnFan(false)
  api.setChamberHoldTarget(62)
  expect(api.chamber.hold.target).toBe(62)
  sim.isDemo = true
  api.setChamberAlwaysOnFan(true)
  expect(api.chamber.hold.alwaysOnFan).toBe(false)
  sim.isDemo = false
  api.setChamberAlwaysOnFan(true)
  expect(api.chamber.hold.target).toBe(55)
  api.setChamberHoldTarget(62)
  expect(api.chamber.hold.target).toBe(55)
})

it('preserves the parallel fan model on upgrade and defaults new setups to 53', async () => {
  expect(api.chamber.hold.target).toBe(53)
  expect(api.chamber.hold.alwaysOnFan).toBe(true)
  api.stopChamber()
  storage.set('lcars_chamber_hold', JSON.stringify({ on: true, target: 58, ptcGuard: true }))
  await prepare()
  expect(api.chamber.hold.alwaysOnFan).toBe(false)
  expect(api.chamber.hold.target).toBe(58)
})

it('stops the always-on model at the configured WiFi reference even during minimum dwell', async () => {
  const { createChamberPid } = await import('./chamberPid')
  const controller = createChamberPid()
  controller.reset(54, true, 10000)
  const result = controller.step({ temp: 55, actualRelay: true, now: 11000 },
    { target: 65, ptcGuard: true, alwaysOnFan: true })
  expect(result.relay).toBe(false)
  expect(result.duty).toBe(0)
})

it('does not discard pending logs on an incomplete acknowledgement and drains the backlog', async () => {
  const log = await import('./chamberLog')
  vi.stubGlobal('location', { protocol: 'https:' })
  const fetch = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true, written: 0 }) })
    .mockImplementation(async (_url, init) => ({
      ok: true, json: async () => ({ ok: true, written: JSON.parse(init.body).entries.length }),
    }))
  vi.stubGlobal('fetch', fetch)
  await log.flushChamberLogs()
  expect(log.chamberLogState.pending).toBe(1)
  for (let i = 0; i < 515; i++) log.enqueueChamberLog({ ts: 1000 + i, temp: 53 } as any)
  await vi.advanceTimersByTimeAsync(22000)
  expect(log.chamberLogState.pending).toBe(0)
  expect(fetch.mock.calls.slice(1).reduce((total, args) => total + JSON.parse(args[1].body).entries.length, 0)).toBe(516)
})
