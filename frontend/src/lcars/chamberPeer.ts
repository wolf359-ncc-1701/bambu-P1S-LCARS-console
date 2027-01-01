import { reactive, watch } from 'vue'
import { getCurrentDevice } from '../utils/device'
import {
  chamber as ch, chamberHistory, chamberLive, restoreChamberMonitor, startChamber, stopChamber,
} from './chamber'
import { appendSample, deserializeHistory } from './chamberHistory'
import { androidPeer, makeChamberHost, type TeamHost, type ChamberAction, type Snapshot } from './chamberHost'
import { chamberLogState } from './chamberLog'
import { demo } from './demo'
import { handset, ios } from './ios'

export const peer = reactive({
  host: ios?.chamberHost ?? '', linked: false, writable: false, busy: false, pairing: false,
  route: '', at: 0, revision: '', active: false, serial: '', editing: false, pending: false,
})
let epoch = 0
let nextRead = 0
let fails = 0
let stopped = false
let since = 0
let sensorAt = 0

export const samePrinter = () => {
  const selected = getCurrentDevice()?.serial
  if (peer.host === 'G7') return !!selected && peer.serial === selected && handset.serial === selected
  return !selected || !peer.serial || peer.serial === selected
}

export const recent = () => peer.linked && Date.now() >= peer.at && Date.now() - peer.at < 6500
export const canOperate = () => !!ios && !!peer.host && recent() && peer.writable && !peer.busy &&
  !peer.pairing && !document.hidden && !demo.on && chamberLive() && samePrinter()

const drop = () => {
  peer.linked = peer.writable = peer.active = false
  peer.revision = ''
  peer.route = ''
  ch.link = 'closed'
  ch.online = false
  ch.printer.linked = false
}

const clearPeer = () => {
  drop()
  peer.serial = ''
  since = 0
  chamberHistory.value = []
  Object.assign(chamberLogState, { available: false, storageDir: '', totalBytes: 0, fileCount: 0, files: [] })
}

const apply = (s: Snapshot) => {
  if (typeof s?.revision !== 'string' || !Number.isFinite(s.at) || !s.state?.hold ||
      !s.state.config || !s.state.printer || !Array.isArray(s.state.plan)) throw Error('G7')
  const state = s.state
  sensorAt = state.seen
  const delta = Date.now() - s.at
  const num = (n: number) => Number.isFinite(n) ? n : NaN
  Object.assign(ch, {
    ...state, temp: num(state.temp), seen: state.seen > 0 ? state.seen + delta : 0,
    hold: { ...state.hold, ptcEst: num(state.hold.ptcEst), ptcIntakeEst: num(state.hold.ptcIntakeEst) },
    printer: { ...state.printer, bedTemp: num(state.printer.bedTemp), bedTarget: num(state.printer.bedTarget) },
    timer: state.timer ? { ...state.timer, at: state.timer.at + delta } : null,
  })
  if (s.samples) {
    const data = deserializeHistory(s.samples, s.at)
    if (s.reset) chamberHistory.value = data
    else if (data.length) {
      const next = chamberHistory.value.slice()
      for (const row of data) appendSample(next, row)
      chamberHistory.value = next
    }
    const rows = chamberHistory.value
    since = rows.length ? rows[rows.length - 1].t : 0
  }
  peer.route = s.route ?? ''
  peer.linked = true
  peer.at = Date.now()
  peer.revision = s.revision
  peer.serial = s.serial
  peer.active = s.active === true
  peer.writable = s.writable === true
  fails = 0
}

const schedule = (ms?: number) => {
  window.clearTimeout(nextRead)
  if (!peer.host || stopped || document.hidden || peer.busy || peer.pairing) return
  nextRead = window.setTimeout(refresh, ms ?? (fails ? Math.min(12000, fails * 2000) : peer.editing ? 1100 : 3200))
}

const fetchState = async (mine: number, action?: ChamberAction) => {
  if (!ios || mine !== epoch || stopped || document.hidden) throw Error('G7')
  const request = action ? { op: 'control', revision: peer.revision, action, since } : { op: 'state', since }
  const snapshot = await ios.call<Snapshot>({ op: 'g7', request })
  if (mine !== epoch || stopped || document.hidden) throw Error('G7')
  apply(snapshot)
  return snapshot
}

export const refresh = async () => {
  if (!peer.host || peer.busy || peer.pairing || peer.pending || stopped || document.hidden) return
  const mine = epoch
  peer.pending = true
  try { await fetchState(mine) } catch {
    if (mine === epoch) { drop(); fails++ }
  } finally {
    if (mine === epoch) {
      peer.pending = false
      schedule()
    }
  }
}

const observed = (a: ChamberAction, before: number) => {
  // MQTT-backed changes must be confirmed by a subsequent device report.
  switch (a.kind) {
    case 'relay': return sensorAt > before && ch.relay === a.value
    case 'mode': return sensorAt > before && !ch.hold.on && ch.auto === a.value
    case 'work': return sensorAt > before && ch.stopped !== a.value
    case 'start': return sensorAt > before && ch.startT === a.value
    case 'stop': return sensorAt > before && ch.stopT === a.value
    default: return true
  }
}

export const control = async (action: ChamberAction, revision = peer.revision) => {
  if (!canOperate()) throw Error('offline')
  if (revision !== peer.revision) throw Error('changed')
  window.clearTimeout(nextRead)
  const mine = ++epoch // invalidate an older read, never overwrite the command result
  peer.pending = false
  peer.busy = true
  const before = sensorAt
  try {
    const reply = await fetchState(mine, action)
    if (reply.error) throw Error(reply.error)
    const until = Date.now() + 5400
    while (!observed(action, before)) {
      if (Date.now() > until || mine !== epoch || !peer.linked || !samePrinter() || demo.on) throw Error('unconfirmed')
      await new Promise(resolve => window.setTimeout(resolve, 500))
      await fetchState(mine)
    }
  } catch (error) {
    if (error instanceof Error && ['changed', 'invalid', 'unconfirmed'].includes(error.message)) throw error
    if (mine === epoch) drop()
    throw Error('unconfirmed')
  } finally {
    peer.busy = false
    schedule(300)
    applyPendingSelection()
  }
}

export const pairG7 = async (source: 'file' | 'qr' | 'host', host?: string) => {
  if (!ios || peer.busy || peer.pairing || demo.on) return false
  peer.pairing = true
  ++epoch
  peer.pending = false
  window.clearTimeout(nextRead)
  try {
    const verified = await ios.call<string>({ op: 'g7Pair', source, host: host ?? '' })
    if (!verified || typeof verified !== 'string') return false
    stopChamber()
    clearPeer()
    peer.host = ios.chamberHost = verified
    return true
  } catch { return false } finally {
    peer.pairing = false
    schedule(0)
    applyPendingSelection()
  }
}

export const unpairG7 = async () => {
  if (!ios || peer.busy || peer.pairing || demo.on) return
  await ios.call({ op: 'g7Forget' })
  ++epoch
  peer.pending = false
  window.clearTimeout(nextRead)
  peer.host = ios.chamberHost = ''
  clearPeer()
  await restoreChamberMonitor()
}

const visibility = () => {
  if (!peer.host && !peer.pairing) return
  if (document.hidden) {
    if (!peer.pairing) ++epoch
    peer.pending = false
    window.clearTimeout(nextRead)
    drop()
  } else schedule(0)
}

let unwatch: (() => void) | undefined
let selection = ''
let changed = false
const selectionKey = () => [getCurrentDevice()?.serial ?? '', handset.revision].join('|')
const reselect = () => {
  if (selectionKey() !== selection) void selectG7()
}
const accountChanged = () => { selection = ''; reselect() }

// A viewer alone grants no control. Native code verifies that this account
// owns the selected printer and authenticates the G7 before accepting a write.
export const selectG7 = async (retry = false) => {
  if (!ios || stopped) return
  if (peer.busy || peer.pairing) { changed = true; return }
  const key = selectionKey()
  const mine = ++epoch
  peer.pairing = true
  peer.pending = false
  window.clearTimeout(nextRead)
  stopChamber()
  clearPeer()
  const serial = getCurrentDevice()?.serial ?? ''
  try {
    const value = await ios.call<string>({ op: 'g7Select', serial, retry })
    if (mine !== epoch || stopped) return
    selection = key
    peer.host = ios.chamberHost = typeof value === 'string' ? value : ''
    if (!peer.host) await restoreChamberMonitor()
  } catch {
    if (mine === epoch) {
      peer.host = ios.chamberHost = ''
      selection = ''
      window.clearTimeout(nextRead)
      nextRead = window.setTimeout(reselect, 3000)
    }
  } finally {
    peer.pairing = false
    if (mine === epoch && !stopped && selection) schedule(0)
    applyPendingSelection()
  }
}
const applyPendingSelection = () => {
  if (!changed || stopped || peer.busy || peer.pairing) return
  changed = false
  void selectG7()
}

export const startSync = (team?: () => TeamHost) => {
  stopped = false
  if (!ios) {
    if (androidPeer()?.chamberPairing) window.__lcarsChamber = makeChamberHost(team?.())
    void startChamber()
    return
  }
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('lcars-device-changed', reselect)
  window.addEventListener('lcars-account-changed', accountChanged)
  unwatch = watch(() => handset.revision, reselect, { flush: 'sync' })
  void selectG7()
}
export const endSync = () => {
  stopped = true
  ++epoch
  changed = false
  unwatch?.()
  window.clearTimeout(nextRead)
  document.removeEventListener('visibilitychange', visibility)
  window.removeEventListener('lcars-device-changed', reselect)
  window.removeEventListener('lcars-account-changed', accountChanged)
  delete window.__lcarsChamber
}
