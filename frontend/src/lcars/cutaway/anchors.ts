import type { CutawayId } from '../cutawayTelemetry'
import type { XYZ } from './drawing'

// Fixed reference pose. Air is a region, not an assertion about sensor mounting.
export const probes: Record<CutawayId, XYZ> = {
  part: [183, 109, 398],
  aux: [54, 202, 233],
  bed: [146, 61, 139],
  nozzle: [183, 136, 323],
  exhaust: [306, 344, 285],
  chamber: [206, 171, 222],
}

export const sequence: CutawayId[] = ['part', 'aux', 'bed', 'nozzle', 'exhaust', 'chamber']
