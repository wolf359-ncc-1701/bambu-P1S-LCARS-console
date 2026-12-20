import { nextTick, watch } from 'vue'
import type { Router } from 'vue-router'
import { GcodeState, LightType } from '@bambulab-p1screen/printer-api'
import { i18n } from '../../i18n'
import { client, lanTarget } from '../../printer'
import { refreshPrinter } from '../../stores/printer'
import { demo } from '../demo'
import { align } from '../align'
import { cam, setCamEnabled, setCamMode } from '../camera'
import { chamber, chamberLive, requestChamber } from '../chamber'
import { errorCode } from '../hms'
import { brightPref, kiosk, readBattery, setBright } from '../kiosk'
import { enterStandby, standby } from '../standby'
import { closeChamberHistory, openChamberHistory, ui, type ChamberHistoryRange } from '../ui'
import type { usePlant } from '../systems'
import { commandIds, type ActionResult, type Command } from './bridge'
import { briefData, type BriefMode } from './brief'
import { printerControl } from './printer'
import { isPrinterAction } from './printerProtocol'
import { currentSurface, onScreen, validFileTerm, waitForReady, waitForSurface, type SurfaceName } from './context'

type PlantState = ReturnType<typeof usePlant>
type Plant = Pick<PlantState, 'device' | 'connected' | 'active' | 'condition'> & Partial<Pick<PlantState, 'printing'>>

const { t } = i18n.global
const ok: ActionResult = { accepted: true }
const no: ActionResult = { accepted: false }
const failed = (detail: string): ActionResult => ({ accepted: false, detail })
const pages: Partial<Record<Command, string>> = {
  home: '/home', control: '/control', settings: '/setting', files: '/files', alerts: '/alerts',
  speed: '/control?m=speed', fans: '/control?m=fans', filament: '/ams',
}
const ranges: Partial<Record<Command, ChamberHistoryRange>> = {
  history: 'all', historyHour: '1h', historySix: '6h', historyDay: '24h', historyWeek: '7d',
}
const leaves = new Set<Command>(['phoneSettings', 'wifiSettings', 'bluetoothSettings', 'volumeSettings',
  'displaySettings', 'batterySettings', 'clockApp', 'calculator', 'phoneCamera'])
const phone = new Set<Command>(['mediaPlay', 'mediaPause', 'mediaNext', 'mediaPrevious',
  'replyOn', 'replyOff', 'cuesOn', 'cuesOff', 'followOn', 'followOff', 'wakeUp', 'wakeDown', 'wakeDefault'])
const subpages: Partial<Record<Command, string>> = {
  settingsDevice: 'vessel', settingsNetwork: 'comms', settingsChamber: 'chamber', settingsSoftware: 'soft',
  settingsDiagnostics: 'diag', settingsDisplay: 'display', settingsStandby: 'standby', settingsModes: 'modes',
  voiceGuide: 'commands', modelSettings: 'model',
}
const playerCommands = new Set<Command>(['recordPlay', 'recordPause', 'recordForward', 'recordBack', 'recordClose',
  'previous', 'next', 'first', 'last', 'goBack', 'dismiss', 'pick', 'pageUp', 'pageDown'])
const chartCommands = new Set<Command>(['chartIn', 'chartOut', 'chartEarlier', 'chartLater', 'chartLatest',
  'bedTrace', 'bedHide', 'ptcTrace', 'ptcHide'])
const overlays = new Set<Command>(['time', 'date', 'undo', 'volumeUp', 'volumeDown', 'mute', 'unmute',
  'brighter', 'dimmer', 'autoBright', 'lowBright', 'midBright', 'fullBright', 'lightOn', 'lightOff'])

const dismiss = () => {
  if (!ui.chamberHistory && !ui.voiceBrief) return false
  if (ui.chamberHistory) closeChamberHistory()
  ui.voiceBrief = null
  return true
}

// Tabs use replace(), so browser history can lead outside the console. Remember only
// known views, including touch navigation, never editor URLs or camera/voice tickets.
const views = new Set([...Object.values(pages), '/control?m=chamber'])
function internalBack(router: Router) {
  const trail: string[] = []
  let returning = false
  watch(() => {
    const { path, fullPath } = router.currentRoute.value
    return views.has(fullPath) ? fullPath : views.has(path) ? path : null
  }, (to, from) => {
    ui.voiceBrief = null
    if ((returning || !from) && to === trail[trail.length - 1]) trail.pop()
    else if (from) {
      if (trail.length === 16) trail.shift()
      trail.push(from)
    }
  }, { flush: 'sync' })

  return async (go: (path: string) => Promise<ActionResult>) => {
    if (dismiss()) return ok
    const path = trail[trail.length - 1]
    if (!path || returning) return no
    returning = true
    try { return await go(path) }
    finally { returning = false }
  }
}

type Adjustment = { kind: 'volume', at: number }
  | { kind: 'brightness', at: number, before: typeof brightPref }

function adjustments() {
  let last: Adjustment | undefined
  // Invalidate even if a user moves the slider back to the exact voice-set level.
  watch(() => [brightPref.auto, brightPref.level], () => {
    if (last?.kind === 'brightness') last = undefined
  }, { flush: 'sync' })

  const brightness = (level?: number): ActionResult => {
    if (!kiosk.canDim) return no
    const before = { ...brightPref }
    setBright(level == null ? { auto: true } : { auto: false, level })
    last = before.auto === brightPref.auto && before.level === brightPref.level
      ? undefined : { kind: 'brightness', at: Date.now(), before }
    return { accepted: true, detail: brightPref.auto ? t('x.k_bright_auto') : Math.round(brightPref.level * 100) + '%' }
  }
  const volume = (): ActionResult => {
    // The window already has the requested value. Only Android can report the
    // actual stream level, and a failed native action must not display its target.
    last = { kind: 'volume', at: Date.now() }
    return ok
  }
  const undo = (): ActionResult => {
    const change = last
    last = undefined
    const now = Date.now()
    if (!change || now < change.at || now - change.at > 30_000 || (change.kind === 'brightness' && !kiosk.canDim)) {
      return failed(t('x.v_no_undo'))
    }
    // An absent reading (-1 on the bridge) delegates only volume undo to Android.
    // A nonnegative reading means the brightness restore was completed locally.
    if (change.kind === 'volume') return ok
    setBright(change.before)
    const reading = brightPref.auto ? 0 : Math.round(brightPref.level * 100)
    return { accepted: true, reading, detail: brightPref.auto ? t('x.k_bright_auto') : `${t('x.k_bright')} ${reading}%` }
  }
  return { brightness, volume, undo }
}

type Report = 'briefing' | 'thermalReport' | 'nightWatch' | 'diagnose' | 'eta' | 'layer' | 'remainingLayers'
function report(id: Report, plant: Plant): ActionResult {
  const connected = plant.connected.value
  const printing = plant.printing?.value ?? plant.active.value
  const p = connected ? plant.device.value : undefined
  const data = briefData(p, connected, printing, chamberLive() ? chamber : undefined, kiosk.battery, new Date())
  const { job, progress, layer, total, eta, day } = data
  const finish = eta && (day ? `${day} ${eta}` : eta)
  const missing = !p ? t('x.no_link') : !job && p.gcode_state === GcodeState.Idle ? t('x.gc_idle') : t('x.no_data')
  const show = (mode: BriefMode, detail: string, reading?: number) => {
    if (ui.chamberHistory) closeChamberHistory()
    ui.voiceBrief = mode
    return { accepted: true, detail, reading }
  }
  switch (id) {
    case 'eta':
      // Native TTS can derive local finish time from the same remaining minutes.
      return finish ? show('status', finish, job?.mc_remaining_time)
        : failed(job?.gcode_state === GcodeState.Pause ? t('print_state_paused') : missing)
    case 'layer':
      return layer == null ? failed(missing) : show('status', total == null ? String(layer) : `${layer} / ${total}`, layer)
    case 'remainingLayers':
      if (layer == null || total == null) return failed(missing)
      return show('status', String(total - layer), total - layer)
    case 'thermalReport': {
      // Use the existing compact labels to fit all four sensors on the voice line.
      const short: Record<string, string> = { 'x.pad_fn': 'x.ch_bed', 'x.chamber_fn': 'x.hc_bay' }
      const values = data.thermal.filter(s => s.current != null).map(s => `${t(short[s.key] ?? s.key)} ${s.current}${s.unit}`)
      if (data.cellTemp != null) values.push(`${t('x.k_batt')} ${data.cellTemp}°C`)
      return show('thermal', values.join(' · ') || t('x.no_data'))
    }
    default: {
      const state = !p ? t('x.no_link') : p.gcode_state === GcodeState.Idle ? t('x.gc_idle') : t('x.cond_' + plant.condition.value)
      const values = [state]
      if (progress != null) values.push(progress + '%')
      if (finish) values.push(`${t('x.eta')} ${finish}`)
      if (data.power != null && (id === 'nightWatch' || !job)) values.push(`${t('x.k_batt')} ${data.power}%`)
      return show(id === 'nightWatch' ? 'night' : 'status', values.join(' · '))
    }
  }
}

export const voiceAction = (router: Router, plant: Plant) => {
  const back = internalBack(router)
  const adjust = adjustments()
  const printer = printerControl(plant)
  watch(() => plant.condition.value, condition => {
    if (condition === 'red') dismiss()
  }, { flush: 'sync' })

  async function perform(id: Command, ticket: number, value?: number, signal?: AbortSignal, search?: string): Promise<ActionResult> {
    if (!commandIds.includes(id) || !Number.isSafeInteger(ticket) || ticket <= 0) return no
    if ((id === 'findFile') !== !!search || (search && !validFileTerm(search))) return no
    if (value !== undefined && !isPrinterAction(id) && !['brightnessLevel', 'volumeLevel', 'wakeLevel', 'pick', 'chamberSet', 'chamberStopIn'].includes(id)) return no
    // Stop listening is always possible, even over a dialog. Voice cannot accept a dialog.
    if (id === 'micOff') return ok
    const route = router.currentRoute.value
    const player = ui.hold === 1 && currentSurface.value?.name === 'player'
    const blocked = () => signal?.aborted || demo.on || client.isDemo || align.editing || ui.keypad.show ||
      ui.confirm.show || router.currentRoute.value.path.startsWith('/setting/device') ||
      (currentSurface.value?.blocked?.() && id !== 'dismiss' && id !== 'goBack') ||
      (ui.hold > 0 && !(ui.hold === 1 && currentSurface.value?.name === 'player'))
    const red = () => !!plant.device.value?.print_error || plant.condition.value === 'red'
    const revoked = () => blocked() || (red() && id !== 'alerts' && id !== 'diagnose')
    if (revoked()) return no
    if (isPrinterAction(id)) return printer.perform(id, value, revoked)
    if (id === 'chamberTarget') {
      return { accepted: true, detail: t('x.v_ch_target') + ' ' + chamber.hold.target + '°C' }
    }
    if (id === 'chamberSet' || id === 'chamberOff' || id === 'chamberAfter' || id === 'chamberStopIn') {
      const outcome = await requestChamber(id, value, revoked)
      if (outcome === 'stop') return { accepted: true, detail: t('x.v_ch_stop') }
      if (outcome !== 'ok') return failed(t('x.v_ch_' + outcome))
      if (id === 'chamberSet') return { accepted: true, detail: t('x.v_ch_target') + ' ' + chamber.hold.target + '°C' }
      if (id === 'chamberStopIn') return { accepted: true, detail: t('x.v_ch_delay') + ' ' + value + ' MIN' }
      return ok
    }
    const go = async (path: string, result: ActionResult = ok) => {
      if (revoked()) return no
      if (router.currentRoute.value.fullPath !== path) {
        // A lazy view can finish loading after touch took over or the ticket expired.
        // Only veto this destination, and detach the guard on all exit paths.
        const remove = router.beforeResolve(to => to.fullPath === path && revoked() ? false : undefined)
        try { if (await router.replace(path)) return no }
        finally { remove() }
      }
      if (revoked()) return no
      dismiss()
      await nextTick()
      return signal?.aborted ? no : result
    }
    const sensor = (path: string, reading?: number, unit = '°C') => {
      if (reading == null || !Number.isFinite(reading)) return go(path, { accepted: true, detail: t('x.no_data') })
      const detail = Math.round(reading * 10) / 10 + unit
      return go(path, { accepted: true, detail, reading: unit === '°C' || unit === '%' ? reading : undefined })
    }
    const p = plant.connected.value ? plant.device.value : undefined
    const condition = p?.print_error ? 'red' : plant.condition.value
    // Only real, mounted surfaces can satisfy an action. A touch, overlay,
    // route change, late fetch or red alert can revoke the rest of this turn.
    const at = async (names: SurfaceName[], ready = false, local = false) => {
      const surface = await waitForSurface(names, signal)
      if (!surface || blocked() || red() || (ready && !await waitForReady(surface, 1300, signal, local))) return no
      if (blocked() || red() || currentSurface.value !== surface) return no
      return onScreen(id, value) ?? no
    }
    if (id === 'brightnessLevel' || id === 'volumeLevel' || id === 'wakeLevel') {
      if (value == null || !Number.isInteger(value) || value < 0 || value > 100) return no
      if (id === 'wakeLevel') return ok
      return id === 'brightnessLevel' ? adjust.brightness(value / 100) : adjust.volume()
    }
    if (id === 'pick') {
      if (!Number.isInteger(value) || !value || value < 1 || value > 99 || ui.voiceBrief ||
          !['files', 'timelapse', 'alerts', 'ams', 'history'].includes(currentSurface.value?.name ?? '')) return no
      return onScreen(id, value) ?? no
    }
    if ((id === 'dismiss' || id === 'goBack') && dismiss()) return ok
    if (player && (id === 'mediaPlay' || id === 'mediaPause')) {
      return onScreen(id === 'mediaPlay' ? 'recordPlay' : 'recordPause') ?? no
    }
    if (player && playerCommands.has(id)) return onScreen(id) ?? no
    if (player && !phone.has(id) && !overlays.has(id)) {
      if (!onScreen('recordClose')?.accepted) return no
      await nextTick()
      if (blocked() || ui.hold > 0 || currentSurface.value?.name === 'player') return no
    }
    if (chartCommands.has(id)) {
      if (!ui.chamberHistory) openChamberHistory(id === 'chartEarlier' || id === 'chartOut' ? '1h' : 'all')
      return at(['history'], id.startsWith('chart') && id !== 'chartLatest')
    }
    if (id === 'files' || id === 'findFile' || id === 'timelapses' || id === 'recordPlay' || id === 'recordLatest') {
      const play = id === 'recordPlay' || id === 'recordLatest'
      const want = id === 'files' || id === 'findFile' ? 'files' : 'timelapse'
      const query = play ? 'local' : want === 'files' ? 'files' : 'tl'
      if (route.path !== '/files') {
        if (!(await go('/files?v=' + query)).accepted) return no
      } else if (play && currentSurface.value?.name !== 'timelapse' && route.query.v !== query) {
        if (!(await go('/files?v=local')).accepted) return no
      } else { dismiss(); await nextTick() }
      const library = await waitForSurface(['files', 'timelapse'], signal)
      if (!library || blocked() || red()) return no
      if (library.name !== want || !play) {
        if (!onScreen(want === 'files' ? 'files' : 'timelapses')?.accepted) return no
      }
      if (play) return at(['timelapse'], true, true)
      const view = await waitForSurface([want], signal)
      if (!view || blocked() || red()) return no
      if (id !== 'findFile') return ok
      if (!search || !await waitForReady(view, 1400, signal) || currentSurface.value !== view || blocked() || red()) return no
      return view.findFile?.(search) ?? no
    }
    if (id === 'codeOpen' || id === 'codeClose' || id === 'cameraSmall' || id === 'stopRequest') {
      if (id === 'cameraSmall' && (!cam.enabled || !p || !lanTarget())) return no
      if (id === 'stopRequest' && (!p || !plant.active.value)) return no
      const result = await go('/home')
      return result.accepted ? at(['home', 'camera']) : result
    }
    if (!ui.voiceBrief && id !== 'camera') {
      const local = onScreen(id)
      if (local != null) return local
    }
    if (id === 'pageUp') return back(go)
    if (id === 'pageDown' || id === 'next' || id === 'previous') {
      if (ui.chamberHistory || ui.voiceBrief) return no
      const routes = ['/home', '/control', '/ams', '/files', '/setting']
      const pos = routes.indexOf(route.path)
      return pos >= 0 ? go(routes[(pos + (id === 'previous' ? -1 : 1) + routes.length) % routes.length]) : no
    }
    const sub = Object.prototype.hasOwnProperty.call(subpages, id) && subpages[id]
    if (sub) return go(`/setting?v=${sub}&turn=${ticket}`)
    // Diagnosis may only open the alert log under red. It never acknowledges the alert.
    if (id === 'diagnose' && (condition === 'red' || condition === 'yellow' || p?.hms?.length)) {
      const fault = p?.print_error ? errorCode(p.print_error) : p?.hms?.length ? `${t('x.fn_alerts')} ${p.hms.length}` : ''
      const detail = [t('x.cond_' + condition), fault].filter(Boolean).join(' · ')
      return go('/alerts', { accepted: true, detail })
    }
    if (leaves.has(id)) {
      // Do not background the WebView while it is controlling the chamber or following a live job.
      if (plant.active.value || (chamber.hold.on && !(chamber.stopped && chamberLive()))
        || chamber.timer || chamber.afterPrint || chamber.relay) return no
      return ok
    }
    if (phone.has(id)) return ok
    const path = Object.prototype.hasOwnProperty.call(pages, id) && pages[id]
    if (path) return go(path)
    const range = Object.prototype.hasOwnProperty.call(ranges, id) && ranges[id]
    if (range) {
      openChamberHistory(range)
      return { accepted: true, detail: t('x.ch_win_' + range) }
    }
    switch (id) {
      case 'wake': return ok
      case 'standby':
        if (!standby.enabled) return no
        dismiss()
        enterStandby()
        return ok
      case 'dismiss': return dismiss() ? ok : no
      case 'goBack': return back(go)
      case 'briefing': case 'thermalReport': case 'nightWatch': case 'diagnose':
        readBattery()
        return report(id, plant)
      case 'eta': case 'layer': case 'remainingLayers': return report(id, plant)
      case 'battery': case 'batteryTemp': {
        readBattery()
        const power = `/setting?v=power&turn=${ticket}`
        const battery = kiosk.battery
        return id === 'battery' ? sensor(power, battery?.level, '%')
          : sensor(power, battery && battery.temp >= 0 ? battery.temp : undefined)
      }
      case 'voice': return go(`/setting?v=voice&turn=${ticket}`)
      case 'temperature': return sensor('/control', p?.nozzle_temper)
      case 'bed': return sensor('/control', p?.bed_temper)
      case 'chamber': return sensor('/control?m=chamber', chamberLive() ? chamber.temp : undefined, '°' + chamber.unit)
      case 'progress': case 'remaining': {
        if (!p) return failed(t('x.no_link'))
        const reading = id === 'progress' ? p.mc_percent : p.mc_remaining_time
        if (!Number.isFinite(reading) || reading < 0 || (id === 'progress' && reading > 100)) return failed(t('x.no_data'))
        return go('/home', { accepted: true, reading, detail: Math.round(reading) + (id === 'progress' ? '%' : ' ' + t('x.u_min')) })
      }
      case 'camera': case 'snapshot': case 'live':
        if (!p || !lanTarget()) return no
        if (id !== 'camera') setCamMode(id === 'live' ? 'live' : 'snap')
        if (!cam.enabled) setCamEnabled(true)
        return go(`/home?v=camera&turn=${ticket}`)
      case 'cameraClose':
        setCamEnabled(false)
        return go('/home')
      case 'lightOn': case 'lightOff':
        if (!p) return no
        await client.setLight(LightType.Chamber, id === 'lightOn')
        refreshPrinter()
        return ok
      case 'autoBright': return adjust.brightness()
      case 'lowBright': return adjust.brightness(.08)
      case 'midBright': return adjust.brightness(.5)
      case 'fullBright': return adjust.brightness(1)
      case 'brighter': case 'dimmer': return adjust.brightness(brightPref.level + (id === 'brighter' ? .15 : -.15))
      case 'volumeUp': case 'volumeDown': case 'mute': case 'unmute': return adjust.volume()
      case 'undo': return adjust.undo()
      case 'time': return { accepted: true, detail: new Date().toLocaleTimeString() }
      case 'date': return { accepted: true, detail: new Date().toLocaleDateString() }
      default: return no
    }
  }
  return Object.assign(perform, { beginPrinterTurn: printer.begin })
}
