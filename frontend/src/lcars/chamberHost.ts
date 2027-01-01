import {
  chamber as ch, chamberAuthority, chamberHistory, chamberPrintProgress, clearChamberTimer, savePlan,
  setChamberAfterPrint, setChamberAlwaysOnFan, setChamberHold, setChamberHoldTarget,
  setChamberMode, setChamberPtcGuard, setChamberRelay, setChamberStart,
  setChamberStop, setChamberTimer, setChamberWork,
} from './chamber'
import { serializeHistory } from './chamberHistory'
import { WIFI_CEIL_TEMP } from './chamberPid'

export type ChamberAction =
  | { kind: 'hold' | 'cancelTimer' }
  | { kind: 'target' | 'start' | 'stop' | 'deletePlan', value: number }
  | { kind: 'mode' | 'work' | 'relay' | 'guard' | 'fan' | 'after', value: boolean }
  | { kind: 'timer', task: 'start' | 'stop', minutes: number }
  | { kind: 'addPlan', hh: number, mm: number, temp: number }
  | { kind: 'editPlan', id: number, field: 'daily' | 'on', value: boolean }

export type Snapshot = {
  route?: 'relay' | 'lan'
  at: number, revision: string, serial: string, active: boolean, writable: boolean,
  state: typeof ch, samples?: string, reset?: boolean, error?: string,
}

type Bridge = {
  chamberPairing?: (action: string) => void
  chamberSharing?: () => boolean
  chamberInvitation?: () => boolean
}
declare global {
  interface Window {
    __lcarsChamber?: (input: string, expires: number) => string
    __lcarsPairResult?: (data: string) => void
  }
}
export const androidPeer = () =>
  typeof window !== 'undefined' ? (window as unknown as { P1ScreenBridge?: Bridge }).P1ScreenBridge : undefined

const whole = (n: unknown, low: number, high: number) =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= low && n <= high
const degree = (n: unknown, low: number, high: number) =>
  typeof n === 'number' && Number.isFinite(n) && n >= low && n <= high && Math.round(n * 10) / 10 === n

// The same setters as the physical panel. Never accept an arbitrary property, script,
// MQTT topic, absolute timestamp, complete schedule, or client-supplied job binding.
export const applyAction = (a: ChamberAction, active: boolean) => {
  const bool = 'value' in a && typeof a.value === 'boolean'
  const auto = !ch.hold.on && ch.auto
  const ceiling = ch.hold.alwaysOnFan ? WIFI_CEIL_TEMP : 68
  switch (a.kind) {
    case 'hold':
      if (!ch.hold.on) setChamberHold(true)
      return ch.hold.on
    case 'mode':
      if (!bool) return false
      setChamberMode(a.value)
      break
    case 'target':
      if (!ch.hold.on || !degree(a.value, 20, ceiling)) return false
      setChamberHoldTarget(a.value)
      break
    case 'fan':
    case 'guard':
      if (!ch.hold.on || !bool) return false
      if (a.kind === 'fan') setChamberAlwaysOnFan(a.value)
      else setChamberPtcGuard(a.value)
      break
    case 'start':
      if (!auto || !degree(a.value, 0, 80) || a.value >= ch.stopT) return false
      setChamberStart(a.value)
      break
    case 'stop':
      if (!auto || !degree(a.value, 0, 80) || a.value <= ch.startT) return false
      setChamberStop(a.value)
      break
    case 'work':
      if (!bool) return false
      setChamberWork(a.value)
      break
    case 'relay':
      if (!bool || ch.auto || ch.hold.on || (ch.stopped && a.value)) return false
      setChamberRelay(a.value)
      break
    case 'timer':
      if (ch.timer || !['start', 'stop'].includes(a.task) || !whole(a.minutes, 1, 1440)) return false
      setChamberTimer(a.task, a.minutes)
      break
    case 'cancelTimer':
      if (!ch.timer) return false
      clearChamberTimer()
      break
    case 'after':
      if (!bool || (a.value && !active)) return false
      setChamberAfterPrint(a.value)
      return a.value === ch.afterPrint
    case 'addPlan':
      if (ch.plan.length >= 3 || !whole(a.hh, 0, 23) || !whole(a.mm, 0, 59) ||
          !degree(a.temp, ch.hold.on ? 20 : 5, ch.hold.on ? ceiling : 80)) return false
      savePlan([...ch.plan, { id: Date.now(), hh: a.hh, mm: a.mm, temp: a.temp, daily: true, on: true, last: '' }])
      break
    case 'editPlan':
      if (!bool || !['daily', 'on'].includes(a.field) || !ch.plan.some(e => e.id === a.id)) return false
      savePlan(ch.plan.map(e => e.id !== a.id ? e : {
        ...e, [a.field]: a.value, last: a.field === 'on' && a.value ? '' : e.last,
      }))
      break
    case 'deletePlan':
      if (!ch.plan.some(e => e.id === a.value)) return false
      savePlan(ch.plan.filter(e => e.id !== a.value))
      break
    default: return false
  }
  return true
}

export type TeamHost = ReturnType<typeof import('./teamHost').makeTeamHost>
export const makeChamberHost = (team?: TeamHost) => {
  const instance = Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-')
  let counter = 0
  let last = ''
  // Duty and sensor readings change continuously. Only invalidate pending edits on
  // actual changes to ownership, the active job, control settings or manual relay.
  const read = () => {
    const { active, serial, job, writable } = chamberAuthority()
    const flags = JSON.stringify([ch.config, serial, job, active, writable, ch.hold.on,
      ch.hold.target, ch.hold.alwaysOnFan, ch.hold.ptcGuard, ch.auto, ch.stopped,
      !ch.hold.on && !ch.auto && ch.relay, ch.startT, ch.stopT, ch.unit,
      ch.afterPrint, ch.stopStatus, ch.timer, ch.plan])
    if (last !== flags) { last = flags; counter++ }
    return { active, serial, writable, revision: instance + '-' + counter }
  }
  return (input: string, expires: number): string => {
    const req = JSON.parse(input)
    // The Android ingress overwrites binding. Re-check here on the same JS turn
    // as dispatch so a device switch cannot race a queued heater command.
    if (req?.binding && (req.binding.serial !== chamberAuthority().serial ||
        req.binding.mac !== ch.config.mac || ch.config.broker !== 'cloud')) return ''
    if (req?.op === 'team') return team && req.binding ? JSON.stringify(team(req, expires)) : ''
    if (req?.op === 'scope') return req.binding ? 'ok' : ''
    if (req?.op === 'progress') return JSON.stringify({ serial: chamberAuthority().serial, print: chamberPrintProgress() })
    if (req?.op !== 'state' && req?.op !== 'control') return ''
    let base = read()
    let error = ''
    if (req.op === 'control') {
      if (!base.writable || !Number.isFinite(expires) || Date.now() > expires) error = 'offline'
      else if (req.revision !== base.revision) error = 'changed'
      else {
        // Consume the revision even when hardware read-back has not arrived yet.
        counter++
        try {
          if (!applyAction(req.action, base.active)) error = 'invalid'
        } catch { error = 'offline' }
        base = read()
      }
    }
    const result: Snapshot = { ...base, at: Date.now(), state: ch, error }
    // Only the first snapshot transfers the ring. Subsequent calls are incremental.
    if (req.probe === true && req.op === 'state') return JSON.stringify(result)
    const ring = chamberHistory.value
    const since = Number.isSafeInteger(req.since) ? req.since : 0
    const end = ring.length && ring[ring.length - 1].t
    if (!since || !ring.length || since < ring[0].t || since > end) {
      result.reset = true
      result.samples = serializeHistory(ring)
    } else if (end > since) {
      let start = ring.length - 1
      while (start > 0 && ring[start - 1].t > since) start--
      result.samples = serializeHistory(ring.slice(start))
    }
    return JSON.stringify(result)
  }
}
