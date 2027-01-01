import { FanType, LightType } from '@bambulab-p1screen/printer-api'
import { client } from '../printer'
import { chamber as c, chamberAuthority, chamberLive, chamberPrintProgress, requestChamber, setChamberAfterPrint } from './chamber'
import { jobKey } from './jobEnd'
import { ui } from './ui'
import { printerControl, readFan } from './voice/printer'
import { validPrinterValue } from './voice/printerProtocol'
import type { Command } from './voice/bridge'

type Plant = Parameters<typeof printerControl>[0]
type Request = {
  call: string, cmd?: string, value?: number, revision?: string, confirm?: string, ticket?: string,
}
type Reply = { ok: boolean, error?: string, pending?: string, confirm?: string }
const fail = (error: string): Reply => ({ ok: false, error })
const accepted = { ok: true }
const nonce = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')
const printerCommands = new Set(['pausePrint', 'resumePrint', 'nozzleSet', 'bedSet',
  'partFanSet', 'auxFanSet', 'chamberFanSet', 'speedSet'])
const direct = new Set(['lightOn', 'lightOff', 'stopPrint'])
const chamberCommands = new Set(['chamberSet', 'chamberOff', 'chamberAfter', 'afterOff', 'chamberStopIn'])
const protectedCommands = new Set(['chamberSet', 'stopPrint', 'nozzleSet', 'bedSet', 'resumePrint', 'afterOff'])
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null
const valid = (cmd: string, n?: number) => {
  if (printerCommands.has(cmd)) return validPrinterValue(cmd as Command, n)
  if (cmd === 'chamberSet') return Number.isInteger(n) && n! >= 200 && n! <= 550
  if (cmd === 'chamberStopIn') return Number.isInteger(n) && n! >= 1 && n! <= 720
  return (direct.has(cmd) || chamberCommands.has(cmd)) && n === undefined
}

// Only the local, separately authenticated companion can reach this handler.
// Replies are built from primitives: never serialize the printer, job identity,
// broker, device settings, WebView, access codes or the owner's pairing key.
export function makeTeamHost(plant: Plant) {
  const controls = printerControl(plant)
  let previous = '', revision = '', stamp = 0, busy = false
  let connection: unknown
  let preview: { key: string, cmd: string, value?: number, revision: string, at: number } | undefined
  let receipt: { ticket: string, result?: Reply } | undefined

  const read = () => {
    const a = chamberAuthority()
    const p = plant.device.value
    const progress = chamberPrintProgress()
    const now = Date.now()
    const age = now - client.lastPrintStatusAt
    const live = !!p && !!progress && !!a.serial && !client.isDemo && plant.connected.value &&
      client.device.print === p && client.connectOptions?.serial === a.serial
    const fresh = live && age >= 0 && age < 15000
    const fault = !!p?.print_error || !!p?.hms?.length
    const light = p?.lights_report?.find(l => l.node === LightType.Chamber)?.mode
    const linked = chamberLive() && c.seen <= now && c.unit === 'C'
    const writable = a.writable && linked && !client.isDemo && !ui.confirm.show
    const job = p ? jobKey(p) : ''
    const flags = JSON.stringify([a.serial, a.job, job, a.active, fresh, writable, ui.confirm.show,
      p?.gcode_state, p?.stg_cur, fault, p?.bed_target_temper, p?.nozzle_target_temper,
      p?.spd_lvl, p?.fan_gear, light, c.config.mac, c.hold.on, c.hold.target, c.hold.ptcGuard,
      c.stopped, c.auto, c.stopStatus, c.afterPrint, c.timer])
    if (previous !== flags || connection !== client.mqttClient || !revision || now < stamp || now - stamp >= 30000) {
      previous = flags
      connection = client.mqttClient
      revision = nonce()
      preview = undefined
      stamp = now
    }
    return {
      ok: true, version: 1, revision, busy,
      print: live ? {
        phase: progress.phase, percent: progress.percent, layer: progress.layer, layers: progress.layers,
        minutes: progress.minutes, active: a.active, fault, writable: fresh && !ui.confirm.show && !document.hidden,
        light: light === 'on' ? true : light === 'off' ? false : null,
        bed: number(p.bed_temper), bedTarget: number(p.bed_target_temper),
        nozzle: number(p.nozzle_temper), nozzleTarget: number(p.nozzle_target_temper),
        speed: number(p.spd_lvl),
        fans: [FanType.Part, FanType.Aux, FanType.Chamber].map(type => readFan(type, p)),
      } : null,
      chamber: {
        live: linked, writable, temp: linked ? c.temp : null, target: c.hold.target, hold: c.hold.on,
        stopped: c.stopped, relay: linked && c.relay, guard: c.hold.ptcGuard, phase: c.hold.phase,
        duty: linked && c.hold.on ? Math.round(c.hold.duty * 100) : null, after: c.afterPrint,
        stopStatus: c.stopStatus, timer: c.timer && c.timer.kind === 'stop' ? Math.max(0, Math.ceil((c.timer.at - now) / 60000)) : null,
      },
    }
  }

  async function run(cmd: string, n: number | undefined, deadline: number): Promise<Reply> {
    const original = chamberAuthority()
    const revoked = () => {
      const a = chamberAuthority()
      return Date.now() >= deadline || client.isDemo || !a.serial || a.serial !== original.serial ||
        a.job !== original.job || a.active !== original.active || ui.confirm.show
    }
    if (revoked()) return fail('stale')
    if (cmd === 'afterOff') {
      if (c.stopStatus !== 'idle' || !c.afterPrint) return fail('locked')
      setChamberAfterPrint(false)
      return c.afterPrint ? fail('locked') : accepted
    }
    if (cmd === 'chamberSet' || cmd === 'chamberOff' || cmd === 'chamberAfter' || cmd === 'chamberStopIn') {
      const result = await requestChamber(cmd, n, revoked)
      return result === 'ok' || result === 'stop' || result === 'earlier' ? accepted : fail(result)
    }
    if (cmd === 'stopPrint') {
      if (!original.active) return fail('job')
      await client.request('print.stop', { param: '' }, 1600)
      return accepted
    }
    if (cmd === 'lightOn' || cmd === 'lightOff') {
      await client.request('system.ledctrl', { led_node: LightType.Chamber, led_mode: cmd === 'lightOn' ? 'on' : 'off' }, 1600)
      return accepted
    }
    if (!printerCommands.has(cmd)) return fail('invalid')
    controls.begin()
    const reply = await controls.perform(cmd as Command, n, revoked)
    return reply.accepted ? accepted : fail('unconfirmed')
  }

  return (req: Request, expires: number): Reply => {
    const now = Date.now()
    if (!Number.isFinite(expires) || now >= expires || client.isDemo) return fail('offline')
    if (req.call === 'result') {
      if (!receipt || !req.ticket || receipt.ticket !== req.ticket) return fail('unknown')
      return receipt.result || { ok: false, pending: receipt.ticket }
    }
    const snapshot = read()
    if (req.call === 'state') return snapshot
    if (req.call !== 'send' && req.call !== 'prepare') return fail('invalid')
    if (busy) return fail('busy')
    if (req.revision !== revision) return fail('stale')
    const { cmd, value } = req
    if (typeof cmd !== 'string' || !valid(cmd, value)) return fail('invalid')
    if (chamberCommands.has(cmd)) {
      if (!snapshot.chamber.writable) return fail('offline')
      if (cmd === 'chamberAfter' && !snapshot.print?.active) return fail('job')
      if (cmd === 'chamberSet' && !snapshot.chamber.guard) return fail('locked')
    } else {
      const p = snapshot.print
      if (!p?.writable) return fail('offline')
      if (cmd === 'stopPrint' && !p.active) return fail('job')
      if (p.fault && cmd !== 'stopPrint' && cmd !== 'pausePrint') return fail('locked')
    }
    if (req.call === 'prepare') {
      if (!protectedCommands.has(cmd)) return fail('invalid')
      preview = { key: nonce(), cmd, value, revision, at: now }
      return { ok: true, confirm: preview.key }
    }
    if (protectedCommands.has(cmd) && (!preview || preview.key !== req.confirm || preview.revision !== revision ||
        preview.cmd !== cmd || preview.value !== value || now < preview.at || now - preview.at > 12000)) return fail('confirm')
    preview = undefined
    revision = ''
    busy = true
    const next: NonNullable<typeof receipt> = { ticket: nonce() }
    receipt = next
    void run(cmd, value, expires).then(result => { next.result = result }, () => { next.result = fail('unconfirmed') })
      .finally(() => { busy = false; revision = '' })
    return { ok: false, pending: next.ticket }
  }
}
