import { describe, expect, it } from 'vitest'
import { GcodeState, type DevicePrint } from '@bambulab-p1screen/printer-api'
import { briefData, clockText } from './brief'

const now = new Date(2026, 11, 31, 23, 48)
const job = {
  gcode_state: GcodeState.Running, subtask_name: 'Gear', mc_percent: 62, mc_remaining_time: 87,
  layer_num: 128, total_layer_num: 200, nozzle_temper: 213.37, nozzle_target_temper: 220,
  bed_temper: 60, bed_target_temper: 0,
  ams: { tray_now: '6', ams: [{ id: '1', tray: [{ id: '2', tray_type: 'PETG', tray_color: 'AACCEEFF' }] }] },
} as DevicePrint
const bay = { temp: 38.52, unit: 'C', stopped: false, auto: true, stopT: 42, hold: { on: true, target: 45 } }
const battery = { level: 0, temp: 33.35, plugged: true, charging: false, currentMa: null }
const read = (change: Partial<DevicePrint> = {}) => briefData({ ...job, ...change }, true, true, bay, battery, now)

describe('LCARS voice brief', () => {
  it('shows real progress, local day rollover and the active AMS slot, even with sparse trays', () => {
    expect(clockText(now)).toBe('23:48')
    expect(read()).toMatchObject({
      progress: 62, layer: 128, total: 200, hours: 1, minutes: '27', eta: '01:15', day: '01/01',
      material: { label: 'B3', type: 'PETG', color: '#AACCEE' }, power: 0, cellTemp: 33.4,
    })
    expect(read({ mc_remaining_time: 0, mc_percent: 0, layer_num: 0 })).toMatchObject({
      hours: 0, minutes: '00', eta: '23:48', day: '', progress: 0, layer: 0,
    })
    expect(read({ mc_remaining_time: 3001 })).toMatchObject({ hours: 50, minutes: '01', day: '01/03' })
  })

  it('does not revive a stale printer snapshot or lose independent sensors when offline', () => {
    const data = briefData(job, false, true, bay, battery, now)
    expect(data).toMatchObject({
      job: undefined, progress: null, minutes: null, eta: null, layer: null, total: null, material: null, power: 0,
    })
    expect(data.thermal.map(s => s.current)).toEqual([null, null, 38.5])
    expect(briefData(job, false, false, undefined, { ...battery, temp: -1, currentMa: -250 }, now))
      .toMatchObject({ power: 0, cellTemp: null, powerState: 'x.b_discharge' })
    const empty = briefData(undefined, false, false, undefined, null, now)
    expect(empty).toMatchObject({ power: null, cellTemp: null, progress: null, material: null })
    expect(empty.thermal.every(s => s.current == null && s.target == null && s.delta == null)).toBe(true)
  })

  it('distinguishes pause, preparation, completed and cleared jobs', () => {
    expect(read({ gcode_state: GcodeState.Pause })).toMatchObject({ hours: 1, minutes: '27', eta: null })
    expect(read({ gcode_state: GcodeState.Prepare, gcode_file_prepare_percent: '14' }))
      .toMatchObject({ progress: 14, minutes: null, layer: null, total: null })
    expect(read({ gcode_state: GcodeState.Slicing, gcode_file_prepare_percent: '' }).progress).toBeNull()
    for (const state of [GcodeState.Finish, GcodeState.Failed]) {
      const p = { ...job, gcode_state: state }
      expect(read(p)).toMatchObject({ minutes: null, eta: null, progress: 62 })
      expect(briefData(p, true, false, undefined, null, now)).toMatchObject({
        job: undefined, progress: null, layer: null, total: null,
      })
    }
  })

  it('rejects invalid counters without manufacturing a zero reading', () => {
    expect(read({ mc_percent: 101, mc_remaining_time: -1, layer_num: 212 }))
      .toMatchObject({ progress: null, hours: null, eta: null, layer: null })
    expect(read({ mc_percent: NaN, mc_remaining_time: Infinity, total_layer_num: 0 }))
      .toMatchObject({ progress: null, minutes: null, total: null })
    expect(read({ nozzle_temper: NaN, nozzle_target_temper: -1 }).thermal[0])
      .toMatchObject({ current: null, target: null, delta: null })
  })

  it('never substitutes the first available spool for missing or external feed data', () => {
    const spool = (id: string) => read({ ams: { ...job.ams, tray_now: id } }).material
    for (const id of ['', ' ', '255', 'bad', '3']) expect(spool(id)).toBeNull()
    expect(spool('254')).toMatchObject({ external: true, type: '', color: '' })
    expect(read({ ams: { ...job.ams, tray_now: '254' }, vt_tray: { tray_type: 'ABS' } as DevicePrint['vt_tray'] })
      .material).toMatchObject({ type: 'ABS', external: true })
  })

  it('reports signed thermal errors only for active targets in the same unit', () => {
    expect(read().thermal).toMatchObject([
      { current: 213.4, target: 220, delta: -6.6 },
      { current: 60, target: 0, delta: null },
      { current: 38.5, target: 45, delta: -6.5 },
    ])
    const sample = (change: Partial<typeof bay>) => briefData(job, true, true, { ...bay, ...change }, null, now).thermal[2]
    const hold = { ...bay.hold, on: false }
    expect(sample({ stopped: true }).target).toBeNull()
    expect(sample({ hold, auto: false }).target).toBeNull()
    expect(sample({ hold, temp: 45 })).toMatchObject({ target: 42, delta: 3 })
    expect(sample({ temp: 92, unit: 'F' })).toMatchObject({ current: 92, unit: '°F', target: null, delta: null })
  })
})
