import { GcodeState, type DevicePrint } from '@bambulab-p1screen/printer-api'
import { EXTERNAL_TRAY, loadedTrays, normColor } from '../amsMap'
import type { chamber } from '../chamber'
import type { kiosk } from '../kiosk'

export type BriefMode = 'status' | 'thermal' | 'night'

type Bay = Pick<typeof chamber, 'temp' | 'unit' | 'stopped' | 'auto' | 'stopT'> & {
  hold: Pick<typeof chamber.hold, 'on' | 'target'>
}

const valid = (value: number | undefined, max = Number.MAX_SAFE_INTEGER) =>
  value != null && Number.isInteger(value) && value >= 0 && value <= max ? value : null

const two = (n: number) => String(n).padStart(2, '0')
export const clockText = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`

// Do not call systems.etaAt here. It updates the home screen's shared last-finish time.
function timing(minutes: number | null, running: boolean, now: Date) {
  const end = running && minutes != null ? new Date(now.getTime() + minutes * 60000) : null
  const eta = end && Number.isFinite(end.getTime()) ? end : null
  return {
    hours: minutes == null ? null : Math.floor(minutes / 60),
    minutes: minutes == null ? null : two(minutes % 60),
    eta: eta && clockText(eta),
    day: eta && eta.toDateString() !== now.toDateString() ? `${two(eta.getMonth() + 1)}/${two(eta.getDate())}` : '',
  }
}

function filament(p?: DevicePrint) {
  const id = String(p?.ams?.tray_now ?? '').trim()
  if (!/^\d+$/.test(id) || Number(id) >= 255) return null
  if (Number(id) === EXTERNAL_TRAY) {
    return { external: true, label: '', type: p?.vt_tray?.tray_type?.trim() || '', color: normColor(p?.vt_tray?.tray_color || '') }
  }
  const tray = loadedTrays(p).find(item => item.value === Number(id))
  return tray ? { ...tray, external: false } : null
}

const degrees = (n?: number) => n != null && Number.isFinite(n) ? Math.round(n * 10) / 10 : null

function sensor(key: string, reading?: number, goal?: number, unit = 'C') {
  const current = degrees(reading)
  const target = goal != null && goal >= 0 ? degrees(goal) : null
  const delta = current != null && target != null && target > 0 ? degrees(current - target) : null
  return { key, current, target, unit: '°' + unit, delta }
}

// Printer, chamber and handset have independent lifetimes. Never borrow the last
// printer snapshot while the link is stale, or infer a target from a saved preset.
export function briefData(device: DevicePrint | undefined, connected: boolean, printing: boolean,
  bay: Bay | undefined, battery: typeof kiosk.battery, now: Date) {
  const p = connected ? device : undefined
  const job = printing ? p : undefined
  const state = job?.gcode_state
  const running = state === GcodeState.Running
  const timed = running || state === GcodeState.Pause
  const preparing = state === GcodeState.Prepare || state === GcodeState.Slicing
  const prep = String(job?.gcode_file_prepare_percent ?? '').trim()
  const progress = preparing ? (prep ? valid(Number(prep), 100) : null) : valid(job?.mc_percent, 100)
  const total = !preparing && job?.total_layer_num ? valid(job.total_layer_num) : null
  const layer = preparing ? null : valid(job?.layer_num, total ?? undefined)
  const goal = !bay || bay.stopped ? undefined
    : bay.hold.on ? (bay.unit === 'C' ? bay.hold.target : undefined)
      : bay.auto ? bay.stopT : undefined

  return {
    job, running, preparing, progress, layer, total,
    ...timing(timed ? valid(job?.mc_remaining_time) : null, running, now),
    material: filament(p),
    power: valid(battery?.level, 100),
    powerState: !battery ? null : battery.charging ? 'x.b_chg' : (battery.currentMa ?? 0) < 0
      ? 'x.b_discharge' : battery.plugged ? 'x.b_plug' : 'x.b_nochg',
    // Android returns -1 when no battery temperature is available.
    cellTemp: battery && battery.temp >= 0 ? degrees(battery.temp) : null,
    thermal: [
      sensor('x.core_fn', p?.nozzle_temper, p?.nozzle_target_temper),
      sensor('x.pad_fn', p?.bed_temper, p?.bed_target_temper),
      sensor('x.chamber_fn', bay?.temp, goal, bay?.unit),
    ],
  }
}
