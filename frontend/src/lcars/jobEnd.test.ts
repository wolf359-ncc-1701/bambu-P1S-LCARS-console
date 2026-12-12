import { describe, expect, it } from 'vitest'
import { END_CAP_MS, END_HOLD_MS, JobEnd } from './jobEnd'

const p = (gcode_state: string, tray_now?: string, subtask_name = 'cube') =>
  ({ gcode_state, subtask_name, task_id: '1', subtask_id: '2', ams: tray_now === undefined ? undefined : { tray_now } }) as any

describe('JobEnd', () => {
  it('keeps the job until five minutes after the AMS drew the filament back', () => {
    const j = new JobEnd()
    expect(j.step(p('RUNNING', '1'), 0).hide).toBe(false)
    expect(j.step(p('FINISH', '1'), 1000)).toEqual({ hide: false, wake: 1000 + END_CAP_MS })
    expect(j.step(p('FINISH', '255'), 60000)).toEqual({ hide: false, wake: 60000 + END_HOLD_MS })
    expect(j.step(p('FINISH', '255'), 60000 + END_HOLD_MS - 1).hide).toBe(false)
    expect(j.step(p('FINISH', '255'), 60000 + END_HOLD_MS).hide).toBe(true)
    expect(j.cleared).toBe('1|2|cube')
  })

  it('an external spool or no AMS counts as drawn back at once', () => {
    expect(new JobEnd().step(p('FINISH', '254'), 0).wake).toBe(END_HOLD_MS)
    expect(new JobEnd().step(p('FAILED'), 0).wake).toBe(END_HOLD_MS)
  })

  it('falls back to twenty minutes when the unload never shows', () => {
    const j = new JobEnd()
    j.step(p('FINISH', '3'), 0)
    expect(j.step(p('FINISH', '3'), END_CAP_MS).hide).toBe(true)
  })

  it('a remembered job stays cleared; a new job forgets it', () => {
    const j = new JobEnd('1|2|cube')
    expect(j.step(p('FINISH', '255'), 0).hide).toBe(true)
    expect(j.step(p('UNKNOWN'), 1).hide).toBe(false)
    expect(j.step(p('FINISH', '255'), 2).hide).toBe(true) // a dropped link does not bring it back
    j.step(p('PREPARE', '255'), 3)
    expect(j.cleared).toBe('')
    expect(j.step(p('FINISH', '255'), 4).hide).toBe(false)
  })
})

it('restores the unload time on reload only for the same device and job', () => {
  const clock = new JobEnd()
  clock.step(p('FINISH', '255'), 1000, 'A')
  const saved = clock.snapshot()
  expect(new JobEnd('', saved).step(p('FINISH', '255'), 302000, 'A').hide).toBe(true)
  expect(new JobEnd('', saved).step(p('FINISH', '255'), 302000, 'B').hide).toBe(false)
  clock.step(p('RUNNING'), 2000, 'A')
  expect(clock.snapshot()).toBe('')
})
