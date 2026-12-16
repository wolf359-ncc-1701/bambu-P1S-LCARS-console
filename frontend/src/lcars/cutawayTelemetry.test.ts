import { expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive } from 'vue'
import type { DevicePrint } from '@bambulab-p1screen/printer-api'
import { usePrinterStore } from '../stores/printer'
import { chamber } from './chamber'
import { demo } from './demo'
import { computeCutawayTelemetry as read, useCutawayTelemetry } from './cutawayTelemetry'

const client = vi.hoisted(() => ({ device: {}, mqttClient: { connected: true }, isDemo: false }))
vi.mock('../printer', () => ({ client }))
vi.mock('./chamber', () => ({ chamber: reactive({}) }))
vi.mock('./demo', () => ({ demo: reactive({ on: false }) }))

// The first push may be partial despite DevicePrint's required fields.
const report = (fields: Record<string, unknown>) => fields as DevicePrint
const sensor = {
  config: { mac: '00:00:00:00:00:00', broker: 'cloud' }, link: 'connected',
  online: true, hasData: true, seen: 1000, temp: 0, unit: 'C', auto: true,
  stopT: 40, relay: false, stopped: false, hold: { on: false, target: 45, phase: 'off' },
} as const
const live = {
  now: 1000, connected: true, fresh: true, demo: false, chamber: sensor,
  device: report({ nozzle_temper: 201.5, nozzle_target_temper: 200, bed_temper: 0,
    bed_target_temper: 0, fan_gear: 0xff4080, chamber_temper: 5 }),
}
const empty = { value: null, target: null, state: 'off', source: 'none' }

it('keeps zero and fractional temperatures and uses the plant thermal thresholds', () => {
  const { nozzle, bed } = read(live)
  expect(nozzle).toEqual({ value: 201.5, target: 200, state: 'nominal', source: 'printer' })
  expect(bed).toEqual({ value: 0, target: 0, state: 'standby', source: 'printer' })
  const hot = read({ ...live, device: { ...live.device, nozzle_temper: 204, bed_temper: 36 } })
  expect([hot.nozzle.state, hot.bed.state]).toEqual(['caution', 'caution'])
})

it('decodes the three PWM bytes in panel order, preferring even a zero gear over levels', () => {
  const { part, aux, exhaust } = read(live)
  expect([part.value, aux.value, exhaust.value]).toEqual([50, 30, 100])
  expect(read({ ...live, device: report({ fan_gear: 0, cooling_fan_speed: '15' }) }).part)
    .toEqual({ value: 0, target: null, state: 'standby', source: 'printer' })
})

it('falls back to valid individual levels without turning a bad field into zero', () => {
  const r = read({ ...live, device: report({
    cooling_fan_speed: '0', big_fan1_speed: '9', big_fan2_speed: '16',
    nozzle_temper: NaN, bed_temper: 25, bed_target_temper: null,
  }) })
  expect([r.part.value, r.aux.value]).toEqual([0, 60])
  expect(r.exhaust).toEqual({ ...empty, reason: 'missing' })
  expect(r.nozzle).toEqual({ ...empty, reason: 'missing' })
  expect(r.bed).toMatchObject({ value: 25, target: null, reason: 'missing' })
  for (const fan_gear of [undefined, -1, 1.5, Infinity, 2 ** 32]) {
    expect(read({ ...live, device: report({ fan_gear, cooling_fan_speed: '' }) }).part.value).toBeNull()
  }
})

it.each([
  [{ connected: false, fresh: false }, 'offline'],
  [{ fresh: false }, 'stale'],
  [{ device: undefined }, 'missing'],
] as const)('invalidates printer data independently of the external sensor (%o)', (change, reason) => {
  const { chamber, ...printer } = read({ ...live, ...change })
  for (const r of Object.values(printer)) expect(r).toEqual({ ...empty, reason })
  expect(chamber).toEqual({ value: 0, target: 40, state: 'nominal', source: 'external' })
})

it('never substitutes the printer placeholder or mixes external and simulated readings', () => {
  const simulated = read({ ...live, demo: true })
  expect(simulated.nozzle.source).toBe('demo')
  expect(simulated.exhaust.source).toBe('demo')
  expect(simulated.chamber).toEqual({ ...empty, reason: 'unlinked' })
  expect(read({ ...live, chamber: undefined }).chamber.reason).toBe('unlinked')
  expect(read({ ...live, chamber: { ...sensor, config: { ...sensor.config, broker: 'sim' } } }).chamber.value).toBeNull()
})

it('checks the sensor link, units, control mode and HOLD state', () => {
  const bay = (patch: Partial<NonNullable<Parameters<typeof read>[0]['chamber']>>) =>
    read({ ...live, chamber: { ...sensor, ...patch } }).chamber
  expect(bay({ online: false }).reason).toBe('offline')
  expect(bay({ hasData: false }).reason).toBe('missing')
  expect(bay({ temp: NaN }).reason).toBe('missing')
  expect(bay({ unit: 'F', temp: 32, stopT: 104 })).toMatchObject({ value: 0, target: 40 })
  expect(bay({ auto: false, stopped: true })).toMatchObject({ target: null, state: 'standby' })
  expect(bay({ hold: { on: true, phase: 'cutoff', target: 45 } })).toMatchObject({ target: 45, state: 'alert' })
})

it('expires a silent sensor, tracks link and demo transitions and disposes its timer', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(live.now)
  const scope = effectScope()
  try {
    const store = usePrinterStore()
    store.device.value = live.device
    store.fresh.value = true
    Object.assign(chamber, sensor)
    const data = scope.run(useCutawayTelemetry)!
    vi.advanceTimersByTime(29_999)
    expect(data.value.chamber.value).toBe(0)
    vi.advanceTimersByTime(1)
    expect(data.value.chamber).toEqual({ ...empty, reason: 'stale' })
    chamber.seen = Date.now()
    await nextTick()
    expect(data.value.chamber.source).toBe('external')
    expect(vi.getTimerCount()).toBe(1)
    demo.on = true
    expect(data.value.nozzle.reason).toBe('offline')
    expect(data.value.chamber.value).toBeNull()
    client.isDemo = true
    store.linkVersion.value++
    expect(data.value.nozzle.source).toBe('demo')
    store.fresh.value = false
    expect(data.value.nozzle.reason).toBe('stale')
    await nextTick()
    expect(vi.getTimerCount()).toBe(0)
    client.isDemo = demo.on = false
    store.linkVersion.value++
    await nextTick()
    expect(vi.getTimerCount()).toBe(1)
    scope.stop()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    scope.stop()
    vi.useRealTimers()
  }
})
