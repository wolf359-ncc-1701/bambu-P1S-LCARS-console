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
import { reactive, shallowRef, watch } from 'vue'
import type { MqttClient } from 'mqtt'
import type { DevicePrint } from '@bambulab-p1screen/printer-api'
import { client as printer } from '../printer'
import { ACTIVE, ENDED, END_CAP_MS, filamentBack, jobKey } from './jobEnd'
import { clampHoldTarget, createChamberPid, estimateBedZ, type HoldPhase } from './chamberPid'
import { appendSample, deserializeHistory, serializeHistory, type ChamberSample } from './chamberHistory'
import { enqueueChamberLog, fetchChamberLogFiles, flushChamberLogs } from './chamberLog'
import { toolPos } from './plant3d'

export type ChamberBroker = 'cloud' | 'sim'
type Config = { mac: string, broker: ChamberBroker }
type HoldConfig = { on: boolean, target: number, ptcGuard: boolean, alwaysOnFan: boolean }
export type PlanEntry = { id: number, hh: number, mm: number, temp: number, daily: boolean, on: boolean, last: string }
type Timer = { kind: 'start' | 'stop', at: number } | null

const CFG_KEY = 'lcars_chamber'
const HOLD_KEY = 'lcars_chamber_hold'
const HIST_KEY = 'lcars_chamber_hist'
const TIMER_KEY = 'lcars_chamber_timer'
const PLAN_KEY = 'lcars_chamber_plan'
// A legacy boolean cannot establish which job or heater it was armed for.
const AFTER_KEY = 'lcars_chamber_after_v2'
type StopIntent = {
  serial: string, heater: string, job: string, ended: number, due: number, sent: number
}
const APP_VER = String(import.meta.env.APP_VERSION ?? '')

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
  const raw = read<Partial<HoldConfig>>(HOLD_KEY, {}) ?? {}
  // Older installations used the parallel fan model. Never infer a wiring change on upgrade.
  const alwaysOnFan = raw.alwaysOnFan ?? (raw.on === undefined && raw.target === undefined)
  return {
    on: Boolean(raw.on),
    target: clampHoldTarget(typeof raw.target === 'number' ? raw.target : 53, alwaysOnFan),
    ptcGuard: raw.ptcGuard === undefined ? true : Boolean(raw.ptcGuard),
    alwaysOnFan,
  }
}
const saveHold = () => {
  write(HOLD_KEY, {
    on: chamber.hold.on,
    target: chamber.hold.target,
    ptcGuard: chamber.hold.ptcGuard,
    alwaysOnFan: chamber.hold.alwaysOnFan,
  })
}

export const MAC_RE = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/
/* the device reports every few seconds while we poll; silence for 30 s means it is gone */
export const chamberLive = () => chamber.hasData && chamber.online && Date.now() - chamber.seen < 30000 && Number.isFinite(chamber.temp)

const iphone = () => typeof window !== 'undefined' && !!window.lcarsIOS
const initHold = readHold()
const savedStop = read<StopIntent | null>(AFTER_KEY, null)
let intent = savedStop && typeof savedStop.job === 'string' && savedStop.job &&
  [savedStop.ended, savedStop.due, savedStop.sent].every(Number.isFinite) ? savedStop : null
let lastReport: DevicePrint | undefined
let lastReportAt = 0
let lastSerial = ''
const serial = () => printer.connectOptions?.serial ?? ''
const heaterId = () => chamber.config.broker + '/' + chamber.config.mac
const histBuf: ChamberSample[] = loadHistory()
let lastHistSaveAt = 0

export const chamberHistory = shallowRef<ChamberSample[]>(histBuf.slice())

export const clearChamberHistory = () => {
  if (printer.isDemo) return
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
  afterPrint: !!intent,
  stopStatus: (intent?.sent ? 'pending' : 'idle') as 'pending' | 'idle' | 'failed',
  hold: {
    on: initHold.on,
    target: initHold.target,
    ptcGuard: initHold.ptcGuard,
    alwaysOnFan: initHold.alwaysOnFan,
    duty: 0,
    rawDuty: 0,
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
  if (typeof window !== 'undefined' && window.lcarsIOS) throw new Error('G7')
  // the message is shown inside "failed: …"; keep it a symbol, not an English sentence
  if (!client?.connected) throw new Error('MQTT ✕')
  client.publish(topic, payload, { qos: 1 })
}

const find = () => {
  if (printer.isDemo || !client?.connected || !mac()) return
  client.publish(`APPWT${mac()}`, JSON.stringify({ method: 'find', param: '', time: Date.now() }), { qos: 1 })
  client.publish(`findisonline${mac()}`, '{}', { qos: 1 })
}

const recordSample = (now = Date.now()) => {
  if (!Number.isFinite(chamber.temp)) return
  const guard: 0 | 1 | 2 = chamber.hold.on
    ? (chamber.hold.phase === 'cutoff' ? 2 : chamber.hold.phase === 'ptc' ? 1 : 0)
    : 0
  const holdMode = chamber.hold.on
  const target = holdMode ? chamber.hold.target : (chamber.auto ? chamber.stopT : NaN)
  const startT = !holdMode && chamber.auto ? chamber.startT : NaN
  const ptc = holdMode ? chamber.hold.ptcEst : NaN
  const duty = holdMode ? chamber.hold.duty : (chamber.relay ? 1 : 0)
  const bed = chamber.printer.linked ? chamber.printer.bedTemp : NaN
  const bedZ = chamber.printer.linked ? chamber.printer.bedZ : chamber.hold.bedZ
  const mode: 'hold' | 'auto' | 'manual' = holdMode ? 'hold' : chamber.auto ? 'auto' : 'manual'
  const phase = holdMode ? chamber.hold.phase : (chamber.stopped ? 'stopped' : chamber.relay ? 'heat' : 'idle')

  const ok = appendSample(histBuf, {
    t: now,
    temp: chamber.temp,
    target,
    startT,
    ptc,
    relay: chamber.relay ? 1 : 0,
    duty,
    bed,
    bedZ,
    guard,
    phase,
    mode,
  })
  if (!ok) return
  chamberHistory.value = histBuf.slice()
  const local = new Date(now)
  enqueueChamberLog({
    ts: now,
    date: new Date(now - local.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    temp: chamber.temp,
    target: Number.isFinite(target) ? target : null,
    startT: Number.isFinite(startT) ? startT : null,
    stopT: Number.isFinite(chamber.stopT) ? chamber.stopT : null,
    ptc: Number.isFinite(ptc) ? ptc : null,
    ptcIn: holdMode && Number.isFinite(chamber.hold.ptcIntakeEst) ? chamber.hold.ptcIntakeEst : null,
    relay: chamber.relay ? 1 : 0,
    duty,
    rawDuty: holdMode ? chamber.hold.rawDuty : duty,
    dutyCap: holdMode ? chamber.hold.dutyCap : 1,
    phase,
    err: holdMode ? chamber.hold.error : null,
    rate: holdMode ? chamber.hold.rate : null,
    bed: Number.isFinite(bed) ? bed : null,
    bedTarget: chamber.printer.linked && Number.isFinite(chamber.printer.bedTarget) ? chamber.printer.bedTarget : null,
    bedZ,
    bedComp: holdMode ? chamber.hold.bedComp : null,
    cFan: chamber.printer.linked ? chamber.printer.chamberFan : 0,
    aFan: chamber.printer.linked ? chamber.printer.auxFan : 0,
    guard,
    cutoffs: chamber.hold.cutoffCount,
    mode,
    fanOn: chamber.hold.alwaysOnFan ? 1 : 0,
    ptcGuard: chamber.hold.ptcGuard ? 1 : 0,
    ver: APP_VER,
  })
  if (now - lastHistSaveAt >= 30_000) {
    lastHistSaveAt = now
    try { localStorage.setItem(HIST_KEY, serializeHistory(histBuf)) } catch { /* private mode */ }
  }
}

const onMessage = (topic: string, buf: Uint8Array) => {
  // A corrupt subsequent reading invalidates permission to start by voice,
  // even while the UI is still showing the last good measurement.
  if (topic === `PROWT${mac()}`) voiceReport = false
  let msg: any
  try { msg = JSON.parse(new TextDecoder().decode(buf)) } catch { return }
  if (topic === `returnisonline${mac()}`) {
    chamber.online = msg?.isOnLine === true
    if (msg?.version) chamber.version = String(msg.version)
    return
  }
  if (printer.isDemo || topic !== `PROWT${mac()}`) return
  const p = msg?.param
  // a truncated report must not poison the readings
  if (!Array.isArray(p) || p.length < 19 || ![0, 1, '0', '1'].includes(p[0]) ||
      ![p[3], p[6], p[7]].every(v => (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(Number(v)))) return
  // Missing fields can still be displayed by old firmware. Require a complete
  // live report before a voice request can enable an unattended heater.
  voiceReport = (p[1] === 'A' || p[1] === 'M') && (p[4] === 'C' || p[4] === 'F') &&
    [0, 1, '0', '1'].includes(p[18]) && [undefined, false, 0, '0'].includes(msg.ERR)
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
  if (!printer.isDemo && intent?.sent && intent.heater === heaterId() && intent.serial === serial() &&
      lastReport && lastSerial === intent.serial && jobKey(lastReport) === intent.job &&
      ENDED.includes(lastReport.gcode_state) && chamber.seen >= intent.sent &&
      chamber.seen - intent.due < STOP_WINDOW && [1, '1'].includes(p[18]) && !chamber.relay) {
    finishStop(true)
  }
  reportSequence.value++
  if (chamber.hold.on && !printer.isDemo) runHold()
  if (!printer.isDemo && chamber.unit === 'C') recordSample(chamber.seen)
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
  chamber.hold.rawDuty = 0
  chamber.hold.phase = chamber.hold.on ? 'wait' : 'off'
  void flushChamberLogs(true)
}

export const startChamber = async () => {
  stopChamber()
  if (typeof window !== 'undefined' && window.lcarsIOS?.chamberHost) return
  void fetchChamberLogFiles()
  if (!MAC_RE.test(mac())) return
  chamber.link = 'connecting'
  const mine = startSeq
  // mqtt.js is already in the entry bundle (the printer link uses it)
  const mqtt = (await import('mqtt')).default
  if (mine !== startSeq) return // stopped or restarted while loading
  const c = mqtt.connect(brokerUrl(chamber.config.broker), {
    clientId: `app${Math.random().toString(16).slice(2, 10)}${Date.now().toString(16)}`,
    clean: true,
    timerVariant: window.lcarsIOS ? 'native' : 'auto',
    reconnectPeriod: 5000,
    connectTimeout: 8000,
  })
  client = c
  c.on('connect', () => {
    if (client !== c) return
    chamber.link = 'connected'
    chamber.hasData = false
    lastRelayCmdAt = 0
    lastModeSyncAt = 0
    pid.suspend(Date.now())
    c.subscribe([`PROWT${mac()}`, `returnisonline${mac()}`], { qos: 1 })
    find()
  })
  c.on('close', () => { if (client === c) { chamber.link = 'closed'; chamber.online = false } })
  c.on('error', () => { if (client === c) { chamber.link = 'closed'; chamber.online = false } })
  // late packets from a client being replaced are ignored
  c.on('message', (topic, buf, packet) => { if (client === c && !packet?.retain) onMessage(topic, buf) })
  schedulePoll()
  // A suspended iPhone cannot be the PID owner. Keep only the read-back loop here.
  if (typeof window !== 'undefined' && window.lcarsIOS) return
  if (!schedTimer) schedTimer = window.setInterval(runSchedule, 15000)
  if (!pidTimer) pidTimer = window.setInterval(runHold, 2000)
}

export const restoreChamberMonitor = () => {
  if (!iphone()) return
  chamber.config = read<Config>(CFG_KEY, { mac: '', broker: 'cloud' })
  chamber.hold.on = false
  chamber.timer = null
  chamber.plan = []
  chamber.afterPrint = false
  chamber.stopStatus = 'idle'
  chamber.printer.linked = false
  chamberHistory.value = histBuf.slice()
  return startChamber()
}

export const saveChamberConfig = (cfg: Config) => {
  if (printer.isDemo || (iphone() && window.lcarsIOS?.chamberHost)) return
  if (heaterId() !== cfg.broker + '/' + cfg.mac.toUpperCase()) {
    if (intent) finishStop(false)
    setChamberHold(false)
    clearChamberTimer()
    savePlan([])
    clearChamberHistory()
  }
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
  if (printer.isDemo || iphone()) return
  chamber.hold.on = false
  chamber.hold.duty = 0
  chamber.hold.rawDuty = 0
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
  if (printer.isDemo || (typeof window !== 'undefined' && window.lcarsIOS)) return
  if (on && (chamber.unit !== 'C' || intent?.due)) return
  if (on) chamber.stopStatus = 'idle'
  chamber.hold.on = on
  if (target !== undefined) chamber.hold.target = clampHoldTarget(target, chamber.hold.alwaysOnFan)
  saveHold()
  schedulePoll()
  void flushChamberLogs(false)
  if (!on) {
    chamber.hold.duty = 0
    chamber.hold.rawDuty = 0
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
  if (printer.isDemo || iphone()) return
  chamber.hold.target = clampHoldTarget(t, chamber.hold.alwaysOnFan)
  saveHold()
  if (chamber.hold.on) runHold()
}

export const setChamberPtcGuard = (on: boolean) => {
  if (printer.isDemo || iphone()) return
  chamber.hold.ptcGuard = on
  saveHold()
  if (chamber.hold.on) runHold()
}

export const setChamberAlwaysOnFan = (on: boolean) => {
  if (printer.isDemo || iphone()) return
  chamber.hold.alwaysOnFan = on
  chamber.hold.target = clampHoldTarget(chamber.hold.target, on)
  saveHold()
  if (chamber.hold.on) runHold()
}

const runHold = () => {
  // A manual-mode acknowledgement can arrive before the new setpoint is
  // committed. Never pulse the relay using the previous setpoint in that gap.
  if (voiceChangingMode) return
  if (chamber.printer.linked && Date.now() - lastReportAt >= 30000) chamber.printer.linked = false
  if (!chamber.hold.on) {
    chamber.hold.duty = 0
    chamber.hold.rawDuty = 0
    chamber.hold.phase = 'off'
    return
  }
  const now = Date.now()
  if (printer.isDemo || chamber.unit !== 'C' || !client?.connected || !chamberLive() || chamber.stopped || intent?.due) {
    pid.suspend(now)
    chamber.hold.duty = 0
    chamber.hold.rawDuty = 0
    chamber.hold.phase = 'wait'
    return
  }
  const out = pid.step(
    {
      temp: chamber.temp,
      actualRelay: chamber.relay,
      now,
      printer: chamber.printer.linked && now - lastReportAt < 30000 ? chamber.printer : undefined,
    },
    {
      target: chamber.hold.target,
      ptcGuard: chamber.hold.ptcGuard,
      alwaysOnFan: chamber.hold.alwaysOnFan,
    },
  )
  chamber.hold.duty = out.duty
  chamber.hold.rawDuty = out.rawDuty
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
      chamber.hold.rawDuty = 0
      chamber.hold.phase = 'off'
      saveHold()
      schedulePoll()
      if (!chamber.auto && chamber.relay) setChamberRelay(false)
    }
    setChamberWork(false)
  }
  void flushChamberLogs(false)
}

// A single explicit voice turn can request the existing controller, never a relay
// value. No resume command is sent until manual mode has been reported. Do not
// persist a new hold while the controller is still stopped or changing modes.
let voiceReport = false
const reportSequence = shallowRef(0)
let lastVoice: { id: string, at: number } | undefined
let voiceBusy = false
let voiceChangingMode = false
type ChamberRequest = 'chamberSet' | 'chamberOff' | 'chamberAfter' | 'chamberStopIn'
type ChamberResult = 'ok' | 'offline' | 'refused' | 'job' | 'earlier' | 'stop'

export const requestChamber = async (id: ChamberRequest, value?: number,
  revoked: () => boolean = () => false): Promise<ChamberResult> => {
  const source = client
  const device = heaterId()
  const since = Date.now()
  const valid = () => source === client && device === heaterId() && source?.connected &&
    chamber.link === 'connected' && chamberLive() && chamber.seen <= Date.now()
  const unsafe = () => revoked() || printer.isDemo || Date.now() - since >= 1750 || since > Date.now()
  if (unsafe() || voiceBusy || !['chamberSet', 'chamberOff', 'chamberAfter', 'chamberStopIn'].includes(id)) return 'refused'
  if (!valid()) return 'offline'
  if (id === 'chamberSet' || id === 'chamberStopIn') {
    const heat = id === 'chamberSet'
    if (value == null || !Number.isInteger(value) || value < (heat ? 200 : 1) || value > (heat ? 550 : 720)) return 'refused'
  } else if (value !== undefined) return 'refused'
  const key = [device, id, value].join('|')
  if (lastVoice?.id === key && since - lastVoice.at < 3000) return 'refused'
  const done = (result: ChamberResult = 'ok') => {
    lastVoice = { id: key, at: Date.now() }
    return result
  }
  voiceBusy = true
  try {
    if (id === 'chamberOff') {
      heat(false)
      return done('stop')
    }
    if (intent?.due || intent?.ended || chamber.stopStatus !== 'idle') return 'refused'
    if (id === 'chamberAfter') {
      if (!intent) setChamberAfterPrint(true)
      return chamber.afterPrint ? done() : 'job'
    }
    if (id === 'chamberStopIn') {
      if (chamber.timer && (chamber.timer.kind !== 'stop' || chamber.timer.at <= since + value! * 60000)) {
        return chamber.timer.kind === 'stop' ? 'earlier' : 'refused'
      }
      setChamberTimer('stop', value!)
      return done()
    }
    const allowed = () => !unsafe() && valid() && voiceReport && chamber.unit === 'C' && chamber.hold.ptcGuard &&
      !intent?.ended && !intent?.due && chamber.stopStatus === 'idle' &&
      !(chamber.timer?.kind === 'stop' && chamber.timer.at <= Date.now() + 2000) &&
      chamber.temp >= 0 && chamber.temp < 70 && !(chamber.stopped && (chamber.relay || chamber.hold.on))
    if (!allowed()) return 'refused'
    const confirm = (send: () => void, matches: () => boolean) => new Promise<boolean>((resolve) => {
      const finish = (ok: boolean) => { clearTimeout(timeout); unsubscribe(); resolve(ok) }
      const timeout = setTimeout(() => finish(false), Math.max(0, 1700 - (Date.now() - since)))
      const unsubscribe = watch(reportSequence, () => {
        if (!allowed()) finish(false)
        else if (matches()) finish(true)
      })
      try { send(); find() } catch { finish(false) }
    })
    if (chamber.auto) {
      voiceChangingMode = true
      try {
        if (!await confirm(() => cmd('oprate', 'M'), () => !chamber.auto)) return 'refused'
      } finally { voiceChangingMode = false }
    }
    if (!allowed() || chamber.auto) return 'refused'
    if (chamber.stopped && !await confirm(() => setChamberWork(true), () => !chamber.stopped)) return 'refused'
    if (!allowed() || chamber.auto || chamber.stopped) return 'refused'
    if (chamber.hold.on) setChamberHoldTarget(value! / 10)
    else setChamberHold(true, value! / 10)
    return chamber.hold.on && chamber.hold.target === value! / 10 ? done() : 'refused'
  } catch { return 'offline' }
  finally { voiceBusy = false }
}

/* ---- local timer and schedule ---- */
export const setChamberTimer = (kind: 'start' | 'stop', minutes: number) => {
  if (printer.isDemo || iphone()) return
  chamber.timer = { kind, at: Date.now() + minutes * 60000 }
  write(TIMER_KEY, chamber.timer)
}
export const clearChamberTimer = () => {
  if (printer.isDemo || iphone()) return
  chamber.timer = null
  write(TIMER_KEY, null)
}
export const savePlan = (plan: PlanEntry[]) => {
  if (printer.isDemo || iphone()) return
  chamber.plan = plan
  write(PLAN_KEY, plan)
}

/* ---- stop when the print ends ---- */
const STOP_WINDOW = 10 * 60000
let onAfterPrint: ((confirmed: boolean) => void) | null = null
export const onChamberAfterPrint = (fn: (confirmed: boolean) => void) => { onAfterPrint = fn }
const saveIntent = (next: StopIntent | null) => {
  intent = next
  chamber.afterPrint = !!next
  chamber.stopStatus = next?.sent ? 'pending' : 'idle'
  write(AFTER_KEY, next)
}
const finishStop = (confirmed: boolean) => {
  saveIntent(null)
  if (!confirmed) chamber.stopStatus = 'failed'
  onAfterPrint?.(confirmed)
}
export const setChamberAfterPrint = (on: boolean) => {
  if (printer.isDemo || iphone()) return
  if (!on) return saveIntent(null)
  const p = lastReport
  if (!p || !ACTIVE.includes(p.gcode_state) || lastSerial !== serial() || !lastSerial ||
      Date.now() - lastReportAt >= 30000 || jobKey(p) === '||') return
  saveIntent({ serial: serial(), heater: heaterId(), job: jobKey(p), ended: 0, due: 0, sent: 0 })
}

// The printer identity must be re-established after every page load. A published command
// alone is not confirmation. Only an ensuing device report can complete the request.
const stopAfterPrint = () => {
  const req = intent
  if (!req || printer.isDemo) return
  const now = Date.now()
  if ((req.due && now - req.due >= STOP_WINDOW) ||
      (req.ended && !req.due && now - req.ended >= END_CAP_MS + STOP_WINDOW)) return finishStop(false)
  if (!req.ended || !lastReport || lastSerial !== req.serial || lastSerial !== serial() ||
      heaterId() !== req.heater || now - lastReportAt >= 30000 ||
      !ENDED.includes(lastReport.gcode_state) || jobKey(lastReport) !== req.job) return
  if (!req.due && (filamentBack(lastReport) || now - req.ended >= END_CAP_MS)) {
    req.due = now
    saveIntent(req)
  }
  if (!req.due || !client?.connected || !chamberLive() || (req.sent && now - req.sent < 15000)) return
  try { heat(false) } catch { return }
  req.sent = now
  saveIntent(req)
}

// The peer receives only the revision, never the job name or the heater broker connection.
export const chamberAuthority = () => {
  const current = !!lastReport && !!lastSerial && lastSerial === serial() &&
    Date.now() - lastReportAt < 30000 && Date.now() >= lastReportAt
  const active = current && !!lastReport && ACTIVE.includes(lastReport.gcode_state) && jobKey(lastReport) !== '||'
  return {
    writable: !iphone() && !printer.isDemo && !voiceBusy && !intent?.due && !!client?.connected &&
      MAC_RE.test(mac()) && chamber.config.broker === 'cloud' && chamber.link === 'connected' &&
      chamberLive() && voiceReport && chamber.seen <= Date.now() && chamber.unit === 'C',
    active, serial: serial(), job: active && lastReport ? jobKey(lastReport) : '',
  }
}

// Background followers receive only the fields used by the island, never
// the part name, cloud profile, camera, MQTT credentials or command surface.
export const chamberPrintProgress = () => {
  const p = lastReport
  const now = Date.now()
  const age = now - lastReportAt
  if (printer.isDemo || iphone() || !p || !lastSerial || lastSerial !== serial() ||
      age < 0 || age >= 30000 || !printer.mqttClient?.connected ||
      !printer.lastPrintStatusAt || now < printer.lastPrintStatusAt ||
      now - printer.lastPrintStatusAt >= 45000) return null
  const n = (v: number) => Number.isFinite(v) ? Math.round(v) : 0
  const phase = p.gcode_state === 'SLICING' ? 'PREPARE' : String(p.gcode_state)
  if (!['RUNNING','PREPARE','PAUSE','FINISH','FAILED','IDLE'].includes(phase)) return null
  if (['RUNNING','PAUSE'].includes(phase) &&
      (!Number.isFinite(p.mc_percent) || p.mc_percent < 0 || p.mc_percent > 100)) return null
  return { phase, job: [lastSerial, p.task_id, p.subtask_id].join('|'),
    percent: n(p.mc_percent), layer: n(p.layer_num), layers: n(p.total_layer_num),
    minutes: n(p.mc_remaining_time), age: Math.max(age, now - printer.lastPrintStatusAt) }
}

export const chamberPrintReport = (p: DevicePrint | undefined, sliceZ?: number) => {
  if (printer.isDemo || iphone()) return
  const state = p?.gcode_state
  if (!p || !state || state === 'UNKNOWN') {
    lastReport = undefined
    chamber.printer.linked = false
    return
  }
  lastReport = p
  lastReportAt = Date.now()
  lastSerial = serial()
  const bedTemp = Number(p.bed_temper)
  const bedTarget = Number(p.bed_target_temper)
  chamber.printer.bedTemp = Number.isFinite(bedTemp) ? bedTemp : NaN
  chamber.printer.bedTarget = Number.isFinite(bedTarget) ? bedTarget : NaN
  chamber.printer.bedZ = sliceZ ?? estimateBedZ({
    gcodeState: state,
    layerNum: p.layer_num,
    nozzleDiameter: p.nozzle_diameter,
    fallbackZ: toolPos.known ? toolPos.z : 40,
  })
  const gear = Number(p.fan_gear ?? 0)
  chamber.printer.auxFan = ((gear >>> 8) & 0xFF) / 255
  chamber.printer.chamberFan = ((gear >>> 16) & 0xFF) / 255
  chamber.printer.linked = true
  if (!intent) return
  const key = jobKey(p)
  if (state === 'IDLE') return finishStop(false)
  if (!lastSerial || key === '||') return
  if (intent.serial !== lastSerial || intent.heater !== heaterId() ||
      intent.job !== key || (intent.ended && ACTIVE.includes(state))) return finishStop(false)
  if (!intent.ended && ENDED.includes(state)) {
    intent.ended = Date.now()
    saveIntent(intent)
  }
  stopAfterPrint()
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

const runSchedule = () => {
  if (printer.isDemo) return
  // act only on a heater that is reporting: its state decides what to send
  stopAfterPrint()
  if (intent?.due) return
  if (!client?.connected || !chamberLive()) return
  const now = Date.now()
  const tm = chamber.timer
  if (tm && now >= tm.at && (tm.kind === 'stop' || chamber.unit === 'C')) {
    clearChamberTimer()
    // a timer that fell due long ago (screen was off) is dropped, not executed late
    if (now - tm.at < 600000) {
      try { heat(tm.kind === 'start') } catch { /* link down: dropped */ }
    }
  }
  if (chamber.unit !== 'C') return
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
