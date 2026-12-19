import { reactive } from 'vue'
import { zhHantVoice } from '../../i18n/zhHant'
import fixed from './commands.json'
import natural from './natural.json'
import { waitForList } from './context'
import { modelResult, receiveModel, resetModel, type ModelBridge, type ModelEvent } from './model'

const catalog = { ...fixed, ...natural }

export type Command = keyof typeof catalog
export const commandIds = Object.keys(catalog) as Command[]
export const phrase = (key: Command, lang: string) => lang === 'zh-Hant'
  ? zhHantVoice[key] : catalog[key][lang.startsWith('zh') ? 0 : 1]

type Pref = { enabled: boolean, cues: boolean, replies: boolean, readouts: boolean }
const states = ['off', 'permission', 'starting', 'listening', 'working', 'ready', 'suspended', 'denied', 'error',
  'checking', 'confirming'] as const
type State = typeof states[number]
type Event = Pref & {
  state: State, ticket: number, action: string, outcome: string, volume?: number, transcribing?: boolean,
  wakeSensitivity?: number, continuous?: boolean, following?: boolean, step?: number, steps?: number,
  review?: string[], reviewId?: number, viaModel?: boolean, modelError?: string,
}
type Caption = { caption: string, level: number }
type Bridge = ModelBridge & {
  connectVoice: () => void
  configureVoice: (enabled: boolean, cues: boolean, replies: boolean, readouts: boolean) => void
  setWakeSensitivity?: (percent: number) => void
  setContinuousVoice?: (enabled: boolean) => void
  cancelVoiceTurn?: () => void
  voiceReviewDisplayed?: (id: number) => void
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
type Choice = 'choiceUp' | 'choiceDown' | 'choiceLeft'
type Phase = 'hidden' | 'listening' | 'working' | 'choice' | 'checking' | 'confirming' | Outcome
export type Step = { id: Command, value?: number }
const blank = () => ({
  phase: 'hidden' as Phase, text: '', level: 0, prompt: '' as Choice | '',
  command: undefined as Command | undefined, detail: '', value: undefined as number | undefined,
  step: 0, steps: 0, review: [] as Step[], viaModel: false, error: '',
  completed: [] as (Step & { detail?: string })[],
})
/** One transient caption surface. Only the live DOM sees it, never logs or storage. */
export const voiceWindow = reactive(blank())
export const resultTime = (detail: string) => detail ? 3200 : 1900
const decode = (token: string): Step | undefined => {
  if (typeof token !== 'string') return
  const numeric = /^(brightnessLevel|volumeLevel|wakeLevel|pick):(0|[1-9]\d?|100)$/.exec(token)
  if (numeric && numeric[0] === token) {
    const value = Number(numeric[2])
    if (numeric[1] === 'pick' && (value < 1 || value > 99)) return
    return { id: numeric[1] as Command, value }
  }
  if (!['brightnessLevel', 'volumeLevel', 'wakeLevel', 'pick', 'endTurn', 'cancel'].includes(token) &&
      Object.prototype.hasOwnProperty.call(catalog, token)) return { id: token as Command }
}

export const setContinuous = (on: boolean) => {
  if (!computer.canFollow || !['ready', 'off', 'denied', 'error'].includes(computer.state)) return
  try { host().P1ScreenBridge?.setContinuousVoice?.(on) } catch { computer.canFollow = false }
}
export const reportVoiceScene = (scene: string) => {
  try { host().P1ScreenBridge?.voiceScene?.(scene) } catch { /* optional on legacy shells */ }
}
export const cancelVoice = () => {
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
  perform: (id: Command, ticket: number, value?: number) => Promise<ActionResult>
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
  let activeReview = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const reset = () => {
    clearTimeout(timer)
    Object.assign(voiceWindow, blank())
    activeReview = 0
    canAdvance = false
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
      if (!computer.enabled) return
      if (computer.following && computer.state === 'listening' && event.caption &&
          voiceWindow.phase !== 'listening' && voiceWindow.phase !== 'choice') {
        reset()
        voiceWindow.phase = 'listening'
        expire(10_000)
        handlers.wake()
      }
      if (computer.state === 'confirming' && voiceWindow.phase === 'confirming') {
        voiceWindow.level = Math.max(0, Math.min(12, Math.floor(event.level) || 0))
        return
      }
      if (computer.state !== 'listening' || (voiceWindow.phase !== 'listening' && voiceWindow.phase !== 'choice')) return
      if (typeof event.caption === 'string' && (event.caption || !voiceWindow.prompt)) {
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
    const start = step === 1 && (wasListening && !event.viaModel || computer.state === 'confirming' &&
      event.viaModel && activeReview > 0 && voiceWindow.review.length === steps)
    const next = step > 1 && canAdvance && computer.state === 'working' && step === voiceWindow.step + 1 &&
      steps === voiceWindow.steps && !!event.viaModel === voiceWindow.viaModel
    const dispatch = state === 'working' && action && event.enabled === true && validStep && (start || next) && decode(action)
    const wasFollowing = computer.following
    if (state === 'checking' && (!wasListening || wasFollowing || !event.viaModel)) { cancelVoice(); return }
    if (state === 'confirming' && (computer.state !== 'checking' || !event.viaModel)) { cancelVoice(); return }
    if (dispatch) {
      if (event.viaModel) {
        const expected = voiceWindow.review[step - 1]
        if (!expected || dispatch.id !== expected.id || dispatch.value !== expected.value) { cancelVoice(); return }
      }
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
    if (state === 'checking') {
      voiceWindow.phase = 'checking'
      voiceWindow.level = 0
      voiceWindow.viaModel = true
      expire(9500)
      return
    }
    if (state === 'confirming') {
      const entries = Array.isArray(event.review) ? event.review.map(decode) : []
      const id = event.reviewId
      if (!id || id < 1 || !Number.isSafeInteger(id) || !b.voiceReviewDisplayed ||
          !entries.length || entries.length > 3 || entries.some(s => !s)) { cancelVoice(); return }
      voiceWindow.phase = 'confirming'
      voiceWindow.review = entries as Step[]
      expire(10_000)
      // Wait for a paint between frames. A stale, hidden or suspended page must not
      // arm the native confirmation listener. This acknowledgement cannot execute a step.
      const review = voiceWindow.review
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!live || voiceWindow.review !== review || voiceWindow.phase !== 'confirming') return
        if (document.hidden) { cancelVoice(); return }
        activeReview = id
        try { b.voiceReviewDisplayed?.(id) } catch { activeReview = 0; cancelVoice() }
      }))
      return
    }
    if (state === 'listening' && !computer.following && (!wasListening || wasFollowing || !action && voiceWindow.phase === 'ok')) {
      reset()
      voiceWindow.phase = 'listening'
      expire(10_000)
      handlers.wake()
    }
    if (wasListening && state === 'listening' &&
        (action === 'choiceUp' || action === 'choiceDown' || action === 'choiceLeft')) {
      voiceWindow.prompt = action
      voiceWindow.phase = 'choice'
      expire(10_000)
    }
    if (state === 'ready' && (outcome === 'cancel' || outcome === 'timeout' || outcome === 'ok' ||
        outcome === 'failed' || outcome === 'unknown')) {
      activeReview = 0
      canAdvance = false
      if (event.following && (outcome === 'timeout' || outcome === 'cancel' && voiceWindow.phase === 'ok')) {
        reset()
        return
      }
      if (voiceWindow.phase !== 'hidden') {
        if (outcome === 'ok' && event.volume != null && Number.isInteger(event.volume) &&
            event.volume >= 0 && event.volume <= 100) info = event.volume + '%'
        if (outcome === 'ok' && pending?.startsWith('wake') && pending !== 'wake' && computer.wakeSensitivity != null)
          info = computer.wakeSensitivity + '%'
        Object.assign(voiceWindow, { phase: outcome, detail: info || '', level: 0, prompt: '', error: modelResult(event.modelError) })
        expire(outcome === 'ok' ? resultTime(info || '') : outcome === 'cancel' ? 1100 : 2300)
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
      if (start && wasFollowing && !['listening', 'choice'].includes(voiceWindow.phase)) {
        reset()
        handlers.wake()
      }
      if (next && pending) voiceWindow.completed.push({ id: pending, value: voiceWindow.value, detail: info })
      pending = dispatch.id
      Object.assign(voiceWindow, { phase: 'working', command: pending, value: dispatch.value, prompt: '', level: 0,
        step, steps, viaModel: !!event.viaModel })
      expire(3500)
      try {
        result = await (dispatch.value == null
          ? handlers.perform(pending, ticket) : handlers.perform(pending, ticket, dispatch.value))
        if (result.accepted && step < steps && (dispatch.id === 'files' || dispatch.id === 'timelapses') &&
            !await waitForList(dispatch.id === 'files' ? 'files' : 'timelapse')) result = { accepted: false }
      } catch { /* rejected locally */ }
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
