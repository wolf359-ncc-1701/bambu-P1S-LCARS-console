/* Bay atmosphere: the chamber heater is a Sinilink WiFi thermostat (WT series).
   Protocol, read from the Sinilink web console (iot.sinilink.com):
   - broker wss://mq.sinilink.com/mqtt, no credentials, any client id;
   - device reports on  PROWT<MAC>  {"MAC","param":[...],"ERR","tim"}
       [0] relay 1=heating  [1] mode "A"/"M"  [3] temperature  [4] unit "C"/"F"
       [6] start temperature (heat below)  [7] stop temperature  [18] 1 = stopped by command
   - commands go to APPWT<MAC> as {"method","param":"<string>","time":<ms>}:
       find, oprate A|M, stemp, btemp, relay open|close (manual), stop 1|0 (stop / resume work)
   - online state: publish {} to findisonline<MAC>, answer on returnisonline<MAC>.
   Timers and the temperature schedule are kept and executed by this screen (the cloud
   timer API needs the account login), so they only fire while the console runs. */
import { reactive, shallowRef } from 'vue'
import type { MqttClient } from 'mqtt'
import type { DevicePrint } from '@bambulab-p1screen/printer-api'
import { client as printer } from '../printer'
import { END_CAP_MS, filamentBack } from './jobEnd'
import { clampHoldTarget, createChamberPid, estimateBedZ, type HoldPhase } from './chamberPid'
import { appendSample, deserializeHistory, serializeHistory, type ChamberSample } from './chamberHistory'
import { toolPos } from './plant3d'

export type ChamberBroker = 'cloud' | 'sim'
type Config = { mac: string, broker: ChamberBroker }
type HoldConfig = { on: boolean, target: number, ptcGuard: boolean }
export type PlanEntry = { id: number, hh: number, mm: number, temp: number, daily: boolean, on: boolean, last: string }
type Timer = { kind: 'start' | 'stop', at: number } | null

const CFG_KEY = 'lcars_chamber'
const HOLD_KEY = 'lcars_chamber_hold'
const HIST_KEY = 'lcars_chamber_hist'
const TIMER_KEY = 'lcars_chamber_timer'
const PLAN_KEY = 'lcars_chamber_plan'
const AFTER_KEY = 'lcars_chamber_after'

const read = <T>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
const write = (key: string, v: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* private mode */ }
}

const loadHistory = (): ChamberSample[] => {
  try {
    return deserializeHistory(localStorage.getItem(HIST_KEY))
  } catch {
    return []
  }
}

const readHold = (): HoldConfig => {
  const raw = read<Partial<HoldConfig>>(HOLD_KEY, {})
  return {
    on: Boolean(raw.on),
    target: clampHoldTarget(typeof raw.target === 'number' ? raw.target : 55),
    ptcGuard: raw.ptcGuard === undefined ? true : Boolean(raw.ptcGuard),
  }
}
const saveHold = () => {
  write(HOLD_KEY, { on: chamber.hold.on, target: chamber.hold.target, ptcGuard: chamber.hold.ptcGuard })
}

export const MAC_RE = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/
/* the device reports every few seconds while we poll; silence for 30 s means it is gone */
export const chamberLive = () => chamber.hasData && chamber.online && Date.now() - chamber.seen < 30000 && Number.isFinite(chamber.temp)

const initHold = readHold()
const histBuf: ChamberSample[] = loadHistory()
let lastHistSaveAt = 0

export const chamberHistory = shallowRef<ChamberSample[]>(histBuf.slice())

export const clearChamberHistory = () => {
  histBuf.length = 0
  chamberHistory.value = []
  lastHistSaveAt = Date.now()
  try { localStorage.removeItem(HIST_KEY) } catch { /* private mode */ }
}

export const chamber = reactive({
  config: read<Config>(CFG_KEY, { mac: '', broker: 'cloud' }),
  link: 'idle' as 'idle' | 'connecting' | 'connected' | 'closed',
  online: false,
  hasData: false,
  temp: NaN,
  unit: 'C',
  relay: false,
  auto: true,
  startT: 0,
  stopT: 0,
  stopped: false,
  version: '',
  seen: 0,
  timer: read<Timer>(TIMER_KEY, null),
  plan: read<PlanEntry[]>(PLAN_KEY, []),
  // stop heating once the current print ends (one-shot: clears itself when it fires)
  afterPrint: read<boolean>(AFTER_KEY, false),
  hold: {
    on: initHold.on,
    target: initHold.target,
    ptcGuard: initHold.ptcGuard,
    duty: 0,
    dutyCap: 1,
    ptcEst: NaN,
    ptcIntakeEst: NaN,
    bedComp: 0,
    bedZ: 40,
    error: 0,
    rate: 0,
    phase: (initHold.on ? 'wait' : 'off') as HoldPhase,
    cutoffCount: 0,
  },
  printer: {
    bedTemp: NaN,
    bedTarget: NaN,
    bedZ: 40,
    chamberFan: 0,
    auxFan: 0,
    linked: false,
  },
})

export const brokerUrl = (b: ChamberBroker) =>
  (b === 'sim' ? `ws://${window.location.hostname || '127.0.0.1'}:8991` : 'wss://mq.sinilink.com/mqtt')

let client: MqttClient | null = null
let pollTimer = 0
let schedTimer = 0
let pidTimer = 0
let findTimer = 0
let startSeq = 0
let pollMs = 10000
let lastRelayCmdAt = 0
let lastModeSyncAt = 0
const pid = createChamberPid()

const mac = () => chamber.config.mac

const publish = (topic: string, payload: string) => {
  // the message is shown inside "failed: …"; keep it a symbol, not an English sentence
  if (!client?.connected) throw new Error('MQTT ✕')
  client.publish(topic, payload, { qos: 1 })
}

const find = () => {
  if (!client?.connected || !mac()) return
  client.publish(`APPWT${mac()}`, JSON.stringify({ method: 'find', param: '', time: Date.now() }), { qos: 1 })
  client.publish(`findisonline${mac()}`, '{}', { qos: 1 })
}

const recordSample = (now = Date.now()) => {
  if (!Number.isFinite(chamber.temp)) return
  const guard: 0 | 1 | 2 = chamber.hold.on
    ? (chamber.hold.phase === 'cutoff' ? 2 : chamber.hold.phase === 'ptc' ? 1 : 0)
    : 0
  const ok = appendSample(histBuf, {
    t: now,
    temp: chamber.temp,
    target: chamber.hold.on ? chamber.hold.target : (chamber.auto ? chamber.stopT : NaN),
    startT: !chamber.hold.on && chamber.auto ? chamber.startT : NaN,
    ptc: chamber.hold.on ? chamber.hold.ptcEst : NaN,
    relay: chamber.relay ? 1 : 0,
    duty: chamber.hold.on ? chamber.hold.duty : (chamber.relay ? 1 : 0),
    bed: chamber.printer.linked ? chamber.printer.bedTemp : NaN,
    bedZ: chamber.printer.linked ? chamber.printer.bedZ : chamber.hold.bedZ,
    guard,
  })
  if (!ok) return
  chamberHistory.value = histBuf.slice()
  if (now - lastHistSaveAt >= 30_000) {
    lastHistSaveAt = now
    try { localStorage.setItem(HIST_KEY, serializeHistory(histBuf)) } catch { /* private mode */ }
  }
}

const onMessage = (topic: string, buf: Uint8Array) => {
  let msg: any
  try { msg = JSON.parse(new TextDecoder().decode(buf)) } catch { return }
  if (topic === `returnisonline${mac()}`) {
    chamber.online = msg?.isOnLine === true
    if (msg?.version) chamber.version = String(msg.version)
    return
  }
  if (topic !== `PROWT${mac()}`) return
  const p = msg?.param
  // a truncated report must not poison the readings
  if (!Array.isArray(p) || p.length < 19 || ![p[3], p[6], p[7]].every(v => Number.isFinite(Number(v)))) return
  chamber.hasData = true
  chamber.online = true
  chamber.seen = Date.now()
  chamber.relay = Number(p[0]) === 1
  chamber.auto = String(p[1]) === 'A'
  chamber.temp = Number(p[3])
  chamber.unit = String(p[4] ?? 'C').toUpperCase() === 'F' ? 'F' : 'C'
  chamber.startT = Number(p[6])
  chamber.stopT = Number(p[7])
  chamber.stopped = Number(p[18]) === 1
  if (chamber.hold.on) runHold()
  recordSample(chamber.seen)
}

const schedulePoll = () => {
  window.clearInterval(pollTimer)
  pollTimer = 0
  if (!client) return
  const ms = chamber.hold.on ? Math.min(pollMs, 4000) : pollMs
  pollTimer = window.setInterval(() => { if (!document.hidden) find() }, ms)
}

/* Faster polling while the atmosphere page is open. */
export const setChamberPoll = (fast: boolean) => {
  pollMs = fast ? 4000 : 10000
  schedulePoll()
  if (fast) find()
}

export const stopChamber = () => {
  startSeq++
  window.clearInterval(pollTimer)
  window.clearInterval(schedTimer)
  window.clearInterval(pidTimer)
  window.clearTimeout(findTimer)
  pollTimer = schedTimer = pidTimer = findTimer = 0
  client?.end(true)
  client = null
  chamber.link = 'idle'
  chamber.hasData = false
  chamber.online = false
  pid.suspend(Date.now())
  chamber.hold.duty = 0
  chamber.hold.phase = chamber.hold.on ? 'wait' : 'off'
}

export const startChamber = async () => {
  stopChamber()
  if (!MAC_RE.test(mac())) return
  chamber.link = 'connecting'
  const mine = startSeq
  // mqtt.js is already in the entry bundle (the printer link uses it)
  const mqtt = (await import('mqtt')).default
  if (mine !== startSeq) return // stopped or restarted while loading
  const c = mqtt.connect(brokerUrl(chamber.config.broker), {
    clientId: `app${Math.random().toString(16).slice(2, 10)}${Date.now().toString(16)}`,
    clean: true,
    reconnectPeriod: 5000,
    connectTimeout: 8000,
  })
  client = c
  c.on('connect', () => {
    if (client !== c) return
    chamber.link = 'connected'
    lastRelayCmdAt = 0
    lastModeSyncAt = 0
    pid.suspend(Date.now())
    c.subscribe([`PROWT${mac()}`, `returnisonline${mac()}`], { qos: 1 })
    find()
  })
  c.on('close', () => { if (client === c) chamber.link = 'closed' })
  c.on('error', () => { if (client === c) chamber.link = 'closed' })
  // late packets from a client being replaced are ignored
  c.on('message', (topic, buf) => { if (client === c) onMessage(topic, buf) })
  schedulePoll()
  if (!schedTimer) schedTimer = window.setInterval(runSchedule, 15000)
  if (!pidTimer) pidTimer = window.setInterval(runHold, 2000)
}

export const saveChamberConfig = (cfg: Config) => {
  chamber.config = { mac: cfg.mac.toUpperCase(), broker: cfg.broker }
  write(CFG_KEY, chamber.config)
  startChamber()
}

/* ---- commands ---- */
const cmd = (method: string, param: string) => {
  // simulation mode must never switch the real heater
  if (printer.isDemo) return
  publish(`APPWT${mac()}`, JSON.stringify({ method, param, time: Date.now() }))
  // one read-back after a burst of commands
  window.clearTimeout(findTimer)
  findTimer = window.setTimeout(find, 700)
}
export const setChamberMode = (auto: boolean) => {
  chamber.hold.on = false
  chamber.hold.duty = 0
  chamber.hold.phase = 'off'
  saveHold()
  schedulePoll()
  cmd('oprate', auto ? 'A' : 'M')
}
export const setChamberStart = (t: number) => cmd('stemp', t.toFixed(1))
export const setChamberStop = (t: number) => cmd('btemp', t.toFixed(1))
export const setChamberRelay = (on: boolean) => cmd('relay', on ? 'open' : 'close')
/* "stop" 1 takes the heater offline (it will not heat in any mode), 0 brings it back. */
export const setChamberWork = (on: boolean) => cmd('stop', on ? '0' : '1')

export const setChamberHold = (on: boolean, target?: number) => {
  chamber.hold.on = on
  if (target !== undefined) chamber.hold.target = clampHoldTarget(target)
  saveHold()
  schedulePoll()
  if (!on) {
    chamber.hold.duty = 0
    chamber.hold.phase = 'off'
    return
  }
  const now = Date.now()
  if (chamberLive()) pid.reset(chamber.temp, chamber.relay, now)
  else pid.suspend(now)
  if (client?.connected && !printer.isDemo) {
    if (chamber.auto) {
      lastModeSyncAt = now
      cmd('oprate', 'M')
    }
    runHold()
  }
}

export const setChamberHoldTarget = (t: number) => {
  chamber.hold.target = clampHoldTarget(t)
  saveHold()
  if (chamber.hold.on) runHold()
}

export const setChamberPtcGuard = (on: boolean) => {
  chamber.hold.ptcGuard = on
  saveHold()
  if (chamber.hold.on) runHold()
}

const runHold = () => {
  if (!chamber.hold.on) {
    chamber.hold.duty = 0
    chamber.hold.phase = 'off'
    return
  }
  const now = Date.now()
  if (printer.isDemo || !client?.connected || !chamberLive() || chamber.stopped) {
    pid.suspend(now)
    chamber.hold.duty = 0
    chamber.hold.phase = 'wait'
    return
  }
  const out = pid.step(
    {
      temp: chamber.temp,
      actualRelay: chamber.relay,
      now,
      printer: chamber.printer.linked ? chamber.printer : undefined,
    },
    { target: chamber.hold.target, ptcGuard: chamber.hold.ptcGuard },
  )
  chamber.hold.duty = out.duty
  chamber.hold.dutyCap = out.dutyCap
  chamber.hold.ptcEst = out.ptcEst
  chamber.hold.ptcIntakeEst = out.ptcIntakeEst
  chamber.hold.bedComp = out.bedComp
  chamber.hold.bedZ = out.bedZ
  chamber.hold.error = out.error
  chamber.hold.rate = out.rate
  chamber.hold.phase = out.phase
  chamber.hold.cutoffCount = out.cutoffCount

  if (chamber.auto) {
    if (now - lastModeSyncAt >= 6000) {
      lastModeSyncAt = now
      try { cmd('oprate', 'M') } catch { /* wait next cycle */ }
    }
    return
  }
  if (out.relay !== chamber.relay && now - lastRelayCmdAt >= 3000) {
    lastRelayCmdAt = now
    try { cmd('relay', out.relay ? 'open' : 'close') } catch { /* wait next cycle */ }
  }
}

/* Heat on: back online, and in hold/manual mode start heating. Heat off: offline. */
const heat = (on: boolean) => {
  if (on) {
    if (chamber.stopped) setChamberWork(true)
    if (chamber.hold.on) {
      pid.reset(chamber.temp, chamber.relay, Date.now())
      runHold()
    } else if (!chamber.auto) {
      setChamberRelay(true)
    }
  } else {
    if (chamber.hold.on) {
      chamber.hold.on = false
      chamber.hold.duty = 0
      chamber.hold.phase = 'off'
      saveHold()
      schedulePoll()
      if (!chamber.auto && chamber.relay) setChamberRelay(false)
    }
    setChamberWork(false)
  }
}

/* ---- local timer and schedule ---- */
export const setChamberTimer = (kind: 'start' | 'stop', minutes: number) => {
  chamber.timer = { kind, at: Date.now() + minutes * 60000 }
  write(TIMER_KEY, chamber.timer)
}
export const clearChamberTimer = () => {
  chamber.timer = null
  write(TIMER_KEY, null)
}
export const savePlan = (plan: PlanEntry[]) => {
  chamber.plan = plan
  write(PLAN_KEY, plan)
}

/* ---- stop when the print ends ---- */
export const setChamberAfterPrint = (on: boolean) => {
  chamber.afterPrint = on
  write(AFTER_KEY, on)
}

/* The same rule as the home page (jobEnd.ts): a print is over once the job has left the
   running states AND the AMS has drawn the filament back (an external spool or no AMS has
   nothing to draw back). If the unload never shows, the stop comes twenty minutes after the
   job ended. */
const ACTIVE = ['RUNNING', 'PAUSE', 'PREPARE', 'SLICING']
let wasActive: boolean | null = null
let lastReport: DevicePrint | undefined
let endedAt = 0 // the job left the running states while armed: waiting for the filament
let owedAt = 0 // the filament is back: the stop is owed from here
let onAfterPrint: (() => void) | null = null
export const onChamberAfterPrint = (fn: () => void) => { onAfterPrint = fn }

const stopAfterPrint = () => {
  const now = Date.now()
  if (!chamber.afterPrint) {
    endedAt = owedAt = 0
    return
  }
  if (endedAt && !owedAt && lastReport && (filamentBack(lastReport) || now - endedAt >= END_CAP_MS)) owedAt = now
  if (!owedAt) return
  // the heater may be offline at that moment: keep trying for ten minutes, like the timer
  if (now - owedAt > 600000) {
    endedAt = owedAt = 0
    return
  }
  if (!client?.connected || !chamberLive()) return
  try { heat(false) } catch { return }
  endedAt = owedAt = 0
  setChamberAfterPrint(false)
  onAfterPrint?.()
}

/* Fed with every status report from the printer. */
export const chamberPrintReport = (p: DevicePrint | undefined) => {
  const state = p?.gcode_state
  // a lost link reports nothing or UNKNOWN: that is not the end of the print
  if (!p || !state || state === 'UNKNOWN') {
    chamber.printer.linked = false
    return
  }
  const bedTemp = Number(p.bed_temper)
  const bedTarget = Number(p.bed_target_temper)
  chamber.printer.bedTemp = Number.isFinite(bedTemp) ? bedTemp : NaN
  chamber.printer.bedTarget = Number.isFinite(bedTarget) ? bedTarget : NaN
  chamber.printer.bedZ = estimateBedZ({
    gcodeState: state,
    layerNum: p.layer_num,
    nozzleDiameter: p.nozzle_diameter,
    fallbackZ: toolPos.known ? toolPos.z : 40,
  })
  const gear = Number(p.fan_gear ?? 0)
  chamber.printer.auxFan = ((gear >>> 8) & 0xFF) / 255
  chamber.printer.chamberFan = ((gear >>> 16) & 0xFF) / 255
  chamber.printer.linked = true
  if (printer.isDemo) return
  lastReport = p
  const active = ACTIVE.includes(state)
  if (active) {
    endedAt = owedAt = 0
  } else if (wasActive && chamber.afterPrint) {
    endedAt = Date.now()
  }
  wasActive = active
  stopAfterPrint()
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

const runSchedule = () => {
  // act only on a heater that is reporting: its state decides what to send
  stopAfterPrint()
  if (!client?.connected || !chamberLive()) return
  const now = Date.now()
  const tm = chamber.timer
  if (tm && now >= tm.at) {
    clearChamberTimer()
    // a timer that fell due long ago (screen was off) is dropped, not executed late
    if (now - tm.at < 600000) {
      try { heat(tm.kind === 'start') } catch { /* link down: dropped */ }
    }
  }
  const d = new Date(now)
  let changed = false
  for (const e of chamber.plan) {
    if (!e.on || e.last === dayKey(d)) continue
    const due = new Date(d.getFullYear(), d.getMonth(), d.getDate(), e.hh, e.mm).getTime()
    // fire within ten minutes of the slot, once per day
    if (now < due || now - due > 600000) continue
    try {
      if (chamber.hold.on) {
        if (chamber.stopped) setChamberWork(true)
        setChamberHoldTarget(e.temp)
      } else {
        if (!chamber.auto) setChamberMode(true)
        // keep start < stop at every step: raise the stop point first, lower it last
        if (e.temp > chamber.stopT) {
          setChamberStop(e.temp)
          setChamberStart(e.temp - 1)
        } else {
          setChamberStart(e.temp - 1)
          setChamberStop(e.temp)
        }
        if (chamber.stopped) setChamberWork(true)
      }
    } catch { continue }
    e.last = dayKey(d)
    if (!e.daily) e.on = false
    changed = true
  }
  if (changed) savePlan([...chamber.plan])
}
