import { getCurrentScope, onScopeDispose, watch } from 'vue'
import {
  CurrentStage, FanType, GcodeState, LightMode, LightType, PrintSpeedLevel, TemperatureType,
  type DevicePrint, type DeviceTray,
} from '@bambulab-p1screen/printer-api'
import { i18n } from '../../i18n'
import { client } from '../../printer'
import { amsTarget } from '../../utils/ams'
import { refreshPrinter } from '../../stores/printer'
import { EXTERNAL_TRAY, loadedTrays } from '../amsMap'
import { jobKey } from '../jobEnd'
import { createJog, extrusionLine } from '../motion'
import { closeConfirm, confirmPanel, run, ui } from '../ui'
import type { usePlant } from '../systems'
import type { ActionResult, Command } from './bridge'
import { mechanical, printerReports, validPrinterValue } from './printerProtocol'

type Plant = Pick<ReturnType<typeof usePlant>, 'connected' | 'device' | 'condition'>
const { t } = i18n.global
const no = (key = 'v_pr_locked'): ActionResult => ({ accepted: false, detail: t('x.' + key) })
const ok = (detail: string, reading?: number): ActionResult => ({ accepted: true, detail, reading })
const valueOf = (raw: unknown) => {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  return typeof raw === 'string' && /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : null
}
const percent = (raw: unknown) => {
  const n = valueOf(raw)
  return n != null && n <= 100 && n >= 0 ? n : null
}
// Allow the WebView to return a result inside the native 2.2 s ticket.
const ACK_MS = 1600
const profiles = [
  { level: PrintSpeedLevel.Silent, name: 'warp_silent', percent: 50 },
  { level: PrintSpeedLevel.Standard, name: 'warp_standard', percent: 100 },
  { level: PrintSpeedLevel.Sport, name: 'warp_sport', percent: 124 },
  { level: PrintSpeedLevel.Ludicrous, name: 'warp_ludicrous', percent: 166 },
]
const fans = [
  { id: 'partFan', type: FanType.Part, label: 'fan_part' },
  { id: 'auxFan', type: FanType.Aux, label: 'fan_aux' },
  { id: 'chamberFan', type: FanType.Chamber, label: 'fan_chamber' },
]
const namedFan = (id: Command) => fans.find(f => id === f.id + 'Set' || id === f.id + 'Status')
export const readFan = (type: FanType, p: DevicePrint) => {
  const gear = valueOf(p.fan_gear)
  if (gear == null || !Number.isInteger(gear) || gear < 0 || gear > 0xffffffff) return null
  return Math.round(((gear >>> ((type - 1) * 8)) & 255) * 100 / 255)
}

function findTray(p: DevicePrint, n?: number) {
  const units = p.ams?.ams
  if (!units?.length || !n) return
  const index = n >= 101 ? n - 101 : n - 1
  const unit = n >= 101 ? units.find(a => Number(a.id) === Math.floor(index / 4))
    : units.length === 1 ? units[0] : undefined
  if (!unit || !/^[0-3]$/.test(unit.id)) return
  const ams = Number(unit.id)
  const slot = index % 4
  const tray = unit.tray?.find(tr => String(tr.id) === String(slot))
  if (!tray) return
  const label = String.fromCharCode(65 + ams) + (slot + 1)
  return { ams, slot, tray, label, global: amsTarget(ams, slot) }
}

function trayReport(label: string, tray?: DeviceTray) {
  const amount = percent(tray?.remain)
  const kind = tray?.tray_type?.trim()
  return ok([label, kind || t('x.empty_slot'), kind && amount != null ? amount + '%' : ''].filter(Boolean).join(' '),
    kind && amount != null ? amount : undefined)
}

function report(p: DevicePrint, id: Command, n?: number): ActionResult {
  const f = namedFan(id)
  if (f) {
    const reading = readFan(f.type, p)
    return reading == null ? no('no_data') : ok(t('x.' + f.label) + ' ' + reading + '%', reading)
  }
  switch (id) {
    case 'nozzleTarget': case 'bedTarget': {
      const nozzle = id === 'nozzleTarget'
      const value = valueOf(nozzle ? p.nozzle_target_temper : p.bed_target_temper)
      if (value == null || value < 0) return no('no_data')
      return ok(t(nozzle ? 'x.core_fn' : 'x.ch_bed') + ' ' + t('x.target') + ' ' + value + '°C', value)
    }
    case 'speedStatus': {
      const speed = profiles.find(v => v.level === valueOf(p.spd_lvl))
      return !speed ? no('no_data') : ok(t('x.' + speed.name) + '  ' + speed.percent + '%', speed.percent)
    }
    case 'fanStatus':
      return readFan(FanType.Part, p) == null ? no('no_data') : ok(fans.map(f =>
        t('x.' + f.label) + ' ' + readFan(f.type, p) + '%').join(' · '))
    case 'materialStatus': {
      const index = valueOf(p.ams?.tray_now)
      if (index == null || index > 255 || index < 0) return no('no_data')
      if (index === 255) return no('v_pr_empty')
      if (index === EXTERNAL_TRAY) return trayReport(t('x.aux_feed'), p.vt_tray)
      const item = loadedTrays(p).find(tr => tr.value === index)
      if (!item) return no('no_data')
      const ht = index >= 128
      const unit = p.ams.ams.find(a => Number(a.id) === (ht ? index : Math.floor(index / 4)))
      return trayReport(item.label, unit?.tray?.find(tr => Number(tr.id) === (ht ? 0 : index % 4)))
    }
    case 'trayInfo': {
      const item = findTray(p, n)
      return item ? trayReport(item.label, item.tray) : no(ambiguous(p, n) ? 'v_pr_unit' : 'no_data')
    }
    case 'amsOverview': {
      const trays = loadedTrays(p)
      if (!trays.length) return no('v_pr_empty')
      return ok(trays.map(tr => tr.label + ' ' + tr.type).join(' · '))
    }
    case 'amsHumidity': {
      const units = p.ams?.ams ?? []
      const labels = units.flatMap(a => {
        const hum = percent(a.humidity_raw)
        const level = valueOf(a.humidity)
        const name = Number(a.id) >= 128 ? 'HT' + (Number(a.id) - 127) : String.fromCharCode(65 + Number(a.id))
        if (hum != null) return [name + ' ' + hum + '%']
        if (level != null && level >= 1 && level <= 5) return [name + ' ' + level + '/5']
        return []
      })
      return labels.length ? ok(t('x.v_pr_humidity') + '  ' + labels.join(' · '),
        units.length === 1 ? percent(units[0].humidity_raw) ?? undefined : undefined) : no('no_data')
    }
    case 'lightStatus': {
      const light = p.lights_report?.find(item => item.node === LightType.Chamber)
      return light && [LightMode.On, LightMode.Off].includes(light.mode)
        ? ok(t('x.illum') + ' ' + t(light.mode === LightMode.On ? 'x.on' : 'x.off')) : no('no_data')
    }
    case 'printerSignal': {
      if (!/^-\d{1,3}(?:\s*dBm)?$/i.test(String(p.wifi_signal))) return no('no_data')
      const dbm = parseInt(p.wifi_signal)
      return ok(t('x.signal') + ' ' + dbm + ' dBm')
    }
    case 'storageStatus': return typeof p.sdcard !== 'boolean' ? no('no_data')
      : ok(t('x.storage') + ' ' + t(p.sdcard ? 'x.mounted' : 'x.unmounted'))
    case 'jobName': {
      if (![GcodeState.Running, GcodeState.Pause, GcodeState.Prepare, GcodeState.Slicing].includes(p.gcode_state)) return no('v_pr_run')
      const name = p.subtask_name?.trim() || p.gcode_file?.split(/[\\/]/).pop()?.trim()
      return name ? ok(t('x.v_pr_name') + '  ' + name.slice(0, 60)) : no('no_data')
    }
    default: return no()
  }
}
const ambiguous = (p: DevicePrint, n?: number) => !!n && n <= 4 && (p.ams?.ams?.length ?? 0) > 1

const idle = (p: DevicePrint) => p.gcode_state === GcodeState.Idle || p.gcode_state === GcodeState.Finish
const active = (p: DevicePrint) => p.gcode_state === GcodeState.Running || p.gcode_state === GcodeState.Pause
const userPause = (p: DevicePrint) => p.gcode_state === GcodeState.Pause &&
  [CurrentStage.PAUSED_USER, CurrentStage.M400_PAUSE, CurrentStage.PAUSED_USER_GCODE,
    CurrentStage.PRINTING].includes(p.stg_cur)
const stableFeed = (p: DevicePrint) => p.ams?.tray_now != null && p.ams?.tray_tar != null &&
  valueOf(p.ams.tray_now) != null && p.ams.tray_now === p.ams.tray_tar

// One admitted command per fresh wake. A response can take several seconds,
// so capture the connection, job and machine state before any audio upload.
export function printerControl(plant: Plant) {
  const jog = createJog(plant.device)
  const identity = () => {
    const p = plant.device.value
    const serial = client.connectOptions?.serial
    if (!plant.connected.value || !serial || !p || !client.mqttClient?.connected || client.isDemo ||
        p.print_error || plant.condition.value === 'red') return ''
    return JSON.stringify([serial, jobKey(p), p.gcode_state, p.gcode_state === GcodeState.Pause ? p.stg_cur : null, !!p.hms?.length])
  }
  let armed: { at: number, identity: string, socket: typeof client.mqttClient } | undefined
  let cancelPrompt: (() => void) | undefined
  let executing = false
  const reset = () => {
    armed = undefined
    cancelPrompt?.()
  }
  watch(identity, reset, { flush: 'sync' })
  if (getCurrentScope()) onScopeDispose(reset)
  const begin = () => {
    const id = identity()
    armed = id && !ui.confirm.show && !executing ? { at: performance.now(), identity: id, socket: client.mqttClient } : undefined
  }
  const fresh = () => {
    const age = Date.now() - client.lastPrintStatusAt
    return age >= 0 && age < 15_000
  }

  // Touch confirms this exact preview. Never reconstruct the request from
  // a slot selected on a later screen or let speech accept the dialog.
  function prepare(id: Command, n: number | undefined, p: DevicePrint) {
    if (!idle(p) || jog.sending.value || p.hms?.length) return
    const send = (label: string, command: string, args: Record<string, number | string>) => ({
      label, perform: () => run(label, () => client.request(command, args), m => t('x.failed', { message: m })),
    })
    if (id === 'axesHome') return { label: t('x.home_axes'), perform: jog.home }
    if (id === 'moveX' || id === 'moveY' || id === 'moveZ') {
      const axis = id.slice(-1).toLowerCase() as 'x' | 'y' | 'z'
      const amount = n!
      return { label: axis.toUpperCase() + ' ' + (amount > 0 ? '+' : '') + amount + ' MM',
        perform: () => jog.move(axis, amount) }
    }
    if (id === 'extrude' || id === 'retract') {
      const temp = valueOf(p.nozzle_temper)
      if (temp == null || temp < 170 || temp > 300) return
      return send(t('x.' + id), 'print.gcode_line', { param: extrusionLine(id === 'extrude' ? 10 : -10) })
    }
    if (!stableFeed(p)) return
    const now = Number(p.ams.tray_now)
    if (id === 'unloadTray') {
      if (now < 0 || now >= 255) return
      return send(t('x.unload'), 'print.ams_change_filament',
        { ams_id: 255, slot_id: 255, target: 255, curr_temp: -1, tar_temp: -1 })
    }
    const tr = findTray(p, n)
    if (!tr || tr.global === now) return
    if (id === 'scanTray') return send(tr.label + ' · RFID', 'print.ams_get_rfid', { ams_id: tr.ams, slot_id: tr.slot })
    if (id === 'loadTray' && tr.tray.tray_type) {
      return send(t('x.load') + ' · ' + tr.label + ' ' + tr.tray.tray_type, 'print.ams_change_filament',
        { ams_id: tr.ams, slot_id: tr.slot, target: tr.global, curr_temp: -1, tar_temp: -1 })
    }
  }

  function prompt(id: Command, n: number | undefined, p: DevicePrint, valid: () => boolean) {
    if (!idle(p)) return no('printing_lock')
    if ((id === 'loadTray' || id === 'scanTray') && ambiguous(p, n)) return no('v_pr_unit')
    const step = prepare(id, n, p)
    if (!step) return no((id === 'extrude' || id === 'retract') && p.nozzle_temper < 170 ? 'core_cold' : 'v_pr_locked')
    const tray = id === 'loadTray' || id === 'scanTray' || id === 'unloadTray'
    const state = () => {
      const live = plant.device.value
      if (!live || !identity()) return ''
      const slot = tray && n ? findTray(live, n) : null
      return JSON.stringify([identity(), live.ams?.tray_now, live.ams?.tray_tar, slot && slot.global,
        slot && slot.tray.tray_type, slot && slot.tray.tray_color, slot && slot.tray.tag_uid,
        !!prepare(id, n, live)])
    }
    const original = state()
    const confirm = confirmPanel({ title: step.label, body: t(tray ? 'x.v_pr_tray' : 'x.v_pr_clear'),
      ok: t('x.confirm'), cancel: t('x.cancel'), tone: 'o' })
    const resolve = ui.confirm.resolve
    const until = performance.now() + 15_000
    let cancelled = false
    const cancel = () => {
      cancelled = true
      if (ui.confirm.resolve === resolve) closeConfirm(false)
    }
    cancelPrompt = cancel
    const timer = window.setTimeout(cancel, 15_000)
    const stop = watch(state, current => { if (current !== original) cancel() }, { flush: 'sync' })
    document.addEventListener('visibilitychange', cancel)
    void confirm.then(async accepted => {
      window.clearTimeout(timer)
      stop()
      document.removeEventListener('visibilitychange', cancel)
      if (cancelPrompt === cancel) cancelPrompt = undefined
      if (!accepted || cancelled || performance.now() >= until || state() !== original || !valid()) return
      executing = true
      try { await step.perform() } finally { executing = false }
    })
    return ok(t('x.v_pr_motion') + ' · ' + step.label)
  }

  async function perform(id: Command, n: number | undefined, revoked: () => boolean): Promise<ActionResult> {
    if (!validPrinterValue(id, n) || revoked()) return no()
    const p = plant.connected.value ? plant.device.value : undefined
    if (!p) return no('no_link')
    if (printerReports.has(id)) return fresh() ? report(p, id, n) : no('no_data')
    const turn = armed
    armed = undefined
    const valid = () => !revoked() && !!turn && !executing && !document.hidden && fresh() &&
      client.device.print === plant.device.value && identity() === turn.identity && client.mqttClient === turn.socket
    if (!turn || performance.now() - turn.at > 22_000 || !valid()) return no()
    if (id === 'resumePrint' && p.gcode_state === GcodeState.Pause && p.stg_cur === CurrentStage.PAUSED_FILAMENT_RUNOUT)
      return no('v_pr_runout')
    if (p.hms?.length && id !== 'pausePrint') return no('v_pr_unsafe')
    if (mechanical.has(id)) return prompt(id, n, p, valid)
    if (!idle(p) && !active(p)) return no()
    if (active(p) && jobKey(p) === '||') return no()
    const send = async (label: string, request: () => Promise<unknown> | undefined) => {
      if (!valid()) return no()
      executing = true
      try {
        const ack = request()
        if (!ack) return no()
        // An acknowledgement means the request was sent, not that a
        // temperature was reached. Never retry a missing acknowledgement.
        await ack
        refreshPrinter()
        return ok(t('x.v_pr_sent') + ' · ' + label)
      } catch { return no('v_pr_retry') }
      finally { executing = false }
    }
    if (id === 'pausePrint') {
      if (p.gcode_state !== GcodeState.Running) return no('v_pr_run')
      return send(t('x.suspend'), () => client.request('print.pause', { param: '' }, ACK_MS))
    }
    if (id === 'resumePrint') {
      if (!userPause(p)) return no('v_pr_paused')
      return send(t('x.resume'), () => client.request('print.resume', { param: '' }, ACK_MS))
    }
    if (id === 'nozzleSet' || id === 'bedSet') {
      const nozzle = id === 'nozzleSet'
      const current = valueOf(nozzle ? p.nozzle_temper : p.bed_temper)
      if (current == null || current < 0 || current > (nozzle ? 300 : 100) && n! > 0) return no('no_data')
      const type = nozzle ? TemperatureType.Nozzle : TemperatureType.Heatbed
      const label = t(nozzle ? 'x.core_fn' : 'x.ch_bed') + ' ' + (n ? n + '°C' : t('x.off'))
      return send(label, () => client.requestTemperature(type, n!, ACK_MS))
    }
    const fan = namedFan(id)
    if (fan) {
      if (readFan(fan.type, p) == null) return no('no_data')
      return send(t('x.' + fan.label) + ' ' + n + '%', () => client.setFanSpeed(fan.type, Math.round(n! / 100 * 255), ACK_MS))
    }
    if (id === 'speedSet' || id === 'speedUp' || id === 'speedDown') {
      if (!active(p)) return no('v_pr_run')
      const from = valueOf(p.spd_lvl)
      if (from == null || !profiles.some(v => v.level === from)) return no('no_data')
      const goal = id === 'speedSet' ? n : from + (id === 'speedUp' ? 1 : -1)
      const profile = profiles.find(v => v.level === goal)
      if (!profile) return no('v_pr_speed')
      const label = t('x.' + profile.name) + ' ' + profile.percent + '%'
      return goal === from ? ok(label) : send(label, () => client.setPrintSpeedLevel(profile.level, ACK_MS))
    }
    return no()
  }
  return { begin, perform }
}
