import type { Command, Step } from './bridge'

// Independent check on the WebView side. Only these exact spellings can
// carry an actuator value. A catalog example is never a default argument.
const range = (max: number) => (n: number) => n >= 0 && n <= max
const percentage = range(100)
const jog = (n: number) => Math.abs(n) === 1 || Math.abs(n) === 10
const tray = (n: number) => n >= 1 && n <= 4 || n >= 101 && n <= 116
const limits: Partial<Record<Command, (value: number) => boolean>> = {
  nozzleSet: range(300), bedSet: range(100),
  partFanSet: percentage, auxFanSet: percentage, chamberFanSet: percentage,
  speedSet: n => n >= 1 && n <= 4, moveX: jog, moveY: jog, moveZ: jog,
  loadTray: tray, scanTray: tray, trayInfo: tray,
}
export const printerReports = new Set<Command>([
  'nozzleTarget', 'bedTarget', 'fanStatus', 'partFanStatus', 'auxFanStatus', 'chamberFanStatus',
  'speedStatus', 'materialStatus', 'amsOverview', 'amsHumidity', 'printerSignal', 'lightStatus',
  'storageStatus', 'jobName', 'trayInfo',
])
export const mechanical = new Set<Command>([
  'axesHome', 'moveX', 'moveY', 'moveZ', 'extrude', 'retract', 'loadTray', 'unloadTray', 'scanTray',
])
export const printerWrites = new Set<Command>([
  'nozzleSet', 'bedSet', 'partFanSet', 'auxFanSet', 'chamberFanSet',
  'speedSet', 'speedUp', 'speedDown', 'pausePrint', 'resumePrint', ...mechanical,
])
export const isPrinterAction = (id: Command) => printerWrites.has(id) || printerReports.has(id)
export function validPrinterValue(id: Command, n?: number) {
  if (!isPrinterAction(id)) return false
  const check = limits[id]
  return check ? n != null && Number.isInteger(n) && check(n) : n === undefined
}

export function decodePrinter(token: string): Step | undefined {
  const match = /^([a-zA-Z]+)(?::(0|-?[1-9]\d{0,2}))?$/.exec(token)
  if (!match || match[0] !== token) return
  const id = match[1] as Command
  const value = match[2] === undefined ? undefined : Number(match[2])
  if (validPrinterValue(id, value)) return { id, value }
}
