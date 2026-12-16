import { computed, ref, watchEffect } from 'vue'
import type { DevicePrint } from '@bambulab-p1screen/printer-api'
import { client } from '../printer'
import { usePrinterStore } from '../stores/printer'
import { chamber } from './chamber'
import { demo } from './demo'
import { computeSystems, type SysState } from './systems'

export type CutawayId = 'nozzle' | 'bed' | 'chamber' | 'part' | 'aux' | 'exhaust'
export type CutawayReading = {
  value: number | null
  target: number | null
  state: SysState
  source: 'printer' | 'external' | 'demo' | 'none'
  reason?: 'offline' | 'stale' | 'missing' | 'unlinked'
}

// Some reports also carry individual 0..15 levels (see demo.ts).
type Report = DevicePrint & {
  cooling_fan_speed?: string | number
  big_fan1_speed?: string | number
  big_fan2_speed?: string | number
}
type Sensor = Pick<typeof chamber, 'config' | 'link' | 'online' | 'hasData' | 'seen' |
  'temp' | 'unit' | 'auto' | 'stopT' | 'relay' | 'stopped'> & {
  hold: Pick<typeof chamber.hold, 'on' | 'target' | 'phase'>
}
type Snapshot = {
  device?: Report
  connected: boolean
  fresh: boolean
  demo: boolean
  chamber?: Sensor
  now: number
}

const unavailable = (reason: NonNullable<CutawayReading['reason']>): CutawayReading =>
  ({ value: null, target: null, state: 'off', source: 'none', reason })

const SENSOR_TTL = 30_000 // chamberLive(), also applies when all reports fall silent

const heaterState = (s: Sensor): SysState => {
  if (s.stopped) return 'standby'
  if (!s.hold.on) return s.relay ? 'caution' : 'nominal'
  if (s.hold.phase === 'cutoff') return 'alert'
  return ['warm', 'trim', 'ptc'].includes(s.hold.phase) ? 'caution' : 'nominal'
}

const readChamber = (s: Sensor | undefined, now: number): CutawayReading => {
  if (!s?.config.mac || s.config.broker !== 'cloud') return unavailable('unlinked')
  if (s.link !== 'connected' || !s.online) return unavailable('offline')
  if (!s.hasData || !Number.isFinite(s.temp) || !['C', 'F'].includes(s.unit)) return unavailable('missing')
  const age = now - s.seen
  if (!(age >= 0 && age < SENSOR_TTL)) return unavailable('stale')

  const celsius = (v: number) => s.unit === 'F' ? (v - 32) * 5 / 9 : v
  // HOLD is configured locally in Celsius. The thermostat's stop point uses its own unit.
  const target = s.hold.on ? s.hold.target : s.auto && Number.isFinite(s.stopT) ? celsius(s.stopT) : null
  return {
    value: celsius(s.temp), target: Number.isFinite(target) ? target : null,
    state: heaterState(s), source: 'external',
  }
}

export const computeCutawayTelemetry = (input: Snapshot): Record<CutawayId, CutawayReading> => {
  const { device: p, connected, fresh, demo: simulated } = input
  const bay = simulated ? unavailable('unlinked') : readChamber(input.chamber, input.now)
  if (!connected || !p || !fresh) {
    const empty = () => unavailable(!connected ? 'offline' : !p ? 'missing' : 'stale')
    return { nozzle: empty(), bed: empty(), chamber: bay, part: empty(), aux: empty(), exhaust: empty() }
  }

  const source = simulated ? 'demo' : 'printer'
  const systems = computeSystems(p, true)
  const thermal = (value: number, target: number, state: SysState): CutawayReading => {
    if (!Number.isFinite(value)) return unavailable('missing')
    if (!Number.isFinite(target)) return { value, target: null, state: 'off', source, reason: 'missing' }
    return { value, target, state, source }
  }
  const fan = (shift: number, level?: string | number): CutawayReading => {
    // getFanSpeed defaults a missing word to zero. Keep that distinct from a stopped fan.
    const gear = p.fan_gear
    let fraction: number
    if (gear != null) {
      if (!Number.isInteger(gear) || gear < 0 || gear > 0xffffffff) return unavailable('missing')
      fraction = ((gear >>> shift) & 0xff) / 255
    } else {
      const n = typeof level === 'string' && /^\d+$/.test(level) ? Number(level) : level
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 15) return unavailable('missing')
      fraction = n / 15
    }
    const value = Math.round(fraction * 10) * 10 // FansPanel and FanSpeedPopup
    return { value, target: null, state: value > 0 ? 'nominal' : 'standby', source }
  }
  return {
    nozzle: thermal(p.nozzle_temper, p.nozzle_target_temper, systems.core),
    bed: thermal(p.bed_temper, p.bed_target_temper, systems.pad),
    chamber: bay,
    part: fan(0, p.cooling_fan_speed),
    aux: fan(8, p.big_fan1_speed),
    exhaust: fan(16, p.big_fan2_speed),
  }
}

export const useCutawayTelemetry = () => {
  const { device, fresh, linkVersion } = usePrinterStore()
  const link = computed(() => {
    void linkVersion.value
    // Block both feeds while the UI and transport disagree during a mode change.
    return {
      connected: !!client.mqttClient?.connected && demo.on === client.isDemo,
      demo: demo.on || client.isDemo,
    }
  })
  // Re-evaluate once at expiry even without another push. Vue cancels the timer on unmount.
  const expiry = ref(0)
  watchEffect(onCleanup => {
    if (link.value.demo || !chamber.hasData) return
    const delay = chamber.seen + SENSOR_TTL - Date.now()
    if (!(delay > 0 && delay <= SENSOR_TTL)) return
    const timer = setTimeout(() => { expiry.value++ }, delay)
    onCleanup(() => clearTimeout(timer))
  })
  return computed(() => {
    void expiry.value
    return computeCutawayTelemetry({
      ...link.value, device: device.value, fresh: fresh.value, chamber, now: Date.now(),
    })
  })
}
