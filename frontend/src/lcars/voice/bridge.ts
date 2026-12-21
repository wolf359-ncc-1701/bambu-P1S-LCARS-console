import { reactive } from 'vue'
import { zhHantVoice } from '../../i18n/zhHant'
import fixed from './commands.json'
import natural from './natural.json'
import { decodePrinter, isPrinterAction, printerWrites } from './printerProtocol'
import { validFileTerm, waitForList } from './context'
import { modelResult, receiveModel, resetModel, type ModelBridge, type ModelEvent } from './model'

const catalog = { ...fixed, ...natural }

export type Command = keyof typeof catalog
export const commandIds = Object.keys(catalog) as Command[]
export const phrase = (key: Command, lang: string) => lang === 'zh-Hant'
  ? zhHantVoice[key] : catalog[key][lang.startsWith('zh') ? 0 : 1]

type Pref = { enabled: boolean, cues: boolean, replies: boolean, readouts: boolean }
const states = ['off', 'permission', 'starting', 'listening', 'working', 'ready', 'suspended', 'denied', 'error',
  'checking'] as const
type State = typeof states[number]
type Event = Pref & {
  state: State, ticket: number, action: string, outcome: string, volume?: number, transcribing?: boolean,
  wakeSensitivity?: number, continuous?: boolean, following?: boolean, step?: number, steps?: number,
  plan?: string[], turn?: number, viaModel?: boolean, modelError?: string,
}
type Caption = { caption: string, level: number, turn?: number, dictating?: boolean }
type Bridge = ModelBridge & {
  connectVoice: () => void
  configureVoice: (enabled: boolean, cues: boolean, replies: boolean, readouts: boolean) => void
  setWakeSensitivity?: (percent: number) => void
  setContinuousVoice?: (enabled: boolean) => void
  cancelVoiceTurn?: () => void
  voiceScene?: (name: string) => void
  claimVoice: (ticket: number, action: string) => boolean
  completeVoice: (ticket: number, accepted: boolean, reading: number) => void
}
type VoiceWindow = { __lcarsVoice?: (e: Event | Caption | ModelEvent) => void, P1ScreenBridge?: Bridge }
const host = () => window as unknown as VoiceWindow
export const DEFAULT_WAKE_SENSITIVITY = 70
export const computer = reactive({
  state: 'unavailable' as State | 'unavailable',
  enabled: false, cues: true, replies: false, readouts: false, transcribing: false,
  wakeSensitivity: null as number | null,
  continuous: false, canFollow: false, following: false,
})

type Outcome = 'ok' | 'failed' | 'timeout' | 'cancel' | 'unknown'
type Phase = 'hidden' | 'listening' | 'working' | 'checking' | Outcome
export type Step = { id: Command, value?: number, search?: string }
const blank = () => ({
  phase: 'hidden' as Phase, text: '', level: 0, dictating: false,
  command: undefined as Command | undefined, detail: '', value: undefined as number | undefined,
  step: 0, steps: 0, viaModel: false, error: '',
  completed: [] as (Step & { detail?: string })[],
})
/** One transient caption surface. Only the live DOM sees it, never logs or storage. */
export const voiceWindow = reactive(blank())
// Keep the V1.3.5 reading time. Multi-step commands get the longer result window.
export const resultTime = (detail: string, count = 1) => detail || count > 1 ? 3200 : 1900
const decode = (token: string): Step | undefined => {
  if (typeof token !== 'string') return
  if (isPrinterAction(token.split(':', 1)[0] as Command)) return decodePrinter(token)
  if (token.startsWith('findFile:')) {
    const search = token.slice(9)
    return validFileTerm(search) ? { id: 'findFile', search } : undefined
  }
  const thermal = /^(chamberSet|chamberStopIn):([1-9]\d{0,2})$/.exec(token)
  if (thermal) {
    const value = Number(thermal[2])
    if (thermal[1] === 'chamberSet' ? value < 200 || value > 550 : value > 720) return
    return { id: thermal[1] as Command, value }
  }
  const numeric = /^(brightnessLevel|volumeLevel|wakeLevel|pick):(0|[1-9]\d?|100)$/.exec(token)
  if (numeric && numeric[0] === token) {
    const value = Number(numeric[2])
    if (numeric[1] === 'pick' && (value < 1 || value > 99)) return
    return { id: numeric[1] as Command, value }
  }
  if (!['brightnessLevel', 'volumeLevel', 'wakeLevel', 'pick', 'chamberSet', 'chamberStopIn', 'findFile', 'endTurn', 'cancel'].includes(token) &&
      Object.prototype.hasOwnProperty.call(catalog, token)) return { id: token as Command }
}

// Kept separate from the native parser. Only explicitly listed model actions
// can reach a component. Contract tests compare these with public/voice/v1.json.
export const modelActions = new Set<Command>([
  'nozzleTarget', 'bedTarget', 'fanStatus', 'partFanStatus', 'auxFanStatus', 'chamberFanStatus',
  'speedStatus', 'materialStatus', 'amsOverview', 'amsHumidity', 'printerSignal', 'lightStatus', 'storageStatus', 'jobName',
  'home', 'progress', 'remaining', 'control', 'temperature', 'bed',
  'fans', 'speed', 'chamber', 'history', 'filament', 'files',
  'alerts', 'settings', 'battery', 'batteryTemp', 'voice', 'time',
  'date', 'briefing', 'diagnose', 'thermalReport', 'nightWatch', 'eta',
  'layer', 'remainingLayers', 'historyHour', 'historySix', 'historyDay', 'historyWeek',
  'brightnessLevel', 'volumeLevel', 'brighter', 'dimmer', 'autoBright', 'volumeUp',
  'volumeDown', 'goBack', 'dismiss', 'next', 'previous', 'pageDown',
  'pageUp', 'first', 'last', 'codeOpen', 'codeClose', 'chartIn',
  'chartOut', 'chartEarlier', 'chartLater', 'chartLatest', 'bedTrace', 'bedHide',
  'ptcTrace', 'ptcHide', 'settingsDevice', 'settingsNetwork', 'settingsChamber', 'settingsSoftware',
  'settingsDiagnostics', 'settingsDisplay', 'settingsStandby', 'settingsModes', 'voiceGuide',
])

const validatePlan = (tokens: unknown, count: number) => {
  if (!Array.isArray(tokens) || tokens.length !== count || count < 1 || count > 3) return false
  const ids = new Set<string>()
  for (const token of tokens) {
    const step = decode(token)
    if (!step || !modelActions.has(step.id)) return false
    if (step.id === 'brightnessLevel' && (step.value ?? 0) < 5) return false
    const key = /^(?:brightnessLevel|brighter|dimmer|autoBright)$/.test(step.id) ? 'brightness'
      : step.id.startsWith('volume') ? 'volume'
        : step.id.startsWith('history') ? 'history' : step.id
    if (ids.has(key)) return false
    ids.add(key)
  }
  return true
}

let interrupt: (() => void) | undefined

export const setContinuous = (on: boolean) => {
  if (!computer.canFollow || !['ready', 'off', 'denied', 'error'].includes(computer.state)) return
  try { host().P1ScreenBridge?.setContinuousVoice?.(on) } catch { computer.canFollow = false }
}
export const reportVoiceScene = (scene: string) => {
  try { host().P1ScreenBridge?.voiceScene?.(scene) } catch { /* optional on legacy shells */ }
}
export const cancelVoice = () => {
  interrupt?.()
  try { host().P1ScreenBridge?.cancelVoiceTurn?.() } catch { /* native ticket expires independently */ }
}

export const configureVoice = (change: Partial<Pref>) => {
  if (computer.state === 'unavailable' || computer.state === 'permission') return
  const next = { ...computer, ...change }
  try {
    host().P1ScreenBridge?.configureVoice(next.enabled, next.cues, next.replies, next.readouts && next.replies)
  } catch { computer.state = 'error' }
}

// A separate optional method keeps the four-argument bridge compatible with old shells.
// Native state is authoritative. Drag previews and cancelled touches never write to it.
export const setWakeSensitivity = (value: number) => {
  if (computer.wakeSensitivity == null || !Number.isFinite(value) ||
      !['ready', 'off', 'denied', 'error'].includes(computer.state)) return
  const next = Math.max(0, Math.min(100, Math.round(value)))
  if (next === computer.wakeSensitivity) return
  try { host().P1ScreenBridge?.setWakeSensitivity?.(next) }
  catch { computer.wakeSensitivity = null }
}

export type ActionResult = { accepted: boolean, reading?: number, detail?: string }
type Handlers = {
  wake: () => void
  perform: (id: Command, ticket: number, value?: number, signal?: AbortSignal, search?: string) => Promise<ActionResult>
  notify: (result: Outcome, id?: Command, info?: string) => void
}

/** Read-only partial captions are separate from the shell's single-use action tickets. */
export const connectVoice = (handlers: Handlers) => {
  const w = host()
  const b = w.P1ScreenBridge
  if (!b?.connectVoice || !b.configureVoice || !b.claimVoice || !b.completeVoice) return () => {}
  let last = 0
  let pending: Command | undefined
  let info: string | undefined
  let live = true
  let canAdvance = false
  let turn: number | undefined
  let stopped = false
  let batch: string[] | undefined
  let inFlight: AbortController | undefined
  const revoke = () => {
    stopped = true
    batch = undefined
    canAdvance = false
    inFlight?.abort()
    inFlight = undefined
  }
  interrupt = revoke
  let timer: ReturnType<typeof setTimeout> | undefined
  const reset = () => {
    clearTimeout(timer)
    Object.assign(voiceWindow, blank())
    revoke()
    pending = undefined
    info = undefined
  }
  const expire = (ms: number) => {
    clearTimeout(timer)
    timer = setTimeout(reset, ms)
  }
  const receive = async (event: Event | Caption | ModelEvent) => {
    if (!live || !event || typeof event !== 'object') return
    if ('modelResult' in event) { receiveModel(event); return }
    if ('caption' in event) {
      if (!computer.enabled || event.turn !== undefined && event.turn !== turn) return
      if (computer.following && computer.state === 'listening' && event.caption &&
          voiceWindow.phase !== 'listening') {
        reset()
        stopped = false
        voiceWindow.phase = 'listening'
        expire(14_000)
        handlers.wake()
      }
      if (stopped || computer.state !== 'listening' || voiceWindow.phase !== 'listening') return
      voiceWindow.dictating = !computer.following && event.dictating === true
      if (voiceWindow.dictating) expire(8500)
      if (typeof event.caption === 'string') {
        voiceWindow.text = event.caption.slice(0, 128).replace(/[\u0000-\u001f\u007f\u2028-\u202e]/g, ' ').trim()
      }
      voiceWindow.level = Number.isFinite(event.level) ? Math.max(0, Math.min(12, Math.floor(event.level))) : 0
      return
    }
    if (!states.includes(event.state)) return
    const { state, action, ticket, outcome } = event
    if (state === 'working' && action && (!Number.isSafeInteger(ticket) || ticket <= last)) return
    const wasListening = computer.state === 'listening'
    const steps = event.steps ?? 1
    const step = event.step ?? 1
    const validStep = Number.isInteger(step) && Number.isInteger(steps) && step >= 1 && step <= steps && steps <= 3
    const wasFollowing = computer.following
    const sameTurn = !stopped && event.turn === turn
    const checking = computer.state === 'checking'
    if (state === 'checking' && (!sameTurn || !wasListening || wasFollowing || event.following || !event.viaModel ||
        !Number.isSafeInteger(turn) || (turn ?? 0) < 1 || voiceWindow.phase !== 'listening')) {
      cancelVoice()
      return
    }
    const start = step === 1 && sameTurn && (wasListening && !event.viaModel || checking && event.viaModel)
    const next = step > 1 && sameTurn && canAdvance && computer.state === 'working' && step === voiceWindow.step + 1 &&
      steps === voiceWindow.steps && !!event.viaModel === voiceWindow.viaModel
    const dispatch = state === 'working' && action && event.enabled === true && validStep && (start || next) && decode(action)
    if (state === 'working' && action && (checking || event.viaModel || voiceWindow.viaModel && computer.state === 'working')) {
      const tokens = event.plan
      if (!dispatch || !event.viaModel || !tokens || !validatePlan(tokens, steps) || tokens[step - 1] !== action ||
          (next && (!batch || batch.some((token, i) => token !== tokens[i])))) {
        cancelVoice()
        return
      }
      if (start) batch = tokens.slice()
    }
    if (dispatch && (printerWrites.has(dispatch.id) ||
        ['chamberSet', 'chamberOff', 'chamberAfter', 'chamberStopIn', 'stopRequest'].includes(dispatch.id)) &&
        (!start || wasFollowing || event.following || steps !== 1 || event.viaModel || !Number.isSafeInteger(turn) || (turn ?? 0) < 1)) {
      cancelVoice()
      return
    }
    if (dispatch) {
      // WebView can deliver queued JS after stop, suspension or timeout. Claim the exact
      // action synchronously before any local effect, including routing and chamber light.
      try { if (b.claimVoice(ticket, action) !== true) return } catch { return }
    }
    const level = event.wakeSensitivity
    computer.wakeSensitivity = typeof b.setWakeSensitivity === 'function' &&
      level != null && Number.isInteger(level) && level >= 0 && level <= 100 ? level : null
    Object.assign(computer, { state, enabled: event.enabled === true, transcribing: event.transcribing === true, cues: event.cues === true,
      continuous: event.continuous === true, canFollow: typeof b.setContinuousVoice === 'function',
      following: state === 'listening' && event.following === true,
      replies: event.replies === true, readouts: event.readouts === true })
    if (!computer.enabled || state === 'suspended' || state === 'error' || state === 'denied') { reset(); return }
    voiceWindow.dictating = false
    if (state === 'checking') {
      voiceWindow.phase = 'checking'
      voiceWindow.level = 0
      voiceWindow.viaModel = true
      expire(9500)
      return
    }
    if (state === 'listening' && (!wasListening || turn !== event.turn || wasFollowing && !computer.following)) {
      if (!computer.following) reset()
      else revoke()
      turn = event.turn
      stopped = false
      if (!computer.following) {
        voiceWindow.phase = 'listening'
        expire(14_000)
        handlers.wake()
      }
    }
    if (state === 'ready' && (outcome === 'cancel' || outcome === 'timeout' || outcome === 'ok' ||
        outcome === 'failed' || outcome === 'unknown')) {
      revoke()
      if (event.following && (outcome === 'timeout' || outcome === 'cancel' && voiceWindow.phase === 'ok')) {
        reset()
        return
      }
      if (voiceWindow.phase !== 'hidden') {
        if (outcome === 'ok' && event.volume != null && Number.isInteger(event.volume) &&
            event.volume >= 0 && event.volume <= 100) info = event.volume + '%'
        if (outcome === 'ok' && pending?.startsWith('wake') && pending !== 'wake' && computer.wakeSensitivity != null)
          info = computer.wakeSensitivity + '%'
        Object.assign(voiceWindow, { phase: outcome, detail: info || '', level: 0, error: modelResult(event.modelError) })
        expire(outcome === 'ok' ? resultTime(info || '', voiceWindow.steps) : outcome === 'cancel' ? 1100 : 2300)
      }
      handlers.notify(outcome, pending, info)
      pending = undefined
      info = undefined
    }
    if (state !== 'working' || !action) return
    last = ticket
    canAdvance = false
    let result: ActionResult = { accepted: false }
    if (dispatch) {
      if (start && wasFollowing && voiceWindow.phase !== 'listening') {
        reset()
        stopped = false
        handlers.wake()
      }
      if (next && pending) voiceWindow.completed.push({ id: pending, value: voiceWindow.value, detail: info })
      pending = dispatch.id
      Object.assign(voiceWindow, { phase: 'working', command: pending, value: dispatch.value, level: 0,
        step, steps, viaModel: !!event.viaModel })
      expire(3500)
      const task = new AbortController()
      inFlight = task
      // Stop any pending mount/list read before the native 2.2 s ticket expires.
      const timeout = setTimeout(() => task.abort(), 1950)
      try {
        result = dispatch.search
          ? await handlers.perform(pending, ticket, undefined, task.signal, dispatch.search)
          : await handlers.perform(pending, ticket, dispatch.value, task.signal)
        if (result.accepted && step < steps && (dispatch.id === 'files' || dispatch.id === 'timelapses') &&
            !await waitForList(dispatch.id === 'files' ? 'files' : 'timelapse', 1300, task.signal)) result = { accepted: false }
      } catch { result = { accepted: false } }
      finally { clearTimeout(timeout) }
      if (inFlight !== task) return
      inFlight = undefined
      if (task.signal.aborted) result = { accepted: false }
    }
    if (!live || ticket !== last || computer.state !== 'working') return
    canAdvance = result.accepted && step < steps
    info = result.detail
    const n = result.reading
    b.completeVoice(ticket, result.accepted, n != null && Number.isFinite(n) ? Math.round(n) : -1)
  }
  w.__lcarsVoice = receive
  try { b.connectVoice() } catch { computer.state = 'unavailable' }
  return () => {
    live = false
    revoke()
    if (interrupt === revoke) interrupt = undefined
    if (w.__lcarsVoice === receive) {
      reset()
      resetModel()
      delete w.__lcarsVoice
      computer.enabled = false
      computer.canFollow = computer.continuous = computer.following = false
      computer.wakeSensitivity = null
      computer.state = 'unavailable'
    }
  }
}
