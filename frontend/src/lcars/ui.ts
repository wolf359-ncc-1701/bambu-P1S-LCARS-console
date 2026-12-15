/* Shell services shared by every module: the header notice line, the confirm panel,
   the numeric keypad and the alert acknowledgement. All rendered once by the shell. */
import { onBeforeUnmount, reactive, ref } from 'vue'
import { defaultKeypadMaxLen, formatKeypadInit } from './keypad'
import { play } from './sfx'
import type { BriefMode } from './voice/brief'

export type ChamberHistoryRange = '1h' | '6h' | '24h' | '7d' | 'all'

type ConfirmState = {
  show: boolean
  title: string
  body: string
  ok: string
  cancel: string
  tone: 'o' | 'r' | 'c'
  resolve?: (ok: boolean) => void
}

type KeypadPreset = { label: string, value: number }

type KeypadState = {
  show: boolean
  title: string
  sub: string
  value: string
  fresh: boolean // nothing typed yet: the next key replaces the value
  min: number
  max: number
  unit: string
  maxLen: number
  decimals: number
  presets: KeypadPreset[]
  resolve?: (value: number | null) => void
}

export const ui = reactive({
  notice: '',
  noticeTone: 'c' as 'c' | 'o' | 'r',
  noticeSeq: 0,
  confirm: { show: false, title: '', body: '', ok: '', cancel: '', tone: 'o' } as ConfirmState,
  keypad: { show: false, title: '', sub: '', value: '', fresh: false, min: 0, max: 300, unit: '°C', maxLen: 3, decimals: 0, presets: [] } as KeypadState,
  voiceBrief: null as BriefMode | null,
  chamberHistory: false,
  chamberHistoryRange: 'all' as ChamberHistoryRange,
  chamberHistorySeq: 0,
  ackedError: 0,
  // autopilot: set by the shell after two minutes without input
  autoActive: false,
  // held open by something being watched (a timelapse playing): counts as use, so neither
  // the autopilot nor the standby screen takes the page away
  hold: 0,
})

let noticeTimer = 0

export const notice = (message: string, tone: 'c' | 'o' | 'r' = 'c') => {
  ui.notice = message
  ui.noticeTone = tone
  ui.noticeSeq++
  window.clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { ui.notice = '' }, 3600)
}

export const openChamberHistory = (range: ChamberHistoryRange = 'all') => {
  ui.voiceBrief = null
  ui.chamberHistoryRange = range
  // Repeating a range also exits date selection, pan, zoom and scrubbing.
  ui.chamberHistorySeq++
  ui.chamberHistory = true
}
export const closeChamberHistory = () => { ui.chamberHistory = false }

export const confirmPanel = (opts: { title: string, body: string, ok: string, cancel: string, tone?: 'o' | 'r' | 'c' }) =>
  new Promise<boolean>((resolve) => {
    ui.confirm.resolve?.(false)
    play('confirm')
    Object.assign(ui.confirm, { show: true, tone: 'o', ...opts, resolve })
  })

export const closeConfirm = (ok: boolean) => {
  const r = ui.confirm.resolve
  ui.confirm.show = false
  ui.confirm.resolve = undefined
  r?.(ok)
}

export const keypad = (opts: { title: string, sub: string, value?: number, min: number, max: number, unit?: string, maxLen?: number, decimals?: number, presets?: KeypadPreset[] }) =>
  new Promise<number | null>((resolve) => {
    ui.keypad.resolve?.(null)
    const decimals = Math.max(0, Math.floor(opts.decimals ?? 0))
    Object.assign(ui.keypad, {
      show: true,
      title: opts.title,
      sub: opts.sub,
      value: formatKeypadInit(opts.value, decimals),
      // the current value is shown, and the first key typed replaces it
      fresh: true,
      min: opts.min,
      max: opts.max,
      unit: opts.unit ?? '°C',
      maxLen: opts.maxLen ?? defaultKeypadMaxLen(opts.max, decimals),
      decimals,
      presets: opts.presets ?? [],
      resolve,
    })
  })

export const closeKeypad = (value: number | null) => {
  const r = ui.keypad.resolve
  ui.keypad.show = false
  ui.keypad.resolve = undefined
  r?.(value)
}

/* Commands answer with a notice; failures are shown in red. */
export const run = async (label: string, fn: () => unknown, failText: (m: string) => string) => {
  try {
    await fn()
    notice(label)
    play('ok')
    return true
  } catch (error: any) {
    notice(failText(error?.message ?? String(error)), 'r')
    play('deny')
    return false
  }
}

/* A row of sub tabs strobes like the main nav: the tab just chosen blinks three times (class
   "strobe s3") while its pane steps in. */
export const useStrobe = () => {
  const strobing = ref('')
  let timer = 0
  let raf1 = 0
  let raf2 = 0
  const stop = () => {
    window.clearTimeout(timer)
    window.cancelAnimationFrame(raf1)
    window.cancelAnimationFrame(raf2)
  }
  const fire = (key: string) => {
    stop()
    strobing.value = ''
    // one frame is drawn without the class, so a second press really restarts the strobe
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        strobing.value = key
        timer = window.setTimeout(() => { strobing.value = '' }, 640)
      })
    })
  }
  onBeforeUnmount(stop)
  return { strobing, fire }
}
