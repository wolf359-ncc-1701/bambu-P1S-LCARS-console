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
