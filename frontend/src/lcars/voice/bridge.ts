import { reactive } from 'vue'
import { zhHantVoice } from '../../i18n/zhHant'
import fixed from './commands.json'
import natural from './natural.json'

const catalog = { ...fixed, ...natural }

export type Command = keyof typeof catalog
export const commandIds = Object.keys(catalog) as Command[]
export const phrase = (key: Command, lang: string) => lang === 'zh-Hant'
  ? zhHantVoice[key] : catalog[key][lang.startsWith('zh') ? 0 : 1]

type Pref = { enabled: boolean, cues: boolean, replies: boolean, readouts: boolean }
const states = ['off', 'permission', 'starting', 'listening', 'working', 'ready', 'suspended', 'denied', 'error'] as const
type State = typeof states[number]
type Event = Pref & { state: State, ticket: number, action: string, outcome: string, volume?: number, transcribing?: boolean }
type Caption = { caption: string, level: number }
type Bridge = {
  connectVoice: () => void
  configureVoice: (enabled: boolean, cues: boolean, replies: boolean, readouts: boolean) => void
  claimVoice: (ticket: number, action: string) => boolean
  completeVoice: (ticket: number, accepted: boolean, reading: number) => void
}
type VoiceWindow = { __lcarsVoice?: (e: Event | Caption) => void, P1ScreenBridge?: Bridge }
const host = () => window as unknown as VoiceWindow
export const computer = reactive({
  state: 'unavailable' as State | 'unavailable',
  enabled: false, cues: true, replies: false, readouts: false, transcribing: false,
})

type Outcome = 'ok' | 'failed' | 'timeout' | 'cancel' | 'unknown'
type Choice = 'choiceUp' | 'choiceDown' | 'choiceLeft'
type Phase = 'hidden' | 'listening' | 'working' | 'choice' | Outcome
const blank = () => ({
  phase: 'hidden' as Phase, text: '', level: 0, prompt: '' as Choice | '',
  command: undefined as Command | undefined, detail: '', value: undefined as number | undefined,
})
/** One transient caption surface. Only the live DOM sees it, never logs or storage. */
export const voiceWindow = reactive(blank())
export const resultTime = (detail: string) => detail ? 3200 : 1900
const decode = (token: string): { id: Command, value?: number } | undefined => {
  if (typeof token !== 'string') return
  const numeric = /^(brightnessLevel|volumeLevel):(0|[1-9]\d?|100)$/.exec(token)
  if (numeric && numeric[0] === token) return { id: numeric[1] as Command, value: Number(numeric[2]) }
  if (token !== 'brightnessLevel' && token !== 'volumeLevel' &&
      Object.prototype.hasOwnProperty.call(catalog, token)) return { id: token as Command }
}

export const configureVoice = (change: Partial<Pref>) => {
  if (computer.state === 'unavailable' || computer.state === 'permission') return
  const next = { ...computer, ...change }
  try {
    host().P1ScreenBridge?.configureVoice(next.enabled, next.cues, next.replies, next.readouts && next.replies)
  } catch { computer.state = 'error' }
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
  let timer: ReturnType<typeof setTimeout> | undefined
  const reset = () => {
    clearTimeout(timer)
    Object.assign(voiceWindow, blank())
    pending = undefined
    info = undefined
  }
  const expire = (ms: number) => {
    clearTimeout(timer)
    timer = setTimeout(reset, ms)
  }
  const receive = async (event: Event | Caption) => {
    if (!live || !event || typeof event !== 'object') return
    if ('caption' in event) {
      if (!computer.enabled || computer.state !== 'listening' ||
          (voiceWindow.phase !== 'listening' && voiceWindow.phase !== 'choice')) return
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
    const dispatch = state === 'working' && action && event.enabled === true && wasListening && decode(action)
    if (dispatch) {
      // WebView can deliver queued JS after stop, suspension or timeout. Claim the exact
      // action synchronously before any local effect, including routing and chamber light.
      try { if (b.claimVoice(ticket, action) !== true) return } catch { return }
    }
    Object.assign(computer, { state, enabled: event.enabled === true, transcribing: event.transcribing === true, cues: event.cues === true,
      replies: event.replies === true, readouts: event.readouts === true })
    if (!computer.enabled || state === 'suspended' || state === 'error' || state === 'denied') { reset(); return }
    if (state === 'listening' && !wasListening) {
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
      if (voiceWindow.phase !== 'hidden') {
        if (outcome === 'ok' && event.volume != null && Number.isInteger(event.volume) &&
            event.volume >= 0 && event.volume <= 100) info = event.volume + '%'
        Object.assign(voiceWindow, { phase: outcome, detail: info || '', level: 0, prompt: '' })
        expire(outcome === 'ok' ? resultTime(info || '') : outcome === 'cancel' ? 1100 : 2300)
      }
      handlers.notify(outcome, pending, info)
      pending = undefined
      info = undefined
    }
    if (state !== 'working' || !action) return
    last = ticket
    let result: ActionResult = { accepted: false }
    if (dispatch) {
      pending = dispatch.id
      Object.assign(voiceWindow, { phase: 'working', command: pending, value: dispatch.value, prompt: '', level: 0 })
      expire(3500)
      try {
        result = await (dispatch.value == null
          ? handlers.perform(pending, ticket) : handlers.perform(pending, ticket, dispatch.value))
      } catch { /* rejected locally */ }
    }
    if (!live || ticket !== last || computer.state !== 'working') return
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
      delete w.__lcarsVoice
      computer.enabled = false
      computer.state = 'unavailable'
    }
  }
}
