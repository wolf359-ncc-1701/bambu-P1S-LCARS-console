import type { CutawayId } from '../cutawayTelemetry'
import { probes, sequence } from './anchors'
import { n, plot, type XY } from './drawing'

export interface Box { x: number, y: number, w: number, h: number }
export type Action = 'enlarge' | 'glass' | 'optics' | 'depth' | 'panel' | 'back'
export type DisplayAction = 'glass' | 'optics' | 'depth'

export interface Callout {
  id: CutawayId
  code: string
  left: boolean
  centre: number
  probe: XY
  touch: Box
  row: Box
  leader: string
}
const ordinates = [249, 441, 633, 234, 422, 610]
const spans = [128, 78, 91, 118, 70, 94]

export const diagramLayout = (width: number) => {
  const w = Math.min(2340, Math.max(1920, Math.round(width)))
  const mid = w / 2
  const edge = 421 + Math.round((w - 1920) * .27)
  const detail = edge + 103
  const pad = w - detail
  const rows: Callout[] = sequence.map((id, index) => {
    const left = index < 3
    const sign = left ? -1 : 1
    const centre = ordinates[index]
    const [dx, y] = plot(probes[id])
    const x = n(mid + dx)
    const stop = left ? edge : w - edge
    const bend = n(x + sign * spans[index])
    const second = n(bend + sign * Math.abs(centre - y))
    const offset = id === 'nozzle' ? 12 : id === 'part' ? -6 : 0
    return {
      id, left, centre, code: '0' + (index + 1), probe: [x, y],
      touch: { x: x - 58, y: y + offset - 56, w: 116, h: 112 },
      row: { x: left ? 22 : w - edge, y: centre - 86, w: edge - 22, h: 172 },
      leader: `M${stop} ${centre}H${second}L${bend} ${y}H${x}`,
    }
  })
  const third = Math.floor((detail - 120) / 3)
  const actions: Record<Action, Box> = {
    enlarge: { x: 22, y: 751, w: detail - 26, h: 280 },
    glass: { x: pad, y: 781, w: third, h: 104 },
    optics: { x: pad + third + 8, y: 781, w: third, h: 104 },
    depth: { x: pad + 2 * third + 16, y: 781, w: third, h: 104 },
    panel: { x: pad, y: 907, w: 2 * third + 8, h: 107 },
    back: { x: pad + 2 * third + 16, y: 907, w: third + 82, h: 107 },
  }
  return { w, mid, edge, detail, pad, rows, actions }
}

export type Layout = ReturnType<typeof diagramLayout>
