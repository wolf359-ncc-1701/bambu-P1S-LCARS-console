/* When a finished (or failed) job leaves the screen. The printer keeps reporting FINISH with
   100 % until the next job, so the console would show the last print forever. A job counts as
   over once the AMS has drawn its filament back (tray_now 255; an external spool, 254, has
   nothing to draw back); five minutes after that the job is cleared. If the AMS never reports
   the unload, the job is cleared twenty minutes after it finished. The cleared job is
   remembered, so a reload does not bring it back; a new job starting forgets it. */
import { GcodeState, type DevicePrint } from '@bambulab-p1screen/printer-api'

export const END_HOLD_MS = 5 * 60000
export const END_CAP_MS = 20 * 60000

const ENDED = [GcodeState.Finish, GcodeState.Failed]
const ACTIVE = [GcodeState.Running, GcodeState.Pause, GcodeState.Prepare, GcodeState.Slicing]

export const jobKey = (p: DevicePrint) => `${p.task_id ?? ''}|${p.subtask_id ?? ''}|${p.subtask_name ?? ''}`

export const filamentBack = (p: DevicePrint) => {
  const n = String((p as any).ams?.tray_now ?? '')
  return n === '' || n === '255' || n === '254'
}

export class JobEnd {
  private finishAt: number | null = null
  private backAt: number | null = null
  constructor(public cleared = '') {}

  /* hide: the job is over and leaves the screen; wake: when to look again (0 = on next report) */
  step(p: DevicePrint | undefined, now: number): { hide: boolean, wake: number } {
    if (!p) return { hide: false, wake: 0 }
    const s = p.gcode_state
    if (ACTIVE.includes(s)) {
      this.finishAt = this.backAt = null
      this.cleared = ''
      return { hide: false, wake: 0 }
    }
    if (!ENDED.includes(s)) return { hide: false, wake: 0 } // idle, or the link is down
    const key = jobKey(p)
    if (this.cleared === key) return { hide: true, wake: 0 }
    if (this.finishAt === null) this.finishAt = now
    if (this.backAt === null && filamentBack(p)) this.backAt = now
    const due = this.backAt !== null ? this.backAt + END_HOLD_MS : this.finishAt + END_CAP_MS
    if (now >= due) {
      this.cleared = key
      return { hide: true, wake: 0 }
    }
    return { hide: false, wake: due }
  }
}
